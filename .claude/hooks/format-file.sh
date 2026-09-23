#!/bin/bash
# PostToolUse hook: format the file Claude just wrote or edited with Prettier.
# Claude Code sends the tool call as JSON on stdin; we read the file path from it.
file=$(jq -r '.tool_input.file_path // empty')
[ -z "$file" ] && exit 0
case "$file" in
  *.ts|*.tsx|*.js|*.mjs|*.json|*.css|*.md|*.html|*.yml|*.yaml)
    npx --no-install prettier --write --log-level warn "$file" ;;
esac
exit 0
