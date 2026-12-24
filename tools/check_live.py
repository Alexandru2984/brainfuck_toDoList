"""Check the public site from outside: `python tools/check_live.py <url> [--published]`.

With --published it also waits until the site serves the static files of this checkout.
"""

import hashlib
import json
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

STATIC = Path(__file__).resolve().parent.parent / "static"
PAGES = {
    "/": "brainfuck lab",
    "/en/": "brainfuck lab",
    "/lab": "editor",
    "/arcade": "Snake",
    "/en/programs/hello": "SoftwareSourceCode",
    "/sitemap.xml": "/en/programs/hello</loc>",
}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "site-check/1.0"})
    try:
        with urllib.request.build_opener(NoRedirect).open(request, timeout=15) as response:
            return response.status, response.headers, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        with error:
            return error.code, error.headers, ""


def static_version(folder=STATIC):
    """The fingerprint that app.static_version puts in asset URLs."""
    digest = hashlib.sha256()
    for path in sorted(folder.rglob("*")):
        if path.is_file():
            digest.update(path.relative_to(folder).as_posix().encode() + b"\0")
            digest.update(hashlib.sha256(path.read_bytes()).digest())
    return digest.hexdigest()[:12]


def problems(base, version=None):
    found = []

    def expect(condition, message):
        if not condition:
            found.append(message)

    try:
        status, _, body = fetch(base + "/healthz")
        health = json.loads(body) if status == 200 else {}
        expect(health.get("status") == "ok", f"/healthz: {status}")
        # Reasons are only in the service log: outdated packages or a late backup.
        expect(health.get("maintenance", "ok") == "ok", "/healthz: maintenance is due")
        for path, text in PAGES.items():
            status, headers, body = fetch(base + path)
            expect(status == 200 and text in body, f"{path}: {status} or unexpected content")
            if path == "/":
                expect("default-src" in headers.get("Content-Security-Policy", ""), "no CSP")
                served = set(re.findall(r"/assets/([0-9a-f]{12})/", body))
                expect(len(served) == 1, f"asset versions on the page: {sorted(served)}")
                for current in served:
                    status, _, _ = fetch(f"{base}/assets/{current}/app.css")
                    expect(status == 200, f"stylesheet: {status}")
                if version:
                    expect(served == {version}, f"serves {sorted(served)}, expected {version}")
        status, headers, _ = fetch(base + "/tasks")
        location = headers.get("Location", "")
        expect(status == 302 and location.endswith("/login"), f"/tasks is not private: {status}")
    except (OSError, ValueError, KeyError) as error:
        found.append(f"{type(error).__name__}: {error}")
    return found


def main(base, published=False, pause=30):
    # An ordinary check forgives short blips; a deployment needs time for its own CI wait.
    version, attempts = (static_version(), 30) if published else (None, 3)
    for attempt in range(attempts):
        if attempt:
            time.sleep(pause)
        found = problems(base, version)
        if not found:
            print("OK", version or "")
            return 0
        print(f"attempt {attempt + 1}/{attempts}:", *found, sep="\n  ", flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1].rstrip("/"), "--published" in sys.argv[2:]))
