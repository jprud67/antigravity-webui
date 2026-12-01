import asyncio
import inspect
import json
import logging
import re
import time
from collections.abc import AsyncGenerator
from pathlib import Path
from typing import Any

from app.config import AGY_BIN, DEFAULT_WORKSPACE
from app.platform_utils import spawn_group_kwargs, terminate_process_group_async
from app.services.quota_watch import watch_agy_log_for_quota

logger = logging.getLogger("antigravity.driver")

# Seuil de bascule du prompt vers stdin. MAX_ARG_STRLEN vaut 128 Kio sur Linux :
# on garde une marge confortable sous la limite pour les prompts passés en
# argument (mode --json-schema uniquement).
STDIN_PROMPT_THRESHOLD = 100_000

DEFAULT_MODEL_FAMILIES: list[dict[str, Any]] = [
    {
        "id": "gemini-4-hydrogen",
        "name": "Gemini 4 Hydrogen",
        "default_effort": "low",
        "supported_efforts": ["xhigh", "high", "medium", "low"],
        "variants": {
            "xhigh": "gemini-4-hydrogen-xhigh",
            "high": "gemini-4-hydrogen-high",
            "medium": "gemini-4-hydrogen-medium",
            "low": "gemini-4-hydrogen-low",
        },
    },
    {
        "id": "gemini-3.8-flash",
        "name": "Gemini 3.8 Flash",
        "default_effort": "low",
        "supported_efforts": ["high", "medium", "low"],
        "variants": {
            "high": "gemini-3.8-flash-high",
            "medium": "gemini-3.8-flash-medium",
            "low": "gemini-3.8-flash-low",
        },
    },
    {
        "id": "gemini-3.7-flash",
        "name": "Gemini 3.7 Flash",
        "default_effort": "low",
        "supported_efforts": ["high", "medium", "low"],
        "variants": {
            "high": "gemini-3.7-flash-high",
            "medium": "gemini-3.7-flash-medium",
            "low": "gemini-3.7-flash-low",
        },
    },
    {
        "id": "gemini-3.6-flash",
        "name": "Gemini 3.6 Flash",
        "default_effort": "low",
        "supported_efforts": ["high", "medium", "low"],
        "variants": {
            "high": "gemini-3.6-flash-high",
            "medium": "gemini-3.6-flash-medium",
            "low": "gemini-3.6-flash-low",
        },
    },
    {
        "id": "gemini-3.1-pro",
        "name": "Gemini 3.1 Pro",
        "default_effort": "low",
        "supported_efforts": ["high", "low"],
        "variants": {
            "high": "gemini-3.1-pro-high",
            "low": "gemini-3.1-pro-low",
        },
    },
    {
        "id": "claude-sonnet-4-6",
        "name": "Claude Sonnet 4.6",
        "default_effort": None,
        "supported_efforts": [],
        "variants": {"default": "claude-sonnet-4-6"},
    },
    {
        "id": "claude-opus-4-6-thinking",
        "name": "Claude Opus 4.6 (Thinking)",
        "default_effort": None,
        "supported_efforts": [],
        "variants": {"default": "claude-opus-4-6-thinking"},
    },
    {
        "id": "gpt-oss-120b",
        "name": "GPT-OSS 120B",
        "default_effort": "medium",
        "supported_efforts": ["medium"],
        "variants": {"medium": "gpt-oss-120b-medium"},
    },
]

EFFORT_ORDER = ("xhigh", "max", "high", "medium", "low")
_EFFORT_SUFFIXES = ("-xhigh", "-max", "-high", "-medium", "-low")
_EFFORT_LABELS = (" (XHigh)", " (Max)", " (High)", " (Medium)", " (Low)", " (Thinking)")


def _slugify_model_name(value: str) -> str:
    cleaned = re.sub(r"[()]+", " ", value.strip().lower())
    cleaned = re.sub(r"[\s_]+", "-", cleaned)
    return re.sub(r"-{2,}", "-", cleaned).strip("-")


