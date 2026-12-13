#!/bin/bash
# Builds Study Hub, runs it against a throwaway vault and profile (with one module,
# Public Policy, linked to its vault folder and holding a sample PDF), optionally drives the UI
# with a flow script, and saves a screenshot. Used by the /check-ui skill.
#
#   scripts/check-ui/run.sh <out.png> [flow name or path] [light|dark]
#
# Set CHECKUI_DIR to reuse a work folder (and its profile) between runs. By default each
# run starts fresh. Your real notes and app data are never touched.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$here/../.."
out="$1"
flow="${2:-}"
theme="${3:-system}"
work="${CHECKUI_DIR:-$(mktemp -d -t studyhub-checkui)}"
mkdir -p "$work"
[[ "$out" = /* ]] || out="$PWD/$out"

vault="$work/vault"
mkdir -p "$vault/Term 1/Law" "$vault/Term 3/Public Policy" "$vault/Term 3/Ethics" "$vault/French/Grammar" "$vault/AI" "$vault/.obsidian"
pdf="$work/Hood 1983 - The Tools of Government.pdf"
[ -f "$pdf" ] || (cd "$root" && npx electron "$here/make-pdf.js" "$pdf" >/dev/null 2>&1)
cat > "$work/fixture.json" <<JSON
{
  "modules": [{ "name": "Public Policy", "group": "Term 3", "notesFolder": "$vault/Term 3/Public Policy" }],
  "pdfs": [{ "module": "Public Policy", "path": "$pdf" }]
}
JSON

script=""
if [ -n "$flow" ]; then
  [ -f "$flow" ] || flow="$here/flows/$flow.js"
  script="$work/eval.js"
  cat "$here/helpers.js" "$flow" > "$script"
fi

# macOS stops painting a window that other windows cover, which made flows time out. These
# Chromium switches keep it painting (electron-vite passes them on to Electron).
export ELECTRON_CLI_ARGS='["--disable-backgrounding-occluded-windows","--disable-renderer-backgrounding","--disable-background-timer-throttling"]'

cd "$root"
STUDYHUB_USER_DATA="$work/profile" \
STUDYHUB_FIXTURE="$work/fixture.json" \
STUDYHUB_EVAL="$script" \
STUDYHUB_THEME="$theme" \
STUDYHUB_PICK_FOLDER="$vault" \
STUDYHUB_SCREENSHOT="$out" \
  npx electron-vite preview 2>&1 | grep -E '^\[(check-ui|page)' || true
echo "work folder: $work"
