#!/usr/bin/env bash
# Deploy origin/main once CI is green for exactly that commit. The webhook worker
# runs the copy already in production, so a push cannot weaken its own gate.
set -euo pipefail

unit=brainfuck-canary.service
health_url=http://127.0.0.1:34623/healthz
runs_url=https://api.github.com/repos/Alexandru2984/brainfuck_toDoList/actions/workflows/ci.yml/runs
polls=24 # every 30 s; the worker is killed after 20 minutes

refuse() {
    printf 'Not deployed: %s\n' "$1" >&2
    exit 1
}

# Prints success, failure or pending. Network errors and cancelled runs count as
# pending, so an unknown state is never deployed.
ci_state() {
    curl -fsS --max-time 15 "$runs_url?head_sha=$1" | jq -er --arg sha "$1" '
        [.workflow_runs[] | select(.head_sha == $sha) | .conclusion // "pending"]
        | if any(. == "success") then "success"
          elif length == 0 or any(. == "pending" or . == "cancelled") then "pending"
          else "failure" end'
}

main() {
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
    local revision='' state=pending

    # Fetch on every poll: systemd drops a second webhook while this one waits.
    for ((poll = 0; poll < polls; poll++)); do
        ((poll == 0)) || sleep 30
        git fetch --quiet origin main || continue
        revision=$(git rev-parse refs/remotes/origin/main)
        state=$(ci_state "$revision") || state=pending
        [[ "$state" == pending ]] || break
    done
    [[ "$state" == success ]] || refuse "CI is $state for ${revision:-an unknown commit}"

    # Run the tested commit and nothing else.
    [[ -z "$(git status --porcelain --untracked-files=no)" ]] || refuse "the checkout has local changes"
    git merge --ff-only --quiet "$revision"
    [[ "$(git rev-parse HEAD)" == "$revision" ]] || refuse "the checkout has commits that are not on origin/main"
    systemctl --no-ask-password restart -- "$unit"
    for ((attempt = 0; attempt < 20; attempt++)); do
        sleep 1
        if curl -fsS --max-time 3 "$health_url" >/dev/null 2>&1; then
            printf '[%s] Deploy OK: %s\n' "$(date --iso-8601=seconds)" "$revision"
            return
        fi
    done
    printf 'Deployed %s, but %s is not healthy\n' "$revision" "$unit" >&2
    exit 1
}

main "$@"
