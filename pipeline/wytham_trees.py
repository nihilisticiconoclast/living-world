#!/usr/bin/env python3
"""Download, verify, and extract the Wytham Woods 1.4 ha tree table (P2-02).

Source: Zenodo 10.5281/zenodo.7307956 (Calders et al., 2022, CC BY 4.0).
Per CLAUDE.md Rule 10, this script uses the authors' published tree-level
summary tables inside ``analysis_and_figures.zip`` (25.7 MB) rather than
downloading the 39.47 GB ``DATA_QSM_opt.zip`` archive of .mat QSM files.

Run from the repo root:
    python3 -I pipeline/wytham_trees.py

Standard library only.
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
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "pipeline" / "raw" / "wytham"
DATA_DIR = ROOT / "static" / "data"
OUT_JSON = DATA_DIR / "wytham_trees.json"
MANIFEST_JSON = DATA_DIR / "MANIFEST.json"

ZENODO_RECORD_ID = "7307956"
ZENODO_API_URL = f"https://zenodo.org/api/records/{ZENODO_RECORD_ID}"
EXPECTED_DOI = "10.5281/zenodo.7307956"
EXPECTED_VERSION = "Version 1.0"
EXPECTED_ZENODO_FILE_COUNT = 4
ARCHIVE_NAME = "analysis_and_figures.zip"
EXPECTED_ARCHIVE_SIZE = 25_738_978
EXPECTED_ARCHIVE_MD5 = "74ea459ec8588c3aa361cebb02517047"

MEMBER_TREES_SUMMARY = "analysis_and_figures/trees_summary.csv"
MEMBER_TLS_SUMMARY = "analysis_and_figures/tls_summary.csv"
MEMBER_LINKED_CENSUS = "analysis_and_figures/LINKED_tls_census.csv"

# 1.4 ha study plot bounds in the Wytham ForestGEO frame (TLS_Inventory.ipynb cell 6)
PLOT_X_MIN = 0.0
PLOT_X_MAX = 140.0
PLOT_Y_MIN = 100.0
PLOT_Y_MAX = 200.0

# Paper oracles (Calders et al. 2022, §2.2.1 & §3.1)
ORACLE_TOTAL_TREES = 835
ORACLE_LIVE_TREES = 815
ORACLE_RAW_SEGMENTED_TREES = 876
ORACLE_LIVE_VOLUME_M3 = 1039.6
ORACLE_VOLUME_TOL_FRAC = 0.01  # ±1%
LARGE_TREE_DBH_THRESHOLD_CM = 53.1
MAX_OUTPUT_BYTES = 1_000_000  # < 1 MB per brief

USER_AGENT = "living-world-pipeline/1.0 (+https://github.com/nihilisticiconoclast/living-world)"


def fail(message: str) -> None:
    print(f"ERROR: {message}", file=sys.stderr)
    sys.exit(1)


def compute_hash(path: Path, algorithm: str) -> str:
    h = hashlib.new(algorithm)
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def fetch_with_retry(url: str, dest: Path, max_attempts: int = 4) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_suffix(dest.suffix + ".part")
    for attempt in range(1, max_attempts + 1):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=120) as resp, open(part, "wb") as out:
                while True:
                    chunk = resp.read(1 << 20)
                    if not chunk:
                        break
                    out.write(chunk)
            part.replace(dest)
            return
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            if part.exists():
                part.unlink()
            if attempt == max_attempts:
                fail(f"Failed to fetch {url} after {max_attempts} attempts: {exc}")
            wait_s = 2 ** (attempt - 1)
            print(f"WARN: attempt {attempt} failed ({exc}); retrying in {wait_s}s...", file=sys.stderr)
            time.sleep(wait_s)


def load_zenodo_metadata(refresh: bool = False) -> dict[str, Any]:
    meta_path = RAW_DIR / f"zenodo_{ZENODO_RECORD_ID}.json"
    if refresh or not meta_path.exists():
        print(f"Fetching Zenodo record metadata: {ZENODO_API_URL}")
        fetch_with_retry(ZENODO_API_URL, meta_path)
    else:
        print(f"Using cached Zenodo metadata: {meta_path.relative_to(ROOT)}")

    with open(meta_path, encoding="utf-8") as f:
        record = json.load(f)

    doi = record.get("doi")
    version = record.get("metadata", {}).get("version")
    files = record.get("files", [])

    if doi != EXPECTED_DOI:
        fail(f"Unexpected Zenodo DOI: got {doi!r}, expected {EXPECTED_DOI!r}")
    if version != EXPECTED_VERSION:
        fail(f"Unexpected Zenodo version: got {version!r}, expected {EXPECTED_VERSION!r}")
    if len(files) != EXPECTED_ZENODO_FILE_COUNT:
        fail(
            f"Zenodo file count mismatch: record lists {len(files)} files, "
            f"expected {EXPECTED_ZENODO_FILE_COUNT}"
        )

    print(f"Zenodo record verified: DOI {doi} ({version}), {len(files)} files listed.")
    return record


def ensure_archive(record: dict[str, Any]) -> Path:
    entries = {f["key"]: f for f in record["files"]}
    if ARCHIVE_NAME not in entries:
        fail(f"Zenodo record {EXPECTED_DOI} does not list {ARCHIVE_NAME!r}")

    entry = entries[ARCHIVE_NAME]
    rec_size = int(entry["size"])
    rec_checksum = str(entry["checksum"])
    if not rec_checksum.startswith("md5:"):
        fail(f"Unexpected checksum format in Zenodo record: {rec_checksum!r}")
    rec_md5 = rec_checksum.split(":", 1)[1].lower()

    if rec_size != EXPECTED_ARCHIVE_SIZE:
        fail(f"Zenodo {ARCHIVE_NAME} size changed: got {rec_size}, expected {EXPECTED_ARCHIVE_SIZE}")
    if rec_md5 != EXPECTED_ARCHIVE_MD5:
        fail(f"Zenodo {ARCHIVE_NAME} MD5 changed: got {rec_md5}, expected {EXPECTED_ARCHIVE_MD5}")

    archive_path = RAW_DIR / ARCHIVE_NAME
    download_url = entry.get("links", {}).get("self")
    if not download_url:
        download_url = f"https://zenodo.org/api/records/{ZENODO_RECORD_ID}/files/{ARCHIVE_NAME}/content"

    if archive_path.exists():
        actual_size = archive_path.stat().st_size
        actual_md5 = compute_hash(archive_path, "md5")
        if actual_size == rec_size and actual_md5 == rec_md5:
            print(f"Using cached {archive_path.relative_to(ROOT)} (size={actual_size}, md5={actual_md5})")
            return archive_path
        print(
            f"Cached {ARCHIVE_NAME} mismatch (size={actual_size}, md5={actual_md5}); re-downloading...",
            file=sys.stderr,
        )

    print(f"Downloading {ARCHIVE_NAME} ({rec_size:,} bytes) from {download_url}")
    fetch_with_retry(download_url, archive_path)

    actual_size = archive_path.stat().st_size
    actual_md5 = compute_hash(archive_path, "md5")
    if actual_size != rec_size:
        fail(f"Downloaded {ARCHIVE_NAME} size mismatch: got {actual_size}, expected {rec_size}")
    if actual_md5 != rec_md5:
        fail(f"Downloaded {ARCHIVE_NAME} MD5 mismatch: got {actual_md5}, expected {rec_md5}")

    print(f"Archive verified: {ARCHIVE_NAME} size={actual_size:,} bytes, md5={actual_md5}")
    return archive_path


def parse_csv_member(zf: zipfile.ZipFile, member: str) -> list[dict[str, str]]:
    try:
        raw = zf.read(member).decode("utf-8-sig")
    except KeyError:
        fail(f"Archive is missing expected member {member!r}")
    return list(csv.DictReader(io.StringIO(raw)))


def parse_finite_float(raw: str, field: str, tree_id: str) -> float:
    try:
        val = float(raw)
    except (TypeError, ValueError) as exc:
        fail(f"Tree {tree_id!r}: non-numeric {field}={raw!r} ({exc})")
    if not math.isfinite(val):
        fail(f"Tree {tree_id!r}: non-finite {field}={raw!r}")
    return val


def extract_and_verify(archive_path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    with zipfile.ZipFile(archive_path) as zf:
        bad = zf.testzip()
        if bad is not None:
            fail(f"Corrupted zip entry in {archive_path.name}: {bad}")

        tls_rows = parse_csv_member(zf, MEMBER_TLS_SUMMARY)
        census_rows = parse_csv_member(zf, MEMBER_LINKED_CENSUS)
        summary_rows = parse_csv_member(zf, MEMBER_TREES_SUMMARY)

    if len(tls_rows) != ORACLE_RAW_SEGMENTED_TREES:
        fail(
            f"{MEMBER_TLS_SUMMARY} row count mismatch: got {len(tls_rows)}, "
            f"expected {ORACLE_RAW_SEGMENTED_TREES}"
        )
    if len(census_rows) != ORACLE_RAW_SEGMENTED_TREES:
        fail(
            f"{MEMBER_LINKED_CENSUS} row count mismatch: got {len(census_rows)}, "
            f"expected {ORACLE_RAW_SEGMENTED_TREES}"
        )

    # Replicate Calders et al. TLS_Inventory.ipynb cell 6: join tls_summary + LINKED_tls_census
    # and retain trees whose stem at 1.3 m overlaps the 1.4 ha study plot [0, 140] x [100, 200].
    census_by_id: dict[str, dict[str, str]] = {}
    for row in census_rows:
        tid = row["Tree_ID"].strip()
        if tid in census_by_id:
            fail(f"Duplicate Tree_ID {tid!r} in {MEMBER_LINKED_CENSUS}")
        census_by_id[tid] = row

    filtered_by_id: dict[str, dict[str, Any]] = {}
    for row in tls_rows:
        tid = row["Tree_ID"].strip()
        if tid in filtered_by_id:
            fail(f"Duplicate Tree_ID {tid!r} in {MEMBER_TLS_SUMMARY}")
        if tid not in census_by_id:
            fail(f"Tree_ID {tid!r} in {MEMBER_TLS_SUMMARY} missing from {MEMBER_LINKED_CENSUS}")

        x_raw = parse_finite_float(row["stemlocx_[m]"], "stemlocx_[m]", tid)
        y_raw = parse_finite_float(row["stemlocy_[m]"], "stemlocy_[m]", tid)
        dbh_pts_str = row["DBH_pts_[m]"].strip()
        if dbh_pts_str and dbh_pts_str.upper() != "NA":
            dbh_m = parse_finite_float(dbh_pts_str, "DBH_pts_[m]", tid)
        else:
            dbh_m = parse_finite_float(row["DBH_QSM_avg_[m]"], "DBH_QSM_avg_[m]", tid)
        vol_m3 = parse_finite_float(row["Vol_QSM_avg_[m3]"], "Vol_QSM_avg_[m3]", tid)

        if dbh_m <= 0:
            fail(f"Tree {tid!r}: non-positive DBH {dbh_m}")
        if vol_m3 <= 0:
            fail(f"Tree {tid!r}: non-positive volume {vol_m3}")

        # Boundary condition from TLS_Inventory.ipynb cell 6
        if (
            x_raw + dbh_m / 2.0 < PLOT_X_MIN
            or x_raw - dbh_m / 2.0 > PLOT_X_MAX
            or y_raw + dbh_m / 2.0 < PLOT_Y_MIN
            or y_raw - dbh_m / 2.0 > PLOT_Y_MAX
        ):
            continue

        dead_flag = census_by_id[tid]["Dead"].strip()
        if dead_flag not in ("N", "Y"):
            fail(f"Tree {tid!r}: unexpected Dead flag {dead_flag!r}")

        filtered_by_id[tid] = {
            "tree_id": tid,
            "x_raw": x_raw,
            "y_raw": y_raw,
            "dbh_m": dbh_m,
            "vol_raw": vol_m3,
            "live": dead_flag == "N",
        }

    # Cross-check against the authors' published trees_summary.csv
    summary_by_id: dict[str, dict[str, str]] = {}
    for row in summary_rows:
        tid = row["TLS_ID"].strip()
        if tid in summary_by_id:
            fail(f"Duplicate TLS_ID {tid!r} in {MEMBER_TREES_SUMMARY}")
        summary_by_id[tid] = row

    if set(filtered_by_id) != set(summary_by_id):
        only_filtered = sorted(set(filtered_by_id) - set(summary_by_id))
        only_summary = sorted(set(summary_by_id) - set(filtered_by_id))
        fail(
            f"Boundary-filtered join does not match {MEMBER_TREES_SUMMARY}: "
            f"only_in_filtered={only_filtered[:5]} ({len(only_filtered)}), "
            f"only_in_summary={only_summary[:5]} ({len(only_summary)})"
        )

    for tid, rec in filtered_by_id.items():
        srow = summary_by_id[tid]
        s_vol = parse_finite_float(srow["Vol_QSM_avg_[m3]"], "Vol_QSM_avg_[m3]", tid)
        s_dbh = parse_finite_float(srow["DBH_TLS_[m]"], "DBH_TLS_[m]", tid)
        s_x = parse_finite_float(srow["stemlocx_[m]"], "stemlocx_[m]", tid)
        s_y = parse_finite_float(srow["stemlocy_[m]"], "stemlocy_[m]", tid)
        s_live = srow["Dead"].strip() == "N"
        if (
            abs(rec["vol_raw"] - s_vol) > 1e-5
            or abs(rec["dbh_m"] - s_dbh) > 1e-6
            or abs(rec["x_raw"] - s_x) > 1e-5
            or abs(rec["y_raw"] - s_y) > 1e-5
            or rec["live"] != s_live
        ):
            fail(f"Tree {tid!r}: value mismatch between joined tables and {MEMBER_TREES_SUMMARY}")

    # Build final sorted table (origin shifted to SW corner of the 1.4 ha plot: x=0, y=100)
    trees: list[dict[str, Any]] = []
    raw_live_vol = 0.0
    for tid in sorted(filtered_by_id):
        rec = filtered_by_id[tid]
        if rec["live"]:
            raw_live_vol += rec["vol_raw"]
        trees.append(
            {
                "tree_id": tid,
                "x": round(rec["x_raw"] - PLOT_X_MIN, 2),
                "y": round(rec["y_raw"] - PLOT_Y_MIN, 2),
                "dbh_cm": round(rec["dbh_m"] * 100.0, 2),
                "volume_m3": round(rec["vol_raw"], 3),
                "live": rec["live"],
            }
        )

    # Oracle checks (Calders et al. 2022)
    total_count = len(trees)
    live_trees = [t for t in trees if t["live"]]
    dead_count = total_count - len(live_trees)
    live_count = len(live_trees)

    if total_count != ORACLE_TOTAL_TREES:
        fail(f"Oracle count failure: total trees = {total_count}, expected {ORACLE_TOTAL_TREES}")
    if live_count != ORACLE_LIVE_TREES:
        fail(f"Oracle count failure: live trees = {live_count}, expected {ORACLE_LIVE_TREES}")

    rounded_live_vol = sum(t["volume_m3"] for t in live_trees)
    vol_rel_diff = abs(rounded_live_vol - ORACLE_LIVE_VOLUME_M3) / ORACLE_LIVE_VOLUME_M3
    if vol_rel_diff > ORACLE_VOLUME_TOL_FRAC:
        fail(
            f"Oracle volume failure: live volume = {rounded_live_vol:.3f} m3 "
            f"(raw {raw_live_vol:.3f} m3), differs by {vol_rel_diff * 100:.2f}% from "
            f"{ORACLE_LIVE_VOLUME_M3} m3 (limit {ORACLE_VOLUME_TOL_FRAC * 100:.1f}%)"
        )

    large_trees = [t for t in live_trees if t["dbh_cm"] > LARGE_TREE_DBH_THRESHOLD_CM]
    large_vol = sum(t["volume_m3"] for t in large_trees)

    stats = {
        "total_trees": total_count,
        "live_trees": live_count,
        "dead_trees": dead_count,
        "raw_live_volume_m3": raw_live_vol,
        "rounded_live_volume_m3": rounded_live_vol,
        "volume_diff_pct": (rounded_live_vol - ORACLE_LIVE_VOLUME_M3) / ORACLE_LIVE_VOLUME_M3 * 100.0,
        "large_tree_count": len(large_trees),
        "large_tree_stem_pct": len(large_trees) / live_count * 100.0,
        "large_tree_volume_m3": large_vol,
        "large_tree_volume_pct": large_vol / rounded_live_vol * 100.0,
    }
    return trees, stats


def get_script_commit() -> str:
    try:
        out = subprocess.check_output(
            ["git", "log", "-n", "1", "--format=%H", "--", "pipeline/wytham_trees.py"],
            cwd=ROOT,
            text=True,
            stderr=subprocess.PIPE,
        ).strip()
        if out:
            return out
        return subprocess.check_output(
            ["git", "rev-parse", "HEAD"],
            cwd=ROOT,
            text=True,
            stderr=subprocess.PIPE,
        ).strip()
    except (OSError, subprocess.CalledProcessError) as exc:
        fail(f"Could not determine git commit for pipeline/wytham_trees.py: {exc}")
        raise AssertionError("unreachable")


def write_outputs(trees: list[dict[str, Any]], record: dict[str, Any]) -> tuple[str, int]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    payload = {
        "grain": "one tree (Calders et al. 2022 segmentation)",
        "plot": {
            "area_ha": 1.4,
            "width_m": 140,
            "height_m": 100,
            "origin": (
                "South-west corner of the 1.4 ha study plot at (stemlocx = 0 m, stemlocy = 100 m) "
                "in the Wytham ForestGEO plot frame; x = stemlocx_[m], y = stemlocy_[m] - 100. "
                "Two boundary-straddling stems whose centre lies within half a stem diameter of "
                "the 0 m or 140 m edge (tree_id 410 at x = -0.17 m and 253 at x = 140.15 m) are "
                "retained per Calders et al. (2022)."
            ),
            "units": "m",
        },
        "trees": trees,
    }

    encoded = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
    encoded_bytes = encoded.encode("utf-8")
    if len(encoded_bytes) >= MAX_OUTPUT_BYTES:
        fail(f"Output {OUT_JSON.relative_to(ROOT)} is {len(encoded_bytes):,} bytes (>= {MAX_OUTPUT_BYTES:,} limit)")

    with open(OUT_JSON, "wb") as f:
        f.write(encoded_bytes)

    sha256 = hashlib.sha256(encoded_bytes).hexdigest()
    size_bytes = len(encoded_bytes)

    manifest_entry = {
        "file": OUT_JSON.name,
        "sha256": sha256,
        "bytes": size_bytes,
        "script": "pipeline/wytham_trees.py",
        "commit": get_script_commit(),
        "source": {
            "title": record["metadata"]["title"],
            "doi": record["doi"],
            "version": record["metadata"]["version"],
            "archive": ARCHIVE_NAME,
            "archive_md5": EXPECTED_ARCHIVE_MD5,
            "license": "CC-BY-4.0",
        },
        "grain": (
            "one row = one tree as segmented in Calders et al. 2022; "
            "multi-stem bases split below 1.3 m count as separate trees"
        ),
    }

    if MANIFEST_JSON.exists():
        with open(MANIFEST_JSON, encoding="utf-8") as f:
            manifest = json.load(f)
        other_files = [e for e in manifest.get("files", []) if e.get("file") != OUT_JSON.name]
    else:
        other_files = []

    all_entries = sorted([*other_files, manifest_entry], key=lambda e: e["file"])
    manifest_out = {"schema_version": 1, "files": all_entries}
    manifest_bytes = (json.dumps(manifest_out, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    with open(MANIFEST_JSON, "wb") as f:
        f.write(manifest_bytes)

    return sha256, size_bytes


def main() -> None:
    parser = argparse.ArgumentParser(description="Build static/data/wytham_trees.json from Zenodo 10.5281/zenodo.7307956.")
    parser.add_argument(
        "--refresh-metadata",
        action="store_true",
        help="Re-fetch Zenodo record JSON instead of using the cached copy.",
    )
    args = parser.parse_args()

    echoed = " ".join(shlex.quote(arg) for arg in ["python3", "-I", "pipeline/wytham_trees.py", *sys.argv[1:]])
    print(f"$ {echoed}")

    record = load_zenodo_metadata(refresh=args.refresh_metadata)
    archive_path = ensure_archive(record)
    trees, stats = extract_and_verify(archive_path)
    sha256, size_bytes = write_outputs(trees, record)

    print("Oracle checks PASSED:")
    print(
        f"  Counts: total={stats['total_trees']} (expected {ORACLE_TOTAL_TREES}), "
        f"live={stats['live_trees']} (expected {ORACLE_LIVE_TREES}), dead={stats['dead_trees']}"
    )
    print(
        f"  Live woody volume: {stats['rounded_live_volume_m3']:.3f} m3 "
        f"(raw {stats['raw_live_volume_m3']:.6f} m3; paper {ORACLE_LIVE_VOLUME_M3} m3, "
        f"diff {stats['volume_diff_pct']:+.4f}%)"
    )
    print(
        f"  Large live trees (DBH > {LARGE_TREE_DBH_THRESHOLD_CM} cm): "
        f"{stats['large_tree_count']} / {stats['live_trees']} ({stats['large_tree_stem_pct']:.2f}% of live stems), "
        f"volume {stats['large_tree_volume_m3']:.3f} m3 ({stats['large_tree_volume_pct']:.2f}% of live volume)"
    )
    print(f"Wrote {OUT_JSON.relative_to(ROOT)} ({size_bytes:,} bytes, sha256={sha256})")
    print(f"Updated {MANIFEST_JSON.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
