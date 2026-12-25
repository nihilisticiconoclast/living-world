#!/usr/bin/env python3
"""Build the weighed-plants data for P7-02 from BAAD v1.0.1.

Run from the repo root:
    python3 -I pipeline/weighed_plants.py
    python3 -I pipeline/weighed_plants.py --check

Standard library only. The raw archive is cached in pipeline/raw/baad/.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import math
import shlex
import subprocess
import sys
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path
from statistics import median
from typing import Any, NoReturn

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "pipeline" / "raw" / "baad"
ARCHIVE = RAW / "baad_data.zip"
DATA = ROOT / "static" / "data"
OUT = DATA / "weighed_plants.json"
FACTS = ROOT / "src" / "lib" / "data" / "weighed_plants.json"
MANIFEST = DATA / "MANIFEST.json"
SCRIPT = "pipeline/weighed_plants.py"
URL = "https://github.com/dfalster/baad/releases/download/v1.0.1/baad_data.zip"
CSV_MEMBER = "baad_data/baad_data.csv"
EXPECTED_SIZE = 1_117_744
EXPECTED_SHA256 = "0375f012475658c039e3dcef398951e8f68cdeb5430eec8cd65548965496cfe2"
EXPECTED_ROWS = 21_084
EXPECTED_PLANTS = 8_641
EXPECTED_SPECIES = 256
EXPECTED_STUDIES = 65
EXPECTED_MISSING_GROWN = 11
EXPECTED_MISSING_HEIGHT = 829
USER_AGENT = "heartwood-pipeline/1.0 (+https://github.com/nihilisticiconoclast/heartwood)"
FIELDS = ["total_g", "leaf", "stem", "root", "conifer", "grown", "species", "study", "height_cm"]
TOTAL, LEAF, STEM, ROOT_SHARE, CONIFER, GROWN, SPECIES, STUDY, HEIGHT = range(9)
CLASS_BOUNDS = (
    (0, 0.01),
    (0.01, 0.1),
    (0.1, 1),
    (1, 10),
    (10, 100),
    (100, 1_000),
    (1_000, 10_000),
    (10_000, 100_000),
    (100_000, None),
)
GROWN_CODES = {"FW": 0, "FE": 0, "PM": 0, "PU": 0, "GH": 1, "GC": 1, "CG": 1}
CONIFER_CODES = {"EG": 1, "DG": 1, "EA": 0, "DA": 0}
GRAIN = "one row = one plant with positive leaf, stem and root dry masses, sorted from lightest to heaviest"


def fail(message: str) -> NoReturn:
    print(f"ERROR: {message}", file=sys.stderr)
    raise SystemExit(1)


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def ensure() -> Path:
    if not ARCHIVE.exists():
        RAW.mkdir(parents=True, exist_ok=True)
        part = ARCHIVE.with_suffix(ARCHIVE.suffix + ".part")
        for attempt in range(1, 5):
            try:
                print(f"Downloading {URL}")
                request = urllib.request.Request(URL, headers={"User-Agent": USER_AGENT})
                with urllib.request.urlopen(request, timeout=180) as response, part.open("wb") as output:
                    while chunk := response.read(1 << 20):
                        output.write(chunk)
                part.replace(ARCHIVE)
                break
            except (urllib.error.URLError, TimeoutError, OSError) as exc:
                part.unlink(missing_ok=True)
                if attempt == 4:
                    fail(f"could not fetch {URL}: {exc}")
                time.sleep(2 ** (attempt - 1))
    size = ARCHIVE.stat().st_size
    digest = sha256(ARCHIVE)
    if size != EXPECTED_SIZE or digest != EXPECTED_SHA256:
        fail(f"{ARCHIVE.relative_to(ROOT)}: size {size}, sha256 {digest}; expected {EXPECTED_SIZE}, {EXPECTED_SHA256}")
    print(f"Verified {ARCHIVE.relative_to(ROOT)} (bytes {size:,}, sha256 {digest})")
    return ARCHIVE


def number(text: str | None, field: str) -> float | None:
    if text is None or text.strip() in ("", "NA"):
        return None
    try:
        value = float(text)
    except ValueError as exc:
        fail(f"{field} is not numeric: {text!r} ({exc})")
    if not math.isfinite(value):
        fail(f"{field} is not finite: {text!r}")
    return value


def significant_4(value: float) -> float:
    return float(f"{value:.4g}")


def load_plants() -> tuple[list[dict[str, Any]], int]:
    try:
        with zipfile.ZipFile(ensure()) as archive:
            raw = archive.read(CSV_MEMBER).decode("utf-8-sig")
    except (KeyError, zipfile.BadZipFile, UnicodeDecodeError) as exc:
        fail(f"could not read {CSV_MEMBER}: {exc}")

    reader = csv.DictReader(io.StringIO(raw))
    required = {"studyName", "speciesMatched", "pft", "growingCondition", "h.t", "m.lf", "m.st", "m.rt"}
    if reader.fieldnames is None or not required.issubset(reader.fieldnames):
        fail(f"CSV is missing required columns: {sorted(required - set(reader.fieldnames or []))}")

    plants: list[dict[str, Any]] = []
    rows_read = 0
    for csv_order, row in enumerate(reader):
        rows_read += 1
        leaf = number(row["m.lf"], "m.lf")
        stem = number(row["m.st"], "m.st")
        root = number(row["m.rt"], "m.rt")
        if leaf is None or stem is None or root is None or leaf <= 0 or stem <= 0 or root <= 0:
            continue
        total = leaf + stem + root
        leaf_share = math.floor(1000 * leaf / total + 0.5)
        root_share = math.floor(1000 * root / total + 0.5)
        stem_share = 1000 - leaf_share - root_share
        if min(leaf_share, stem_share, root_share) < 0:
            fail(f"CSV row {csv_order + 2} has a negative share")
        pft = row["pft"]
        if pft not in CONIFER_CODES:
            fail(f"CSV row {csv_order + 2} has unknown pft {pft!r}")
        condition = row["growingCondition"]
        if condition in ("", "NA"):
            grown = 2
        elif condition in GROWN_CODES:
            grown = GROWN_CODES[condition]
        else:
            fail(f"CSV row {csv_order + 2} has unknown growingCondition {condition!r}")
        height = number(row["h.t"], "h.t")
        species = row["speciesMatched"]
        study = row["studyName"]
        if not species or not study:
            fail(f"CSV row {csv_order + 2} has no species or study name")
        plants.append({
            "csv_order": csv_order,
            "total": total,
            "total_g": significant_4(total * 1000),
            "leaf": leaf_share,
            "stem": stem_share,
            "root": root_share,
            "conifer": CONIFER_CODES[pft],
            "grown": grown,
            "species": species,
            "study": study,
            "height": height,
            "height_cm": -1 if height is None else math.floor(height * 100 + 0.5 + 1e-9),
        })

    if rows_read != EXPECTED_ROWS:
        fail(f"read {rows_read:,} CSV rows; expected {EXPECTED_ROWS:,}")
    plants.sort(key=lambda plant: plant["total"])
    species = sorted({plant["species"] for plant in plants})
    studies = sorted({plant["study"] for plant in plants})
    missing_grown = sum(plant["grown"] == 2 for plant in plants)
    missing_height = sum(plant["height"] is None for plant in plants)
    actual = (len(plants), len(species), len(studies), missing_grown, missing_height)
    expected = (EXPECTED_PLANTS, EXPECTED_SPECIES, EXPECTED_STUDIES, EXPECTED_MISSING_GROWN, EXPECTED_MISSING_HEIGHT)
    if actual != expected:
        fail(f"counts (plants, species, studies, missing grown, missing height) were {actual}; expected {expected}")
    print(f"{rows_read:,} rows read; {len(plants):,} kept")
    print(f"{len(species)} species, {len(studies)} studies; {missing_grown} no growing condition; {missing_height} no height")
    return plants, rows_read


def percent_median(values: list[int]) -> float:
    if not values:
        fail("cannot take a median of an empty class")
    return round(float(median(values)) / 10, 2)


def class_figures(rows: list[list[Any]]) -> list[dict[str, Any]]:
    classes = []
    for lower, upper in CLASS_BOUNDS:
        group = [row for row in rows if row[TOTAL] >= lower and (upper is None or row[TOTAL] < upper)]
        classes.append({
            "from_g": lower,
            "to_g": upper,
            "plants": len(group),
            "studies": len({row[STUDY] for row in group}),
            "leaf": percent_median([row[LEAF] for row in group]),
            "stem": percent_median([row[STEM] for row in group]),
            "root": percent_median([row[ROOT_SHARE] for row in group]),
        })
    return classes


def compact(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def build() -> dict[Path, bytes]:
    plants, _ = load_plants()
    species = sorted({plant["species"] for plant in plants})
    studies = sorted({plant["study"] for plant in plants})
    species_index = {name: index for index, name in enumerate(species)}
    study_index = {name: index for index, name in enumerate(studies)}
    rows = [[
        plant["total_g"], plant["leaf"], plant["stem"], plant["root"], plant["conifer"],
        plant["grown"], species_index[plant["species"]], study_index[plant["study"]], plant["height_cm"],
    ] for plant in plants]

    for label, index in (("first", 0), ("row 4320", 4320), ("last", len(rows) - 1)):
        plant = plants[index]
        print(f"{label}: {plant['species']} / {plant['study']}; total_g={rows[index][TOTAL]}; "
              f"shares={rows[index][LEAF]}/{rows[index][STEM]}/{rows[index][ROOT_SHARE]}; height_cm={rows[index][HEIGHT]}")
    classes = class_figures(rows)
    for lower, upper, figures in zip((b[0] for b in CLASS_BOUNDS), (b[1] for b in CLASS_BOUNDS), classes):
        print(f"class {lower}..{upper}: plants={figures['plants']}, studies={figures['studies']}, "
              f"leaf/stem/root={figures['leaf']}/{figures['stem']}/{figures['root']}")

    head = {"grain": GRAIN, "fields": FIELDS, "species": species, "studies": studies}
    body = "{\n" + "".join(f"{compact(key)}:{compact(value)},\n" for key, value in head.items())
    body += '"plants":[\n' + ",\n".join(compact(row) for row in rows) + "\n]}\n"
    facts = {
        "generated_by": SCRIPT,
        "plants": len(rows),
        "species": len(species),
        "studies": len(studies),
        "lightest_g": rows[0][TOTAL],
        "heaviest_kg": rows[-1][TOTAL] / 1000,
        "classes": classes,
    }
    return {
        OUT: body.encode("utf-8"),
        FACTS: (json.dumps(facts, ensure_ascii=False, indent=2) + "\n").encode("utf-8"),
    }


def script_commit() -> str:
    try:
        commit = subprocess.check_output(
            ["git", "log", "-n", "1", "--format=%H", "--", SCRIPT], cwd=ROOT, text=True
        ).strip()
    except (OSError, subprocess.CalledProcessError) as exc:
        fail(f"could not read the commit of {SCRIPT}: {exc}")
    if not commit:
        fail(f"commit {SCRIPT} before building, so the manifest can name the commit that made the data")
    return commit


def update_manifest(outputs: dict[Path, bytes]) -> bytes:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    entries = {entry["file"]: entry for entry in manifest["files"]}
    data = outputs[OUT]
    entries[OUT.name] = {
        "file": OUT.name,
        "sha256": hashlib.sha256(data).hexdigest(),
        "bytes": len(data),
        "script": SCRIPT,
        "commit": script_commit(),
        "source": {
            "title": "BAAD: a biomass and allometry database for woody plants",
            "doi": "10.1890/14-1889.1",
            "version": "1.0.1",
            "archive": "baad_data.zip",
            "archive_sha256": EXPECTED_SHA256,
            "license": "CC0-1.0",
        },
        "grain": GRAIN,
    }
    return (json.dumps({"schema_version": 1, "files": [entries[key] for key in sorted(entries)]}, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the weighed-plants data from BAAD v1.0.1.")
    parser.add_argument("--check", action="store_true", help="rebuild in memory and exit 1 if any committed file differs")
    args = parser.parse_args()
    print("$ " + " ".join(shlex.quote(part) for part in ["python3", "-I", SCRIPT, *sys.argv[1:]]))
    outputs = build()
    if args.check:
        expected = dict(outputs)
        expected[MANIFEST] = update_manifest(outputs)
        bad = [path for path, data in expected.items() if not path.exists() or path.read_bytes() != data]
        for path in bad:
            print(f"DIFFERS: {path.relative_to(ROOT)}", file=sys.stderr)
        if bad:
            raise SystemExit(1)
        print(f"check: {len(expected)} files identical")
        return
    manifest = update_manifest(outputs)
    for path, data in outputs.items():
        path.write_bytes(data)
        print(f"Wrote {path.relative_to(ROOT)} ({len(data):,} bytes, sha256 {hashlib.sha256(data).hexdigest()})")
    MANIFEST.write_bytes(manifest)
    print(f"Updated {MANIFEST.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
