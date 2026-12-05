#!/usr/bin/env python3
"""
Script de rotation des conversations autonomes (Cycle #* / [*] Cycle #*).
Conserve au maximum les 5 conversations de cycles les plus récentes PAR CRON
et purge les plus anciennes dans SQLite et le système de fichiers.
"""
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.services.storage import prune_autonomous_cycle_conversations

MAX_CYCLE_CONVERSATIONS = 5


def rotate_conversations():
    deleted = prune_autonomous_cycle_conversations(max_keep=MAX_CYCLE_CONVERSATIONS)
    if deleted > 0:
        print(f"Purge par cron terminée avec succès ({deleted} conversation(s) supprimée(s)).")
    else:
        print(f"Aucune purge requise (<= {MAX_CYCLE_CONVERSATIONS} conversations par cron).")


if __name__ == "__main__":
    rotate_conversations()
