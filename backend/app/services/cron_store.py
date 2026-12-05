"""
Stockage des tâches planifiées (crons) — 100 % propre à Antigravity WebUI.

Aucune dépendance à Hermes : les jobs vivent dans le dossier de données de
l'application (ANTIGRAVITY_DATA_DIR, par défaut ~/.gemini/antigravity-cli/cron).

Fichiers gérés :
- jobs.json          : définition des jobs (créés via l'UI ou l'API)
- ticker_heartbeat   : battement du ticker interne (lu par l'UI pour le statut)
- output/            : journaux d'exécution de chaque run
"""
import copy
import json
import logging
import os
import re
import threading
import time
import uuid
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any, TypeVar

from croniter import croniter

T = TypeVar("T")

from app.config import GEMINI_DIR
from app.platform_utils import restrict_file_permissions

logger = logging.getLogger("antigravity.cron_store")

CRON_DIR = Path(os.environ.get("ANTIGRAVITY_CRON_DIR", str(GEMINI_DIR / "cron")))
JOBS_FILE = CRON_DIR / "jobs.json"
HEARTBEAT_FILE = CRON_DIR / "ticker_heartbeat"
OUTPUT_DIR = CRON_DIR / "output"

_jobs_lock = threading.RLock()


def ensure_dirs() -> None:
    CRON_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)


def now_iso() -> str:
    return datetime.now(UTC).isoformat()


def write_heartbeat() -> None:
    """Marque le ticker comme actif (lu par l'API /api/crons)."""
    ensure_dirs()
    HEARTBEAT_FILE.write_text(str(time.time()), encoding="utf-8")


