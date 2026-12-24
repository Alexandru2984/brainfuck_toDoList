# Brainfuck Lab

An interactive Brainfuck playground and a private task workspace. The public
laboratory runs real Brainfuck programs locally in a Web Worker. Python provides
HTTP, authenticated storage and sessions; JavaScript provides the editor and the
byte machine. There is no frontend framework or production Node dependency.

- Public home page: `/`. Laboratory: `/lab`.
- English version of every public page: `/en/…`.
- Private workspace: `/tasks` (Romanian only).
- Operational endpoint: `/healthz`.

## Public laboratory

- Editor with import/export `.bf`, instruction counts, compaction and keyboard
  shortcuts: Ctrl/⌘ Enter to run, F10 to step while the editor has focus.
- Run, pause, reset, single step, slow execution and instruction breakpoints.
- Visual memory tape, current instruction, pointer, steps, execution time and
  output byte count. UTF-8 and hexadecimal output; binary output download.
- Ten starter examples and twenty challenges with multiple input cases,
  hints and local progress. Challenge results are educational, not a leaderboard.
- Code-only share links in the URL fragment. Input is excluded and shared code
  never runs automatically. Fragment contents are visible to anyone receiving
  the link; do not put secrets in shared programs.
- Optional local code drafts. Input is never persisted. Progress and theme are
  stored on the device; storage failures do not prevent using the lab.
- Syntax colours, matching brackets and an on-screen Brainfuck keypad on touch
  devices. Responsive light/dark themes, keyboard navigation, reduced motion.
- Self-hosted fonts (OFL). No analytics or runtime CDN dependencies.
- An optional Turbo engine that compiles loops for programs needing billions of
  steps. It has no history, breakpoints or profile.

Machine semantics: 30,000 cells, unsigned 8-bit values, wrapping pointer and
cells, UTF-8 input bytes, EOF writes zero. Echo-style loops consequently stop at
a NUL byte. Programs are limited to 20,000 source characters, 4,096 input bytes,
2,000,000 executed instructions and 65,536 output bytes. A separate UI watchdog
terminates execution after ten seconds. The output preview shows at most 8 KiB;
the download preserves all bytes. Challenge runs use stricter per-case budgets.

## Private workspace

Add, edit with prefilled text, complete, duplicate, delete and clear completed
tasks. Priorities, due dates, overdue/today filters, up to five tags, text search,
four sort orders and accessible up/down controls are included. Lists render at
most 30 Brainfuck cards per page, with a configurable collection cap (2,000 by
default). Reordering by API requires the complete, unique set of existing IDs.
JSON/CSV exports include metadata, with spreadsheet formula protection.

This is **one password-protected shared workspace**, not a multi-user service.
Anyone with the password sees the same tasks. There is no public task sharing.

Task transformation, reverse transformation and HTML presentation run in
Brainfuck. Unicode is represented safely as numeric HTML entities before the
byte transform. The `+1` Brainfuck transform is obfuscation; actual confidentiality
comes from versioned Fernet authenticated encryption. **Task text is encrypted;
IDs, completion, timestamps, order, priorities, due dates and tags are metadata
stored without encryption.** The formatter is generated reproducibly by
`python tools/build_formatter.py` and its output passes a strict HTML sanitizer.

## Security

- The login Brainfuck program compares fixed-length SHA-256 digests with a
  sticky mismatch flag, avoiding the old overflow and NUL-suffix bypasses.
  SHA-256 is used to normalize the verifier input, not to encrypt stored tasks.
- SQLite-backed session tokens are hashed, expire absolutely and are revoked at
  logout. Password changes invalidate the authentication version. CSRF tokens
  rotate at login; mutations require POST and CSRF.
- Login attempt reservation is atomic across workers. Only the configured
  right-most proxy hop controls the client IP; raw CF-Connecting-IP and
  X-Forwarded-Host are ignored. Keep Gunicorn bound to loopback.
- Secure, HttpOnly, SameSite cookies with the `__Host-` prefix; Origin and
  Fetch Metadata checks on mutations; Trusted Hosts; strict CSP with Trusted
  Types and no inline scripts/styles; no-store pages and noindex private routes.
- IPv6 login attempts are counted per /64. "Sign out everywhere" revokes every
  session.
- HTML also sends `no-transform`: Cloudflare leaves the document intact rather
  than injecting Web Analytics or JavaScript Detections into the editor. WAF
  configuration is unchanged. Robots remains separate so the existing
  Cloudflare-managed crawler policy is preserved.
- Storage migration authenticates all encrypted rows before changing any. A
  wrong key or altered token aborts startup without re-encrypting damaged data.
  Legacy plaintext fallback is allowed only in the initial, atomic migration.
- Request/form/task/interpreter/collection limits bound resource consumption.
  Healthchecks fail when the actual task table cannot be read.

Read the [November audit](docs/AUDIT.md) and the
[December review](docs/audits/2026-12-23-security-review.md) for findings and residual risks, and
[the roadmap](docs/ROADMAP.md) for the completed scope and future ideas.

