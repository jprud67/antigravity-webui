#!/usr/bin/env python3
"""
Script de rotation des conversations autonomes (Cycle #*).
Conserve au maximum les 5 conversations de cycles les plus récentes
et purge les plus anciennes dans SQLite et le système de fichiers.
"""
import os
import shutil
import sqlite3

DB_PATH = "/root/.gemini/antigravity-cli/conversation_summaries.db"
CONV_DIR = "/root/.gemini/antigravity-cli/conversations"
BRAIN_DIR = "/root/.gemini/antigravity-cli/brain"
MAX_CYCLE_CONVERSATIONS = 5

def rotate_conversations():
    if not os.path.exists(DB_PATH):
        print(f"Base SQLite introuvable: {DB_PATH}")
        return

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    try:
        cursor.execute(
            """
            SELECT conversation_id, title, last_modified_time
            FROM conversation_summaries
            WHERE title LIKE 'Cycle #%'
            ORDER BY last_modified_time DESC
            """
        )
        rows = cursor.fetchall()
        print(f"Total conversations 'Cycle #*' trouvées: {len(rows)}")

        if len(rows) > MAX_CYCLE_CONVERSATIONS:
            to_purge = rows[MAX_CYCLE_CONVERSATIONS:]
            print(f"Purge de {len(to_purge)} conversations excédentaires (limite={MAX_CYCLE_CONVERSATIONS})...")

            for cid, title, mtime in to_purge:
                print(f"Purge: {cid} ({title}) - {mtime}")
                # Enregistrement dans deleted_conversations si la table existe
                cursor.execute(
                    "INSERT OR IGNORE INTO deleted_conversations (conversation_id) VALUES (?)",
                    (cid,)
                )
                cursor.execute(
                    "DELETE FROM conversation_summaries WHERE conversation_id = ?",
                    (cid,)
                )
                # Supprimer les fichiers json et logs/brain
                json_path = os.path.join(CONV_DIR, f"{cid}.json")
                if os.path.exists(json_path):
                    try:
                        os.remove(json_path)
                    except OSError:
                        pass

                brain_path = os.path.join(BRAIN_DIR, cid)
                if os.path.exists(brain_path):
                    try:
                        shutil.rmtree(brain_path, ignore_errors=True)
                    except OSError:
                        pass

            conn.commit()
            print("Purge terminée avec succès.")
        else:
            print("Aucune purge requise (<= 5 conversations).")
    finally:
        conn.close()

if __name__ == "__main__":
    rotate_conversations()
