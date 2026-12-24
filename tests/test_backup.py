import os
import sqlite3
import subprocess
import sys
import tempfile
import time
from contextlib import closing
from pathlib import Path

from tests.test_app import BaseAppTest

ROOT = Path(__file__).resolve().parent.parent


class BackupTest(BaseAppTest):
    def setUp(self):
        super().setUp()
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.folder = Path(temporary.name)
        self.login()
        self.add("Task cu diacritice: șțăîâ")
        self.add("Second")

    def backup(self, **env):
        return subprocess.run(
            [sys.executable, "-m", "deploy.backup", str(self.folder)],
            cwd=ROOT,
            env={**os.environ, "BRAINFUCK_DB_FILE": self.db_file, **env},
            capture_output=True,
            text=True,
            timeout=60,
        )

    def files(self):
        return sorted(path.name for path in self.folder.iterdir())

    def rows(self, path):
        with closing(sqlite3.connect(path)) as conn:
            return conn.execute("SELECT * FROM todos ORDER BY id").fetchall()

    def test_backup_is_private_complete_and_restorable(self):
        before = Path(self.db_file).read_bytes()
        result = self.backup()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("tasks=2 restore=ok", result.stdout)
        (name,) = self.files()
        self.assertRegex(name, r"^todos-\d{8}T\d{6}Z\.db$")
        self.assertEqual((self.folder / name).stat().st_mode & 0o777, 0o600)
        self.assertEqual(self.rows(self.folder / name), self.rows(self.db_file))
        self.assertEqual(Path(self.db_file).read_bytes(), before)
        self.assertNotIn("diacritice", result.stdout + result.stderr)

    def test_only_expired_backups_are_removed(self):
        for name, days in (("todos-old.db", 15), ("todos-recent.db", 13), ("other.db", 90)):
            (self.folder / name).touch()
            os.utime(self.folder / name, (time.time() - days * 86400,) * 2)
        self.assertEqual(self.backup().returncode, 0)
        names = self.files()
        self.assertEqual(len(names), 3)
        self.assertNotIn("todos-old.db", names)
        self.assertLessEqual({"todos-recent.db", "other.db"}, set(names))

    def test_a_backup_that_cannot_be_restored_fails_and_keeps_the_old_ones(self):
        expired = self.folder / "todos-old.db"
        expired.touch()
        os.utime(expired, (time.time() - 90 * 86400,) * 2)
        wrong_key = self.backup(BRAINFUCK_SECRET_KEY="another-secret-with-enough-entropy-here")
        self.assertNotEqual(wrong_key.returncode, 0)
        self.assertEqual(self.files(), ["todos-old.db"])
        Path(self.db_file).write_bytes(b"not a database" * 100)
        self.assertNotEqual(self.backup().returncode, 0)
        self.assertEqual(self.files(), ["todos-old.db"])