def _strip_effort_suffix(norm: str) -> tuple[str, str | None]:
    for sfx in _EFFORT_SUFFIXES:
        if norm.endswith(sfx):
            return norm[: -len(sfx)], sfx[1:]
    return norm, None


def _pick_closest_variant(family: dict[str, Any], desired_effort: str | None) -> str | None:
    variants = family.get("variants") or {}
    if not variants:
        return family.get("id")
    if "default" in variants and len(variants) == 1:
        return variants["default"]

    eff = desired_effort.lower().strip() if desired_effort else None
    if eff and eff in variants:
        return variants[eff]

    fallback_prefs: dict[str, tuple[str, ...]] = {
        "max": ("max", "xhigh", "high", "medium", "low", "default"),
        "xhigh": ("xhigh", "max", "high", "medium", "low", "default"),
        "high": ("high", "xhigh", "max", "medium", "low", "default"),
        "medium": ("medium", "high", "low", "xhigh", "max", "default"),
        "low": ("low", "medium", "high", "xhigh", "max", "default"),
    }
    if eff and eff in fallback_prefs:
        for cand in fallback_prefs[eff]:
            if cand in variants:
                return variants[cand]

    default_eff = family.get("default_effort")
    if default_eff and default_eff in variants:
        return variants[default_eff]
    for cand in ("low", "medium", "high", "xhigh", "max", "default"):
        if cand in variants:
            return variants[cand]
    return next(iter(variants.values()), family.get("id"))


def parse_model_metadata(m_id: str, m_name: str) -> dict[str, Any]:
    effort = None
    family_id = m_id
    lower_id = m_id.lower()
    for sfx in _EFFORT_SUFFIXES:
        if lower_id.endswith(sfx):
            effort = sfx[1:]
            family_id = m_id[: -len(sfx)]
            break

    family_name = m_name
    for sfx_label in _EFFORT_LABELS:
        if family_name.lower().endswith(sfx_label.lower()):
            family_name = family_name[: -len(sfx_label)]
            break

    if "claude" in lower_id:
        supported_efforts: list[str] = []
    elif "gemini-3.1-pro" in lower_id:
        supported_efforts = ["high", "low"]
    elif "gpt-oss" in lower_id:
        supported_efforts = ["medium"]
    elif "gemini-4-hydrogen" in lower_id or effort in ("xhigh", "max"):
        supported_efforts = ["xhigh", "high", "medium", "low"]
    else:
        supported_efforts = ["high", "medium", "low"]

    return {
        "id": m_id,
        "name": m_name,
        "family_id": family_id,
        "family_name": family_name,
        "effort": effort,
        "supported_efforts": supported_efforts,
    }

async def get_available_models() -> list[dict[str, Any]]:
    cmd = [AGY_BIN, "models"]
    proc = await asyncio.create_subprocess_exec(
        *cmd,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
        **spawn_group_kwargs()
    )
    try:
        stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=20.0)
    except TimeoutError:
        await terminate_process_group_async(proc, grace=1.0)
        logger.error("Timeout fetching models via agy CLI")
        raise TimeoutError("agy models timed out after 20s")
    if proc.returncode != 0:
        logger.error(f"Error fetching models: {stderr.decode(errors='replace')}")
        raise RuntimeError(f"agy models failed: {stderr.decode(errors='replace')}")

    lines = stdout.decode(errors="replace").replace("\r\n", "\n").replace("\r", "\n").splitlines()
    models = []
    for line in lines:
        cleaned = line.strip()
        if not cleaned or "Fetching available models" in cleaned:
            continue
        parts = cleaned.split(None, 1)
        if len(parts) >= 2:
            m_id = parts[0].strip()
            m_name = parts[1].strip()
            models.append(parse_model_metadata(m_id, m_name))
        elif len(parts) == 1:
            m_id = parts[0].strip()
            models.append(parse_model_metadata(m_id, m_id))
    return models

