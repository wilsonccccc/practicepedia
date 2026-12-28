#!/bin/bash
# Sets up the nightly PracticePedia snapshot job on this Mac (run as the
# logged-in user, not with sudo). Safe to run again.
#
#   bash install.sh             # set up and start the job
#   bash install.sh --uninstall # stop the job (leaves the clone and logs)
#
# What it does:
#   1. checks Node 20+ and git
#   2. clones nagax-k/practicepedia, branch main, into
#      ~/practicepedia-snapshots (a clone used only by this job)
#   3. checks that this Mac's GitHub login can reach the repo and push to
#      main (a dry run, nothing is sent); stops here if it can't
#   4. installs the job's packages (npm ci at the repository root)
#   5. installs a LaunchAgent that checks every hour and runs the snapshot at
#      most once a day between 7 AM and 9 PM
# It creates no credentials and changes no system settings. Pushing uses the
# GitHub login this Mac already has for git over HTTPS.

set -eu

LABEL="ai.practicepedia.snapshot"
CLONE="${CITE_SNAPSHOT_CLONE:-$HOME/practicepedia-snapshots}"
REMOTE="${CITE_SNAPSHOT_REMOTE:-https://github.com/nagax-k/practicepedia.git}"
AGENT="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG="$HOME/Library/Logs/practicepedia-snapshot.log"
HERE="$(cd "$(dirname "$0")" && pwd)"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

if [ "${1:-}" = "--uninstall" ]; then
  launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
  echo "Stopped $LABEL. You can delete $AGENT and $CLONE yourself if you no longer need them."
  exit 0
fi

[ "$(id -u)" -ne 0 ] || { echo "Run as your own user, not with sudo."; exit 1; }
command -v git >/dev/null || { echo "git is missing (xcode-select --install)."; exit 1; }
command -v node >/dev/null || { echo "Node is missing (brew install node)."; exit 1; }
major=$(node -p 'process.versions.node.split(".")[0]')
[ "$major" -ge 20 ] || { echo "Node 20 or newer is needed (found $(node -v))."; exit 1; }

if [ ! -d "$CLONE/.git" ]; then
  echo "Cloning $REMOTE (branch main) into $CLONE"
  git clone --branch main --single-branch "$REMOTE" "$CLONE"
fi
touch "$CLONE/.practicepedia-snapshot-clone"
git -C "$CLONE" fetch --quiet origin main
git -C "$CLONE" checkout --quiet main
git -C "$CLONE" reset --quiet --hard origin/main

echo "Checking that this Mac's GitHub login can reach the repo"
if ! GIT_TERMINAL_PROMPT=0 git -C "$CLONE" ls-remote --exit-code --quiet origin main >/dev/null; then
  echo "This Mac can't read $REMOTE with its GitHub login. Sign in (gh auth login, then gh auth setup-git) and run install.sh again."
  exit 1
fi
echo "Checking that it can push to the main branch (dry run, nothing is sent)"
if ! GIT_TERMINAL_PROMPT=0 git -C "$CLONE" push --dry-run --quiet origin HEAD:main; then
  echo "This Mac's GitHub login can't push to main on $REMOTE. Nothing was scheduled."
  exit 1
fi
echo "Push check passed."

(cd "$CLONE" && npm ci --no-audit --no-fund --silent)

mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
RUN="$CLONE/ops/mac-mini/run-snapshot.sh"
sed -e "s#__RUN_SCRIPT__#$RUN#" -e "s#__LOG__#$LOG#" "$HERE/$LABEL.plist.template" > "$AGENT"
plutil -lint "$AGENT" >/dev/null

launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$AGENT"

echo "Installed. The job checks every hour and runs once a day between 7 AM and 9 PM."
echo "Run one now:   bash \"$RUN\" --now"
echo "Watch the log: tail -f \"$LOG\""
