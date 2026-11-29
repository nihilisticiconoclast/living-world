#!/usr/bin/env python3
"""Verify static/data/MANIFEST.json against files in static/data/ (D-001).

Recomputes SHA-256 and byte size for every file listed in MANIFEST.json,
checks required provenance fields, and fails (exit 1) on any mismatch,
missing file, or unlisted file inside static/data/.

Run from the repo root:
    python3 -I pipeline/verify_manifest.py

Standard library only.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DATA_DIR = ROOT / "static" / "data"
MANIFEST_FILENAME = "MANIFEST.json"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def verify_directory(data_dir: Path) -> list[str]:
    errors: list[str] = []
    manifest_path = data_dir / MANIFEST_FILENAME

    if not data_dir.is_dir():
        return [f"Data directory does not exist: {data_dir}"]
    if not manifest_path.is_file():
        return [f"Missing manifest: {manifest_path}"]

    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return [f"Could not parse {manifest_path}: {exc}"]

    files = manifest.get("files")
    if not isinstance(files, list):
        return [f"{MANIFEST_FILENAME}: 'files' must be a list"]

    listed: set[str] = set()
    resolved_dir = data_dir.resolve()

    for idx, entry in enumerate(files):
        if not isinstance(entry, dict):
            errors.append(f"{MANIFEST_FILENAME}: files[{idx}] must be an object")
            continue

        rel = entry.get("file")
        if not isinstance(rel, str) or not rel or rel.startswith("/") or "\\" in rel:
            errors.append(f"{MANIFEST_FILENAME}: files[{idx}] has invalid 'file' path: {rel!r}")
            continue
        if rel == MANIFEST_FILENAME:
            errors.append(f"{MANIFEST_FILENAME}: must not list itself")
            continue
        if rel in listed:
            errors.append(f"{MANIFEST_FILENAME}: duplicate entry for {rel!r}")
            continue
        listed.add(rel)

        # Required D-001 provenance fields
        for key in ("sha256", "bytes", "script", "commit", "source", "grain"):
            if key not in entry or entry[key] in (None, ""):
                errors.append(f"{MANIFEST_FILENAME}: {rel}: missing required field {key!r}")

        source = entry.get("source")
        if isinstance(source, dict):
            for skey in ("doi", "version"):
                if not source.get(skey):
                    errors.append(f"{MANIFEST_FILENAME}: {rel}: missing source.{skey}")
        else:
            errors.append(f"{MANIFEST_FILENAME}: {rel}: 'source' must be an object")

        target = (data_dir / rel).resolve()
        try:
            target.relative_to(resolved_dir)
        except ValueError:
            errors.append(f"{MANIFEST_FILENAME}: {rel}: path escapes data directory")
            continue

        if not target.is_file():
            errors.append(f"{rel}: listed in {MANIFEST_FILENAME} but file is missing")
            continue

        actual_bytes = target.stat().st_size
        expected_bytes = entry.get("bytes")
        if actual_bytes != expected_bytes:
            errors.append(
                f"{rel}: byte size mismatch (actual={actual_bytes}, manifest={expected_bytes})"
            )

        actual_sha = sha256_file(target)
        expected_sha = str(entry.get("sha256", "")).lower()
        if actual_sha != expected_sha:
            errors.append(
                f"{rel}: SHA-256 mismatch (actual={actual_sha}, manifest={expected_sha})"
            )

    # Check for any unlisted files under data_dir
    for path in sorted(data_dir.rglob("*")):
        if not path.is_file():
            continue
        rel = path.relative_to(data_dir).as_posix()
        if rel == MANIFEST_FILENAME:
            continue
        if rel not in listed:
            errors.append(f"{rel}: present in {data_dir.name}/ but not listed in {MANIFEST_FILENAME}")

    return errors


def main() -> None:
    parser = argparse.ArgumentParser(description="Verify static/data/MANIFEST.json (D-001).")
    parser.add_argument(
        "data_dir",
        nargs="?",
        type=Path,
        default=DEFAULT_DATA_DIR,
        help="Directory containing MANIFEST.json and data files (default: static/data).",
    )
    args = parser.parse_args()

    errors = verify_directory(args.data_dir)
    if errors:
        for err in errors:
            print(f"FAIL: {err}", file=sys.stderr)
        sys.exit(1)

    manifest = json.loads((args.data_dir / MANIFEST_FILENAME).read_text(encoding="utf-8"))
    entries = manifest["files"]
    total_bytes = sum(int(e["bytes"]) for e in entries)
    print(f"verify_manifest: OK ({len(entries)} file(s) verified, {total_bytes:,} bytes)")


if __name__ == "__main__":
    main()
