"""Local SQLite storage for demo accounts and saved predictions."""
import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator, List, Optional

from .config import load_settings

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS predictions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('manual', 'batch')),
    label TEXT NOT NULL,
    summary_json TEXT NOT NULL,
    detail_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS predictions_user ON predictions(user_id, created_at DESC);
"""


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _db_path() -> Path:
    path = load_settings().database_path
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


@contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(_db_path())
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db() -> None:
    with connect() as conn:
        conn.executescript(SCHEMA)


def save_prediction(user_id: int, kind: str, label: str, summary: dict, detail: dict) -> int:
    with connect() as conn:
        cur = conn.execute(
            "INSERT INTO predictions (user_id, created_at, kind, label, summary_json, detail_json) VALUES (?, ?, ?, ?, ?, ?)",
            (user_id, now_iso(), kind, label, json.dumps(summary), json.dumps(detail)),
        )
        return int(cur.lastrowid)


def list_predictions(user_id: int, limit: int = 100) -> List[dict]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT id, created_at, kind, label, summary_json FROM predictions WHERE user_id = ? ORDER BY id DESC LIMIT ?",
            (user_id, limit),
        ).fetchall()
    return [{"id": r["id"], "created_at": r["created_at"], "kind": r["kind"], "label": r["label"],
             "summary": json.loads(r["summary_json"])} for r in rows]


def get_prediction(user_id: int, prediction_id: int) -> Optional[dict]:
    with connect() as conn:
        r = conn.execute(
            "SELECT id, created_at, kind, label, summary_json, detail_json FROM predictions WHERE user_id = ? AND id = ?",
            (user_id, prediction_id),
        ).fetchone()
    if r is None:
        return None
    return {"id": r["id"], "created_at": r["created_at"], "kind": r["kind"], "label": r["label"],
            "summary": json.loads(r["summary_json"]), "detail": json.loads(r["detail_json"])}


def delete_prediction(user_id: int, prediction_id: int) -> bool:
    with connect() as conn:
        cur = conn.execute("DELETE FROM predictions WHERE user_id = ? AND id = ?", (user_id, prediction_id))
        return cur.rowcount > 0
