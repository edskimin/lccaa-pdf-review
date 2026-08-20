#!/usr/bin/env bash
# Rebuild the encrypted inventory.
#
#   ./build.sh                             # auto-find both CSVs in ~/Downloads
#   ./build.sh inventory.csv media.csv     # explicit paths
#
# Password comes from $REVIEW_PASSWORD or a prompt. Nothing here writes the
# password to disk — it only derives the encryption key.
set -euo pipefail
cd "$(dirname "$0")"

INVENTORY="${1:-}"   # page -> PDF links, with WordPress admin edit URLs
MEDIA="${2:-}"       # WordPress media-library export, for finding unlinked PDFs
PASS="${REVIEW_PASSWORD:-}"

if [[ -z "$PASS" ]]; then
  read -rsp "Review password: " PASS; echo
fi

python3 build_data.py ${INVENTORY:+"$INVENTORY"} ${MEDIA:+"$MEDIA"}
node encrypt.js "$PASS"

echo
echo "Done. Commit pdf-review/ and push — build/data.json stays local (.gitignore)."
