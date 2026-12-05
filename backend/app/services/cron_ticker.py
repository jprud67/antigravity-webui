"""
Ticker interne d'Antigravity WebUI — exécuteur des tâches planifiées propres
à l'application (aucune dépendance Hermes).

Fonctionnement :
- Toutes les TICK_SECONDS, le ticker vérifie les jobs dus (next_run_at <= maintenant)
  et lance leur exécution en arrière-plan.
- Chaque job s'exécute via le CLI `agy` en mode headless (`-p`), dans le
  workspace par défaut de l'application.
- En cas de quota Google atteint pendant l'exécution : bascule automatique vers
  un autre compte Google non épuisé, puis relance immédiate de la tâche
  (jusqu'à MAX_TASK_FAILOVER tentatives) — même logique que les tours de chat.
- Un heartbeat est écrit à chaque tick (l'UI affiche « Ticker Actif ») et la
  sortie de chaque run est journalisée dans CRON_DIR/output/.
"""
import asyncio
import inspect
import json
import logging
import re
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

from app.config import AGY_BIN, DEFAULT_WORKSPACE
from app.platform_utils import (
    restrict_file_permissions,
    spawn_group_kwargs,
    terminate_process_group_async,
    terminate_process_group_sync,
)
from app.services import google_auth
from app.services.agy_driver import get_model_families, resolve_model_and_effort
from app.services.cron_store import (
    CRON_DIR,
    OUTPUT_DIR,
    compute_next_run,
    derive_short_cron_label,
    ensure_dirs,
    load_jobs,
    now_iso,
    update_jobs,
    write_heartbeat,
)
from app.services.google_auth import (
    get_active_account,
    is_eligibility_error,
    is_hard_quota_error,
    is_quota_error,
    mark_account_exhausted,
    switch_to_next_healthy_account,
)
from app.services.quota_watch import watch_agy_log_for_quota
from app.services.storage import get_settings

logger = logging.getLogger("antigravity.cron_ticker")

TICK_SECONDS = 20
JOB_TIMEOUT_SECONDS = 20 * 60
MAX_TASK_FAILOVER = 5

_running_jobs: set[str] = set()
_running_job_tasks: dict[str, asyncio.Task[None]] = {}
_running_job_procs: dict[str, Any] = {}
_background_tasks: set[asyncio.Task[None]] = set()
_jobs_write_lock = asyncio.Lock()


def cancel_running_job(job_id: str) -> bool:
    """Annule immédiatement l'exécution d'un job cron en cours et de son groupe de processus."""
    canceled = False
    task = _running_job_tasks.get(job_id)
    if task and not task.done():
        task.cancel()
        canceled = True
    proc = _running_job_procs.get(job_id)
    if proc:
        try:
            terminate_process_group_sync(proc, force=True)
            canceled = True
        except OSError as term_err:
            logger.debug(f"[Cron] Error terminating process group for job {job_id}: {term_err}")
    return canceled


def is_job_running(job_id: str) -> bool:
    """Retourne True si le job est actuellement en cours d'exécution."""
    return job_id in _running_jobs


def get_running_job_ids() -> set[str]:
    """Retourne l'ensemble des IDs des jobs actuellement en cours d'exécution."""
    return set(_running_jobs)


def extract_stream_json_text(raw_text: str) -> str:
    """Extrait le texte assistant d'un flux stream-json (NDJSON) si présent."""
    if not raw_text or not raw_text.strip():
        return raw_text
    parts: list[str] = []
    has_json = False
    for line in raw_text.splitlines():
        line_s = line.strip()
        if not line_s:
            continue
        if line_s.startswith("{") and line_s.endswith("}"):
            try:
                ev = json.loads(line_s)
                has_json = True
                if ev.get("type") == "message" and ev.get("role") == "assistant":
                    content = ev.get("content")
                    if isinstance(content, list):
                        for c in content:
                            if isinstance(c, dict) and c.get("type") == "text":
                                parts.append(c.get("text", ""))
                    elif isinstance(content, str):
                        parts.append(content)
                elif ev.get("event") == "assistant":
                    msg = ev.get("message", {})
                    content = msg.get("content")
                    if isinstance(content, list):
                        for c in content:
                            if isinstance(c, dict) and c.get("type") == "text":
                                parts.append(c.get("text", ""))
                    elif isinstance(content, str):
                        parts.append(content)
                elif "delta" in ev:
                    delta = ev.get("delta")
                    if isinstance(delta, str):
                        parts.append(delta)
                    elif isinstance(delta, dict) and "text" in delta:
                        parts.append(delta["text"])
            except Exception:
                parts.append(line)
        else:
            parts.append(line)
    if has_json and parts:
        return "\n".join(parts).strip()
    return raw_text


