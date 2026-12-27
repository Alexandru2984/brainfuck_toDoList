# Operations

## Deployment boundaries

Only this application's service, environment settings and Nginx vhost are in
scope. Do not reload unrelated application services. The live Nginx vhost is
`/etc/nginx/sites-available/brainfuck.micutu.com-canary`; the systemd unit is
`/etc/systemd/system/brainfuck-canary.service`. Existing origin guards and TLS
certificate renewal remain required. The global Cloudflare IP list is managed
separately; the app trusts one Nginx-normalized X-Forwarded-For hop.

## Push-triggered deployment

A push to `main` calls the host webhook, whose worker runs `deploy/deploy.sh` from
the live working tree. The script waits up to 12 minutes for a green `CI` run on
exactly that commit, fast-forwards, restarts `brainfuck-canary` and checks
`/healthz`. A green pull request run counts when its head is the pushed commit. A
failed, missing or unreachable result leaves production unchanged. A push made
during the wait replaces the commit being waited for.

```sh
systemctl status webhook-deploy@brainfuck           # result of the last deploy
sudo systemctl start webhook-deploy@brainfuck       # try again, after a CI re-run
```

The script does not touch Nginx or systemd. Python packages follow the lock on their
own: every start of `brainfuck-canary` first starts `brainfuck-packages.service`,
which compares the virtualenv with the root-owned `/usr/local/etc/brainfuck-requirements.lock`. An administrator must install the reviewed dependency lock with `sudo install -o root -g root -m 0600 requirements.txt /usr/local/etc/brainfuck-requirements.lock` when dependencies change. When a version differs, it
installs the lock with hashes, from wheels only. If that fails, the site starts with
the packages it has and reports maintenance.

```sh
journalctl -u brainfuck-packages -n 20
```

To roll back, revert the commit and push; the same hook deploys the revert once CI
is green. If that wait is not acceptable, run `git merge --ff-only origin/main` in
the live tree after pushing the revert and restart the service by hand.
Sessions created before 23 December 2026 end once, because the cookie was renamed.

## Backup and restore

`brainfuck-backup.timer` runs `deploy/backup.py` every day around 04:50. It copies
the database through SQLite's backup API, restores the copy in a temporary folder
and starts the current release on it, which authenticates every encrypted task.
Only then is it kept, as `/srv/backups/brainfuck/todos-<UTC time>.db` with mode 600.
Copies older than 14 days are removed after a successful run, never after a
failed one. The script opens the live database read-only, and the unit has no
network.

```sh
systemctl list-timers brainfuck-backup.timer
sudo systemctl start brainfuck-backup             # back up now
journalctl -u brainfuck-backup -n 5               # backup=… tasks=… restore=ok
```

To restore, move the current database aside together with its `-wal` and `-shm`
files. Leftovers from another copy can corrupt the restored one.

```sh
sudo systemctl stop brainfuck-canary
cd /srv/canary/brainfuck.micutu.com/state
mkdir -m 700 before-restore && mv todos.db* before-restore/
install -m 600 /srv/backups/brainfuck/todos-<UTC time>.db todos.db
sudo systemctl start brainfuck-canary
curl --fail https://brainfuck.micutu.com/healthz
```

After each good backup, `brainfuck-offsite.service` copies it to an encrypted rclone
remote, under `apps/brainfuck.micutu.com`. It then downloads every copy again,
compares it with the local one and removes remote copies older than 30 days. The
unit reads the operator's rclone configuration only while it runs.

```sh
journalctl -u brainfuck-offsite -n 5              # 0 differences found
rclone copy <remote>:apps/brainfuck.micutu.com/todos-<UTC time>.db .
```

Local copies cover mistakes and corruption, the remote ones the loss of the server.
After such a loss, two things must come from somewhere else: the keys in
`/etc/brainfuck/brainfuck.env`, and the rclone configuration, which holds the
passwords of the encrypted remote. Keep both in the operator's secure storage.
Never add keys or database files to Git.

The last step of a good run is the timestamp of `/var/lib/brainfuck-offsite/verified`.
When it is more than 30 hours old, or the installed packages differ from the lock,
`/healthz` answers `"maintenance": "due"` and still returns 200, because the site
works. The `Monitor` workflow then fails, and GitHub emails the owner of the
repository. The reasons are only in the server's log, never in the public answer:

```sh
journalctl -u brainfuck-canary | grep maintenance_due | tail -1
```

To install the units after changing the examples in `deploy/`, with the name of the
remote filled in:

```sh
install -d -m 700 /srv/backups/brainfuck
for unit in service timer; do
  sudo install -m 644 deploy/brainfuck-backup.$unit.example \
    /etc/systemd/system/brainfuck-backup.$unit
done
sed 's/encrypted-remote:/<remote>:/' deploy/brainfuck-offsite.service.example |
  sudo tee /etc/systemd/system/brainfuck-offsite.service >/dev/null
sudo install -o root -g root -m 0600 requirements.txt /usr/local/etc/brainfuck-requirements.lock
sudo install -m 644 deploy/brainfuck-packages.service.example \
  /etc/systemd/system/brainfuck-packages.service
sudo systemctl daemon-reload
sudo systemctl enable --now brainfuck-backup.timer
```

`brainfuck.service.example` names the marker in `BRAINFUCK_BACKUP_MARKER`. Without
that variable the age of the backup is not checked, so run one good backup first and
add the variable after it.

