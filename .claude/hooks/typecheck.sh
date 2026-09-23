#!/bin/bash
# Stop hook: when Claude finishes a turn, typecheck the project if any TypeScript changed.
# Exit code 2 sends the errors back to Claude, so it keeps going and fixes them.
cd "$CLAUDE_PROJECT_DIR" || exit 0
input=$(cat)
# Don't loop forever: if this stop was already triggered by this hook, let it through.
[ "$(echo "$input" | jq -r '.stop_hook_active')" = "true" ] && exit 0
changed=$(git status --porcelain -- '*.ts' '*.tsx' 2>/dev/null)
[ -z "$changed" ] && exit 0
if ! out=$(npm run --silent typecheck 2>&1); then
  echo "Typecheck failed — fix these before finishing:" >&2
  echo "$out" | grep -E 'error TS' | head -30 >&2
  exit 2
fi
exit 0