def load_jobs() -> dict[str, Any]:
    """Charge jobs.json (crée une structure vide si absent ou illisible)."""
    with _jobs_lock:
        ensure_dirs()
        if not JOBS_FILE.exists():
            return {"jobs": [], "updated_at": now_iso()}
        try:
            with open(JOBS_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
        except Exception as e:
            logger.error(f"Lecture de jobs.json impossible: {e}")
            return {"jobs": [], "updated_at": now_iso()}

        if isinstance(data, dict):
            data.setdefault("jobs", [])
            return copy.deepcopy(data)
        if isinstance(data, list):
            return {"jobs": copy.deepcopy(data), "updated_at": now_iso()}
        return {"jobs": [], "updated_at": now_iso()}


def save_jobs(data: dict[str, Any]) -> None:
    """Écrit jobs.json de façon atomique."""
    with _jobs_lock:
        ensure_dirs()
        payload = copy.deepcopy(data)
        payload["updated_at"] = now_iso()
        temp_path = JOBS_FILE.parent / f"{JOBS_FILE.name}.tmp.{uuid.uuid4().hex[:8]}"
        try:
            with open(temp_path, "w", encoding="utf-8") as f:
                json.dump(payload, f, indent=2, ensure_ascii=False)
            restrict_file_permissions(temp_path)
            temp_path.replace(JOBS_FILE)
            restrict_file_permissions(JOBS_FILE)
        except Exception:
            if temp_path.exists():
                try:
                    temp_path.unlink()
                except Exception as e:
                    logger.debug(f"Ignored error: {e}")
            raise

def update_jobs(modifier: Callable[[dict[str, Any]], T]) -> T:
    """Effectue une opération atomique de lecture, modification et écriture."""
    with _jobs_lock:
        ensure_dirs()
        data: dict[str, Any] = {"jobs": [], "updated_at": now_iso()}
        if JOBS_FILE.exists():
            try:
                with open(JOBS_FILE, "r", encoding="utf-8") as f:
                    file_data = json.load(f)
                    if isinstance(file_data, dict):
                        file_data.setdefault("jobs", [])
                        data = file_data
                    elif isinstance(file_data, list):
                        data = {"jobs": file_data, "updated_at": now_iso()}
            except Exception as e:
                logger.error(f"Lecture de jobs.json impossible: {e}")

        snapshot = copy.deepcopy(data)
        result = modifier(data)

        # Si les données n'ont subi aucune modification, éviter une réécriture inutile du disque
        if data == snapshot:
            return copy.deepcopy(result) if isinstance(result, (dict, list)) else result
        
        data["updated_at"] = now_iso()
        temp_path = JOBS_FILE.parent / f"{JOBS_FILE.name}.tmp.{uuid.uuid4().hex[:8]}"
        try:
            with open(temp_path, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2, ensure_ascii=False)
            restrict_file_permissions(temp_path)
            temp_path.replace(JOBS_FILE)
            restrict_file_permissions(JOBS_FILE)
        except Exception:
            if temp_path.exists():
                try:
                    temp_path.unlink()
                except Exception as e:
                    logger.debug(f"Ignored error: {e}")
            raise
        return copy.deepcopy(result) if isinstance(result, (dict, list)) else result


_SCHEDULE_INTERVAL_RE = re.compile(
    r"^(?:every|toutes\s+les|tous\s+les|chaque)\s+(\d+)\s*(s|sec|seconds?|secondes?|m|min|mins|minutes?|h|hr|hrs|hours?|heures?|d|day|days?|jours?|w|week|weeks?|semaines?|sem|mo|month|months?|mois)?$",
    re.IGNORECASE
)
_DAILY_AT_RE = re.compile(
    r"^(?:every\s+day|daily|chaque\s+jour|tous\s+les\s+jours)\s+(?:at|à)\s+(\d{1,2})(?:[:hH](\d{1,2})|[hH])?\s*(am|pm)?$",
    re.IGNORECASE
)
_HOURLY_AT_RE = re.compile(
    r"^(?:every\s+hour|hourly|chaque\s+heure|toutes\s+les\s+heures)\s+(?:at|à)\s+[:hH]?(\d{1,2})$",
    re.IGNORECASE
)

_CRON_ALIASES: dict[str, str] = {
    "@yearly": "0 0 1 1 *",
    "@annually": "0 0 1 1 *",
    "@monthly": "0 0 1 * *",
    "@weekly": "0 0 * * 0",
    "@daily": "0 0 * * *",
    "@midnight": "0 0 * * *",
    "@hourly": "0 * * * *",
}


def _normalize_unit(u: str) -> str | None:
    u = u.lower().strip()
    if u in ("s", "sec", "second", "seconds", "seconde", "secondes"):
        return "seconds"
    if u in ("m", "min", "mins", "minute", "minutes"):
        return "minutes"
    if u in ("h", "hr", "hrs", "hour", "hours", "heure", "heures"):
        return "hours"
    if u in ("d", "day", "days", "jour", "jours", "j"):
        return "days"
    if u in ("w", "week", "weeks", "semaine", "semaines", "sem"):
        return "weeks"
    if u in ("mo", "month", "months", "mois"):
        return "months"
    return None


def compute_next_run(schedule: str | dict[str, Any] | None) -> str | None:
    """Calcule la prochaine date d'exécution depuis une expression cron ou un intervalle."""
    if not schedule:
        return None
    now = datetime.now(UTC).replace(microsecond=0)
    expr = ""
    if isinstance(schedule, str):
        expr = schedule.strip()
    elif isinstance(schedule, dict):
        if schedule.get("kind") == "interval":
            total_delta = timedelta()
            has_units = False
            unit_delta_map = {
                "months": lambda v: timedelta(days=30 * max(0, int(v))),
                "weeks": lambda v: timedelta(weeks=max(0, int(v))),
                "days": lambda v: timedelta(days=max(0, int(v))),
                "hours": lambda v: timedelta(hours=max(0, int(v))),
                "minutes": lambda v: timedelta(minutes=max(0, int(v))),
                "seconds": lambda v: timedelta(seconds=max(0, int(v))),
            }
            for unit_key, delta_fn in unit_delta_map.items():
                if unit_key in schedule and schedule[unit_key] is not None:
                    try:
                        unit_delta = delta_fn(schedule[unit_key])
                        if unit_delta.total_seconds() > 0:
                            total_delta += unit_delta
                            has_units = True
                    except (ValueError, TypeError):
                        logger.debug("Ignored error")

            if not has_units:
                val_raw = schedule.get("every") if schedule.get("every") is not None else (
                    schedule.get("value") if schedule.get("value") is not None else schedule.get("interval")
                )
                unit_raw = schedule.get("unit") or schedule.get("units")
                if val_raw is not None and unit_raw:
                    try:
                        val = int(val_raw)
                        norm_u = _normalize_unit(str(unit_raw))
                        if norm_u and norm_u in unit_delta_map:
                            unit_delta = unit_delta_map[norm_u](val)
                            if unit_delta.total_seconds() > 0:
                                total_delta += unit_delta
                                has_units = True
                    except (ValueError, TypeError):
                        logger.debug("Ignored error")

            if has_units:
                if total_delta.total_seconds() < 10:
                    total_delta = timedelta(seconds=10)
                return (now + total_delta).isoformat()
            expr = schedule.get("expr") or schedule.get("display") or schedule.get("schedule_display") or ""

        elif schedule.get("kind") == "cron":
            expr = schedule.get("expr") or schedule.get("display") or schedule.get("schedule_display") or ""
        else:
            expr = schedule.get("expr") or schedule.get("display") or schedule.get("schedule_display") or ""

    if not expr:
        return None
    expr = expr.strip().strip("'\"")
    if not expr:
        return None

    # Syntaxes rapides : "every 10m", "hourly", "daily", "monthly", "chaque mois"...
    lower = expr.lower().strip()
    if lower in ("every minute", "chaque minute", "toutes les minutes"):
        return (now + timedelta(minutes=1)).isoformat()
    if lower in ("every hour", "hourly", "chaque heure", "toutes les heures"):
        return (now + timedelta(hours=1)).isoformat()
    if lower in ("every day", "daily", "chaque jour", "tous les jours"):
        return (now + timedelta(days=1)).isoformat()
    if lower in ("every week", "weekly", "chaque semaine", "toutes les semaines"):
        return (now + timedelta(weeks=1)).isoformat()
    if lower in ("every month", "monthly", "chaque mois", "tous les mois"):
        return (now + timedelta(days=30)).isoformat()

    hourly_at_match = _HOURLY_AT_RE.match(lower)
    if hourly_at_match:
        try:
            m = int(hourly_at_match.group(1))
            if 0 <= m < 60:
                target = now.replace(minute=m, second=0)
                if target <= now:
                    target += timedelta(hours=1)
                return target.isoformat()
        except Exception as e:
            logger.debug(f"Ignored error: {e}")

    daily_at_match = _DAILY_AT_RE.match(lower)
    if daily_at_match:
        try:
            h = int(daily_at_match.group(1))
            m_str = daily_at_match.group(2)
            m = int(m_str) if m_str is not None else 0
            ampm = (daily_at_match.group(3) or "").lower()
            if ampm == "pm" and h < 12:
                h += 12
            elif ampm == "am" and h == 12:
                h = 0
            if 0 <= h < 24 and 0 <= m < 60:
                target = now.replace(hour=h, minute=m, second=0)
                if target <= now:
                    target += timedelta(days=1)
                return target.isoformat()
        except Exception as e:
            logger.debug(f"Ignored error: {e}")

    match = _SCHEDULE_INTERVAL_RE.match(lower)
    if match:
        try:
            val = max(1, int(match.group(1)))  # minimum 1 pour éviter une boucle d'exécution infinie
            norm_u = _normalize_unit(match.group(2) or "m") or "minutes"
            if norm_u == "months":
                return (now + timedelta(days=30 * val)).isoformat()
            elif norm_u == "weeks":
                return (now + timedelta(weeks=val)).isoformat()
            elif norm_u == "hours":
                return (now + timedelta(hours=val)).isoformat()
            elif norm_u == "days":
                return (now + timedelta(days=val)).isoformat()
            elif norm_u == "seconds":
                return (now + timedelta(seconds=max(10, val))).isoformat()
            else:
                return (now + timedelta(minutes=val)).isoformat()
        except Exception as e:
            logger.debug(f"Ignored error: {e}")

    # Aliases cron standard (@daily, @hourly...)
    cron_target = _CRON_ALIASES.get(lower, expr)

    try:
        if croniter.is_valid(cron_target):
            iter_cron = croniter(cron_target, now)
            next_dt = iter_cron.get_next(datetime)
            if next_dt.tzinfo is None:
                next_dt = next_dt.replace(tzinfo=UTC)
            return next_dt.replace(microsecond=0).isoformat()
    except Exception as e:
        logger.warning(f"Expression cron invalide '{expr}': {e}")
    return None


def derive_short_cron_label(name: str, workspace: str | None = None, job_id: str | None = None) -> str:
    """Dérive un libellé court et lisible (ex: 'CougaMatch', 'Mailora') pour identifier un cron dans les titres."""
    raw_name = str(name or "").strip()
    clean_name = re.sub(r"\s*\([^)]*\)", "", raw_name)
    clean_name = re.sub(r"[\[\]\|]", " ", clean_name).strip()

    ws_name = ""
    if workspace and isinstance(workspace, str):
        ws_clean = re.sub(r'[\[\]"\'\\]', "", workspace).strip()
        if ws_clean:
            ws_name = Path(ws_clean).name.strip()

    if ws_name:
        ws_key = re.sub(r"[^a-z0-9]", "", ws_name.lower())
        if ws_key:
            if "—" in clean_name:
                right = clean_name.split("—", 1)[1].strip()
                right_key = re.sub(r"[^a-z0-9]", "", right.lower())
                if right and ws_key in right_key and len(right) <= 24:
                    return right
            for tok in re.split(r"\s+", clean_name):
                tok_clean = tok.strip(" ,;:—-")
                if re.sub(r"[^a-z0-9]", "", tok_clean.lower()) == ws_key:
                    return tok_clean
            return ws_name[:24]

    if "—" in clean_name:
        candidate = clean_name.split("—", 1)[1].strip()
    else:
        candidate = re.sub(
            r"^(?:D[ée]veloppement|Audit|D[ée]ploiement|Continu|Continues?|Orchestration|Admin|&|,|\s|-)+",
            "",
            clean_name,
            flags=re.IGNORECASE,
        ).strip()

    if not candidate:
        candidate = clean_name or str(job_id or "Cron").strip()

    if len(candidate) > 22:
        candidate = candidate[:22].rstrip(" ,;:-")
    return candidate or "Cron"