_models_cache: dict[str, Any] = {"data": None, "timestamp": 0.0}
_models_family_lock = asyncio.Lock()


async def get_model_families() -> list[dict[str, Any]]:
    """
    Returns unique base model families deduplicated with supported efforts and concrete variant IDs.
    Cached for 5 minutes to avoid spawning the `agy models` CLI on every settings/model fetch.
    Uses asyncio.Lock to prevent concurrent stampedes spawning parallel CLI subprocesses.
    """
    global _models_cache
    now = time.time()
    if _models_cache["data"] is not None and (now - _models_cache["timestamp"]) < 300:
        return _models_cache["data"]

    async with _models_family_lock:
        now = time.time()
        if _models_cache["data"] is not None and (now - _models_cache["timestamp"]) < 300:
            return _models_cache["data"]

        try:
            models_raw = await get_available_models()
        except Exception as e:
            if _models_cache["data"] is not None:
                logger.warning(f"agy models failed ({e}); returning stale cached model families.")
                return _models_cache["data"]
            logger.warning(f"agy models failed ({e}); returning default known model families.")
            return DEFAULT_MODEL_FAMILIES

        families: dict[str, dict[str, Any]] = {}
        for meta in models_raw:
            fid = meta['family_id']
            if fid not in families:
                families[fid] = {
                    'id': fid,
                    'name': meta['family_name'],
                    'default_effort': None,
                    'supported_efforts': [],
                    'variants': {}
                }
            if meta['effort']:
                families[fid]['variants'][meta['effort']] = meta['id']
            else:
                families[fid]['variants']['default'] = meta['id']

        for fam in families.values():
            raw_efforts = [k for k in fam['variants'] if k != 'default']
            ordered_efforts = [e for e in EFFORT_ORDER if e in raw_efforts]
            extra_efforts = sorted(e for e in raw_efforts if e not in EFFORT_ORDER)
            supported = ordered_efforts + extra_efforts
            fam['supported_efforts'] = supported
            if supported:
                fam['default_effort'] = (
                    'low' if 'low' in supported
                    else ('medium' if 'medium' in supported
                          else ('high' if 'high' in supported else supported[0]))
                )
            else:
                fam['default_effort'] = None

        result = list(families.values())
        if not result:
            if _models_cache["data"] is not None:
                return _models_cache["data"]
            return DEFAULT_MODEL_FAMILIES
        _models_cache = {"data": result, "timestamp": now}
        return result