async def run_agy_task(
    prompt: str,
    skills: list[str] | None = None,
    model: str | None = None,
    effort: str | None = None,
    timeout: int = JOB_TIMEOUT_SECONDS,
    job_id: str | None = None,
    workspace: str | None = None,
) -> tuple[str, str, int]:
    """
    Exécute un prompt via `agy` en mode headless. Retourne (stdout, stderr, code).

    Surveille aussi en direct le journal agy : si un quota DUR apparaît
    (compte épuisé), le processus est terminé immédiatement afin que la
    bascule de compte + relance s'opère sans attendre les retries internes.
    """
    effective_prompt = prompt
    if skills:
        if isinstance(skills, str):
            skills_list = [skills]
        elif isinstance(skills, (list, tuple, set)):
            skills_list = list(skills)
        else:
            skills_list = []
        valid_skills = [
            re.sub(r'[\r\n\[\]]', '', str(s)).strip()
            for s in skills_list
            if s and str(s).strip()
        ]
        valid_skills = [s for s in valid_skills if s]
        if valid_skills:
            skills_prefix = f"[Active skills: {', '.join(valid_skills)}]\n"
            effective_prompt = f"{skills_prefix}{prompt}"
    cmd = [
        AGY_BIN,
        "--dangerously-skip-permissions",
        "--print-timeout",
        f"{timeout}s" if (timeout and timeout > 0) else "0",
    ]
    resolved_model, resolved_effort = resolve_model_and_effort(model, effort)
    if resolved_model and resolved_model.strip():
        cmd.extend(["--model", resolved_model.strip()])
    if resolved_effort and resolved_effort.strip():
        cmd.extend(["--effort", resolved_effort.strip()])
    prompt_bytes = len(effective_prompt.encode("utf-8", "ignore"))
    via_stdin = prompt_bytes >= 100_000
    if via_stdin:
        cmd.extend(["--input-format", "stream-json", "--output-format", "stream-json"])
    else:
        cmd.extend(["-p", effective_prompt])

    target_cwd = DEFAULT_WORKSPACE
    if workspace and isinstance(workspace, str):
        try:
            ws_path = Path(workspace.strip()).resolve()
            if ws_path.exists() and ws_path.is_dir():
                target_cwd = str(ws_path)
        except Exception:
            pass

    spawned_at = time.time()
    proc = await asyncio.create_subprocess_exec(
        *cmd,
        cwd=target_cwd,
        stdin=asyncio.subprocess.PIPE if via_stdin else asyncio.subprocess.DEVNULL,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
        **spawn_group_kwargs()
    )
    if job_id:
        _running_job_procs[job_id] = proc

    stdout_chunks: list = []
    stderr_chunks: list = []
    quota_seen: dict[str, Any] = {"line": None}

    async def pump(stream, chunks, watch_quota: bool = False):
        while True:
            line = await stream.readline()
            if not line:
                break
            text = line.decode("utf-8", errors="replace")
            chunks.append(text)
            if (
                watch_quota
                and quota_seen["line"] is None
                and is_hard_quota_error(text)
                and proc.returncode is None
            ):
                quota_seen["line"] = text.strip()
                logger.warning(
                    f"[Cron] Quota dur détecté sur stderr — terminaison pour bascule: {text.strip()[:140]}"
                )
                await terminate_process_group_async(proc, grace=1.5)

    async def quota_supervisor():
        line = await watch_agy_log_for_quota(
            since_ts=spawned_at,
            should_stop=lambda: proc.returncode is not None
        )
        if line and proc.returncode is None:
            quota_seen["line"] = line
            logger.warning(f"[Cron] Quota dur détecté (logs agy) — terminaison pour bascule: {line[:140]}")
            await terminate_process_group_async(proc, grace=1.5)
        return line

    pumps = [
        asyncio.create_task(pump(proc.stdout, stdout_chunks)),
        asyncio.create_task(pump(proc.stderr, stderr_chunks, watch_quota=True)),
    ]
    quota_task = asyncio.create_task(quota_supervisor())

    if via_stdin and proc.stdin is not None:
        payload = json.dumps({
            "event": "user",
            "message": {
                "role": "user",
                "content": [{"type": "text", "text": effective_prompt}],
            },
        }).encode("utf-8")
        stdin_obj: Any = proc.stdin
        try:
            res = stdin_obj.write(payload + b"\n")
            if inspect.isawaitable(res):
                await res
            drain = stdin_obj.drain()
            if inspect.isawaitable(drain):
                await drain
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass
        finally:
            try:
                res_close = stdin_obj.close()
                if inspect.isawaitable(res_close):
                    await res_close
            except Exception:
                pass

    timed_out = False
    try:
        try:
            if timeout and timeout > 0:
                await asyncio.wait_for(proc.wait(), timeout=timeout)
            else:
                await proc.wait()
        except TimeoutError:
            timed_out = True
            await terminate_process_group_async(proc, grace=2.0)

        for t in pumps:
            try:
                await asyncio.wait_for(t, timeout=3.0)
            except Exception:
                t.cancel()

        if quota_seen["line"] is None:
            try:
                quota_line = await asyncio.wait_for(quota_task, timeout=2.0)
                if quota_line:
                    quota_seen["line"] = quota_line
            except Exception:
                quota_task.cancel()
        elif not quota_task.done():
            quota_task.cancel()
    finally:
        try:
            if proc.returncode is None:
                await asyncio.shield(terminate_process_group_async(proc, grace=1.0))
            for t in pumps + [quota_task]:
                if not t.done():
                    t.cancel()
            try:
                await asyncio.wait_for(asyncio.shield(asyncio.gather(*pumps, quota_task, return_exceptions=True)), timeout=2.0)
            except (TimeoutError, Exception):
                pass
        finally:
            if job_id and _running_job_procs.get(job_id) is proc:
                _running_job_procs.pop(job_id, None)

    out = "".join(stdout_chunks)
    err = "".join(stderr_chunks)
    if via_stdin and out:
        out = extract_stream_json_text(out)
    if quota_seen["line"]:
        err = (err + "\n" if err else "") + f"[quota] {quota_seen['line']}"
    if timed_out:
        err = (err + "\n" if err else "") + f"[timeout] Tâche interrompue après {timeout}s (dépassement du temps limite alloué au cycle)"

    code = proc.returncode if proc.returncode is not None else -1
    return out, err, code


