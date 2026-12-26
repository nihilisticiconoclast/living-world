#!/usr/bin/env python3
"""Build "Eight thousand rings" (P7-06): 7,980 annual rings from Methuselah Walk, California.

Fetches and verifies the NOAA/ITRDB CA535 bristlecone pine chronology (D. A. Graybill,
6001 BC to AD 1979), validates the candidate tree-ring-dated events in
data/research/ring_dates.csv, and writes:
  - static/data/eight_thousand_rings.json
  - static/data/MANIFEST.json (one updated entry)
  - src/lib/data/eight_thousand_rings.json (figures that prose will quote)

Year-numbering convention:
  The source file uses astronomical year numbering with a year 0, where year 0 is 1 BC,
  -1 is 2 BC, -2048 is 2049 BC, and -6000 is 6001 BC.

Run from the repo root:
    python3 -I pipeline/eight_thousand_rings.py            # fetch, verify, build
    python3 -I pipeline/eight_thousand_rings.py --check    # rebuild in memory; exit 1 if any file differs

Standard library only.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import shlex
import subprocess
import sys
import time
import urllib.error
import urllib.request
from decimal import Decimal, InvalidOperation
from pathlib import Path
from statistics import median
from typing import Any, NoReturn

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "pipeline" / "raw" / "rings"
RAW_NAME = "ca535-crn-noaa.txt"
RAW_URL = (
    "https://www.ncei.noaa.gov/pub/data/paleo/treering/chronologies/"
    "northamerica/usa/ca535-crn-noaa.txt"
)
RAW_BYTES = 126_605
RAW_MD5 = "41eb26e9ccae1e8ee4b0bbe37c386246"
USER_AGENT = "heartwood-pipeline/1.0 (+https://github.com/nihilisticiconoclast/living-world)"

DATA_DIR = ROOT / "static" / "data"
OUT_RINGS = DATA_DIR / "eight_thousand_rings.json"
MANIFEST = DATA_DIR / "MANIFEST.json"
OUT_FACTS = ROOT / "src" / "lib" / "data" / "eight_thousand_rings.json"
DATES_CSV = ROOT / "data" / "research" / "ring_dates.csv"
SCRIPT = "pipeline/eight_thousand_rings.py"

# Independent oracle values from the R `treering` dataset copy of CA535 (see tasks/P7-06.md).
ORACLE_FIRST_YEAR = -6000
ORACLE_LAST_YEAR = 1979
ORACLE_YEARS = 7_980
ORACLE_FIRST_EIGHT = [1345, 1077, 1545, 1319, 1413, 1069, 489, 1171]
ORACLE_LAST_THREE = [1471, 1444, 1160]
ORACLE_SUM_THOUSANDTHS = 7_954_753
ORACLE_YEAR_2049_BC = -2048
ORACLE_WIDTH_2049_BC = 1207

GRAIN = (
    "one entry per calendar year from 6001 BC to AD 1979; year 0 is 1 BC "
    "(so -1 is 2 BC and -2048 is 2049 BC); width is the standardised ring-width index "
    "in thousandths (1000 = expected growth, not millimetres); samples is the number "
    "of measured tree-ring series behind that year"
)

DATES_COLUMNS = [
    "id",
    "year_from",
    "year_to",
    "label",
    "what",
    "how_dated",
    "source_title",
    "source_url",
    "quote",
    "note",
]
MIN_DATES = 8
MAX_DATES = 12
MAX_QUOTE_WORDS = 14  # strictly under 15 words
ID_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


def fail(message: str) -> NoReturn:
    print(f"ERROR: {message}", file=sys.stderr)
    sys.exit(1)


def md5(path: Path) -> str:
    h = hashlib.md5()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def format_year(year: int) -> str:
    """Format a file year (where 0 = 1 BC) as a reader-facing calendar year."""
    return f"{1 - year} BC" if year <= 0 else f"AD {year}"


def expected_label(year_from: int, year_to: int) -> str:
    """Format a single year or consecutive year pair as a reader-facing label."""
    if year_from == year_to:
        return format_year(year_from)
    if year_from <= 0 and year_to <= 0:
        return f"{1 - year_from} or {1 - year_to} BC"
    if year_from > 0 and year_to > 0:
        return f"AD {year_from} or {year_to}"
    return f"{format_year(year_from)} or {format_year(year_to)}"


def ensure_raw(override: Path | None) -> Path:
    """Return the raw CA535 file, downloading and verifying it if using the default cache."""
    if override is not None:
        if not override.is_file():
            fail(f"raw input file does not exist: {override}")
        print(f"Using override raw file: {override}")
        return override

    dest = RAW_DIR / RAW_NAME
    if not dest.exists():
        RAW_DIR.mkdir(parents=True, exist_ok=True)
        part = dest.with_suffix(dest.suffix + ".part")
        for attempt in range(1, 5):
            try:
                print(f"Downloading {RAW_URL}")
                req = urllib.request.Request(RAW_URL, headers={"User-Agent": USER_AGENT})
                with urllib.request.urlopen(req, timeout=60) as resp, open(part, "wb") as out:
                    while chunk := resp.read(1 << 20):
                        out.write(chunk)
                part.replace(dest)
                break
            except (urllib.error.URLError, TimeoutError, OSError) as exc:
                part.unlink(missing_ok=True)
                if attempt == 4:
                    fail(f"could not fetch {RAW_URL}: {exc}")
                time.sleep(2 ** (attempt - 1))

    actual_bytes = dest.stat().st_size
    actual_md5 = md5(dest)
    if actual_bytes != RAW_BYTES or actual_md5 != RAW_MD5:
        fail(
            f"{dest.relative_to(ROOT)}: size {actual_bytes}, md5 {actual_md5}; "
            f"expected {RAW_BYTES}, {RAW_MD5}"
        )
    print(f"Verified {dest.relative_to(ROOT)} ({actual_bytes:,} bytes, md5 {actual_md5})")
    return dest


def parse_thousandths(raw_value: str, line_no: int) -> int:
    try:
        scaled = Decimal(raw_value) * 1000
    except InvalidOperation as exc:
        fail(f"line {line_no}: invalid trsgi value {raw_value!r}: {exc}")
    if scaled != int(scaled):
        fail(f"line {line_no}: trsgi {raw_value!r} has more than three decimal places")
    val = int(scaled)
    if val < 0:
        fail(f"line {line_no}: negative trsgi value {raw_value!r}")
    return val


def load_rings(raw_path: Path) -> tuple[list[int], list[int], list[int]]:
    """Parse CA535 and enforce row-count, continuity, and oracle invariants."""
    years: list[int] = []
    widths: list[int] = []
    samples: list[int] = []
    header_seen = False

    with open(raw_path, encoding="utf-8") as f:
        for line_no, raw_line in enumerate(f, start=1):
            line = raw_line.strip()
            if not line or line.startswith("#"):
                continue
            parts = line.split("\t")
            if not header_seen:
                if parts != ["age_CE", "trsgi", "numsamp"]:
                    fail(
                        f"line {line_no}: unexpected header {parts!r}; "
                        "expected ['age_CE', 'trsgi', 'numsamp']"
                    )
                header_seen = True
                continue
            if len(parts) != 3:
                fail(f"line {line_no}: expected 3 tab-separated columns, got {len(parts)}")
            try:
                year = int(parts[0])
                count = int(parts[2])
            except ValueError as exc:
                fail(f"line {line_no}: invalid integer in {parts!r}: {exc}")
            if count <= 0:
                fail(f"line {line_no}: non-positive sample count {count} in year {year}")
            years.append(year)
            widths.append(parse_thousandths(parts[1], line_no))
            samples.append(count)

    if not header_seen:
        fail("raw file contained no data header")
    if len(years) != ORACLE_YEARS:
        fail(f"expected {ORACLE_YEARS:,} years, got {len(years):,}")
    expected_years = list(range(ORACLE_FIRST_YEAR, ORACLE_LAST_YEAR + 1))
    if years != expected_years:
        fail(
            f"years are not consecutive from {ORACLE_FIRST_YEAR} to {ORACLE_LAST_YEAR} "
            f"(got {years[0]} to {years[-1]})"
        )
    if widths[:8] != ORACLE_FIRST_EIGHT:
        fail(f"first eight widths {widths[:8]} do not match oracle {ORACLE_FIRST_EIGHT}")
    if widths[-3:] != ORACLE_LAST_THREE:
        fail(f"last three widths {widths[-3:]} do not match oracle {ORACLE_LAST_THREE}")
    total = sum(widths)
    if total != ORACLE_SUM_THOUSANDTHS:
        fail(
            f"sum of all widths is {total / 1000:,.3f} ({total:,} thousandths); "
            f"expected {ORACLE_SUM_THOUSANDTHS / 1000:,.3f}"
        )
    idx_2049 = ORACLE_YEAR_2049_BC - ORACLE_FIRST_YEAR
    if widths[idx_2049] != ORACLE_WIDTH_2049_BC:
        fail(
            f"ring for {ORACLE_YEAR_2049_BC} (2049 BC) is {widths[idx_2049]}; "
            f"expected {ORACLE_WIDTH_2049_BC}"
        )
    return years, widths, samples


def validate_dates(dates_path: Path, first_year: int, last_year: int) -> list[dict[str, Any]]:
    """Validate data/research/ring_dates.csv and exit 1 on any error."""
    if not dates_path.is_file():
        fail(f"dates file does not exist: {dates_path}")

    with open(dates_path, encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        if reader.fieldnames != DATES_COLUMNS:
            fail(f"{dates_path.name}: columns {reader.fieldnames!r} != expected {DATES_COLUMNS!r}")
        rows = list(reader)

    if not (MIN_DATES <= len(rows) <= MAX_DATES):
        fail(f"{dates_path.name}: expected {MIN_DATES} to {MAX_DATES} dates, got {len(rows)}")

    seen_ids: set[str] = set()
    prev_year: int | None = None
    parsed: list[dict[str, Any]] = []

    for row_no, row in enumerate(rows, start=2):
        if None in row or any(v is None for v in row.values()):
            fail(f"{dates_path.name} line {row_no}: wrong number of CSV fields")

        row_id = row["id"].strip()
        if not ID_RE.match(row_id):
            fail(f"{dates_path.name} line {row_no}: invalid id {row_id!r}")
        if row_id in seen_ids:
            fail(f"{dates_path.name} line {row_no}: duplicate id {row_id!r}")
        seen_ids.add(row_id)

        try:
            year_from = int(row["year_from"].strip())
            year_to = int(row["year_to"].strip())
        except ValueError as exc:
            fail(f"{dates_path.name} line {row_no} ({row_id}): invalid year integer: {exc}")

        if not (first_year <= year_from <= last_year) or not (first_year <= year_to <= last_year):
            fail(
                f"{dates_path.name} line {row_no} ({row_id}): year range {year_from}..{year_to} "
                f"lies outside record {first_year}..{last_year}"
            )
        if year_to < year_from:
            fail(f"{dates_path.name} line {row_no} ({row_id}): year_to ({year_to}) < year_from ({year_from})")
        if year_to - year_from > 1:
            fail(
                f"{dates_path.name} line {row_no} ({row_id}): span {year_from}..{year_to} "
                "must be a single year or a pair of consecutive years"
            )
        if prev_year is not None and year_from < prev_year:
            fail(
                f"{dates_path.name} line {row_no} ({row_id}): rows must be in chronological order "
                f"({year_from} follows {prev_year})"
            )
        prev_year = year_from

        label = row["label"].strip()
        want_label = expected_label(year_from, year_to)
        if label != want_label:
            fail(
                f"{dates_path.name} line {row_no} ({row_id}): label {label!r} disagrees with "
                f"year_from={year_from}, year_to={year_to} (expected {want_label!r}; year 0 is 1 BC)"
            )

        for field in ("what", "how_dated", "source_title", "source_url", "quote", "note"):
            if not row[field].strip():
                fail(f"{dates_path.name} line {row_no} ({row_id}): missing required field {field!r}")

        url = row["source_url"].strip()
        if not url.startswith("https://") or any(ch.isspace() for ch in url):
            fail(f"{dates_path.name} line {row_no} ({row_id}): invalid source_url {url!r}")

        quote_words = row["quote"].strip().split()
        if len(quote_words) > MAX_QUOTE_WORDS:
            fail(
                f"{dates_path.name} line {row_no} ({row_id}): quote has {len(quote_words)} words "
                f"(must be under {MAX_QUOTE_WORDS + 1})"
            )

        parsed.append({"id": row_id, "year_from": year_from, "year_to": year_to, "label": label})

    return parsed


def ring_record(year: int, widths: list[int], samples: list[int]) -> dict[str, Any]:
    idx = year - ORACLE_FIRST_YEAR
    return {
        "year": year,
        "label": format_year(year),
        "width": widths[idx],
        "samples": samples[idx],
    }


def print_summary(
    years: list[int],
    widths: list[int],
    samples: list[int],
    facts: dict[str, Any],
    dates: list[dict[str, Any]],
) -> None:
    first_eight = ", ".join(f"{w / 1000:.3f}" for w in widths[:8])
    last_three = ", ".join(f"{w / 1000:.3f}" for w in widths[-3:])
    widest = facts["widest"]
    zeros = facts["zero_width"]
    narrow = facts["next_narrowest"]
    ref = facts["reference_2049_bc"]

    print(f"Years: {len(years):,} ({years[0]} to {years[-1]}, none missing)")
    print(f"First eight widths: {first_eight}")
    print(f"Last three: {last_three}")
    print(f"Sum of all widths: {facts['sum_thousandths'] / 1000:,.3f} ({facts['sum_thousandths']:,} thousandths)")
    print(
        f"Widest: {widest['width'] / 1000:.3f}, in {widest['year']} ({widest['label']}, "
        f"{widest['samples']} samples)"
    )
    zero_desc = "; ".join(
        f"{z['year']} ({z['label']}, {z['samples']} samples)" for z in zeros
    )
    print(f"Width 0: {len(zeros)} year(s): {zero_desc}")
    narrow_desc = "; ".join(
        f"{n['width'] / 1000:.3f} in {n['year']} ({n['label']}, {n['samples']} samples)"
        for n in narrow
    )
    print(f"Next narrowest: {narrow_desc}")
    print(f"Under 0.2: {facts['under_0_2']} years")
    print(
        f"The ring for 2049 BC ({ref['year']}): {ref['width'] / 1000:.3f} "
        f"({ref['samples']} samples)"
    )

    min_s = min(samples)
    max_s = max(samples)
    med_s = median(samples)
    under_10 = sum(s < 10 for s in samples)
    at_min = sum(s == min_s for s in samples)
    print(
        f"Sample depth: min {min_s} ({at_min} years), median {med_s:.1f}, max {max_s}; "
        f"years under 10 samples: {under_10}"
    )
    print("Sample depth by millennium:")
    for start in range(-6000, 2000, 1000):
        end = min(start + 999, years[-1])
        sl = samples[start - ORACLE_FIRST_YEAR : end - ORACLE_FIRST_YEAR + 1]
        print(
            f"  {start:5d}..{end:4d} ({format_year(start)} to {format_year(end)}): "
            f"min {min(sl):2d}, median {median(sl):4.1f}, max {max(sl):2d}"
        )
    print(
        f"Final two years sample depth: {years[-2]}={samples[-2]}, {years[-1]}={samples[-1]}"
    )
    print(
        f"Validated {len(dates)} dates ({dates[0]['label']} to {dates[-1]['label']})"
    )


def build(raw_override: Path | None, dates_override: Path | None) -> dict[Path, bytes]:
    raw_path = ensure_raw(raw_override)
    years, widths, samples = load_rings(raw_path)
    dates_path = dates_override if dates_override is not None else DATES_CSV
    dates = validate_dates(dates_path, years[0], years[-1])

    max_width = max(widths)
    widest_years = [years[i] for i, w in enumerate(widths) if w == max_width]
    if len(widest_years) != 1:
        fail(f"widest ring ({max_width}) is tied across years {widest_years}")

    zero_years = [years[i] for i, w in enumerate(widths) if w == 0]
    nonzero_sorted = sorted((w, years[i]) for i, w in enumerate(widths) if w > 0)
    next_narrowest_years = [y for _, y in nonzero_sorted[:2]]

    med_samples = median(samples)
    facts: dict[str, Any] = {
        "generated_by": SCRIPT,
        "years": len(years),
        "first_year": ring_record(years[0], widths, samples),
        "last_year": ring_record(years[-1], widths, samples),
        "sum_thousandths": sum(widths),
        "widest": ring_record(widest_years[0], widths, samples),
        "zero_width": [ring_record(y, widths, samples) for y in zero_years],
        "next_narrowest": [ring_record(y, widths, samples) for y in next_narrowest_years],
        "under_0_2": sum(w < 200 for w in widths),
        "reference_2049_bc": ring_record(ORACLE_YEAR_2049_BC, widths, samples),
        "samples": {
            "min": min(samples),
            "median": int(med_samples) if float(med_samples).is_integer() else med_samples,
            "max": max(samples),
            "under_10": sum(s < 10 for s in samples),
        },
    }

    print_summary(years, widths, samples, facts, dates)

    line = lambda v: json.dumps(v, ensure_ascii=False, separators=(",", ":"))
    rings_obj = {
        "grain": GRAIN,
        "first_year": years[0],
        "width": widths,
        "samples": samples,
    }
    rings_bytes = (
        "{\n" + ",\n".join(f"{line(k)}:{line(v)}" for k, v in rings_obj.items()) + "\n}\n"
    ).encode("utf-8")
    facts_bytes = (json.dumps(facts, ensure_ascii=False, indent=2) + "\n").encode("utf-8")

    return {
        OUT_RINGS: rings_bytes,
        OUT_FACTS: facts_bytes,
    }


def script_commit() -> str:
    try:
        commit = subprocess.check_output(
            ["git", "log", "-n", "1", "--format=%H", "--", SCRIPT],
            cwd=ROOT,
            text=True,
        ).strip()
    except (OSError, subprocess.CalledProcessError) as exc:
        fail(f"could not read the commit of {SCRIPT}: {exc}")
    if not commit:
        fail(f"commit {SCRIPT} before building, so the manifest can name the commit that made the data")
    return commit


def update_manifest(outputs: dict[Path, bytes]) -> bytes:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    entries = {e["file"]: e for e in manifest["files"]}
    commit = script_commit()
    rings_data = outputs[OUT_RINGS]
    entries[OUT_RINGS.name] = {
        "file": OUT_RINGS.name,
        "sha256": hashlib.sha256(rings_data).hexdigest(),
        "bytes": len(rings_data),
        "script": SCRIPT,
        "commit": commit,
        "source": {
            "title": "NOAA/WDS Paleoclimatology - Graybill - Methuselah Walk - PILO - ITRDB CA535",
            "doi": "10.25921/ppqj-xv48",
            "version": "2002-04-26",
            "archive": RAW_NAME,
            "archive_md5": RAW_MD5,
            "terms": "NOAA lists no access constraints and asks for the study to be cited",
        },
        "grain": GRAIN,
    }
    ordered = {"schema_version": 1, "files": [entries[k] for k in sorted(entries)]}
    return (json.dumps(ordered, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Build the data for Eight thousand rings from ITRDB CA535 and validate ring_dates.csv."
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="rebuild in memory and exit 1 if any committed output differs",
    )
    parser.add_argument(
        "--raw",
        type=Path,
        default=None,
        help="override path to ca535-crn-noaa.txt (for testing)",
    )
    parser.add_argument(
        "--dates",
        type=Path,
        default=None,
        help="override path to ring_dates.csv (for testing)",
    )
    args = parser.parse_args()
    print("$ " + " ".join(shlex.quote(a) for a in ["python3", "-I", SCRIPT, *sys.argv[1:]]))

    outputs = build(args.raw, args.dates)
    if args.check:
        bad = [p for p, data in outputs.items() if not p.exists() or p.read_bytes() != data]
        for p in bad:
            print(f"DIFFERS: {p.relative_to(ROOT)}", file=sys.stderr)
        if bad:
            sys.exit(1)
        print(f"check: {len(outputs)} files identical")
        return

    if args.raw is not None or args.dates is not None:
        fail("--raw and --dates overrides may only be used with --check")

    manifest = update_manifest(outputs)
    for path, data in outputs.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        print(
            f"Wrote {path.relative_to(ROOT)} ({len(data):,} bytes, "
            f"sha256 {hashlib.sha256(data).hexdigest()})"
        )
    MANIFEST.write_bytes(manifest)
    print(f"Updated {MANIFEST.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
