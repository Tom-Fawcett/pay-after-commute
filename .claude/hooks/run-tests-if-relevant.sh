#!/usr/bin/env bash
# PostToolUse hook: runs `npm test` after Edit/Write touches calculator
# logic or its tests, so a broken assertion surfaces immediately instead
# of at the next manual check.
set -euo pipefail

input=$(cat)
file_path=$(echo "$input" | jq -r '.tool_input.file_path // empty')

if [[ -z "$file_path" ]]; then
  exit 0
fi

case "$file_path" in
  */js/*.js|*/tests/*.test.js)
    cd "${CLAUDE_PROJECT_DIR:-.}"
    npm test
    ;;
  *)
    exit 0
    ;;
esac
