#!/usr/bin/env python3
"""Build "Float or sink" (P7-08): seasoned timber densities for 16,905 species.

Fetches and verifies the Global Wood Density Database v2.2 species table
(Fischer et al., 2026; Zenodo 10.5281/zenodo.18262736, CC BY 4.0), converts basic wood
density (`wsg_est`, dry mass over green volume) to seasoned timber density at 12%
moisture content via D_seasoned = D_basic / 0.828 (Vieilledent et al., 2018,
American Journal of Botany 105:1653-1661, DOI 10.1002/ajb2.1175), classifies each
species into conifer (c), neither (n) or broadleaf (b), sorts lightest first, and
writes:
  - static/data/wood_density.json
  - static/data/wood_names.json
  - static/data/MANIFEST.json (two entries)
  - src/lib/data/wood_density.json (figures that prose will quote)

Run from the repo root:
    python3 -I pipeline/wood_density.py            # fetch, verify, build
    python3 -I pipeline/wood_density.py --check    # rebuild in memory; exit 1 if any file differs

Standard library only.
"""

from __future__ import annotations

import argparse
import csv
import gzip
import hashlib
import json
import shlex
import subprocess
import sys
import time
import urllib.error
import urllib.request
from collections import Counter
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path
from statistics import median
from typing import Any, NoReturn

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "pipeline" / "raw" / "gwdd"
RAW_NAME = "gwddagg_v2.2_binomial.csv"
RAW_URL = (
    "https://zenodo.org/api/records/18262736/files/"
    "gwddagg_v2.2_binomial.csv/content"
)
RAW_BYTES = 1_710_645
RAW_MD5 = "2ce721e791fca2b5eb17c31f81a59228"
ORACLE_SPECIES = 16_905
USER_AGENT = "heartwood-pipeline/1.0 (+https://github.com/nihilisticiconoclast/living-world)"

DATA_DIR = ROOT / "static" / "data"
OUT_DENSITY = DATA_DIR / "wood_density.json"
OUT_NAMES = DATA_DIR / "wood_names.json"
MANIFEST = DATA_DIR / "MANIFEST.json"
OUT_FACTS = ROOT / "src" / "lib" / "data" / "wood_density.json"
SCRIPT = "pipeline/wood_density.py"

# Conversion from basic wood density (D_b) to 12%-moisture seasoned density (D_12):
# Vieilledent et al. (2018), American Journal of Botany 105(10):1653-1661, D_b = 0.828 * D_12.
SEASONED_FACTOR = Decimal("0.828")
SENSITIVITY_FACTORS = (Decimal("0.80"), Decimal("0.828"), Decimal("0.86"))

MAX_DENSITY_GZIP_BYTES = 10 * 1024  # 10 KB gzipped
MAX_NAMES_GZIP_BYTES = 200 * 1024   # 200 KB gzipped

CONIFER_FAMILIES = frozenset({
    "Araucariaceae",
    "Cephalotaxaceae",
    "Cupressaceae",
    "Pinaceae",
    "Podocarpaceae",
    "Sciadopityaceae",
    "Taxaceae",
})

# Monocots (APG IV orders), tree ferns (Cyatheales), cycads, ginkgo and Gnetales.
NEITHER_FAMILIES = frozenset({
    # Monocots
    "Araceae",
    "Arecaceae",
    "Asparagaceae",
    "Asphodelaceae",
    "Dioscoreaceae",
    "Flagellariaceae",
    "Marantaceae",
    "Orchidaceae",
    "Pandanaceae",
    "Poaceae",
    "Ripogonaceae",
    "Smilacaceae",
    "Strelitziaceae",
    "Zingiberaceae",
    # Tree ferns (Pteridophytes / Cyatheales)
    "Cibotiaceae",
    "Cyatheaceae",
    "Dicksoniaceae",
    # Non-conifer gymnosperms (cycads, ginkgo, Gnetales)
    "Cycadaceae",
    "Zamiaceae",
    "Ginkgoaceae",
    "Ephedraceae",
    "Gnetaceae",
})