async def run_job_with_failover(job: dict[str, Any]) -> dict[str, Any]:
    """
    Exécute un job avec bascule automatique de compte Google en cas de quota
    atteint, puis relance immédiate de la tâche.
    Retourne {status, attempts, failovers, output}.
    """
    prompt = (job.get("prompt") or "").strip()
    attempts = 0
    failovers: list[dict[str, Any]] = []
    output = ""
    status = "error"

    skills = job.get("skills", [])
    model = job.get("model")
    effort = job.get("effort")
    workspace = job.get("workspace")
    if not model or not str(model).strip() or not effort or not str(effort).strip():
        try:
            settings = get_settings()
            if not model or not str(model).strip():
                model = settings.get("model")
            if not effort or not str(effort).strip():
                effort = settings.get("effort")
        except Exception as e:
            logger.debug(f"Ignored error: {e}")
    initial_target_model = model
    initial_target_effort = effort
    model_switched_on_current_account = False

    raw_timeout = job.get("timeout") or job.get("timeout_seconds")
    if raw_timeout is None:
        effective_timeout = 0 if job.get("continuous_mode") else JOB_TIMEOUT_SECONDS
    else:
        try:
            effective_timeout = int(raw_timeout)
        except Exception:
            effective_timeout = JOB_TIMEOUT_SECONDS
    
    while attempts < MAX_TASK_FAILOVER:
        attempts += 1
        try:
            await get_model_families()
        except Exception as mf_err:
            logger.debug(f"[Cron] Could not warm model families cache: {mf_err}")
        try:
            out, err, code = await run_agy_task(
                prompt,
                skills=skills,
                model=model,
                effort=effort,
                timeout=effective_timeout,
                job_id=job.get("id"),
                workspace=workspace,
            )
        except Exception as exc:
            logger.error(f"[Cron] Exception levée pendant run_agy_task: {exc}", exc_info=True)
            output = f"Exception: {exc}"
            status = "failed"
            break
        combined = f"{out}\n{err}".strip()
        output = combined

        quota_hit = is_quota_error(combined)
        eligibility_hit = is_eligibility_error(combined)
        if quota_hit or eligibility_hit:
            current = get_active_account()
            current_email = (current or {}).get("email") or "inconnu"
            exclude_email = current_email if (current_email and "@" in current_email) else None

            if eligibility_hit and exclude_email:
                mark_account_exhausted(exclude_email, duration_seconds=86400.0)
                model_switched_on_current_account = True

            if attempts >= MAX_TASK_FAILOVER:
                if exclude_email and not eligibility_hit:
                    mark_account_exhausted(exclude_email, duration_seconds=1800.0)
                status = "quota_exhausted"
                logger.error(
                    f"[Cron] Quota/éligibilité atteint et limite maximale de tentatives ({MAX_TASK_FAILOVER}) atteinte."
                )
                break

            # 1. Essayer de basculer sur un autre type de modèle (Gemini <-> Externe) avant de changer de compte
            if not model_switched_on_current_account:
                families = await get_model_families()
                is_gemini = ("gemini" in str(model).lower()) if model else True
                candidate_models = [
                    f for f in families 
                    if ("gemini" not in f.get("id", "").lower() if is_gemini else "gemini" in f.get("id", "").lower())
                ]
                found_alternative = False
                for cand in candidate_models:
                    variants = cand.get("variants") or {}
                    cand_model = (
                        variants.get(cand.get("default_effort") or "")
                        or variants.get("default")
                        or next(iter(variants.values()), None)
                        or cand.get("id")
                    )
                    if cand_model:
                        norm_cand_model, norm_effort = resolve_model_and_effort(cand_model, cand.get("default_effort"))
                        target_model = norm_cand_model or cand_model
                        if target_model and target_model != model:
                            old_model = model
                            model = target_model
                            effort = norm_effort
                            model_switched_on_current_account = True
                            found_alternative = True

                            failovers.append({"from": old_model, "to": model, "attempt": attempts, "type": "model"})
                            logger.warning(
                                f"[Cron] Quota atteint sur {current_email} avec {old_model} — bascule sur le modèle alternatif {model}, "
                                f"relance de la tâche (tentative {attempts + 1}/{MAX_TASK_FAILOVER})..."
                            )
                            break

                if found_alternative and attempts < MAX_TASK_FAILOVER:
                    await asyncio.sleep(1.0)
                    continue
                model_switched_on_current_account = True

            # 2. Si le modèle a déjà été basculé ou si c'est impossible, basculer le compte Google
            target_check_model = initial_target_model or model
            _switch_fn = getattr(google_auth, "switch_to_next_healthy_account", switch_to_next_healthy_account)
            new_account = _switch_fn(exclude_email=exclude_email, model=target_check_model)
            if not new_account and target_check_model != model:
                new_account = _switch_fn(exclude_email=exclude_email, model=model)
                target_check_model = model

            if new_account and attempts < MAX_TASK_FAILOVER:
                # On réinitialise la bascule de modèle pour ce nouveau compte et on restaure le modèle initial
                model_switched_on_current_account = False
                model = target_check_model
                effort = initial_target_effort or effort
                
                failovers.append({"from": current_email, "to": new_account, "attempt": attempts, "type": "account"})
                logger.warning(
                    f"[Cron] Quota atteint sur {current_email} — bascule sur le compte {new_account} avec modèle {model}, "
                    f"relance de la tâche (tentative {attempts + 1}/{MAX_TASK_FAILOVER})..."
                )
                await asyncio.sleep(1.0)
                continue
                
            status = "quota_exhausted"
            logger.error("[Cron] Quota atteint et limite de failover atteinte ou aucun compte sain disponible.")
            break

        # agy s'auto-limite à son print-timeout en sortant code 0 avec une sortie
        # partielle — ne pas présenter cela comme un succès complet.
        if code == 0 and "print timeout" in combined.lower():
            status = "timeout"
            logger.warning("[Cron] agy a atteint son print-timeout (sortie partielle) — job marqué 'timeout'.")
            break

        if code != 0 and "[timeout]" in combined:
            status = "timeout"
            logger.warning("[Cron] Job interrompu par le timeout du ticker — marqué 'timeout'.")
            break

        if code == 0:
            status = "ok"
        elif code in (-15, -9, 143, 137) or "[interrompu]" in combined.lower() or "[cancelled]" in combined.lower():
            status = "interrupted"
        else:
            status = "failed"
            logger.error(f"[Cron] Échec du job (code {code}).")
        break

    return {"status": status, "attempts": attempts, "failovers": failovers, "output": output}


