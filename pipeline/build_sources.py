#!/usr/bin/env python3
"""Generate src/lib/data/sources.json from the verified rows of data/claims.csv.

Run from the repo root:  python3 -I pipeline/build_sources.py
Standard library only.
"""

import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CLAIMS = ROOT / "data" / "claims.csv"
OUT = ROOT / "src" / "lib" / "data" / "sources.json"

INCLUDED = ("verified", "corrected")


def as_number(text):
    """Return a JSON number if the value parses as one (after stripping
    thousands commas), otherwise the original string."""
    cleaned = text.strip().replace(",", "")
    try:
        return int(cleaned)
    except ValueError:
        pass
    try:
        return float(cleaned)
    except ValueError:
        return text


def main():
    with open(CLAIMS, encoding="utf-8", newline="") as f:
        rows = [r for r in csv.DictReader(f) if r["status"] in INCLUDED]

    sources = {}
    for r in rows:
        raw = r["corrected_value"] if r["status"] == "corrected" else r["value"]
        sources[r["claim_id"]] = {
            "act": r["act"],
            "text": r["claim_text"],
            "value": as_number(raw),
            "unit": r["unit"],
            "measure": r["measure"],
            "source": {
                "title": r["source_title"],
                "url": r["source_url"],
                "locator": r["locator"],
            },
        }

    OUT.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(sources, f, ensure_ascii=False, indent=2, sort_keys=True)
        f.write("\n")


if __name__ == "__main__":
    main()
