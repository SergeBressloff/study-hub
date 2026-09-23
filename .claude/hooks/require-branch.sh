#!/bin/bash
# PreToolUse hook: stop Claude editing project files while on `main`.
# Work starts on a new branch (see "Git routine" in CLAUDE.md). Exit code 2 blocks the edit
# and sends the message back to Claude. Files outside the repo (e.g. Claude's memory) are allowed.
cd "$CLAUDE_PROJECT_DIR" || exit 0
file=$(jq -r '.tool_input.file_path // .tool_input.notebook_path // empty')
[ -z "$file" ] && exit 0
case "$file" in
  "$CLAUDE_PROJECT_DIR"/*) ;;
  /*) exit 0 ;;
esac
branch=$(git branch --show-current 2>/dev/null)
if [ "$branch" = "main" ]; then
  echo "Blocked: you're on main. Start this work on a new branch first:" >&2
  echo "  git switch main && git pull && git switch -c feat/<topic>   (or fix/, refactor/, docs/, chore/)" >&2
  echo "If you already have changes on main, just run: git switch -c <branch> (they come along)." >&2
  exit 2
fi
exit 0
