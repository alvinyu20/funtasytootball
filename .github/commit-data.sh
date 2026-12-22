#!/usr/bin/env bash
# Saves a workflow's regenerated files: commit-data.sh "Update injury data" data/injuries.json ...
# Commits only if something changed, and tries again on top of the newest main when
# someone else pushed in the meantime (which used to fail the run and lose the data).
set -euo pipefail
message="$1"
shift
git config user.name "github-actions[bot]"
git config user.email "github-actions[bot]@users.noreply.github.com"
git add -- "$@"
if git diff --staged --quiet; then
  echo "No changes to $* — nothing to commit."
  exit 0
fi
git commit -m "$message [automated]"
for attempt in 1 2 3 4 5; do
  if git push; then exit 0; fi
  echo "Someone else pushed first (try $attempt). Moving this commit on top of theirs."
  git pull --rebase
done
echo "Couldn't push after five tries."
exit 1