Test restore in a temporary database with the same encryption keys and the
matching code. Verify `PRAGMA integrity_check`, successful authenticated
migration, task counts and exports in the isolated instance. Do not remove an
old encryption key just because a new key has been configured: valid existing
rows are not automatically rotated. A lost key cannot be recovered by changing
the session secret.

Schema additions are backward-readable, but new `bf1:` ciphertext and sessions
require this release. **Do not roll code back across the storage migration alone.**
Restore the matching pre-migration database with the prior code and prior
cryptography version. Before any restore, preserve a fresh snapshot of current
state; replay newer user changes deliberately to avoid data loss.

## Detection and incident response

HTML uses `Cache-Control: no-store, no-transform`, which prevents Cloudflare
Web Analytics and JavaScript Detections from injecting code into documents.
This preserves the editor's strict CSP and avoids third-party scripts accessing
code/input fields. Zone WAF rules were not changed. Robots and sitemap are
served without no-transform, preserving the existing managed crawler policy.
Nginx hides upstream copies of the security headers and emits a single policy;
the app still protects direct loopback responses.

Provider references: [Cloudflare Web Analytics injection](https://developers.cloudflare.com/web-analytics/faq/)
and [JavaScript Detections](https://developers.cloudflare.com/cloudflare-challenges/challenge-types/javascript-detections/).

- The `Monitor` workflow checks the public site from GitHub every hour: health,
  main pages, stylesheet, CSP, sitemap, and that `/tasks` still asks for a login.
  An expired certificate fails it too. After a push to `main` passes CI, it waits
  up to 15 minutes until the site serves the static files of that commit. A run
  fails after three attempts, and GitHub emails the owner if Actions notifications
  are enabled. A change without static files cannot be told apart from the
  previous version. GitHub pauses schedules after 60 days without repository
  activity. Run it by hand with
  `python tools/check_live.py https://brainfuck.micutu.com`.
- Count `failed_login` and `login_locked` events by normalized client IP over a
  five-minute window; investigate sustained lockouts and distributed attempts.
- Alert immediately on `storage_integrity_error`, repeated service restarts, or
  sustained 5xx in the dedicated Nginx access/error logs and systemd journal.
- Log retention, access control and off-host delivery must be configured at host
  level. Do not include task content, passwords, cookies or form bodies in logs.

On suspected unauthorized access: restrict this vhost, preserve logs and a
consistent DB snapshot, rotate the password and session secret, and restart the
app. Password rotation invalidates prior authentication versions. Keep the
storage key until an authenticated, tested rotation is complete. Assess actual
exposed data before deciding on notifications; this repo does not establish a
regulatory notification process.

On failed integrity validation: stop writes, restore the correct key set, verify
a copy, then restart this service. Never replace authentication failures with
plaintext fallback. The local regressions exercise wrong keys without writes
and cookie replay after logout; production alert delivery has not been tested.

## Verification commands

```sh
sudo nginx -t
sudo systemctl status brainfuck-canary --no-pager
curl --fail https://brainfuck.micutu.com/healthz
curl --head https://brainfuck.micutu.com/lab
curl --head https://brainfuck.micutu.com/tasks
```

A healthy `/healthz` is 200; anonymous `/tasks` redirects to login. `/lab` is
public and `/tasks`, login and exports send noindex and no-store headers.
Browser code runs locally and makes no execution requests to the VPS.

## Educational expansion boundaries

All educational pages are GET-only and never query private task content or
execute submitted programs on the server. Browser jobs use bounded Workers and
an eight-second watchdog; editor runs retain their ten-second watchdog. There
are no new production dependencies, migrations, accounts or vendors.

The VM keeps at most 20,000 reverse deltas, not full-tape snapshots per step.
Profiling arrays are bounded by tape/source limits. Comparisons allow eight
inputs of 512 UTF-8 bytes each, 500,000 steps and 4 KiB output per program/case.
Frame dimensions are checked before allocation; output is numeric pixel data,
not markup. Self-interpreter limits apply before executing the outer BF source.

The daily puzzle uses the UTC date. Records are local numeric data and do not
establish competitive identity. HTML remains no-store/no-transform; the new
public URLs are canonical and listed in the sitemap. The private workspace
continues to require login and remains noindex.

The interactive terminal runs in its own Worker with the same source, input,
output, tape and step caps. Its ten-second active-compute budget excludes input
waiting; a twelve-second response watchdog terminates an unresponsive Worker.
Input is cumulative across submissions, EOF is explicit, and source/input is
never persisted or sent to an execution endpoint. The visible input log retains
at most sixteen submissions. Snapshot previews cap output at 8 KiB; binary
downloads retrieve at most 64 KiB from the Worker. Stopping releases the Worker;
after stopping a truncated run, only its preview remains available.

The terminal adds no Python or npm dependency and no schema/environment/vhost
change. Deployment requires restarting only `brainfuck-canary` so its route
registry includes `/terminal`. Nginx and Cloudflare configuration remain unchanged.

## Production runtime identity

Provision `svc-brainfuck` as a non-login system user. Grant it read/write access to the existing state directory with an ACL, and preserve the existing `micu` backup identity and its database access. The health marker under `/var/lib/brainfuck-offsite/verified` needs a read ACL for the runtime user.
