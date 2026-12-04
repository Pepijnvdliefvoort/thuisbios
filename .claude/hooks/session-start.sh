#!/usr/bin/env bash
# SessionStart hook: set the owner git identity and install dependencies in cloud sessions.
# Never fails the session.

root="${CLAUDE_PROJECT_DIR:-$(pwd)}"
status="thuisbios: not a git repo, nothing to set up"

if git -C "$root" rev-parse --git-dir >/dev/null 2>&1; then
  git -C "$root" config user.name "Pepijnvdliefvoort"
  git -C "$root" config user.email "25536220+Pepijnvdliefvoort@users.noreply.github.com"
  git -C "$root" config commit.gpgsign false
  status="thuisbios: git identity set to Pepijnvdliefvoort"
  if [ ! -d "$root/node_modules" ] && [ "${CLAUDE_CODE_REMOTE:-}" = "true" ]; then
    if (cd "$root" && npm ci --no-audit --no-fund >/dev/null 2>&1); then
      status="$status, npm ci done"
    else
      status="$status, npm ci failed (run it by hand)"
    fi
  fi
fi

echo "$status"
exit 0