## Development

Python 3.13 or 3.14. Node 24 is used only for development checks.

```sh
python3 -m venv venv
. venv/bin/activate
pip install -r requirements-dev.txt
export BRAINFUCK_SECRET_KEY="$(python -c 'import secrets; print(secrets.token_urlsafe(48))')"
export BRAINFUCK_PASSWORD='choose-a-private-password'
export BRAINFUCK_COOKIE_SECURE=0
export BRAINFUCK_TRUST_PROXY=0
python app.py
```

The development server binds a free loopback port starting at 5000. Production
uses Gunicorn. Never enable the Flask debugger in production.

Checks:

```sh
make PYTHON=./venv/bin/python check
./venv/bin/python -m ruff format --check .
npm ci --ignore-scripts
npm test
npm run format:check
npx playwright install chromium
PATH="$PWD/venv/bin:$PATH" npm run test:browser
```

Python tests and browser checks create temporary databases and explicit test
credentials. They do not import the production environment. Browser tests start
their own isolated HTTP server on `127.0.0.1:38173`; they cover desktop and mobile
Chromium. `BF_TEST_ENGINE=firefox` or `webkit` runs the same flows on the other two
engines, after `npx playwright install firefox webkit`. `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` optionally selects an existing
local Chromium executable; CI installs the matching Playwright browser.

GitHub Actions checks Python 3.13/3.14, formatting, the byte machine, browser
flows, Python dependency advisories and npm advisories. Actions are pinned to
commit SHAs, credentials are not persisted, and token permissions are read-only.
Dependabot proposes grouped weekly updates and CodeQL scans pushes, pull requests
and a weekly schedule. Browser tests run in four Chromium shards, plus two for
Firefox and two for WebKit; the `browser` job aggregates them because branch
protection requires that name. `Monitor` checks the
live site every hour and after each deploy.

`requirements.in` lists direct dependencies. `requirements.txt` is the full lock
with hashes; regenerate it with `pip-compile --generate-hashes requirements.in`.

**A push to `main` deploys once CI is green.** A host webhook runs
`deploy/deploy.sh`, which waits for the `CI` run of that exact commit, restarts the
service and checks its health. The restart first installs any package version that
changed in the lock.

## Production

The active installation uses `/srv/canary/brainfuck.micutu.com/app`, the sibling
virtualenv, `/srv/canary/brainfuck.micutu.com/state/todos.db`, and
`brainfuck-canary.service`. Secrets are in `/etc/brainfuck/brainfuck.env`, mode
600, outside the repository. Keep a dedicated `BRAINFUCK_ENCRYPTION_KEY` stable
and backed up securely. For rotation, configure `new_key,old_key`; do not remove
the old key until every ciphertext has been explicitly rotated and verified.
Startup migration does not itself rotate existing valid tokens.

Versioned deployment examples are in `deploy/`:

- `brainfuck.env.example`: settings and secret placeholders;
- `brainfuck.service.example`: current systemd sandbox and loopback Gunicorn;
- `brainfuck-packages.service.example`: installs the locked packages before the
  web service starts;
- `backup.py`, `brainfuck-backup.*.example`: daily backup with a restore test;
- `brainfuck-offsite.service.example`: encrypted copy of it off the server;
- `nginx-brainfuck.conf.example`: TLS, origin guard, proxy normalization, strict
  headers and rate limits for every mutation;
- `rate-limit.conf.example`: directives for Nginx's `http` context.

The outer sibling `../deploy/` contains migration-era snapshots and is not the
source of truth for the live vhost. Nginx must use this application's
`/robots.txt`, rather than the shared robots file for another domain.

Before deployment, take a consistent SQLite backup using its backup API and
check a copy with the production keys. Test Nginx with `sudo nginx -t`, then
restart only `brainfuck-canary` and reload Nginx. Check `/healthz`, `/lab`,
`/robots.txt`, `/sitemap.xml` and unauthenticated `/tasks` through the public
hostname. See [operations](docs/OPERATIONS.md) for recovery and monitoring.

Static files are served from `/assets/<version>/`, where the version is a hash of
the `static/` folder computed at startup. Relative module imports inherit it, so
one deploy never mixes files from two revisions. `/static/` keeps stable URLs.

The site can be installed. A service worker keeps visited public pages working
offline, with every program; it stores them without cookies and never handles
private routes.

## Learn and experiment

The expanded public site includes:

