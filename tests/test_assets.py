import gzip
import json
import re
from pathlib import Path

from app import CONTENT_SECURITY_POLICY, PERMISSIONS_POLICY
from tests.test_app import BaseAppTest


class AssetTests(BaseAppTest):
    def asset_path(self, name="app.css"):
        page = self.client.get("/").get_data(as_text=True)
        return re.search(r'"(/assets/[0-9a-f]{12}/)' + re.escape(name), page).group(1)

    def test_current_assets_are_immutable_and_stale_versions_revalidate(self):
        prefix = self.asset_path()
        current = self.client.get(prefix + "lab.mjs")
        self.addCleanup(current.close)
        self.assertEqual(current.mimetype, "text/javascript")
        self.assertIn("immutable", current.headers["Cache-Control"])
        self.assertIn("max-age=31536000", current.headers["Cache-Control"])
        self.assertNotIn("X-Robots-Tag", current.headers)
        stale = self.client.get("/assets/000000000000/lab.mjs")
        self.addCleanup(stale.close)
        self.assertEqual(stale.headers["Cache-Control"], "no-cache")

    def test_assets_cannot_escape_the_static_folder(self):
        prefix = self.asset_path()
        for name in ("../app.py", "%2e%2e/app.py", "..%2fapp.py", "/etc/passwd", "programs", ""):
            with self.subTest(name=name):
                self.assertIn(self.client.get(prefix + name).status_code, {308, 404})

    def test_every_template_asset_exists(self):
        names = {
            name
            for template in Path("templates").glob("*.html")
            for name in re.findall(r"asset\('([^']+)'\)", template.read_text())
        }
        self.assertGreater(len(names), 25)
        for name in names:
            self.assertTrue(Path("static", name).is_file(), name)

    def test_public_html_is_compressed_but_sessions_never_are(self):
        headers = {"Accept-Encoding": "gzip"}
        plain = self.client.get("/library")
        packed = self.client.get("/library", headers=headers)
        self.assertEqual(packed.headers["Content-Encoding"], "gzip")
        self.assertEqual(int(packed.headers["Content-Length"]), len(packed.data))
        self.assertEqual(gzip.decompress(packed.data), plain.data)
        self.assertLess(len(packed.data) * 3, len(plain.data))
        for response in (plain, packed):
            self.assertIn("Accept-Encoding", response.headers["Vary"])
        refused = self.client.get("/library", headers={"Accept-Encoding": "gzip;q=0, br"})
        self.assertNotIn("Content-Encoding", refused.headers)
        self.login()
        for path in ("/library", "/tasks"):
            private = self.client.get(path, headers=headers)
            self.assertIn("csrf_token", private.get_data(as_text=True))
            self.assertNotIn("Content-Encoding", private.headers)

    def test_service_worker_only_knows_public_pages(self):
        response = self.client.get("/sw.js")
        source = response.get_data(as_text=True)
        self.assertEqual(response.mimetype, "text/javascript")
        self.assertEqual(response.headers["Cache-Control"], "no-store")
        self.assertIn(self.asset_path().split("/")[2], source.splitlines()[0])
        self.assertIn('"/arcade"', source.splitlines()[0])
        settings = json.loads(source.splitlines()[0].removeprefix("const SETTINGS = ")[:-1])
        self.assertIn("bf-worker.mjs", settings["files"])
        self.assertIn("programs/arcade-snake.bf", settings["files"])
        self.assertNotIn("sw.js", settings["files"])
        self.assertIn("en/lab.mjs", settings["english"])
        self.assertIn("programs/arcade-snake-en.bf", settings["english"])
        self.assertFalse(set(settings["english"]) & set(settings["files"]))
        for name in settings["files"] + settings["english"]:
            with self.client.get(f"/assets/{settings['version']}/{name}") as asset:
                self.assertEqual(asset.status_code, 200, name)
                self.assertTrue(asset.mimetype.startswith("text/"), name)
        for private in ("/tasks", "/login", "/export", "/healthz"):
            self.assertNotIn(private, source)

    def test_edge_configuration_repeats_the_application_policies(self):
        edge = Path("deploy/nginx-brainfuck.conf.example").read_text()
        self.assertIn(f'Content-Security-Policy "{CONTENT_SECURITY_POLICY}" always;', edge)
        self.assertIn(f'Permissions-Policy "{PERMISSIONS_POLICY}" always;', edge)
        headers = self.client.get("/").headers
        self.assertEqual(headers["Content-Security-Policy"], CONTENT_SECURITY_POLICY)
        for unsafe in ("unsafe-inline", "unsafe-eval", "*", "http:"):
            self.assertNotIn(unsafe, CONTENT_SECURITY_POLICY)

    def test_templates_have_no_inline_code_or_styles(self):
        for template in Path("templates").glob("*.html"):
            text = template.read_text()
            self.assertIsNone(re.search(r"\s(?:on[a-z]+|style)=", text), template.name)
            for attributes in re.findall(r"<script([^>]*)>", text, re.IGNORECASE):
                self.assertTrue("src=" in attributes or "ld+json" in attributes, template.name)