def resolve_model_and_effort(
    model: str | None,
    effort: str | None,
    families: list[dict[str, Any]] | None = None,
) -> tuple[str | None, str | None]:
    """
    Safely reconciles model and effort parameters for agy CLI.
    Prevents CLI errors like 'invalid model selection' or 'model conflicts with --effort'.
    Ensures model identifiers are normalized to valid CLI model slugs.
    """
    if not model or not model.strip():
        eff_clean = effort.strip() if (effort and effort.strip()) else None
        return None, eff_clean

    raw = model.strip()
    norm = _slugify_model_name(raw)
    base_norm, model_suffix = _strip_effort_suffix(norm)
    eff_clean = effort.strip().lower() if (effort and effort.strip()) else None
    target_eff = eff_clean or model_suffix

    active_families = families if families is not None else _models_cache.get("data")

    def _default_gemini_variant(desired_eff: str | None) -> tuple[str, None]:
        if active_families:
            gemini_fam = next(
                (f for f in active_families if "gemini" in (f.get("id") or "").lower()),
                active_families[0],
            )
            chosen = _pick_closest_variant(
                gemini_fam,
                desired_eff or gemini_fam.get("default_effort") or "high",
            )
            return chosen or gemini_fam["id"], None
        eff = desired_eff if desired_eff in EFFORT_ORDER else "high"
        return f"gemini-4-hydrogen-{eff}", None

    # 1. Exact or family-level match against active/cached CLI model families
    if active_families:
        raw_lower = raw.lower()
        # 1a. Exact variant match
        for fam in active_families:
            variants = fam.get("variants") or {}
            for variant_id in variants.values():
                if not variant_id:
                    continue
                v_lower = variant_id.lower()
                if raw_lower == v_lower or norm == v_lower:
                    if eff_clean and eff_clean != model_suffix:
                        return (_pick_closest_variant(fam, eff_clean) or variant_id), None
                    return variant_id, None

        # 1b. Family ID or display name match (e.g. "Gemini 4 Hydrogen" or "gemini-4-hydrogen")
        for fam in active_families:
            fid_lower = (fam.get("id") or "").lower()
            fname_slug = _slugify_model_name(fam.get("name") or "")
            fname_lower = (fam.get("name") or "").strip().lower()
            if (
                base_norm in (fid_lower, fname_slug)
                or norm in (fid_lower, fname_slug)
                or raw_lower == fname_lower
            ):
                return (_pick_closest_variant(fam, target_eff) or fam["id"]), None

    # 2. Claude models do NOT accept --effort flag and must not have effort suffix
    if "claude" in norm:
        if active_families and not any("claude" in (f.get("id") or "").lower() for f in active_families):
            return _default_gemini_variant(target_eff or "high")
        claude_norm = norm
        for sfx in ["-xhigh", "-max", "-high", "-medium", "-low", "-thinking"]:
            claude_norm = claude_norm.removesuffix(sfx)
        if "opus" in claude_norm:
            return "claude-opus-4-6-thinking", None
        if "sonnet" in claude_norm:
            return "claude-sonnet-4-6", None
        return raw, None

    # 3. GPT-OSS only supports medium
    if "gpt-oss" in norm:
        if active_families and not any("gpt-oss" in (f.get("id") or "").lower() for f in active_families):
            return _default_gemini_variant(target_eff or "high")
        return "gpt-oss-120b-medium", None

    # 4. Generic / OpenAI / External model slugs (Cursor, LiteLLM, Continue, OpenAI SDKs)
    openai_generic_models = {
        "default", "auto",
        "gpt-4", "gpt-4o", "gpt-4o-mini", "gpt-4-turbo", "gpt-3.5-turbo",
        "o1", "o1-mini", "o1-preview", "o3", "o3-mini",
        "chatgpt-4o-latest",
    }
    if (
        norm in openai_generic_models
        or (norm.startswith("gpt-") and "oss" not in norm)
        or norm.startswith(("chatgpt", "text-davinci"))
        or any(prefix in norm for prefix in ["deepseek", "llama", "qwen", "mistral"])
    ):
        return _default_gemini_variant(target_eff or "high")

    # 5. Gemini models (explicit Gemini 4 Hydrogen or legacy/unlisted Gemini versions)
    if "gemini" in norm or "hydrogen" in norm:
        if ("hydrogen" in norm or "gemini-4" in norm) and not active_families:
            eff = target_eff if target_eff in EFFORT_ORDER else "high"
            return f"gemini-4-hydrogen-{eff}", None
        return _default_gemini_variant(target_eff or "high")

    # 6. Custom / unknown models: preserve raw identifier (may be configured in settings)
    if target_eff:
        if model_suffix:
            return f"{base_norm}-{target_eff}", None
        return raw, target_eff
    return raw, None

