#!/usr/bin/env bash
# Rebuild the encrypted inventory from the CSV + WordPress exports.
#
#   ./build.sh "/path/to/inventory.csv" [password]
#
# Password falls back to $REVIEW_PASSWORD. Nothing here writes the password to
# disk — it only derives the encryption key.
set -euo pipefail
cd "$(dirname "$0")"

CSV="${1:-}"
PASS="${2:-${REVIEW_PASSWORD:-}}"

if [[ -z "$PASS" ]]; then
  read -rsp "Review password: " PASS; echo
fi

python3 build_data.py ${CSV:+"$CSV"}
node encrypt.js "$PASS"

echo
echo "Done. Commit pdf-review/ and push — build/data.json stays local (.gitignore)."