# Independent BIOMASS-package basic-density estimates held by Claude (tasks/P7-08.md).
BENCHMARK_WOODS: tuple[tuple[str, str, str, Decimal], ...] = (
    ("balsa", "balsa", "Ochroma pyramidale", Decimal("0.196")),
    ("kapok", "kapok", "Ceiba pentandra", Decimal("0.309")),
    ("norway_spruce", "Norway spruce", "Picea abies", Decimal("0.361")),
    ("scots_pine", "Scots pine", "Pinus sylvestris", Decimal("0.438")),
    ("sycamore", "sycamore", "Acer pseudoplatanus", Decimal("0.494")),
    ("ash", "ash", "Fraxinus excelsior", Decimal("0.558")),
    ("english_oak", "English oak", "Quercus robur", Decimal("0.569")),
    ("yew", "yew", "Taxus baccata", Decimal("0.581")),
    ("beech", "beech", "Fagus sylvatica", Decimal("0.597")),
    ("hornbeam", "hornbeam", "Carpinus betulus", Decimal("0.638")),
    ("holly", "holly", "Ilex aquifolium", Decimal("0.664")),
    ("holm_oak", "holm oak", "Quercus ilex", Decimal("0.774")),
    ("box", "box", "Buxus sempervirens", Decimal("0.776")),
    ("african_blackwood", "African blackwood", "Dalbergia melanoxylon", Decimal("0.921")),
    ("lignum_vitae", "lignum vitae", "Guaiacum officinale", Decimal("1.041")),
)

GRAIN_DENSITY = (
    "one entry per species in Global Wood Density Database v2.2 (16,905 species), "
    "sorted by seasoned density before rounding then binomial name; density is "
    "seasoned timber density at 12% moisture (wsg_est / 0.828, Vieilledent et al. 2018) "
    "in whole thousandths of g/cm3 (1000 = fresh water); kind is one character per "
    "species (b = broadleaf, c = conifer, n = neither)"
)
GRAIN_NAMES = (
    "species names in the exact order of wood_density.json: genera is the sorted list "
    "of unique genera, genus gives each species' index into genera, and epithet gives "
    "its species epithet (empty string for four genus-only rows in GWDD v2.2)"
)


def fail(message: str) -> NoReturn:
    print(f"ERROR: {message}", file=sys.stderr)
    sys.exit(1)