async def stream_turn(
    prompt: str,
    conversation_id: str | None = None,
    workspace_path: str | None = None,
    model: str | None = None,
    effort: str | None = None,
    auto_approve: bool = True,
    agent_mode: str | None = None,
    proc_callback: Any | None = None,
    json_schema: str | None = None,
    sandbox: bool = False,
    disable_slash_commands: bool = False,
    skip_permissions: bool | None = None,
    print_timeout: str = "30m"
) -> AsyncGenerator[dict[str, Any], None]:
    """
    Executes a turn using `agy --output-format stream-json` and yields parsed NDJSON events.
    Supports cancellation, process group termination, agent_mode, and proc_callback.

    Paramètres additionnels (mode « API simulée » / tool bridge) :
      - json_schema : schéma JSON (chaîne) imposé à la sortie finale via `--json-schema` ;
      - sandbox : active `--sandbox` (restrictions terminal) ;
      - disable_slash_commands : active `--disable-slash-commands` ;
      - skip_permissions : None = suit auto_approve (comportement historique), False = ne jamais
        ajouter `--dangerously-skip-permissions`, True = l'ajouter ;
      - print_timeout : valeur de `--print-timeout` (défaut 30m).
    """
    cwd = workspace_path if workspace_path and Path(workspace_path).is_dir() else DEFAULT_WORKSPACE
    
    resolved_model, resolved_effort = resolve_model_and_effort(model, effort)

    cmd = [AGY_BIN, "--output-format", "stream-json", "--print-timeout", print_timeout]

    use_skip_permissions = auto_approve if skip_permissions is None else skip_permissions
    if use_skip_permissions:
        cmd.append("--dangerously-skip-permissions")

    if agent_mode and agent_mode in ["accept-edits", "plan"]:
        cmd.extend(["--mode", agent_mode])

    if disable_slash_commands:
        cmd.append("--disable-slash-commands")

    if sandbox:
        cmd.append("--sandbox")

    if json_schema:
        cmd.extend(["--json-schema", json_schema])

    if conversation_id:
        cmd.extend(["--conversation", conversation_id])

    if resolved_model:
        cmd.extend(["--model", resolved_model])

    if resolved_effort:
        cmd.extend(["--effort", resolved_effort])

    if workspace_path and Path(workspace_path).is_dir():
        try:
            ws_resolved = Path(workspace_path).resolve()
            cwd_resolved = Path(cwd).resolve()
            if ws_resolved != cwd_resolved:
                cmd.extend(["--add-dir", str(ws_resolved)])
        except Exception as e:
            logger.debug(f"Ignored error resolving workspace path: {e}")

    # Prompt parameter.
    # Sous Linux, MAX_ARG_STRLEN (128 Kio) impose une limite stricte par argument
    # de argv. Au-delà du seuil STDIN_PROMPT_THRESHOLD (100 Kio), le prompt est
    # transmis sur stdin via --input-format stream-json afin d'éviter l'erreur
    # système E2BIG ("Argument list too long").
    # En-deçà, le prompt est passé directement via -p, ce qui préserve stdin
    # ouvert pour les approbations interactives et questions utilisateur.
    prompt_bytes = len(prompt.encode("utf-8", "ignore"))
    schema_bytes = len(json_schema.encode("utf-8", "ignore")) if json_schema else 0
    if prompt_bytes + schema_bytes >= STDIN_PROMPT_THRESHOLD:
        cmd.extend(["--input-format", "stream-json"])
        prompt_via_stdin = True
    else:
        cmd.extend(["-p", prompt])
        prompt_via_stdin = False

    safe_cmd = []
    skip_next = False
    for arg in cmd:
        if skip_next:
            preview = arg[:60].replace("\n", " ") + ("..." if len(arg) > 60 else "")
            safe_cmd.append(f'"{preview}"')
            skip_next = False
        elif arg in ("-p", "--prompt"):
            safe_cmd.append(arg)
            skip_next = True
        else:
            safe_cmd.append(arg)
    logger.info(f"Spawning agy: {' '.join(safe_cmd)} (cwd={cwd})")

    spawned_at = time.time()
    proc: asyncio.subprocess.Process | None = None
    stderr_task: asyncio.Task | None = None
    quota_task: asyncio.Task | None = None
    feed_task: asyncio.Task | None = None

    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            cwd=cwd,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            **spawn_group_kwargs()
        )

        if proc_callback:
            proc_callback(proc)

        if prompt_via_stdin and proc.stdin is not None:
            # Le prompt est écrit sur stdin sous forme NDJSON (stream-json).
            payload = json.dumps({
                "event": "user",
                "message": {
                    "role": "user",
                    "content": [{"type": "text", "text": prompt}],
                },
            }).encode("utf-8")
            stdin_obj: Any = proc.stdin

            async def _feed_stdin() -> None:
                try:
                    res = stdin_obj.write(payload + b"\n")
                    if inspect.isawaitable(res):
                        await res
                    drain = stdin_obj.drain()
                    if inspect.isawaitable(drain):
                        await drain
                    write_eof_fn = getattr(stdin_obj, "write_eof", None)
                    if callable(write_eof_fn):
                        try:
                            res_eof = write_eof_fn()
                            if inspect.isawaitable(res_eof):
                                await res_eof
                        except Exception:
                            close_fn = getattr(stdin_obj, "close", None)
                            if callable(close_fn):
                                res_c = close_fn()
                                if inspect.isawaitable(res_c):
                                    await res_c
                    else:
                        close_fn = getattr(stdin_obj, "close", None)
                        if callable(close_fn):
                            res_c = close_fn()
                            if inspect.isawaitable(res_c):
                                await res_c
                except (BrokenPipeError, ConnectionResetError):
                    logger.warning("agy a fermé stdin avant réception du prompt.")
                except Exception as exc:
                    logger.warning(f"Erreur lors de l'envoi du prompt sur stdin: {exc}")

            feed_task = asyncio.create_task(_feed_stdin())

        quota_detected: dict[str, Any] = {"line": None}

        async def quota_supervisor():
            """
            Détection en direct du quota (journaux agy) → terminaison rapide pour
            permettre la bascule de compte et la relance, au lieu d'attendre les
            retries internes du CLI (qui peuvent durer des dizaines de minutes).
            """
            line = await watch_agy_log_for_quota(
                since_ts=spawned_at,
                should_stop=lambda: proc is None or proc.returncode is not None
            )
            quota_detected["line"] = line
            if line and proc and proc.returncode is None:
                logger.warning(f"Quota dur détecté (logs agy): {line[:150]} — terminaison pour bascule de compte.")
                await terminate_process_group_async(proc, grace=1.5)
            return line

        quota_task = asyncio.create_task(quota_supervisor())

        async def read_stderr():
            err_lines = []
            if not proc or not proc.stderr:
                return ""
            while True:
                line = await proc.stderr.readline()
                if not line:
                    break
                text = line.decode(errors="replace").strip()
                if text:
                    logger.warning(f"[agy stderr] {text}")
                    err_lines.append(text)
            return "\n".join(err_lines)

        stderr_task = asyncio.create_task(read_stderr())

        if proc.stdout is None:
            raise RuntimeError("agy process stdout is unexpectedly None — impossible de lire la sortie.")

        while True:
            line = await proc.stdout.readline()
            if not line:
                break
            raw_str = line.decode(errors="replace").strip()
            if not raw_str:
                continue
            
            try:
                event_data = json.loads(raw_str)
                yield event_data
            except json.JSONDecodeError:
                yield {
                    "event": "raw_output",
                    "text": raw_str
                }

        returncode = await proc.wait()
        try:
            stderr_output = await asyncio.wait_for(stderr_task, timeout=3.0) if stderr_task else ""
        except (TimeoutError, Exception) as err:
            logger.warning(f"stderr_task timed out or errored: {err}")
            stderr_output = ""
        # La ligne de quota est disponible même si la terminaison est encore en cours
        quota_line = quota_detected["line"]
        if quota_line is None and quota_task:
            try:
                quota_line = await asyncio.wait_for(quota_task, timeout=2.0)
            except (TimeoutError, Exception):
                if not quota_task.done():
                    quota_task.cancel()
                quota_line = None

        if returncode != 0:
            logger.error(f"agy process exited with code {returncode}. Stderr: {stderr_output}")
            message = stderr_output or ""
            if quota_line:
                message = f"{message}\n{quota_line}" if message else quota_line
            yield {
                "event": "error",
                "code": returncode,
                "message": message or f"agy failed with exit code {returncode}",
                "is_quota": bool(quota_line),
            }
    except asyncio.CancelledError:
        pid_str = proc.pid if proc else "none"
        logger.info(f"stream_turn cancelled: terminating process group {pid_str}")
        if proc and proc.returncode is None:
            try:
                await terminate_process_group_async(proc, grace=1.0)
            except Exception as e:
                logger.debug(f"Ignored error during cancellation process cleanup: {e}")
        raise
    finally:
        if feed_task and not feed_task.done():
            feed_task.cancel()
            try:
                await feed_task
            except (asyncio.CancelledError, Exception):
                logger.debug("Ignored error")
        if stderr_task and not stderr_task.done():
            stderr_task.cancel()
            try:
                await stderr_task
            except (asyncio.CancelledError, Exception):
                logger.debug("Ignored error")
        if quota_task and not quota_task.done():
            quota_task.cancel()
            try:
                await quota_task
            except (asyncio.CancelledError, Exception):
                logger.debug("Ignored error")

        if proc and proc.stdin:
            try:
                is_closing = getattr(proc.stdin, "is_closing", None)
                closing = is_closing() if callable(is_closing) else False
                if inspect.isawaitable(closing):
                    await closing
                if not closing:
                    close_fn = getattr(proc.stdin, "close", None)
                    if callable(close_fn):
                        close_fn()
            except Exception as e:
                logger.debug(f"Ignored error closing proc.stdin: {e}")

        # Terminaison robuste du groupe de processus si encore actif
        # (couvre GeneratorExit, break et erreurs) — multiplateforme.
        if proc and proc.returncode is None:
            try:
                await asyncio.shield(terminate_process_group_async(proc, grace=0.8))
            except Exception as e:
                logger.debug(f"Ignored error during final process cleanup: {e}")



