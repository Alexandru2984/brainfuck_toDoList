import json
import re
from html import unescape
from pathlib import Path
from unittest.mock import patch
from urllib.parse import urlsplit

from tests.test_app import BaseAppTest

ORIGIN = "https://brainfuck.micutu.com"


class SeoTests(BaseAppTest):
    def pages(self):
        sitemap = self.client.get("/sitemap.xml").get_data(as_text=True)
        return [url.removeprefix(ORIGIN) for url in re.findall(r"<loc>(.*?)</loc>", sitemap)]

    def test_every_indexed_page_has_unique_complete_metadata(self):
        pages = self.pages()
        self.assertGreaterEqual(len(pages), 108)
        self.assertEqual(len(pages), len(set(pages)))
        titles, descriptions = {}, {}
        for path in pages:
            with self.subTest(page=path):
                response = self.client.get(path)
                page = response.get_data(as_text=True)
                self.assertEqual(response.status_code, 200)
                self.assertNotIn("X-Robots-Tag", response.headers)
                title = unescape(re.search(r"<title>(.*?)</title>", page).group(1))
                description = unescape(
                    re.search(r'<meta name="description" content="(.*?)">', page).group(1)
                )
                self.assertTrue(15 <= len(title) <= 75, title)
                self.assertTrue(25 <= len(description) <= 170, description)
                self.assertNotIn(title, titles)
                self.assertNotIn(description, descriptions)
                titles[title] = descriptions[description] = path
                self.assertEqual(len(re.findall(r"<h1[ >]", page)), 1)
                self.assertIn(f'<link rel="canonical" href="{ORIGIN}{path}">', page)
                self.assertIn('property="og:image"', page)
                language = "en" if path.startswith("/en/") else "ro"
                self.assertIn(f'<html lang="{language}"', page)
                romanian = path.removeprefix("/en")
                alternates = dict(
                    re.findall(r'<link rel="alternate" hreflang="(.*?)" href="(.*?)">', page)
                )
                self.assertEqual(
                    alternates,
                    {
                        "ro": ORIGIN + romanian,
                        "en": ORIGIN + "/en" + romanian,
                        "x-default": ORIGIN + "/en" + romanian,
                    },
                )
                self.assertIn(alternates["en"].removeprefix(ORIGIN), pages)

    def test_english_pages_are_translated_and_stay_in_english(self):
        for path in self.pages():
            if not path.startswith("/en/"):
                continue
            with self.subTest(page=path):
                page = self.client.get(path).get_data(as_text=True)
                self.assertNotRegex(page.replace("Română", ""), "[ăâîșțĂÂÎȘȚ„]")
                links = set(re.findall(r'<a [^>]*href="(/[^"]*)"', page))
                switch = path.removeprefix("/en")
                outside = {
                    link
                    for link in links - {switch, "/tasks"}
                    if not link.startswith(("/en/", "/static/", "/assets/"))
                }
                self.assertEqual(outside, set())
        for path, status, text in (
            ("/en/missing", 404, "Page not found"),
            ("/en/programs/missing", 404, "Page not found"),
            ("/en/offline", 200, "You are offline"),
            ("/missing", 404, "Pagina nu există"),
        ):
            response = self.client.get(path)
            self.assertEqual(response.status_code, status)
            self.assertIn(text, response.get_data(as_text=True))
        self.assertEqual(self.client.get("/en").status_code, 308)

    def test_internal_links_from_public_pages_resolve(self):
        found = set()
        for path in self.pages():
            page = self.client.get(path).get_data(as_text=True)
            for link in re.findall(r'(?:href|src)="(/[^"]*)"', page):
                found.add(unescape(link).split("#")[0])
        self.assertGreater(len(found), 120)
        with patch("app.get_db_connection", side_effect=AssertionError("public task query")):
            for link in sorted(found - {"/tasks"}):
                with self.subTest(link=link):
                    response = self.client.get(link)
                    response.close()
                    self.assertEqual(response.status_code, 200)

    def test_share_image_matches_its_declared_size(self):
        games = json.loads(Path("data/games.json").read_text())
        paths = ["/", "/en/", "/arcade", "/en/arcade"]
        paths += [f"{prefix}/arcade/{game['id']}" for prefix in ("", "/en") for game in games]
        images = {}
        for path in paths:
            with self.subTest(path=path):
                page = self.client.get(path).get_data(as_text=True)
                url = re.search(r'property="og:image" content="(.*?)"', page).group(1)
                data = Path("." + urlsplit(url).path).read_bytes()
                self.assertEqual(data[:8], b"\x89PNG\r\n\x1a\n")
                size = (int.from_bytes(data[16:20]), int.from_bytes(data[20:24]))
                self.assertEqual(size, (1200, 630))
                # Messengers drop previews that are too heavy.
                self.assertLess(len(data), 200_000)
                images[path] = url
                if path.count("/arcade/"):
                    self.assertIn(f'"image": "{url}"', page)
        # Every game in every language has its own image; other pages share one each.
        self.assertEqual(len(set(images.values())), 2 + 2 * len(games))