def md5(path: Path) -> str:
    h = hashlib.md5()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def round_thousandths(value: Decimal) -> int:
    return int((value * 1000).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def ensure_raw(override: Path | None) -> Path:
    """Return the raw GWDD v2.2 CSV, verifying size and MD5 before use."""
    dest = override if override is not None else RAW_DIR / RAW_NAME
    if override is None and not dest.exists():
        RAW_DIR.mkdir(parents=True, exist_ok=True)
        part = dest.with_suffix(dest.suffix + ".part")
        for attempt in range(1, 5):
            try:
                print(f"Downloading {RAW_URL}")
                req = urllib.request.Request(RAW_URL, headers={"User-Agent": USER_AGENT})
                with urllib.request.urlopen(req, timeout=120) as resp, open(part, "wb") as out:
                    while chunk := resp.read(1 << 20):
                        out.write(chunk)
                part.replace(dest)
                break
            except (urllib.error.URLError, TimeoutError, OSError) as exc:
                part.unlink(missing_ok=True)
                if attempt == 4:
                    fail(f"could not fetch {RAW_URL}: {exc}")
                time.sleep(2 ** (attempt - 1))

    if not dest.is_file():
        fail(f"raw input file does not exist: {dest}")

    actual_bytes = dest.stat().st_size
    actual_md5 = md5(dest)
    label = str(dest.relative_to(ROOT)) if dest.is_relative_to(ROOT) else str(dest)
    if actual_bytes != RAW_BYTES or actual_md5 != RAW_MD5:
        fail(
            f"{label}: size {actual_bytes}, md5 {actual_md5}; "
            f"expected {RAW_BYTES}, {RAW_MD5}"
        )
    print(f"Verified {label} ({actual_bytes:,} bytes, md5 {actual_md5})")
    return dest


def classify_kind(family: str, group: str) -> str:
    if family in CONIFER_FAMILIES:
        return "c"
    if family in NEITHER_FAMILIES:
        return "n"
    if group in ("Gymnosperms", "Pteridophytes"):
        fail(f"unclassified non-angiosperm family {family!r} (group {group!r})")
    return "b"


def load_woods(raw_path: Path) -> list[dict[str, Any]]:
    woods: list[dict[str, Any]] = []
    seen_names: set[str] = set()

    with open(raw_path, encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        required = {"binomial", "genus", "epithet", "family", "group", "wsg_est", "wsg_raw", "nb"}
        if reader.fieldnames is None or not required.issubset(reader.fieldnames):
            fail(f"missing expected columns in {raw_path.name}: {reader.fieldnames!r}")

        for row_no, row in enumerate(reader, start=2):
            name = row["binomial"].strip()
            genus = row["genus"].strip()
            epithet = row["epithet"].strip()
            family = row["family"].strip()
            group = row["group"].strip()
            raw_est = row["wsg_est"].strip()

            if not name or not genus or not family or not raw_est or raw_est == "NA":
                fail(f"line {row_no}: missing required field in {row!r}")
            expected_name = f"{genus} {epithet}" if epithet else genus
            if name != expected_name:
                fail(f"line {row_no}: binomial {name!r} != {expected_name!r}")
            if name in seen_names:
                fail(f"line {row_no}: duplicate species {name!r}")
            seen_names.add(name)

            try:
                basic = Decimal(raw_est)
            except InvalidOperation as exc:
                fail(f"line {row_no} ({name}): invalid wsg_est {raw_est!r}: {exc}")
            if basic <= 0:
                fail(f"line {row_no} ({name}): non-positive wsg_est {basic}")

            seasoned = basic / SEASONED_FACTOR
            woods.append({
                "name": name,
                "genus": genus,
                "epithet": epithet,
                "family": family,
                "group": group,
                "kind": classify_kind(family, group),
                "basic": basic,
                "seasoned": seasoned,
                "density": round_thousandths(seasoned),
                "wsg_raw": row["wsg_raw"].strip(),
                "nb": int(row["nb"].strip()),
            })

    if len(woods) != ORACLE_SPECIES:
        fail(f"expected {ORACLE_SPECIES:,} species, got {len(woods):,}")

    # Sort by seasoned density before rounding, then species name.
    woods.sort(key=lambda w: (w["seasoned"], w["name"]))
    return woods


def wood_entry(w: dict[str, Any]) -> dict[str, Any]:
    return {
        "name": w["name"],
        "kind": w["kind"],
        "basic": float(w["basic"]),
        "density": w["density"],
        "seasoned": round(w["density"] / 1000, 3),
    }


def median_int(values: list[int]) -> int | float:
    m = median(values)
    return int(m) if float(m).is_integer() else m


def build(raw_override: Path | None) -> dict[Path, bytes]:
    raw_path = ensure_raw(raw_override)
    woods = load_woods(raw_path)
    n = len(woods)

    kind_counts = Counter(w["kind"] for w in woods)
    neither_families = Counter(w["family"] for w in woods if w["kind"] == "n")
    unknown_count = sum(1 for w in woods if w["family"].startswith("unknown_"))

    sink_basic = sum(w["basic"] > 1 for w in woods)
    sink_seasoned = sum(w["seasoned"] > 1 for w in woods)
    sink_by_factor = {
        f"{fac:.3f}" if fac == SEASONED_FACTOR else f"{fac:.2f}": sum((w["basic"] / fac) > 1 for w in woods)
        for fac in SENSITIVITY_FACTORS
    }

    by_name = {w["name"]: w for w in woods}
    bench_facts: dict[str, Any] = {}
    bench_rows: list[tuple[str, str, Decimal, Decimal, Decimal, int]] = []
    for key, common, latin, claude_basic in BENCHMARK_WOODS:
        if latin not in by_name:
            fail(f"benchmark species missing from GWDD v2.2: {latin}")
        w = by_name[latin]
        bench_facts[key] = wood_entry(w)
        bench_rows.append((common, latin, w["basic"], claude_basic, w["seasoned"], w["density"]))

    scots_pine = by_name["Pinus sylvestris"]
    broadleaves = [w for w in woods if w["kind"] == "b"]
    lighter_than_scots = sum(w["seasoned"] < scots_pine["seasoned"] for w in broadleaves)

    lightest = woods[0]
    heaviest = woods[-1]
    if woods[1]["seasoned"] == lightest["seasoned"]:
        fail(f"lightest wood is tied between {lightest['name']} and {woods[1]['name']}")
    if woods[-2]["seasoned"] == heaviest["seasoned"]:
        fail(f"heaviest wood is tied between {heaviest['name']} and {woods[-2]['name']}")

    medians = {
        "broadleaf": median_int([w["density"] for w in woods if w["kind"] == "b"]),
        "conifer": median_int([w["density"] for w in woods if w["kind"] == "c"]),
        "neither": median_int([w["density"] for w in woods if w["kind"] == "n"]),
    }

    facts: dict[str, Any] = {
        "generated_by": SCRIPT,
        "conversion_factor": float(SEASONED_FACTOR),
        "species": n,
        "kinds": {
            "broadleaf": kind_counts["b"],
            "conifer": kind_counts["c"],
            "neither": kind_counts["n"],
        },
        "lightest": {**wood_entry(lightest), "family": lightest["family"]},
        "heaviest": {**wood_entry(heaviest), "family": heaviest["family"]},
        "sink": {
            "count": sink_seasoned,
            "one_in": round(n / sink_seasoned, 1),
            "basic_over_one": sink_basic,
            "sensitivity": sink_by_factor,
        },
        "median_density": medians,
        "broadleaves_lighter_than_scots_pine": {
            "count": lighter_than_scots,
            "share": round(lighter_than_scots / len(broadleaves), 4),
            "scots_pine_density": scots_pine["density"],
        },
        "woods": bench_facts,
    }

    # Build output payloads
    line = lambda v: json.dumps(v, ensure_ascii=False, separators=(",", ":"))
    density_obj = {
        "grain": GRAIN_DENSITY,
        "density": [w["density"] for w in woods],
        "kind": "".join(w["kind"] for w in woods),
    }
    density_bytes = (
        "{\n" + ",\n".join(f"{line(k)}:{line(v)}" for k, v in density_obj.items()) + "\n}\n"
    ).encode("utf-8")
    density_gz = len(gzip.compress(density_bytes, compresslevel=9))
    if density_gz >= MAX_DENSITY_GZIP_BYTES:
        fail(f"wood_density.json is {density_gz:,} bytes gzipped (limit {MAX_DENSITY_GZIP_BYTES:,})")

    genera = sorted({w["genus"] for w in woods})
    genus_index = {g: i for i, g in enumerate(genera)}
    names_obj = {
        "grain": GRAIN_NAMES,
        "genera": genera,
        "genus": [genus_index[w["genus"]] for w in woods],
        "epithet": [w["epithet"] for w in woods],
    }
    names_bytes = (
        "{\n" + ",\n".join(f"{line(k)}:{line(v)}" for k, v in names_obj.items()) + "\n}\n"
    ).encode("utf-8")
    names_gz = len(gzip.compress(names_bytes, compresslevel=9))
    if names_gz >= MAX_NAMES_GZIP_BYTES:
        fail(f"wood_names.json is {names_gz:,} bytes gzipped (limit {MAX_NAMES_GZIP_BYTES:,})")

    facts_bytes = (json.dumps(facts, ensure_ascii=False, indent=2) + "\n").encode("utf-8")

    # Print full measurement report
    print(
        f"Species: {n:,} (broadleaf {kind_counts['b']:,}, conifer {kind_counts['c']:,}, "
        f"neither {kind_counts['n']:,}; {unknown_count} unresolved unknown_* families in broadleaf)"
    )
    print(f"Neither families ({len(neither_families)}):")
    for fam in sorted(neither_families):
        print(f"  {fam}: {neither_families[fam]}")
    print(
        f"Lightest: {lightest['name']} ({lightest['family']}, kind={lightest['kind']}), "
        f"basic {lightest['basic']:.2f}, seasoned {lightest['density'] / 1000:.3f}"
    )
    print(
        f"Heaviest: {heaviest['name']} ({heaviest['family']}, kind={heaviest['kind']}), "
        f"basic {heaviest['basic']:.2f}, seasoned {heaviest['density'] / 1000:.3f}"
    )
    print(
        f"Sinking (> 1.000 before rounding): {sink_seasoned:,} of {n:,} "
        f"(1 in {n / sink_seasoned:.1f}); basic > 1.000 without conversion: {sink_basic}"
    )
    print("Three-factor sensitivity check:")
    for label, count in sink_by_factor.items():
        print(f"  factor {label}: {count:,} sink (1 in {n / count:.1f})")
    print(
        f"Medians (seasoned): broadleaf {medians['broadleaf'] / 1000:.3f}, "
        f"conifer {medians['conifer'] / 1000:.3f}, neither {medians['neither'] / 1000:.3f}"
    )
    print(
        f"Broadleaves lighter than Scots pine ({scots_pine['density'] / 1000:.3f}): "
        f"{lighter_than_scots:,} of {len(broadleaves):,} ({lighter_than_scots / len(broadleaves):.2%})"
    )
    print("Benchmark woods vs Claude's BIOMASS estimates:")
    print(f"  {'Wood':18s} {'Species':24s} {'Basic':>6s} {'Claude':>7s} {'Diff':>7s} {'Seasoned':>8s}")
    for common, latin, basic, claude, _seas, dens in bench_rows:
        diff = basic - claude
        print(f"  {common:18s} {latin:24s} {basic:6.3f} {claude:7.3f} {diff:+7.3f} {dens / 1000:8.3f}")
    print(
        f"Sizes: wood_density.json {len(density_bytes):,} B ({density_gz:,} B gzipped); "
        f"wood_names.json {len(names_bytes):,} B ({names_gz:,} B gzipped, {len(genera):,} genera)"
    )

    return {
        OUT_DENSITY: density_bytes,
        OUT_NAMES: names_bytes,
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
    source = {
        "title": "Global Wood Density Database v.2 (GWDD v.2)",
        "doi": "10.5281/zenodo.18262736",
        "version": "2.2",
        "archive": RAW_NAME,
        "archive_md5": RAW_MD5,
        "license": "CC-BY-4.0",
        "conversion": (
            "D_seasoned = D_basic / 0.828 (12% moisture; Vieilledent et al. 2018, "
            "American Journal of Botany 105:1653-1661, DOI 10.1002/ajb2.1175)"
        ),
    }
    grains = {
        OUT_DENSITY.name: GRAIN_DENSITY,
        OUT_NAMES.name: GRAIN_NAMES,
    }
    for path in (OUT_DENSITY, OUT_NAMES):
        data = outputs[path]
        entries[path.name] = {
            "file": path.name,
            "sha256": hashlib.sha256(data).hexdigest(),
            "bytes": len(data),
            "script": SCRIPT,
            "commit": commit,
            "source": source,
            "grain": grains[path.name],
        }
    ordered = {"schema_version": 1, "files": [entries[k] for k in sorted(entries)]}
    return (json.dumps(ordered, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Build the data for Float or sink from GWDD v2.2."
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
        help="override path to gwddagg_v2.2_binomial.csv (for testing)",
    )
    args = parser.parse_args()
    print("$ " + " ".join(shlex.quote(a) for a in ["python3", "-I", SCRIPT, *sys.argv[1:]]))

    outputs = build(args.raw)
    if args.check:
        bad = [p for p, data in outputs.items() if not p.exists() or p.read_bytes() != data]
        for p in bad:
            print(f"DIFFERS: {p.relative_to(ROOT)}", file=sys.stderr)
        if bad:
            sys.exit(1)
        print(f"check: {len(outputs)} files identical")
        return

    if args.raw is not None:
        fail("--raw override may only be used with --check")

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