_quota_cache: dict[str, Any] = {"data": None, "timestamp": 0.0}
_credits_cache: dict[str, Any] = {"data": None, "timestamp": 0.0}
_changelog_cache: dict[str, Any] = {"data": None, "timestamp": 0.0}

_quota_lock = asyncio.Lock()
_credits_lock = asyncio.Lock()
_changelog_lock = asyncio.Lock()


async def _cached_agy_command(
    agy_args: list[str],
    cache: dict[str, Any],
    lock: asyncio.Lock,
    ttl: float,
    fallback: dict[str, Any],
) -> dict[str, Any]:
    """
    Exécute une commande agy --output-format json avec cache mémoire et verrou anti-stampede.
    Mutualisé pour quota, credits, changelog — élimine le code dupliqué.
    """
    now = time.time()
    if cache["data"] is not None and (now - cache["timestamp"]) < ttl:
        return cache["data"]

    async with lock:
        now = time.time()
        if cache["data"] is not None and (now - cache["timestamp"]) < ttl:
            return cache["data"]

        cmd = [AGY_BIN, "--output-format", "json"] + agy_args
        try:
            proc = await asyncio.create_subprocess_exec(
                *cmd,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                **spawn_group_kwargs(),
            )
            try:
                stdout, _stderr = await asyncio.wait_for(proc.communicate(), timeout=8.0)
                if proc.returncode == 0 and stdout:
                    data = _extract_json_payload(stdout.decode(errors="replace"))
                    if isinstance(data, dict):
                        cache["data"] = data
                        cache["timestamp"] = now
                        return data
                    elif isinstance(data, list):
                        dict_payload: dict[str, Any] = {"items": data}
                        cache["data"] = dict_payload
                        cache["timestamp"] = now
                        return dict_payload
            except Exception:
                try:
                    await terminate_process_group_async(proc, grace=0.5)
                except Exception as e:
                    logger.debug(f"Ignored error: {e}")
                raise
        except Exception as e:
            logger.warning(f"Error running agy {' '.join(agy_args)}: {e}")

        return cache["data"] if cache.get("data") is not None else fallback


