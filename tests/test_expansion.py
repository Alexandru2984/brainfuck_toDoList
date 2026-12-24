import base64
import html
import json
import re
import subprocess
import sys
from html import escape
from pathlib import Path
from unittest.mock import patch

from app import code_link
from bf_interpreter import run_bf
from site_content import RECIPES
from tests.test_app import BaseAppTest


class ExpansionTests(BaseAppTest):
    pages = [
        "academy",
        "challenges",
        "arcade",
        "library",
        "convert",
        "music",
        "graphics",
        "optimize",
        "compiler",
        "self",
        "terminal",
        "reference",
        "progress",
    ]

    def test_new_public_pages_have_canonical_metadata_and_no_private_queries(self):
        with patch("app.get_db_connection", side_effect=AssertionError("public task query")):
            for name in self.pages:
                with self.subTest(page=name):
                    response = self.client.get("/" + name)
                    self.assertEqual(response.status_code, 200)
                    self.assertNotIn("Set-Cookie", response.headers)
                    self.assertNotIn("X-Robots-Tag", response.headers)
                    self.assertEqual(response.headers["Cache-Control"], "no-store, no-transform")
                    self.assertIn(
                        'rel="canonical" href="https://brainfuck.micutu.com/' + name + '"',
                        response.get_data(as_text=True),
                    )

    def test_every_game_has_an_indexable_page_in_both_languages(self):
        sitemap = self.client.get("/sitemap.xml").get_data(as_text=True)
        titles = set()
        for prefix, name in (("", "games"), ("/en", "games.en")):
            games = json.loads(Path(f"data/{name}.json").read_text())
            self.assertEqual(len(games), 12)
            hub = self.client.get(prefix + "/arcade").get_data(as_text=True)
            for game in games:
                with self.subTest(game=prefix + game["id"]):
                    path = f"{prefix}/arcade/{game['id']}"
                    response = self.client.get(path)
                    page = response.get_data(as_text=True)
                    self.assertEqual(response.status_code, 200)
                    self.assertNotIn("Set-Cookie", response.headers)
                    self.assertNotIn("X-Robots-Tag", response.headers)
                    self.assertIn(
                        f'rel="canonical" href="https://brainfuck.micutu.com{path}"', page
                    )
                    self.assertIn(f"https://brainfuck.micutu.com{path}</loc>", sitemap)
                    self.assertIn(f'href="{path}"', hub)
                    self.assertIn('"@type": "VideoGame"', page)
                    self.assertEqual(page.count('aria-current="true"'), 1)
                    self.assertTrue(game["how"])
                    source = Path("static/programs", game["file"]).read_text().strip()
                    self.assertIn(escape(source), page)
                    titles.add(game["title"])
            self.assertEqual(self.client.get(prefix + "/arcade/nope").status_code, 404)
        self.assertEqual(len(titles), 24)

    def test_every_program_has_an_indexable_page_with_its_source(self):
        programs = json.loads(Path("data/programs.json").read_text())
        sitemap = self.client.get("/sitemap.xml").get_data(as_text=True)
        library = self.client.get("/library").get_data(as_text=True)
        self.assertEqual(len(programs), 43)
        with patch("app.get_db_connection", side_effect=AssertionError("public task query")):
            for program in programs:
                with self.subTest(program=program["id"]):
                    path = "/programs/" + program["id"]
                    response = self.client.get(path)
                    page = response.get_data(as_text=True)
                    self.assertEqual(response.status_code, 200)
                    self.assertNotIn("X-Robots-Tag", response.headers)
                    self.assertNotIn("Set-Cookie", response.headers)
                    self.assertIn('href="https://brainfuck.micutu.com' + path + '"', page)
                    source = Path("static/programs", program["file"]).read_text().strip()
                    self.assertIn(html.escape(source), page)
                    self.assertIn(path + "<", sitemap)
                    self.assertIn('href="' + path + '"', library)
        for missing in ("nope", "..%2f..%2fapp.py", "Primes"):
            self.assertEqual(self.client.get("/programs/" + missing).status_code, 404)

    def test_structured_data_is_valid_json(self):
        for path in ("/", "/programs/quine", "/programs/fizzbuzz"):
            page = self.client.get(path).get_data(as_text=True)
            blocks = re.findall(r'<script type="application/ld\+json">(.*?)</script>', page, re.S)
            self.assertEqual(len(blocks), 1)
            self.assertEqual(json.loads(blocks[0])["@context"], "https://schema.org")

    def test_reference_recipes_do_what_they_say(self):
        page = self.client.get("/reference").get_data(as_text=True)
        for title, code, _note, setup, epilogue, expected in RECIPES:
            with self.subTest(recipe=title):
                output = run_bf(setup + code + epilogue, "7")
                self.assertEqual([ord(char) for char in output], expected)
                self.assertIn(html.escape(code_link(setup + code + epilogue)), page)
        payload = code_link("+.").split("#code=")[1]
        decoded = base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4))
        self.assertEqual(json.loads(decoded), {"v": 1, "code": "+."})

    def test_public_program_pages_are_get_only(self):
        for name in self.pages:
            self.assertEqual(self.client.post("/" + name, data={"code": "+[]"}).status_code, 405)

    def test_sitemap_contains_all_educational_pages_and_no_private_workspace(self):
        text = self.client.get("/sitemap.xml").get_data(as_text=True)
        for name in ["lab", *self.pages]:
            self.assertIn("https://brainfuck.micutu.com/" + name, text)
        self.assertNotIn("/tasks", text)
        self.assertNotIn("/export", text)

    def test_brainfuck_assets_are_reproducible_from_build_tools(self):
        subprocess.run(
            [
                sys.executable,
                "-c",
                """
import sys
from pathlib import Path
sys.path.insert(0, 'tools')
from build_algorithms import BUILDERS
from build_terminal import BUILDERS as TERMINAL_BUILDERS
from build_arcade import BUILDERS as ARCADE_BUILDERS
from build_boards import BUILDERS as BOARD_BUILDERS
from build_blocks import BUILDERS as BLOCK_BUILDERS
from build_word import BUILDERS as WORD_BUILDERS
from build_compiler import BUILDERS as COMPILER_BUILDERS
from build_studies import BUILDERS as STUDY_BUILDERS
from build_self_interpreter import build
from build_formatter import build as formatter
from bf_english import english_programs
builders = BUILDERS | TERMINAL_BUILDERS | ARCADE_BUILDERS | BOARD_BUILDERS | STUDY_BUILDERS
builders |= COMPILER_BUILDERS | BLOCK_BUILDERS | WORD_BUILDERS
english = english_programs(builders)
assert len(english) == 24
for name, source in ({name: build() for name, build in builders.items()} | english).items():
    assert Path('static/programs/'+name+'.bf').read_text() == source, name
assert Path('static/programs/self-interpreter.bf').read_text() == build()
assert Path('format_task.bf').read_text() == formatter()
""",
            ],
            check=True,
        )
