#!/bin/bash
# Nightly PracticePedia snapshot run on the Mac mini, started by launchd
# about every hour. It does real work at most once a day, between 7 AM and
# 9 PM Mac time, so a Mac that was asleep or off catches up the next time it
# is on in that window.
#
# Each run: update the dedicated clone to the latest main branch, run
# `npm run snapshot`, and if any saved text changed, commit
# data/snapshots and push to main. Nothing else is committed or pushed.
#
# No secret is stored here or in the repo. Pushing uses the git credentials
# already set up on the Mac for the clone's remote (see README).

set -u

CLONE="${CITE_SNAPSHOT_CLONE:-$HOME/practicepedia-snapshots}"
STATE="$HOME/Library/Application Support/practicepedia-snapshot"
LOG_PREFIX="[cite-snapshot $(date '+%Y-%m-%d %H:%M:%S')]"
EARLIEST_HOUR="${CITE_SNAPSHOT_EARLIEST_HOUR:-7}"   # 7 AM
LATEST_HOUR="${CITE_SNAPSHOT_LATEST_HOUR:-21}"      # until 9 PM
MIN_GAP_HOURS="${CITE_SNAPSHOT_MIN_GAP_HOURS:-20}"
export SOURCE_MCP_USER_AGENT="${SOURCE_MCP_USER_AGENT:-PracticePedia (hello@practicepedia.ai; +https://practicepedia.ai)}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

log() { echo "$LOG_PREFIX $*"; }

mkdir -p "$STATE"

# Only between 7 AM and 9 PM Mac time.
hour=$((10#$(date +%H)))
if [ "$hour" -lt "$EARLIEST_HOUR" ] || [ "$hour" -ge "$LATEST_HOUR" ]; then
  exit 0
fi

# At most once a day: skip if the last good run was under 20 hours ago.
last_ok_file="$STATE/last_ok"
if [ -f "$last_ok_file" ] && [ "${1:-}" != "--now" ]; then
  last_ok=$(cat "$last_ok_file")
  now=$(date +%s)
  if [ $((now - last_ok)) -lt $((MIN_GAP_HOURS * 3600)) ]; then
    exit 0
  fi
fi

# One run at a time. A lock left by a run that was killed (e.g. power loss)
# is cleared after 3 hours.
lock="$STATE/lock"
if [ -d "$lock" ] && [ -n "$(find "$lock" -maxdepth 0 -mmin +180 2>/dev/null)" ]; then
  log "clearing a stale lock from an earlier run"
  rmdir "$lock" 2>/dev/null
fi
if ! mkdir "$lock" 2>/dev/null; then
  log "another run is in progress; skipping"
  exit 0
fi
trap 'rmdir "$lock"' EXIT

# Only ever work in the dedicated clone made by install.sh.
if [ ! -f "$CLONE/.practicepedia-snapshot-clone" ]; then
  log "no dedicated clone at $CLONE (run install.sh first)"
  exit 1
fi
cd "$CLONE" || exit 1

log "updating clone to origin/main"
if ! git fetch --quiet origin main; then
  log "git fetch failed (offline?); will try again next hour"
  exit 1
fi
git checkout --quiet main && git reset --quiet --hard origin/main || exit 1
lock_hash=$(shasum package-lock.json | cut -d' ' -f1)
if [ "$(cat "$STATE/lock_hash" 2>/dev/null)" != "$lock_hash" ] || [ ! -d node_modules ]; then
  log "installing packages (package-lock.json changed)"
  npm ci --no-audit --no-fund --silent || { log "npm ci failed"; exit 1; }
  echo "$lock_hash" > "$STATE/lock_hash"
fi

log "running npm run snapshot"
npm run --silent snapshot
status=$?
if [ "$status" -ne 0 ]; then
  log "snapshot reported no source succeeded (exit $status); nothing pushed"
  exit 1
fi

git add data/snapshots
if git diff --cached --quiet; then
  log "no text changed; nothing to push"
  date +%s > "$last_ok_file"
  exit 0
fi

git -c user.name="PracticePedia snapshot (Mac mini)" -c user.email="hello@practicepedia.ai" \
  commit --quiet -m "Cite snapshots $(date +%Y-%m-%d)"

# Push only the main branch. If main moved meanwhile, rebase the snapshot
# commit on top and try again (the commit only touches data/snapshots).
for attempt in 1 2 3 4; do
  if git push --quiet origin HEAD:main; then
    log "pushed snapshot commit $(git rev-parse --short HEAD) to main"
    date +%s > "$last_ok_file"
    exit 0
  fi
  log "push attempt $attempt failed; rebasing on origin/main"
  sleep $((attempt * 15))
  git fetch --quiet origin main && git rebase --quiet origin/main || { git rebase --abort 2>/dev/null; break; }
done
log "could not push; will try again next hour"
exit 1