def prune_job_logs(job_id: str, keep_latest: int = 20) -> None:
    """Prunes old execution logs for a specific cron job to prevent disk bloat."""
    if not job_id or not OUTPUT_DIR.exists():
        return
    try:
        def _safe_mtime(p):
            try:
                return p.stat().st_mtime
            except OSError:
                return 0.0

        prefix = f"{job_id}_"
        logs = sorted(
            [p for p in OUTPUT_DIR.iterdir() if p.is_file() and p.name.startswith(prefix) and p.name.endswith(".log")],
            key=_safe_mtime,
            reverse=True
        )
        for old_log in logs[keep_latest:]:
            try:
                old_log.unlink(missing_ok=True)
            except OSError as unl_err:
                logger.debug(f"[Cron] Error pruning old log {old_log}: {unl_err}")
    except Exception as e:
        logger.debug(f"[Cron] Error pruning logs for job {job_id}: {e}")


def _compute_continuous_next_delay_seconds(
    status: str | None,
    consecutive_failures: int = 0,
    duration_seconds: float | None = None,
) -> int:
    """Calcule le délai avant le prochain cycle continu (backoff exponentiel en cas d'échec/quota)."""
    norm = str(status or "").lower()
    if norm == "quota_exhausted":
        return 900
    if norm in ("failed", "error"):
        exp = min(max(consecutive_failures - 1, 0), 5)
        return min(1800, 60 * (2 ** exp))
    if norm == "timeout":
        exp = min(max(consecutive_failures - 1, 0), 4)
        return min(600, 30 * (2 ** exp))
    if norm == "ok" and duration_seconds is not None and duration_seconds < 5.0:
        return 15
    return 3


def _recompute_job_next_run(j: dict[str, Any]) -> None:
    """Recalcule next_run_at si le job est actif et n'est pas déjà planifié dans le futur."""
    if j.get("state") in ("paused", "disabled") or not j.get("enabled", True):
        j["next_run_at"] = None
        return

    # Mode continu : délai de reprise adapté (3s si nominal, backoff exponentiel si échec/quota)
    if j.get("continuous_mode"):
        delay_s = _compute_continuous_next_delay_seconds(
            j.get("last_status"),
            int(j.get("consecutive_failures") or 0),
        )
        j["next_run_at"] = (datetime.now(UTC) + timedelta(seconds=delay_s)).isoformat()
        j["state"] = "scheduled"
        return

    current_next = j.get("next_run_at")
    is_future = False
    if current_next:
        try:
            due = datetime.fromisoformat(str(current_next))
            if due.tzinfo is None:
                due = due.replace(tzinfo=UTC)
            if due > datetime.now(UTC):
                is_future = True
        except (ValueError, TypeError):
            pass
    if not is_future:
        computed_next = compute_next_run(j.get("schedule") or j.get("schedule_display"))
        if not computed_next:
            logger.info(f"[Cron] Job {j.get('id')} sans planification récurrente marqué comme 'completed'.")
            j["next_run_at"] = None
            j["state"] = "completed"
        else:
            j["next_run_at"] = computed_next


