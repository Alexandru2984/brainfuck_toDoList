# Repository guidance

Brainfuck Lab is Flask + SQLite around a public browser Brainfuck machine and a
single private task workspace. Production: Cloudflare → Nginx → loopback
Gunicorn → `brainfuck-canary.service`. The Git root is `app/`.

## Checks

- `make PYTHON=./venv/bin/python check` and `python -m ruff format --check .`.
- `npm ci --ignore-scripts`, `npm test`, `npm run format:check`.
- `npm run test:browser` starts an isolated server/database on loopback 38173;
  ensure Python dependencies are on PATH. Never point browser tests at live data.
- Production Python is the absolute sibling path
  `/srv/canary/brainfuck.micutu.com/venv/bin/python`; the repo-local virtualenv in
  examples is for independent development.

## Structure

- `app.py`: routes, factory, SQLite migrations, revocable sessions, atomic
  throttle, CSRF, versioned Fernet storage, HTML sanitizer, headers, healthcheck.
- `bf_interpreter.py`: bounded byte-accurate server BF machine. Input/output
  strings represent Latin-1 bytes. Encode Unicode before calling it.
- `generate_login_bf.py`: sticky Brainfuck comparison of SHA-256 hex digests.
  Generated verifiers remain sensitive and must never be committed.
- `encrypt.bf`: +1 byte transform (obfuscation). The reverse transform also runs
  in BF. Unicode task text passes through escaped numeric entities.
- `format_task.bf`: BF HTML presentation, reproducibly generated with
  `python tools/build_formatter.py`. Allowlisted classes, no inline styles.
- `static/bf-vm.mjs`, `bf-worker.mjs`: bounded public browser execution; never
  expose a server route that executes arbitrary Brainfuck submissions.
- `static/programs/*.bf`: runnable sources; `catalog.mjs`: descriptions,
  challenges and expected outputs. Keep examples and cases verified together.
- `tests/`: Python regressions, Node byte-machine tests, Playwright user flows.

## Conventions and boundaries

Ruff line length 100 and double quotes; Prettier formats browser JS/CSS. Frontend
scripts and styles must be external; CSP excludes unsafe-inline/eval. Render
untrusted browser text with textContent/value, never innerHTML. Shared programs
are fragments, exclude input, and never autorun. Draft persistence is opt-in.

Task mutations are POST-only, `login_required` and CSRF protected. Never silently
continue after a BF transform or authenticated decryption failure. Initial legacy
storage migration is atomic; versioned rows must always authenticate. Metadata
(tags, due dates, status, order) is not encrypted; do not claim otherwise.

Preserve changes already in the working tree. Commit stages using the existing
owner identity, without agent attribution or Co-authored-by. Do not push or
rewrite public history without a separate instruction. Historical `login.bf`
contains an obsolete secret; do not print it. The current live password was
compared against historical verifiers in memory, without exposing values.

## Expanded learning tools

- `curriculum.mjs`, `academy.mjs`: twelve lessons; predictions and exercise
  cases execute in the Worker. Persist only completion IDs.
- `daily.mjs`: pure deterministic UTC puzzle and score functions;
  `daily-page.mjs`: UI and capped local numeric records, never source/input.
- `library-data.mjs`, `studies-data.mjs`: domains, maps and cases for forty-three
  programs. `turbo: true` marks sources beyond the reference step limit. Run
  `node tools/build_programs.mjs` after edits; `/programs/<id>` reads its JSON.
- `studio-worker.mjs`: bounded run/evaluate/compare/self jobs;
  `studio-common.mjs`: cancellation, watchdog, text-only rendering and share.
- `graphics.mjs`: numeric frame decoding/palettes only. BF produces pixel data.
- `optimizer.mjs`: conservative BF-to-BF rewrites. Comparisons must report
  timeout as inconclusive and compare full final state, not output alone.
- `self-interpreter.bf`: real sixteen-cell virtual BF machine. Never replace a
  failed outer execution with reference output. Keep the 31-command/128-byte
  inner limits and the two-million-step outer limit.
- `tools/bf_builder.py`, `build_algorithms.py`, `build_self_interpreter.py`:
  build-time assemblers; artifacts are committed and reproducibility-tested.
- `build_terminal.py`, `terminal-data.mjs`: five real BF conversational programs.
  Prompts, ASCII decimal validation, arithmetic and numeric output stay in BF.
- `terminal-session.mjs`, `terminal-worker.mjs`, `terminal-page.mjs`: incremental
  UTF-8 input, explicit EOF and bounded interactive execution. Never convert an
  empty open stream to zero. Waiting consumes no steps or active compute budget.
  Source fetches/imports must not overwrite subsequent edits or running code.

- `bf-turbo.mjs`: optimizing engine without history. Any change must keep output,
  steps, pointer and tape identical to `bf-vm.mjs` (`tests/turbo.test.mjs`).
- `build_arcade.py`, `arcade-*.mjs`: games in BF. Never move a rule, an opponent
  decision or a frame into JavaScript; the page draws glyphs and sends keys.
- `build_boards.py`: 2048, Minesweeper, Connect Four and Life. `Field` boards are
  walked by the pointer; slot 0 of every cell must be non-zero and the slot before
  the board zero. Test changes against the models in `tests/boards.test.mjs`.
- `build_blocks.py`: falling blocks. `blocks.test.mjs` compares every frame with a
  model; two banks of temporaries keep the source under 20,000 characters.
- `build_word.py`, `words.py`: 256 answers per language, stored as differences
  along a path of similar words. Changing a list changes the word of every day.
  Output without a form feed continues the current screen. `bf-word-v1` holds
  today's guesses and replays them; it is not part of the progress export.
- `arcade-data.mjs` also feeds `/arcade/<id>` through `data/games.json`.
- `build_compiler.py`: `bf-to-c.bf`, `bf-to-python.bf` and `bf-to-js.bf` from one
  builder. JavaScript only passes text in and out.
- `render_games.mjs`: `static/og/<id>.png`. Run it after adding or restyling a game.
- `convert.mjs`, `music.mjs`, `progress.mjs`: pure, DOM-free and tested in Node.
- `i18n/en.json`, `tools/build_english.mjs`: the English site is generated. Edit
  the Romanian source, add the translation, run `npm run build`; never edit
  `static/en/`, `templates/en/` or `*-en.bf`. A string used both as visible text
  and as program input is translated in both places, so keep them distinct.
- `tools/bf_english.py`: messages of the BF programs that print text.
- `trusted.mjs`: the only Trusted Types policy. Create Workers with `openWorker`.
- `sw.js`: public pages and versioned assets only, always fetched without cookies.
- `site_content.py`: public copy, `PUBLIC_STUDIOS`, recipes. Templates use
  `asset('file')`, never a bare `/static/` URL for scripts, styles or fonts.
- The CSP lives in `app.py` and is repeated in `deploy/nginx-…example`; a test
  keeps them equal. Challenge solutions stay in `tests/`, not in `static/`.
- `deploy/backup.py` runs from the live tree every night; `tools/check_live.py` runs
  hourly from GitHub. Both must keep working with the standard deployment layout.
- `/healthz` says only that maintenance is due; reasons stay in the log. Never let
  maintenance change its 200 status, because deploys wait for it.
- CI: keep the job names `python (…)`, `browser` and `dependencies`; branch
  protection requires them.

History is a bounded circular delta log. Undo must restore profiling, input and
output. Keep public educational routes GET-only and free of task DB queries.
New public pages belong in PUBLIC_STUDIOS and the public sitemap. Keep every
named stage committed with the owner's identity and no agent attribution.
