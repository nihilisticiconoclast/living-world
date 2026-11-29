"""P1-03 fact-check report: counts used to score H1-H6 in docs/HYPOTHESES.md.

Grain: one line per count; every count is over the non-derived rows of
data/claims.csv (derived rows carry no status and are checked by
check_claims.py recomputation). An empty status is reported as "open".

Run as: python3 -I pipeline/qa/p1_03_report.py
"""
import csv
import sys
from collections import Counter
from pathlib import Path

CSV = Path("data/claims.csv")

# Peer-reviewed papers published before 2025 (H3). Preprints and 2026 papers excluded.
PRE_2025_PAPERS = {
    "https://doi.org/10.1038/s41586-024-07602-x": "Pan et al. 2024",
    "https://doi.org/10.3389/ffgc.2019.00032": "Shenkin et al. 2019",
    "https://doi.org/10.1002/2688-8319.12197": "Calders et al. 2022",
    "https://doi.org/10.1098/rstb.2012.0295": "Lewis et al. 2013",
    "https://doi.org/10.1007/s001900050278": "Moritz 2000",
    "https://doi.org/10.1559/152304000783547939": "Kessler 2000",
}
FAILED = ("corrected", "unsupported", "dropped")


def fmt(c: Counter) -> str:
    return ", ".join(f"{k} {c[k]}" for k in sorted(c))


def main() -> int:
    if not CSV.exists():
        print(f"FAIL {CSV} not found (run from repo root)", file=sys.stderr)
        return 1
    rows = [r for r in csv.DictReader(CSV.open(newline="")) if r["claim_type"] != "derived"]
    st = lambda r: r["status"] or "open"

    print(f"non-derived rows: {len(rows)}")
    print(f"status: {fmt(Counter(st(r) for r in rows))}")
    print(f"open: {', '.join(sorted(r['claim_id'] for r in rows if not r['status'])) or 'none'}")

    print("\nP1-02 match -> P1-03 status (H6 spot-check)")
    for m in sorted({r["match"] for r in rows}):
        print(f"  {m}: {fmt(Counter(st(r) for r in rows if r['match'] == m))}")

    for label, keep in (("after_cutoff = y", {"y"}), ("after_cutoff in {y, unknown}", {"y", "unknown"})):
        sub = [r for r in rows if r["after_cutoff"] in keep]
        bad = sum(st(r) in FAILED for r in sub)
        print(f"\nH2 {label}: n {len(sub)}; {fmt(Counter(st(r) for r in sub))}; failed {bad}")

    sub = [r for r in rows if r["source_url"] in PRE_2025_PAPERS]
    ok = sum(st(r) == "verified" for r in sub)
    resolved = sum(st(r) != "open" for r in sub)
    print(f"\nH3 pre-2025 peer-reviewed: n {len(sub)}; verified {ok}; resolved {resolved}")
    for url, name in PRE_2025_PAPERS.items():
        print(f"  {name}: {fmt(Counter(st(r) for r in sub if r['source_url'] == url))}")

    print("\nH5 verified-as-stated rate by claim_type (resolved rows only)")
    for t in sorted({r["claim_type"] for r in rows}):
        res = [r for r in rows if r["claim_type"] == t and r["status"]]
        v = sum(r["status"] == "verified" for r in res)
        print(f"  {t}: {v}/{len(res)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