def _write_job_log_entry(
    job_id: str,
    name: str,
    started_at: datetime,
    duration: float,
    status: str,
    output: str,
    attempts: int = 1,
    failovers: list | None = None
) -> Path | None:
    """Écrit le fichier journal pour une exécution de tâche cron et applique les restrictions d'accès."""
    ensure_dirs()
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    now_dt = datetime.now(UTC)
    stamp = now_dt.strftime("%Y%m%d_%H%M%S")
    log_file = OUTPUT_DIR / f"{job_id}_{stamp}.log"
    if log_file.exists():
        stamp_micro = now_dt.strftime("%Y%m%d_%H%M%S_%f")
        log_file = OUTPUT_DIR / f"{job_id}_{stamp_micro}.log"
    header = (
        f"Job: {name} ({job_id})\n"
        f"Début: {started_at.isoformat()}\n"
        f"Durée: {duration}s — Statut: {status} — Tentatives: {attempts}\n"
        f"Basculements: {failovers or 'aucun'}\n"
        f"{'-' * 60}\n"
    )
    max_log_chars = 500_000
    safe_output = str(output or "")
    if len(safe_output) > max_log_chars:
        safe_output = "[... Journal tronqué pour préserver l'espace disque ...]\n" + safe_output[-max_log_chars:]

    try:
        log_file.write_text(header + safe_output, encoding="utf-8")
        restrict_file_permissions(log_file)
        if job_id:
            prune_job_logs(job_id, 20)
        logger.info(f"[Cron] Journal écrit: {log_file}")
        return log_file
    except Exception as log_err:
        logger.warning(f"[Cron] Impossible d'écrire le journal {log_file}: {log_err}")
        return None


