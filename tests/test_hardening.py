"""Regression coverage for the December 2026 security review."""

import re

import app as app_module
from tests.test_app import BaseAppTest


class CrossOriginTests(BaseAppTest):
    def post_task(self, **headers):
        self.login()
        return self.client.post(
            "/add",
            data={"task": "from form", "csrf_token": self.token("/tasks")},
            headers=headers,
        )

    def test_same_origin_mutation_is_accepted(self):
        response = self.post_task(Origin="http://localhost", **{"Sec-Fetch-Site": "same-origin"})
        self.assertEqual(response.status_code, 302)

    def test_sibling_subdomain_cannot_mutate_even_with_a_valid_token(self):
        response = self.post_task(Origin="https://other.micutu.com")
        self.assertEqual(response.status_code, 403)

    def test_same_site_and_opaque_origins_are_rejected(self):
        self.assertEqual(self.post_task(**{"Sec-Fetch-Site": "same-site"}).status_code, 403)
        self.assertEqual(self.post_task(Origin="null").status_code, 403)
        self.assertEqual(self.post_task(Origin="http://[bad").status_code, 403)

    def test_cross_origin_navigation_to_public_pages_still_works(self):
        response = self.client.get("/lab", headers={"Sec-Fetch-Site": "cross-site"})
        self.assertEqual(response.status_code, 200)


class SessionHardeningTests(BaseAppTest):
    def test_secure_deployments_use_a_host_locked_cookie(self):
        config = app_module.build_config()
        self.assertEqual(config["SESSION_COOKIE_SECURE"], True)
        self.assertEqual(config["SESSION_COOKIE_NAME"], "__Host-bf_session")
        self.assertEqual(config["SESSION_COOKIE_PATH"], "/")
        self.assertNotIn("SESSION_COOKIE_DOMAIN", config)

    def test_revoking_sessions_signs_out_every_device(self):
        self.login()
        other = self.app.test_client()
        html = other.get("/login").get_data(as_text=True)
        token = re.search(r'name="csrf_token" value="([^"]+)"', html).group(1)
        other.post("/login", data={"password": "test-password", "csrf_token": token})
        self.assertEqual(other.get("/tasks").status_code, 200)
        response = self.client.post("/sessions/revoke", data={"csrf_token": self.token("/tasks")})
        self.assertEqual(response.status_code, 302)
        self.assertEqual(other.get("/tasks").status_code, 302)
        self.assertEqual(self.client.get("/tasks").status_code, 302)

    def test_revoking_sessions_requires_login_and_csrf(self):
        self.assertEqual(self.client.post("/sessions/revoke").status_code, 302)
        self.login()
        self.assertEqual(self.client.post("/sessions/revoke").status_code, 400)
        self.assertEqual(self.client.get("/tasks").status_code, 200)


class ThrottleTests(BaseAppTest):
    def test_ipv6_rotation_inside_one_subscriber_prefix_shares_a_bucket(self):
        with self.app.app_context():
            for suffix in range(self.app.config["LOGIN_MAX_ATTEMPTS"]):
                self.assertEqual(
                    app_module.reserve_login_attempt(f"2001:db8:1:2::{suffix + 1:x}"), 0
                )
            self.assertGreater(app_module.reserve_login_attempt("2001:db8:1:2:ffff::9"), 0)
            self.assertEqual(app_module.reserve_login_attempt("2001:db8:1:3::1"), 0)

    def test_mapped_ipv4_and_unknown_clients_keep_stable_buckets(self):
        self.assertEqual(app_module.throttle_key("::ffff:203.0.113.5"), "203.0.113.5")
        self.assertEqual(app_module.throttle_key("203.0.113.5"), "203.0.113.5")
        self.assertEqual(app_module.throttle_key("unknown"), "unknown")


class RobustnessTests(BaseAppTest):
    def test_identifiers_beyond_sqlite_integers_are_not_found(self):
        self.login()
        token = self.token("/tasks")
        for action in ("toggle", "delete", "move", "duplicate", "edit"):
            with self.subTest(action=action):
                response = self.client.post(
                    f"/{action}/99999999999999999999",
                    data={"csrf_token": token, "direction": "up", "task": "x"},
                )
                self.assertEqual(response.status_code, 404)

    def test_wrong_method_uses_the_site_error_page_and_allow_header(self):
        response = self.client.post("/lab")
        self.assertEqual(response.status_code, 405)
        self.assertIn("GET", response.headers["Allow"])
        self.assertIn("Metodă nepermisă", response.get_data(as_text=True))

    def test_weak_secrets_are_reported_without_their_values(self):
        self.app.config.update(SECRET_KEY="short-value", PASSWORD_LENGTH=4)
        with self.assertLogs(self.app.logger, "WARNING") as logs:
            app_module.warn_weak_secrets(self.app)
        text = "\n".join(logs.output)
        self.assertIn("BRAINFUCK_SECRET_KEY", text)
        self.assertIn("BRAINFUCK_PASSWORD", text)
        self.assertNotIn("short-value", text)

    def test_dynamic_pages_are_isolated_from_other_origins(self):
        headers = self.client.get("/lab").headers
        self.assertEqual(headers["Cross-Origin-Resource-Policy"], "same-origin")
        self.assertIn("browsing-topics=()", headers["Permissions-Policy"])
