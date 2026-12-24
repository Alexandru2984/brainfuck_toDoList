import json
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent.parent / "deploy" / "deploy.sh"

# Replaces curl: GitHub answers come from a queue, the last one repeats.
CURL = """#!/usr/bin/env python3
import json, os, pathlib, sys
state = pathlib.Path(os.environ["DEPLOY_STATE"])
url = sys.argv[-1]
if url.endswith("/healthz"):
    sys.exit(0 if (state / "healthy").exists() else 7)
queue = json.loads((state / "ci").read_text())
answer = queue.pop(0) if len(queue) > 1 else queue[0]
(state / "ci").write_text(json.dumps(queue))
if answer == "offline":
    sys.exit(6)
sha = url.split("head_sha=")[1]
if answer == "other commit":
    answer, sha = ["success"], "0" * 40
print(json.dumps({"workflow_runs": [{"head_sha": sha, "conclusion": c} for c in answer]}))
"""
SYSTEMCTL = '#!/bin/sh\necho "$@" >> "$DEPLOY_STATE/restarts"\n'
SLEEP = '#!/bin/sh\n[ ! -x "$DEPLOY_STATE/on-sleep" ] || "$DEPLOY_STATE/on-sleep"\n'


@unittest.skipUnless(shutil.which("jq"), "jq is required by the deploy script")
class DeployTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.state = self.root / "state"
        tools = self.root / "bin"
        for folder in (self.state, tools):
            folder.mkdir()
        for name, source in (("curl", CURL), ("systemctl", SYSTEMCTL), ("sleep", SLEEP)):
            (tools / name).write_text(source)
            (tools / name).chmod(0o755)
        self.env = {
            "PATH": f"{tools}:{os.environ['PATH']}",
            "HOME": str(self.root),
            "DEPLOY_STATE": str(self.state),
            "GIT_CONFIG_NOSYSTEM": "1",
            **{f"GIT_{role}_NAME": "Test" for role in ("AUTHOR", "COMMITTER")},
            **{f"GIT_{role}_EMAIL": "test@example.invalid" for role in ("AUTHOR", "COMMITTER")},
        }
        self.author, self.live = self.root / "author", self.root / "live"
        self.git(self.root, "init", "-q", "--bare", "-b", "main", "origin")
        self.git(self.root, "clone", "-q", "origin", "author")
        self.git(self.author, "checkout", "-q", "-B", "main")
        (self.author / "deploy").mkdir()
        shutil.copy2(SCRIPT, self.author / "deploy" / "deploy.sh")
        self.old = self.push("old")
        self.git(self.root, "clone", "-q", "origin", "live")
        self.new = self.push("new")
        (self.state / "healthy").touch()

    def git(self, folder, *arguments):
        result = subprocess.run(
            ["git", *arguments], cwd=folder, env=self.env, capture_output=True, text=True
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        return result.stdout.strip()

    def push(self, text):
        (self.author / "page").write_text(text)
        self.git(self.author, "add", ".")
        self.git(self.author, "commit", "-qm", text)
        self.git(self.author, "push", "-q", "origin", "main")
        return self.git(self.author, "rev-parse", "HEAD")

    def deploy(self, *answers):
        (self.state / "ci").write_text(json.dumps(answers))
        result = subprocess.run(
            [self.live / "deploy" / "deploy.sh"],
            env=self.env,
            capture_output=True,
            text=True,
            timeout=60,
        )
        restarts = self.state / "restarts"
        count = len(restarts.read_text().splitlines()) if restarts.exists() else 0
        return result, self.git(self.live, "rev-parse", "HEAD"), count

    def test_green_commit_is_deployed_and_restarted_once(self):
        result, revision, restarts = self.deploy(["success"])
        self.assertEqual((result.returncode, revision, restarts), (0, self.new, 1), result.stderr)
        self.assertIn(f"Deploy OK: {self.new}", result.stdout)
        self.assertEqual(
            (self.state / "restarts").read_text(),
            "--no-ask-password restart -- brainfuck-canary.service\n",
        )

    def test_waits_until_ci_has_started_and_finished(self):
        result, revision, restarts = self.deploy([], "offline", [None], ["cancelled"], ["success"])
        self.assertEqual((result.returncode, revision, restarts), (0, self.new, 1), result.stderr)

    def test_a_green_pull_request_run_counts_for_the_same_commit(self):
        _, revision, restarts = self.deploy([None, "success"])
        self.assertEqual((revision, restarts), (self.new, 1))

    def test_everything_but_a_green_run_leaves_production_alone(self):
        for answer in (["failure"], ["timed_out"], [], [None], "offline", "other commit"):
            with self.subTest(answer=answer):
                result, revision, restarts = self.deploy(answer)
                self.assertEqual((result.returncode, revision, restarts), (1, self.old, 0))
                self.assertIn("Not deployed", result.stderr)

    def test_a_push_during_the_wait_deploys_only_the_newest_commit(self):
        hook = self.state / "on-sleep"
        hook.write_text(
            f"#!/bin/sh\nrm -- \"$0\"\ncd '{self.author}' && git commit -q --allow-empty -m newest"
            " && git push -q origin main\n"
        )
        hook.chmod(0o755)
        result, revision, restarts = self.deploy([None], ["success"])
        self.assertEqual((result.returncode, restarts), (0, 1), result.stderr)
        self.assertEqual(revision, self.git(self.author, "rev-parse", "HEAD"))
        self.assertNotEqual(revision, self.new)

    def test_an_unhealthy_service_is_reported(self):
        (self.state / "healthy").unlink()
        result, _, restarts = self.deploy(["success"])
        self.assertEqual((result.returncode, restarts), (1, 1))
        self.assertIn("is not healthy", result.stderr)


if __name__ == "__main__":
    unittest.main()