async def _execute_job(job: dict[str, Any]) -> None:
    raw_job_id = job.get("id")
    job_id = str(raw_job_id) if raw_job_id is not None else ""
    name = str(job.get("name") or job_id)
    base_prompt = str(job.get("prompt") or "").strip()
    is_continuous = bool(job.get("continuous_mode", False))

    cycle = int(job.get("cycle_count") or 0)
    last_output_summary = str(job.get("roadmap_summary") or "").strip()

    next_delay_s = 3.0
    while True:
        # Recharger les données fraîches du job depuis jobs.json à chaque cycle pour prendre en compte les modifications
        found_fresh = None
        for _fresh in load_jobs().get("jobs", []):
            if str(_fresh.get("id")) == str(job_id):
                found_fresh = dict(_fresh)
                break
        if found_fresh is not None:
            if not found_fresh.get("enabled", True) or found_fresh.get("state") in ("paused", "disabled"):
                logger.info(f"[Cron] Job « {name} » ({job_id}) mis en pause/désactivé — arrêt de la boucle continue.")
                break
            job = found_fresh
            base_prompt = str(found_fresh.get("prompt") or "").strip()
            name = str(found_fresh.get("name") or job_id)
        cycle += 1
        current_job_dict = dict(job)
        current_job_dict["cycle_count"] = cycle

        cron_label = derive_short_cron_label(name, current_job_dict.get("workspace"), job_id)
        if is_continuous:
            critique_prompt = (
                f"[MODE CONTINU NON-STOP - CYCLE #{cycle} | CRON:{job_id} | {cron_label}]\n"
                f"--- BILAN & AUTO-CRITIQUE DU CYCLE PRÉCÉDENT ---\n"
                f"{last_output_summary if last_output_summary else 'Démarrage du premier cycle de travail continu.'}\n\n"
                f"--- CONSIGNES DU CYCLE AUTONOME ---\n"
                f"1. Analyse les résultats obtenus jusqu'ici et effectue une auto-critique méthodique.\n"
                f"2. Définis/mets à jour la roadmap des étapes restantes (tâches terminées, en cours, à venir).\n"
                f"3. Exécute immédiatement et concrètement la prochaine étape de la roadmap sans t'arrêter.\n"
                f"4. Fournis en fin de réponse un bloc clair [ROADMAP_UPDATE] résumant l'avancement et la suite.\n"
                f"5. RÈGLE STRICTE UI / UX PROFESSIONNELLE : L'interface utilisateur est destinée aux utilisateurs finaux de l'application. Ne JAMAIS écrire, coder ou afficher de numéros de phase, jalons ou termes de feuille de route interne ('Phase XX', 'Jalon YY', 'Sprint ZZ', 'Roadmap') dans l'interface utilisateur (titres, sous-titres, badges, boutons, menus, cartes, alertes ou notifications). Utiliser exclusivement des intitulés métiers clairs, professionnels et axés sur la valeur produit.\n"
                f"6. RÈGLE STRICTE DONNÉES RÉELLES (AUCUNE SIMULATION) : L'utilisateur refuse expressément les données de simulation ou synthétisées. Ne JAMAIS créer de faux modes de simulation, boutons 'Simuler', badges 'Données Synthétisées/Mode Démo' ou jeux de données artificiels. Brancher systématiquement les fonctionnalités sur les données réelles existantes en base, et si aucune donnée n'existe encore, afficher un écran vide (empty state) soigné invitant à une action concrète.\n"
                f"7. RÈGLE STRICTE VÉRIFICATION GITHUB ACTIONS & CI : Avant tout commit/push et immédiatement après chaque push, vérifier impérativement la conformité CI et les workflows GitHub Actions (via API curl 'https://api.github.com/repos/{{owner}}/{{repo}}/actions/runs?per_page=3' ou gh run). Si des checks échouent ou sont ignorés (ex: 'Some checks were not successful - 2 failing and 1 skipped checks'), stopper immédiatement toute autre tâche, diagnostiquer la cause racine, la corriger sans délai et repousser jusqu'à validation 100% au vert de la CI GitHub Actions.\n"
                f"8. RÈGLE STRICTE ROTATION DES CONVERSATIONS AUTONOMES (MAX 5 PAR CRON) : Les conversations de ce cron ('[{cron_label}] Cycle #...') sont limitées à 5 au maximum par cron. Au-delà de 5, le système purge automatiquement les plus anciennes de ce cron sans toucher aux autres crons.\n\n"
                f"--- MISSION PRINCIPALE ---\n"
                f"{base_prompt}"
            )
            current_job_dict["prompt"] = critique_prompt
        elif base_prompt and not re.match(r"^\[CRON:", base_prompt, re.IGNORECASE):
            current_job_dict["prompt"] = f"[CRON:{job_id} | {cron_label}]\n{base_prompt}"

        started = time.time()
        logger.info(f"[Cron] Exécution du job « {name} » ({job_id}) - cycle {cycle} (continu={is_continuous})...")

        result = await run_job_with_failover(current_job_dict)
        duration = round(time.time() - started, 1)
        start_dt = datetime.fromtimestamp(started, tz=UTC)

        output_str = result.get("output") or ""
        res_status = result.get("status", "failed")

        # Extraire le résumé du roadmap / critique pour le cycle suivant
        if is_continuous:
            if "[ROADMAP_UPDATE]" in output_str:
                last_output_summary = output_str.split("[ROADMAP_UPDATE]")[-1].strip()[:2000]
            elif res_status in ("timeout", "interrupted", "failed"):
                # RÈGLE VITALE ANTI-AMNÉSIE : Ne JAMAIS effacer la roadmap précédente lors d'un échec ou timeout.
                # Extraire les dernières traces utiles de l'exécution pour le diagnostic post-mortem.
                recent_traces = [line for line in output_str.splitlines() if line.strip()]
                trace_summary = "\n".join(recent_traces[-12:]) if recent_traces else "Processus interrompu sans trace terminal récente."

                prev_roadmap = str(job.get("roadmap_summary") or "").strip()
                if not prev_roadmap or "[ALERTE POST-MORTEM]" in prev_roadmap:
                    prev_roadmap = prev_roadmap or "Démarrage / reprise du chantier."

                last_output_summary = (
                    f"⚠️ [ALERTE POST-MORTEM - ÉCHEC DU CYCLE #{cycle} ({res_status.upper()})]\n"
                    f"Durée: {duration}s. Le cycle a été coupé avant d'avoir pu émettre son [ROADMAP_UPDATE].\n"
                    f"Dernière trace terminal capturée avant la coupure :\n```\n{trace_summary}\n```\n"
                    f"PROTOCOLE DE DÉMINAGE IMMÉDIAT :\n"
                    f"1. Nettoyer les verrous et résidus ('rm -f .git/index.lock', 'rm -f target/.rustc_info.json').\n"
                    f"2. Inspecter 'git status' et 'git diff' pour réparer tout fichier tronqué ou incomplet.\n"
                    f"3. Interdiction formelle de relancer la même commande lourde ou bloquante.\n"
                    f"4. Encapsuler TOUTE commande sous 'timeout 60s'.\n\n"
                    f"--- FEUILLE DE ROUTE PRÉCÉDENTE PRÉSERVÉE ---\n"
                    f"{prev_roadmap}"
                )[:3000]
            else:
                last_output_summary = output_str.strip()[-2000:]

        # Journal d'exécution (propre à l'application)
        log_file = await asyncio.to_thread(
            _write_job_log_entry,
            job_id,
            f"{name} (Cycle #{cycle})" if is_continuous else name,
            start_dt,
            duration,
            result.get("status", "failed"),
            output_str,
            result.get("attempts", 1),
            result.get("failovers")
        )

        should_continue = False
        # Mise à jour du job (verrou pour éviter les écritures concurrentes)
        async with _jobs_write_lock:
            def _update_result(
                data: dict[str, Any],
                _res=result,
                _dur=duration,
                _lf=log_file,
                _cyc=cycle,
                _los=last_output_summary,
                _status=res_status,
            ) -> None:
                nonlocal should_continue, next_delay_s
                for j in data.get("jobs", []):
                    if j.get("id") == job_id:
                        j["last_run_at"] = now_iso()
                        j["last_status"] = _res.get("status", "failed")
                        j["last_duration_seconds"] = _dur
                        if _lf:
                            j["last_log"] = str(_lf)
                        failovers = _res.get("failovers")
                        if failovers:
                            j["last_failover"] = failovers[-1]
                        if is_continuous:
                            j["cycle_count"] = _cyc
                            if _los:
                                j["roadmap_summary"] = _los

                        if _status == "ok":
                            j["consecutive_failures"] = 0
                        else:
                            j["consecutive_failures"] = int(j.get("consecutive_failures") or 0) + 1

                        is_active = (j.get("enabled", True) and j.get("state") not in ("paused", "disabled"))
                        is_interrupted = _status in ("interrupted", "cancelled")
                        delay_s = _compute_continuous_next_delay_seconds(
                            _status,
                            int(j.get("consecutive_failures") or 0),
                            _dur,
                        )
                        next_delay_s = float(delay_s)
                        if is_continuous and is_active and not is_interrupted and _status == "ok":
                            should_continue = True
                            j["next_run_at"] = (datetime.now(UTC) + timedelta(seconds=delay_s)).isoformat()
                            j["state"] = "scheduled"
                        else:
                            should_continue = False
                            _recompute_job_next_run(j)
                        break
            update_jobs(_update_result)

        logger.info(f"[Cron] Job « {name} » cycle {cycle} terminé: {result.get('status', 'unknown')} ({duration}s).")

        # Gestion intelligente du cache de compilation (purge si > 3 Go pour préserver le cache incrémental rapide)
        ws_path = job.get("workspace")
        if ws_path:
            target_dir = Path(ws_path) / "target"
            if target_dir.exists() and target_dir.is_dir():
                try:
                    import shutil
                    total_bytes = sum(f.stat().st_size for f in target_dir.rglob('*') if f.is_file())
                    if total_bytes > 3 * 1024 * 1024 * 1024:  # > 3 Go
                        shutil.rmtree(target_dir, ignore_errors=True)
                        logger.info(f"[Cron] Espace disque libéré : {target_dir} purgé (> 3 Go).")
                except Exception as cleanup_err:
                    logger.warning(f"[Cron] Erreur lors de l'inspection de {target_dir}: {cleanup_err}")

        # Nettoyage systématique des artefacts temporaires dans /tmp
        try:
            import glob
            import os
            import shutil

            for p in glob.glob("/tmp/ifa_*") + glob.glob("/tmp/kori_*") + glob.glob("/tmp/test_*"):
                if os.path.isdir(p):
                    shutil.rmtree(p, ignore_errors=True)
                elif os.path.isfile(p):
                    os.remove(p)
        except Exception:
            pass

        # Nettoyage automatique des anciennes conversations de cycles (max 20 sessions 'Cycle #')
        try:
            from app.services.storage import prune_autonomous_cycle_conversations
            pruned_cycles = prune_autonomous_cycle_conversations(max_keep=5)
            if pruned_cycles > 0:
                logger.info(f"[Cron] Purge conversations: {pruned_cycles} ancienne(s) session(s) 'Cycle #' supprimée(s).")
        except Exception as prune_err:
            logger.warning(f"[Cron] Erreur lors de la rotation des conversations: {prune_err}")

        if not is_continuous or not should_continue:
            break

        # Courte pause avant le cycle suivant (3s nominal, 15s si cycle < 5s)
        await asyncio.sleep(next_delay_s)


