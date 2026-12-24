# Security review, 23 December 2026

- Scope: application code, dependency locks, CI, deployment examples, and the
  live vhost, unit and virtualenv read without changing them.
- Baseline revision: `d23f21e`. Fixes are on the commits that follow it.
- Method: source review, targeted requests against isolated instances, the
  Python/Node/Playwright suites, `pip-audit`, `npm audit`, `bandit`.
- Not covered: other applications on the host, the Cloudflare account, load
  tests against production, and browsers other than Chromium.

"Fixed" means fixed in this repository with a regression test. Items marked
**operator** still need a change on the server.

## Findings

| ID | Severity | Finding | Status |
|---|---|---|---|
| R01 | Medium | The live virtualenv has drifted from `requirements.txt`: Werkzeug 3.1.8 is affected by PYSEC-2026-4312 (fixed in 3.1.9), and cryptography and gunicorn are one release behind. The push hook restarts the service but never installs packages. | Fixed; live packages updated on 24 December 2026, and at every restart since 25 December |
| R02 | Medium | Pushing to `main` deploys to production without waiting for CI. A failing revision goes live. | Fixed 24 December: `deploy/deploy.sh` |
| R03 | Medium | Other applications share the parent domain. `SameSite=Lax` does not separate subdomains, and a sibling could set a parent-domain cookie with the session's name. | Fixed: `__Host-` cookie, plus Origin and `Sec-Fetch-Site` checks on every mutation |
| R04 | Medium | Login throttling counted each IPv6 address separately, so one /64 network had effectively unlimited attempts. | Fixed: IPv6 is counted per /64 |
| R05 | Medium | Only direct Python dependencies were pinned. Transitive packages could change between installs. | Fixed: complete lock with hashes, enforced in CI |
| R06 | Low | Task IDs above the SQLite integer range caused a 500 on edit, toggle, delete and duplicate. | Fixed: bounded route converter, 404 |
| R07 | Low | A stolen session stayed valid until it expired, unless the password changed. | Fixed: "sign out everywhere" |
| R08 | Low | Weak configured secrets were accepted silently. | Fixed: startup warning without printing values |
| R09 | Low | CSP allowed a wider default and `data:` fonts, with no protection against DOM script injection. | Fixed: `default-src 'none'`, Trusted Types with one policy limited to this site's workers |
| R10 | Low | CSS was cached for four hours at the edge while HTML was always fresh, so a deploy could show new pages with old styles. | Fixed: content-versioned `/assets/<version>/` URLs |
| R11 | Low | Nginx replaces the application's security headers with its own copy, so R09 has no effect in production until the vhost is updated. | Fixed; vhost updated on 24 December 2026 |
| R12 | Low | The rate-limited route list in the live vhost lacks `/sessions/revoke`. The route still requires a session and a CSRF token. | Fixed; vhost updated on 24 December 2026 |
| R13 | Info | The unit has no system call filter. | Fixed on 24 December |

No exploitable injection, authentication bypass or cross-user access was found.
`pip-audit` on the lock file, `npm audit` and `bandit` report nothing.

## New surface and how it is bounded

- **Turbo engine, arcade, music, converter.** They run only in browser Workers,
  with source, input, output, step and time limits. No route executes submitted
  Brainfuck. Output reaches the page as text, numbers or fixed CSS classes.
- **Generated C, Python, JavaScript, Rust and Go.** Only the eight commands and
  integers reach the output, never source text. Tests compile and run each one.
- **Imported progress.** Parsed as JSON, limited to 200 kB and reduced to known
  identifiers and bounded integers.
- **Offline worker.** It handles an explicit list of public pages and versioned
  assets. Pages are stored from a request without cookies, so no session markup
  or CSRF token can be cached. Private routes always use the network.
- **Compression.** Applied only to public pages without a session. Pages with a
  CSRF token stay uncompressed, which rules out BREACH-style length leaks.

## Verification

- Python 86, Node 168, browser 112 (56 flows on desktop and mobile): all passed.
- The Python suite also passes on the live interpreter with the live package
  versions, so a deploy does not depend on R01 being resolved first.
- The proposed system call filter was exercised in a temporary user unit with
  three workers: login, task creation and public pages worked.
- Local latency with three workers and six concurrent clients, 300 requests per
  page: p50 4–7 ms, p95 5–10 ms. This is not a production measurement.

### Live check, 24 December 2026

After deployment, sixteen public pages were opened in Chromium on desktop and
mobile through the public hostname: no console, CSP or HTTP errors. The new
headers are active and a login posted from another origin receives 403. The check
did not sign in or write data. It found that programs did not run offline unless
they had already run online; the offline worker now stores them in advance.

R02 was closed later that day. The host worker now runs `deploy/deploy.sh`; a trial
deploy of a green commit succeeded, and a commit with a failed run was classified
as not deployable.

R13 was closed on the server the same day. The filter was first exercised in a
temporary unit with the production sandbox and an empty database: public pages,
sign-in, encrypted tasks and sign-out worked and no call was blocked. On the live
unit, `systemd-analyze security` went from 2.9 to 1.3, without restarts or errors.

### CodeQL on the whole repository

The first full scan reports `py/weak-sensitive-data-hashing` for the SHA-256
digest that the Brainfuck login program compares. The digest exists only in the
memory of a process that already holds the password, and it is never stored. The
database keeps an HMAC keyed with the session secret, used to end sessions when
the password changes. No change is needed while that stays true.

## Remaining risks

- One password opens one shared workspace. There is no MFA or per-user account.
- Task text is encrypted; tags, dates, order and status are not.
- The Git history contains an obsolete login verifier. The November review found
  that the live password does not match it.
- Off-host backups and alert delivery are not configured.
