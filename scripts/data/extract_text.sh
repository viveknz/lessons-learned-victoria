#!/usr/bin/env bash
# Turns downloaded report PDFs into text files, one form feed per page, so page numbers can be checked.
#   scripts/data/extract_text.sh <folder of PDFs> data/reports
# Needs pdftotext (sudo apt install poppler-utils). The PDFs are not stored in this project.
set -euo pipefail
from=${1:?folder of PDFs}
to=${2:?folder for the text files}
mkdir -p "$to"
for pdf in "$from"/*.pdf; do
  # -layout keeps table columns apart, which make_actions.py depends on.
  pdftotext -layout "$pdf" "$to/$(basename "$pdf" .pdf).txt"
done
echo "$(ls "$to"/*.txt | wc -l) reports ready in $to"