async def _guarded_execute(job: dict[str, Any]) -> None:
    raw_job_id = job.get("id")
    job_id = str(raw_job_id) if raw_job_id is not None else ""
    name = str(job.get("name") or job_id)
    if job_id:
        _running_jobs.add(job_id)
        current_task = asyncio.current_task()
        if current_task is not None:
            _running_job_tasks[job_id] = current_task
    started = time.time()
    try:
        await _execute_job(job)
    except asyncio.CancelledError:
        logger.warning(f"[Cron] Job {job_id} annulé.")
        duration = round(time.time() - started, 1)
        start_dt = datetime.fromtimestamp(started, tz=UTC)

        async def _finalize_interrupted() -> None:
            log_file = None
            if job_id:
                try:
                    log_file = await asyncio.to_thread(
                        _write_job_log_entry,
                        job_id,
                        name,
                        start_dt,
                        duration,
                        "interrupted",
                        "[Interrompu] L'exécution de la tâche a été annulée ou interrompue."
                    )
                except Exception as log_err:
                    logger.error(f"[Cron] Impossible d'écrire le log pour {job_id}: {log_err}")
            try:
                async with _jobs_write_lock:
                    def _mark_interrupted(data: dict[str, Any]) -> None:
                        for j in data.get("jobs", []):
                            if j.get("id") == job_id:
                                j["last_status"] = "interrupted"
                                j["last_run_at"] = now_iso()
                                j["last_duration_seconds"] = duration
                                if log_file:
                                    j["last_log"] = str(log_file)
                                _recompute_job_next_run(j)
                                break
                    update_jobs(_mark_interrupted)
            except Exception as save_err:
                logger.error(f"[Cron] Impossible de marquer le job {job_id} comme interrompu: {save_err}")

        try:
            finalize_fut = asyncio.ensure_future(_finalize_interrupted())
            await asyncio.shield(finalize_fut)
        except (asyncio.CancelledError, Exception):
            pass
        raise
    except Exception as e:
        logger.error(f"[Cron] Erreur pendant l'exécution du job {job_id}: {e}", exc_info=True)
        duration = round(time.time() - started, 1)
        start_dt = datetime.fromtimestamp(started, tz=UTC)
        log_file = None
        if job_id:
            log_file = await asyncio.to_thread(
                _write_job_log_entry,
                job_id,
                name,
                start_dt,
                duration,
                "failed",
                f"[Erreur] Exception pendant l'exécution : {e}"
            )
        try:
            async with _jobs_write_lock:
                def _mark_failed(data: dict[str, Any]) -> None:
                    for j in data.get("jobs", []):
                        if j.get("id") == job_id:
                            j["last_status"] = "failed"
                            j["last_run_at"] = now_iso()
                            j["last_duration_seconds"] = duration
                            j["consecutive_failures"] = int(j.get("consecutive_failures") or 0) + 1
                            if log_file:
                                j["last_log"] = str(log_file)
                            _recompute_job_next_run(j)
                            break
                update_jobs(_mark_failed)
        except Exception as save_err:
            logger.error(f"[Cron] Impossible de mettre à jour le statut d'échec pour {job_id}: {save_err}")
    finally:
        if job_id:
            _running_jobs.discard(job_id)
            _running_job_tasks.pop(job_id, None)
            _running_job_procs.pop(job_id, None)


