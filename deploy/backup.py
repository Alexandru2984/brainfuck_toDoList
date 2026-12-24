"""Daily database backup: run as `python -m deploy.backup <folder>` from the repository.

A backup counts only after this release has started on a restored copy of it, which
authenticates every encrypted task with the configured keys.
"""

import os
import shutil
import sqlite3
import sys
import tempfile
import time
from contextlib import closing
from pathlib import Path

KEEP_DAYS = 14


def snapshot(source, target):
    """Copy a consistent state through SQLite, even while the service is writing."""
    with (
        closing(sqlite3.connect(Path(source).resolve().as_uri() + "?mode=ro", uri=True)) as live,
        closing(sqlite3.connect(target)) as copy,
    ):
        live.backup(copy)


def verify(backup):
    """Restore into a throwaway folder and start the application there."""
    with tempfile.TemporaryDirectory() as folder:
        restored = Path(folder) / "todos.db"
        shutil.copyfile(backup, restored)
        with closing(sqlite3.connect(restored)) as conn:
            if conn.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
                raise RuntimeError("integrity check failed")
            count = conn.execute("SELECT count(*) FROM todos").fetchone()[0]
        # Importing the module starts an application, so point it at the copy first.
        os.environ["BRAINFUCK_DB_FILE"] = str(restored)
        from app import create_app

        response = create_app({"DB_FILE": str(restored)}).test_client().get("/healthz")
        if response.status_code != 200:
            raise RuntimeError("the restored application is not healthy")
    return count


def main(folder):
    os.umask(0o077)
    source, folder = os.environ["BRAINFUCK_DB_FILE"], Path(folder)
    partial = folder / "todos.partial"
    partial.unlink(missing_ok=True)
    try:
        snapshot(source, partial)
        count = verify(partial)
        target = folder / time.strftime("todos-%Y%m%dT%H%M%SZ.db", time.gmtime())
        partial.replace(target)
    finally:
        partial.unlink(missing_ok=True)
    # Reached only after a good backup, so failures never use up the old ones.
    for old in folder.glob("todos-*.db"):
        if old.stat().st_mtime < time.time() - KEEP_DAYS * 86400:
            old.unlink()
    print(f"backup={target.name} tasks={count} restore=ok")


if __name__ == "__main__":
    main(sys.argv[1])