async def get_usage_quota() -> dict[str, Any]:
    return await _cached_agy_command(
        agy_args=["-p", "/usage"],
        cache=_quota_cache,
        lock=_quota_lock,
        ttl=10.0,
        fallback={"status": "unavailable", "message": "Impossible de charger les quotas Antigravity."},
    )


async def get_credits() -> dict[str, Any]:
    return await _cached_agy_command(
        agy_args=["-p", "/credits"],
        cache=_credits_cache,
        lock=_credits_lock,
        ttl=30.0,
        fallback={"status": "unavailable"},
    )


async def get_changelog() -> dict[str, Any]:
    return await _cached_agy_command(
        agy_args=["-p", "/changelog"],
        cache=_changelog_cache,
        lock=_changelog_lock,
        ttl=300.0,
        fallback={"status": "unavailable"},
    )


def _extract_json_payload(raw: str) -> Any:
    """Extraie et décode un payload JSON même si des bannières ou des avertissements précèdent."""
    trimmed = raw.strip()

    try:
        return json.loads(trimmed)
    except Exception as e:
        logger.debug(f"Ignored error: {e}")

    # Détection des blocs de code Markdown (```json ... ``` ou ``` ... ```)
    code_fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", trimmed, re.IGNORECASE)
    if code_fence_match:
        fence_content = code_fence_match.group(1).strip()
        try:
            return json.loads(fence_content)
        except Exception as e:
            logger.debug(f"Ignored error: {e}")

    preferred_keys = {"groups", "buckets", "remaining_credits", "changelog", "entries", "data", "models", "quota"}

    # Analyse robuste avec raw_decode pour extraire les objets JSON valides sans troncation
    decoder = json.JSONDecoder()
    candidates: list[Any] = []
    pos = 0
    length = len(trimmed)
    while pos < length:
        brace_pos = trimmed.find('{', pos)
        bracket_pos = trimmed.find('[', pos)
        if brace_pos == -1 and bracket_pos == -1:
            break
        if brace_pos != -1 and bracket_pos != -1:
            next_pos = min(brace_pos, bracket_pos)
        elif brace_pos != -1:
            next_pos = brace_pos
        else:
            next_pos = bracket_pos

        try:
            obj, end_idx = decoder.raw_decode(trimmed, next_pos)
            if isinstance(obj, (dict, list)):
                if isinstance(obj, dict) and any(k in obj for k in preferred_keys):
                    return obj
                candidates.append(obj)
            pos = max(next_pos + 1, end_idx)
        except Exception:
            pos = next_pos + 1

    if candidates:
        # Priorité aux dictionnaires avec clés préférées ou au dernier payload pertinent
        for c in reversed(candidates):
            if isinstance(c, dict) and any(k in c for k in preferred_keys):
                return c
        return candidates[-1]

    # Repli : lignes individuelles en sens inverse
    parsed_lines = []
    for line in reversed(trimmed.splitlines()):
        line = line.strip()
        if (line.startswith('{') and line.endswith('}')) or (line.startswith('[') and line.endswith(']')):
            try:
                parsed = json.loads(line)
                if isinstance(parsed, dict) and any(k in parsed for k in preferred_keys):
                    return parsed
                parsed_lines.append(parsed)
            except Exception as e:
                logger.debug(f"Ignored error: {e}")

    if parsed_lines:
        return parsed_lines[0]

    raise json.JSONDecodeError("No valid JSON found", raw, 0)