| Route | What you can do |
| --- | --- |
| `/academy` | Twelve guided lessons with predictions, hints, exercises and local progress. |
| `/challenges` | A deterministic UTC daily puzzle, archive and code golf records. |
| `/arcade`, `/arcade/<id>` | Twelve games: Snake, falling blocks, a word of the day, 2048, Minesweeper, Connect Four, Game of Life, tic-tac-toe, a maze, Lights Out, Nim and hangman. Rules, opponents and frames are BF. |
| `/library`, `/programs/<id>` | Forty-three programs with domains, memory maps, verified examples and source. |
| `/convert` | Text to short, verified BF; BF to C, Python, JavaScript, Rust or Go; Ook!, Blub, Trollscript and emoji both ways. |
| `/music` | BF programs that emit notes, with a piano roll, WAV and MIDI export. |
| `/graphics` | Eight pixel and animation programs, including Game of Life and Rule 30. |
| `/optimize` | Explained BF-to-BF transformations and full-state A/B comparison. |
| `/compiler` | Compilers from BF to C, Python and JavaScript, written in BF. The C one compiles itself. |
| `/self` | A BF self-interpreter written entirely in BF. |
| `/terminal` | Conversational BF programs with incremental input and explicit EOF. |
| `/reference` | Instructions, runnable recipes, interpreter differences and ASCII. |
| `/progress` | Achievements, streaks, export, import and reset of local progress. |

Arcade protocol: byte 12 starts a frame and the rest is text. The page sends one
byte per move, two for a cell (column and row), and one per tick for Snake and
Life, then draws the glyphs. The first byte of 2048, Minesweeper and the falling
blocks only picks one of several fixed starting states, since BF has no source of
randomness. The word of the day takes two bytes for the day number and five for each
guess; output without byte 12 continues the current screen. Today's guesses stay in
the browser and are never sent anywhere. Music protocol: pairs of bytes, a MIDI note
(0 is a rest) and a length in sixteenths.

The laboratory also supports reverse stepping, a timeline covering the latest
20,000 instructions, changed-cell highlighting and execution profiles for
instructions, nested loops and memory accesses. Undo restores input/output and
profiling counters as well as the tape. Editing code/input invalidates history.

The self-interpreter deliberately uses **16 virtual circular cells**, at most
**31 inner commands** and **128 input bytes**. It shares the outer two-million-step
budget. Completed output, virtual memory and pointer are checked against a
16-cell reference machine; an exhausted budget displays an explicit partial
result, never a substituted JavaScript result. Full BF source is 19,769 commands.

Graphics uses one output byte per grayscale pixel, row-major, with concatenated
frames: 1–32 × 1–32 pixels and 1–8 frames, at most 8,192 bytes. Source algorithms
compute the patterns in BF; Canvas only displays the resulting bytes. Playback
requires a click, stops when the tab is hidden, and honors reduced motion.

Optimization assumes the documented 8-bit cells, circular 30,000-cell tape and
zero-initialized memory. Rules remove redundant operations without introducing
extra instructions. A/B verification checks output bytes, the entire final tape,
pointer and consumed input. Passing supplied examples is not a proof for all
inputs; invalid programs and exhausted budgets are inconclusive.

Daily records store only numeric metrics, not source or input. Academy stores
only completed lesson IDs. Browser-local progress can be edited by the device
owner and is not used for a public leaderboard. Code-only links do not autorun.

## Languages

Romanian is the source language. `i18n/en.json` maps every visible text to
English, and `npm run build` generates `static/en/`, `templates/en/` and
`data/*.en.json` from it. The build fails if a text has no translation.
Do not edit the generated files. The twenty-four BF programs that print messages have
an English variant (`*-en.bf`), built from `tools/bf_english.py`. Pages link to
their other language through `hreflang` and the switch in the header.

Rebuild the committed BF artifacts with:

```sh
python tools/build_formatter.py
python tools/build_algorithms.py
python tools/build_self_interpreter.py
python tools/build_terminal.py
python tools/build_arcade.py
python tools/build_boards.py
python tools/build_blocks.py
python tools/build_word.py
python tools/build_compiler.py
python tools/build_studies.py
npm run build   # program data, English site, share cards and icons
node tools/render_games.mjs   # preview image of every game, from its real board
```

Generators run only during development. Generated `.bf` executes in the byte
machine; no Python/JavaScript algorithm callback produces its result. Python
checks ensure the committed BF artifacts exactly match these build tools.

The interactive terminal leaves its input stream open. A `,` instruction waits
without consuming steps when no bytes are available; explicit EOF closes the
stream and writes zero. Existing lab and batch runs retain immediate EOF.
Input is limited to 4,096 cumulative UTF-8 bytes, output to 64 KiB and execution
to two million instructions / ten seconds of active computation. Waiting for
the user consumes neither steps nor compute time. A separate watchdog terminates
an unresponsive Worker.

Decimal input accepts one to three ASCII digits in 0–255, terminated by LF or
EOF; invalid/overflowing lines are rejected in BF. The calculator asks for A,
operator and B on separate LF-terminated lines; +, - and * wrap modulo 256.
The guessing game has five attempts and a visible target of 37 in its source.
NUL is indistinguishable from EOF to the BF program. Code-only shares of known
examples use a program ID; custom sources use the bounded URL fragment. Neither
format includes input or runs automatically. Terminal source/input is not
persisted; only the last sixteen submitted chunks are displayed during a session.
See [the interactive delivery plan](docs/INTERACTIVE.md).