async def tick_once() -> int:
    """
    Vérifie les jobs dus et lance leur exécution en arrière-plan.
    Retourne le nombre de jobs lancés.
    """
    ensure_dirs()
    to_launch: list[dict[str, Any]] = []

    def _collect_due(data: dict[str, Any]) -> list[dict[str, Any]]:
        now = datetime.now(UTC)
        due_jobs: list[dict[str, Any]] = []

        for job in data.get("jobs", []):
            job_id = job.get("id")
            if not job_id:
                continue
            if not job.get("enabled", True):
                continue
            if job.get("state", "scheduled") != "scheduled":
                continue
            nxt = job.get("next_run_at")
            if not nxt:
                continue
            if job_id in _running_jobs:
                continue
            try:
                due = datetime.fromisoformat(str(nxt))
                if due.tzinfo is None:
                    due = due.replace(tzinfo=UTC)
            except (ValueError, TypeError) as parse_err:
                logger.warning(
                    f"[Cron] Date next_run_at invalide pour le job {job_id} ('{nxt}': {parse_err}). Recalcul automatique."
                )
                computed_next = compute_next_run(job.get("schedule") or job.get("schedule_display"))
                if not computed_next:
                    job["next_run_at"] = None
                    job["state"] = "completed"
                    logger.info(f"[Cron] Job {job_id} sans planification récurrente valide marqué 'completed'.")
                else:
                    job["next_run_at"] = computed_next
                continue
            if due <= now:
                job["last_status"] = "running"
                job["last_started_at"] = now_iso()
                computed_next = compute_next_run(job.get("schedule") or job.get("schedule_display"))
                if not computed_next:
                    job["next_run_at"] = None
                    job["state"] = "completed"
                else:
                    job["next_run_at"] = computed_next
                due_jobs.append(dict(job))
        return due_jobs

    async with _jobs_write_lock:
        to_launch = update_jobs(_collect_due)
        for job in to_launch:
            job_id = job.get("id")
            if job_id:
                _running_jobs.add(job_id)

    for job in to_launch:
        job_id = job.get("id")
        try:
            task = asyncio.create_task(_guarded_execute(job))
            if job_id:
                _running_job_tasks[job_id] = task
            _background_tasks.add(task)
            task.add_done_callback(_background_tasks.discard)
        except Exception as launch_err:
            if job_id:
                _running_jobs.discard(job_id)
            logger.error(f"[Cron] Échec du lancement de la tâche {job_id}: {launch_err}")

    return len(to_launch)


async def cron_ticker_loop() -> None:
    """Boucle principale du ticker (démarrée avec le serveur)."""
    ensure_dirs()
    # Nettoyage préventif des tâches restées en 'running' lors d'un crash ou redémarrage antérieur
    try:
        async with _jobs_write_lock:
            def _clean_orphans(init_data: dict[str, Any]) -> bool:
                cleaned = False
                for j in init_data.get("jobs", []):
                    if j.get("last_status") == "running":
                        j["last_status"] = "interrupted"
                        if j.get("state") in ("scheduled", "active"):
                            nxt = j.get("next_run_at")
                            recalc = False
                            if not nxt:
                                recalc = True
                            else:
                                try:
                                    nxt_dt = datetime.fromisoformat(str(nxt))
                                    if nxt_dt.tzinfo is None:
                                        nxt_dt = nxt_dt.replace(tzinfo=UTC)
                                    if nxt_dt <= datetime.now(UTC):
                                        recalc = True
                                except Exception:
                                    recalc = True
                            if j.get("continuous_mode"):
                                _recompute_job_next_run(j)
                            elif recalc:
                                computed = compute_next_run(j.get("schedule") or j.get("schedule_display"))
                                if computed:
                                    j["next_run_at"] = computed
                                else:
                                    j["state"] = "completed"
                        cleaned = True
                return cleaned
            if update_jobs(_clean_orphans):
                logger.info("[Cron] Nettoyage des jobs orphelins restés en 'running' effectué.")
    except Exception as e:
        logger.warning(f"[Cron] Erreur lors du nettoyage initial des jobs: {e}")

    logger.info(f"Cron ticker Antigravity WebUI démarré (tick={TICK_SECONDS}s, dossier={CRON_DIR}).")
    try:
        while True:
            try:
                write_heartbeat()
                await tick_once()
                try:
                    from app.services.storage import (
                        prune_autonomous_cycle_conversations,
                    )
                    prune_autonomous_cycle_conversations(max_keep=5)
                except Exception:
                    pass
            except Exception as e:
                logger.error(f"Cron ticker: erreur de tick: {e}", exc_info=True)
            await asyncio.sleep(TICK_SECONDS)
    except asyncio.CancelledError:
        logger.info("[Cron] Arrêt du ticker planifié, annulation des jobs d'arrière-plan...")
        if _background_tasks:
            for t in list(_background_tasks):
                t.cancel()
            await asyncio.gather(*list(_background_tasks), return_exceptions=True)
        for jid, proc in list(_running_job_procs.items()):
            try:
                if proc.returncode is None:
                    terminate_process_group_sync(proc, force=True)
            except OSError as term_err:
                logger.debug(f"[Cron] Erreur lors de la terminaison du process {jid}: {term_err}")
        _running_job_procs.clear()
        raise
