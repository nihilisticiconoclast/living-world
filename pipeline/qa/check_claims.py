"""Validate data/claims.csv.

Checks columns (exact order), allowed values, unique ids, required fields, and
recomputes every `derived` row from the rows it depends on. Exits 1 on any
failure, printing one line per problem.

Run from the repository root:
    python3 -I pipeline/qa/check_claims.py [path/to/claims.csv]
"""

from __future__ import annotations

import csv
import re
import sys
from pathlib import Path

COLUMNS = [
    "claim_id", "act", "claim_type", "headline", "after_cutoff", "claim_text",
    "value", "unit", "measure", "cited_source",
    "source_url", "source_title", "source_type", "locator", "quote",
    "value_found", "source_measure", "match", "confidence", "notes",
    "status", "corrected_value", "review_notes",
]
REQUIRED = COLUMNS[:10]
ALLOWED = {
    "act": {"global", "I", "II", "III", "IV"},
    "claim_type": {"value", "count", "date", "spec", "rank", "text", "derived"},
    "headline": {"y", "n"},
    "after_cutoff": {"y", "n", "unknown"},
    "source_type": {"", "paper", "dataset", "agency_release", "official_spec", "other"},
    "match": {"", "yes", "partial", "no", "not_found"},
    "confidence": {"", "high", "medium", "low"},
    "status": {"", "verified", "corrected", "unsupported", "dropped"},
}
ID_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")

# The derived rows and how to recompute them. Each returns the list of values
# the row should state, in order. Inputs are read from claims.csv, never typed
# here, except physical constants of the formula itself (minutes in a year,
# square metres in a hectare). The bus weight comes from `bus-unladen-weight`.
MINUTES_PER_YEAR = 365 * 24 * 60
M2_PER_HA = 10_000


def _num(text: str) -> float:
    m = re.search(r"-?[\d,]*\.?\d+", text.replace("−", "-"))
    if not m:
        raise ValueError(f"no number in {text!r}")
    return float(m.group(0).replace(",", ""))


def _nums(text: str) -> list[float]:
    return [float(x.replace(",", "")) for x in re.findall(r"\d[\d,]*\.?\d*", text)]


DERIVED = {
    "wytham-tls-to-allometric-ratio": (
        lambda v: [v("wytham-agb-tls") / v("wytham-agb-allometric")], 2),
    "wytham-buses-tls": (
        lambda v: [v("wytham-agb-tls") / v("bus-unladen-weight")], 1),
    "wytham-buses-allometric": (
        lambda v: [v("wytham-agb-allometric") / v("bus-unladen-weight")], 1),
    "eu-sink-decline-pct": (
        lambda v: [100 * (v("eu-sink-2010") - v("eu-sink-2030-projected")) / v("eu-sink-2010"),
                   100 * (v("eu-sink-2030-target") - v("eu-sink-2030-projected")) / v("eu-sink-2030-target")], 0),
    "tropical-primary-loss-pitches-per-minute": (
        lambda v, n=None: [v("tropical-primary-loss-2025") * 1e6 * M2_PER_HA
                           / (v.pitch_area()) / MINUTES_PER_YEAR], None),
}


def check(path: Path) -> list[str]:
    problems: list[str] = []
    with path.open(encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        header = reader.fieldnames or []
        rows = list(reader)

    if header != COLUMNS:
        problems.append(f"columns differ from schema: got {header}")
        return problems

    seen: dict[str, int] = {}
    for i, r in enumerate(rows, start=2):
        cid = r["claim_id"]
        if not ID_RE.match(cid):
            problems.append(f"line {i}: bad claim_id {cid!r}")
        if cid in seen:
            problems.append(f"line {i}: duplicate claim_id {cid!r} (first on line {seen[cid]})")
        seen[cid] = i
        for col in REQUIRED:
            if not r[col].strip():
                problems.append(f"line {i} {cid}: empty required column {col}")
        for col, allowed in ALLOWED.items():
            if r[col] not in allowed:
                problems.append(f"line {i} {cid}: {col}={r[col]!r} not in {sorted(allowed)}")
        if r["status"] == "corrected" and not r["corrected_value"].strip():
            problems.append(f"line {i} {cid}: status corrected but corrected_value empty")
        if r["claim_type"] == "derived" and r["status"]:
            problems.append(f"line {i} {cid}: derived rows carry no status (they're checked by recomputation, and a status would leak them into sources.json)")
        if r["claim_type"] == "derived" and not r["measure"].startswith("derived:"):
            problems.append(f"line {i} {cid}: derived row's measure must start 'derived:'")
        if len(r["quote"].split()) > 15:
            problems.append(f"line {i} {cid}: quote longer than 15 words")

    by_id = {r["claim_id"]: r for r in rows}

    class V:
        def __call__(self, cid: str) -> float:
            row = by_id[cid]
            src = row["corrected_value"] if row["status"] == "corrected" else row["value"]
            return _num(src)

        def pitch_area(self) -> float:
            row = by_id["football-pitch-dimensions"]
            a, b = _nums(row["corrected_value"] if row["status"] == "corrected" else row["value"])[:2]
            return a * b

    v = V()
    derived_rows = {cid for cid, r in by_id.items() if r["claim_type"] == "derived"}
    for cid in sorted(derived_rows - DERIVED.keys()):
        problems.append(f"{cid}: derived row has no recomputation rule in check_claims.py")
    for cid, (fn, places) in DERIVED.items():
        if cid not in by_id:
            problems.append(f"{cid}: recomputation rule exists but row is missing")
            continue
        try:
            expected = fn(v)
        except (KeyError, ValueError) as e:
            problems.append(f"{cid}: cannot recompute ({e})")
            continue
        stated = _nums(by_id[cid]["value"])
        if len(stated) != len(expected):
            problems.append(f"{cid}: states {len(stated)} values, rule gives {len(expected)}")
            continue
        for s, e in zip(stated, expected):
            if places is None:  # "more than N"
                if not e > s:
                    problems.append(f"{cid}: states more than {s}, recomputed {e:.2f}")
            elif round(e, places) != s:
                problems.append(f"{cid}: states {s}, recomputed {e:.{places + 2}f} -> {round(e, places)}")
    return problems


def main() -> int:
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("data/claims.csv")
    problems = check(path)
    for p in problems:
        print("FAIL", p)
    if not problems:
        with path.open(encoding="utf-8") as f:
            n = sum(1 for _ in f) - 1
        print(f"OK {path}: {n} rows, {len(DERIVED)} derived rows recomputed")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
