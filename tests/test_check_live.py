import contextlib
import io
import os
import tempfile
import threading
import time
import unittest
from importlib import metadata
from pathlib import Path
from unittest.mock import patch

from werkzeug.serving import WSGIRequestHandler, make_server

from app import outdated_packages, static_version
from tests.test_app import BaseAppTest
from tools import check_live


class Quiet(WSGIRequestHandler):
    def log(self, *args):
        pass


class LiveCheckTest(BaseAppTest):
    def setUp(self):
        super().setUp()
        self.broken = {}
        application = self.app.wsgi_app

        def wsgi(environ, start_response):
            if environ["PATH_INFO"] in self.broken:
                start_response(self.broken[environ["PATH_INFO"]], [])
                return [b""]
            return application(environ, start_response)

        server = make_server("127.0.0.1", 0, wsgi, threaded=True, request_handler=Quiet)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(thread.join)
        self.addCleanup(server.shutdown)
        self.base = f"http://127.0.0.1:{server.server_port}"

    def run_main(self, **options):
        with contextlib.redirect_stdout(io.StringIO()) as output:
            return check_live.main(self.base, pause=0, **options), output.getvalue()

    def test_a_healthy_site_passes_with_the_version_of_this_checkout(self):
        self.assertEqual(check_live.static_version(), static_version(self.app.static_folder))
        self.assertEqual(check_live.problems(self.base, check_live.static_version()), [])
        self.assertEqual(self.run_main(published=True)[0], 0)

    def test_each_failure_is_reported(self):
        for path, status in (
            ("/healthz", "503 Service Unavailable"),
            ("/", "502 Bad Gateway"),
            ("/arcade", "404 Not Found"),
            ("/tasks", "200 OK"),
        ):
            with self.subTest(path=path):
                self.broken = {path: status}
                self.assertTrue(any(path in line for line in check_live.problems(self.base)))
        self.broken = {}
        self.assertIn("expected 0123", check_live.problems(self.base, "0123")[0])

    def test_due_maintenance_is_an_alert_but_not_an_outage(self):
        marker = Path(self.db_file + ".marker")
        self.addCleanup(marker.unlink, missing_ok=True)
        self.app.config["BACKUP_MARKER"] = str(marker)
        for age, due in ((None, True), (31 * 3600, True), (29 * 3600, False)):
            if age is not None:
                marker.touch()
                os.utime(marker, (time.time() - age,) * 2)
            with self.subTest(age=age), self.assertLogs(self.app.logger) as logs:
                self.app.logger.info("start")
                response = self.client.get("/healthz")
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json["maintenance"], "due" if due else "ok")
                self.assertEqual(any("reasons=backup" in line for line in logs.output), due)
                found = check_live.problems(self.base)
                self.assertEqual(found, ["/healthz: maintenance is due"] if due else [])

    def test_packages_that_differ_from_the_lock_are_noticed(self):
        self.assertEqual(outdated_packages("requirements.txt"), [])
        with tempfile.NamedTemporaryFile("w", suffix=".txt") as lock:
            current = metadata.version("flask")
            lock.write(
                f"flask=={current} \\\n    --hash=sha256:00\nwerkzeug==0.1\nmissing-one==1\n"
            )
            lock.flush()
            self.assertEqual(outdated_packages(lock.name), ["werkzeug", "missing-one"])
        self.app.config["OUTDATED_PACKAGES"] = ["werkzeug"]
        self.assertEqual(check_live.problems(self.base), ["/healthz: maintenance is due"])

    def test_an_unreachable_or_outdated_site_fails_after_every_attempt(self):
        with patch.object(check_live, "static_version", return_value="f" * 12):
            code, output = self.run_main(published=True)
        self.assertEqual(code, 1)
        self.assertIn("attempt 30/30", output)
        self.assertTrue(check_live.problems("http://127.0.0.1:9"))


if __name__ == "__main__":
    unittest.main()
