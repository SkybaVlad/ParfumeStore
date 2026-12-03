import os
import sqlite3
from contextlib import closing, contextmanager
from pathlib import Path

from fastapi import Request


def database_path() -> Path:
    default = Path(__file__).resolve().parents[1] / "lab4.sqlite3"
    return Path(os.environ.get("AROMA_LAB_DB", default)).resolve()


@contextmanager
def connect(path: Path):
    with closing(sqlite3.connect(path, check_same_thread=False)) as db, db:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys = ON")
        yield db


def initialize(path: Path) -> None:
    with connect(path) as db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS products (
                id TEXT PRIMARY KEY NOT NULL,
                name TEXT NOT NULL,
                brand TEXT NOT NULL,
                price_minor INTEGER NOT NULL CHECK (price_minor > 0),
                volume INTEGER NOT NULL CHECK (volume > 0),
                description TEXT
            );
            CREATE TABLE IF NOT EXISTS demo_account (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                username TEXT NOT NULL,
                password_hash TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS tokens (
                digest TEXT PRIMARY KEY NOT NULL,
                expires_at INTEGER NOT NULL,
                account_id INTEGER NOT NULL REFERENCES demo_account(id)
            );
        """)


def get_db(request: Request):
    with connect(request.app.state.db_path) as db:
        yield db

