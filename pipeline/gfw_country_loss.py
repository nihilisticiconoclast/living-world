#!/usr/bin/env python3
"""Fetch, verify, and publish 2025 & 2024 tropical primary forest loss by country (P6-02).

Queries the Global Forest Watch (GFW) Data API (https://data-api.globalforestwatch.org) for
country-level humid tropical primary forest loss in 2024 and 2025 using the exact UMD/WRI
dataset version and filters behind WRI's 29 April 2026 Global Forest Review headline (4.3 Mha):

  - Table:   gadm__tcl__iso_change, pinned version v20260424
             (note: /latest still points to v20250515, which ends in 2024)
  - Inputs:  umd_tree_cover_loss v1.13 (GFC-2025-v1.13, Hansen et al. 2013)
             umd_regional_primary_forest_2001 v201901 (Turubanova et al. 2018)
             gadm_administrative_boundaries v4.1.85 (country names)
  - Filters: umd_tree_cover_density_2000__threshold = 30
             is__umd_regional_primary_forest_2001 = true
             umd_tree_cover_loss__year IN (2024, 2025)

Every HTTP request (URL, parameters, HTTP status, response SHA-256) is logged to stdout and
cached under pipeline/raw/gfw_country_loss/ (git-ignored). An optional GFW_API_KEY environment
variable is forwarded via the x-api-key header if set; the public /download/json endpoint does
not require a key.

Run from the repository root:
    python3 -I pipeline/gfw_country_loss.py
    python3 -I pipeline/gfw_country_loss.py --no-primary-filter   # negative check (must exit 1)

Standard library only.
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import hashlib
import json
import os
import shlex
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "pipeline" / "raw" / "gfw_country_loss"
DATA_DIR = ROOT / "static" / "data"
OUT_JSON = DATA_DIR / "country_loss_2025.json"
MANIFEST_JSON = DATA_DIR / "MANIFEST.json"
CLAIMS_CSV = ROOT / "data" / "claims.csv"

API_BASE = "https://data-api.globalforestwatch.org"
TCL_DATASET = "gadm__tcl__iso_change"
TCL_VERSION = "v20260424"
GADM_DATASET = "gadm_administrative_boundaries"
GADM_VERSION = "v4.1.85"
UMD_TCL_DATASET = "umd_tree_cover_loss"
UMD_TCL_VERSION = "v1.13"
UMD_PRIMARY_DATASET = "umd_regional_primary_forest_2001"
UMD_PRIMARY_VERSION = "v201901"

CANOPY_THRESHOLD = 30
YEARS = (2024, 2025)
TOP_N = 15
SUM_TOLERANCE_HA = Decimal("1e-6")
MAX_OUTPUT_BYTES = 1_000_000
# GADM v4.1.85 stores "México" with a Spanish acute accent; use English spelling on-page (Rule 7).
ENGLISH_NAME_OVERRIDES = {"MEX": "Mexico"}

USER_AGENT = "heartwood-pipeline/1.0 (+https://github.com/nihilisticiconoclast/heartwood)"


def fail(message: str) -> None:
    print(f"ERROR: {message}", file=sys.stderr)
    sys.exit(1)


def q2(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def q4(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def fetch_json_cached(
    cache_key: str,
    url: str,
    params: dict[str, str] | None = None,
    *,
    refresh: bool = False,
    api_key: str = "",
    max_attempts: int = 4,
) -> tuple[Any, dict[str, Any]]:
    """Fetch a JSON response with retry + raw cache and log request details to stdout."""
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    raw_path = RAW_DIR / f"{cache_key}.json"
    meta_path = RAW_DIR / f"{cache_key}.meta.json"

    full_url = f"{url}?{urllib.parse.urlencode(params)}" if params else url

    if not refresh and raw_path.exists() and meta_path.exists():
        raw_bytes = raw_path.read_bytes()
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        digest = sha256_bytes(raw_bytes)
        if meta.get("sha256") != digest:
            fail(f"Cache integrity mismatch for {raw_path.relative_to(ROOT)}")
        log_request(
            cache_key,
            url,
            params,
            status=int(meta["status"]),
            digest=digest,
            nbytes=len(raw_bytes),
            source="cache",
        )
        return json.loads(raw_bytes.decode("utf-8")), meta

    headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    if api_key:
        headers["x-api-key"] = api_key

    last_err: Exception | None = None
    for attempt in range(1, max_attempts + 1):
        try:
            req = urllib.request.Request(full_url, headers=headers)
            with urllib.request.urlopen(req, timeout=120) as resp:
                status = int(resp.status)
                raw_bytes = resp.read()
            digest = sha256_bytes(raw_bytes)
            fetched_date = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")
            meta = {
                "cache_key": cache_key,
                "url": url,
                "params": params or {},
                "status": status,
                "bytes": len(raw_bytes),
                "sha256": digest,
                "query_date": fetched_date,
            }
            part_raw = raw_path.with_suffix(".json.part")
            part_meta = meta_path.with_suffix(".meta.json.part")
            part_raw.write_bytes(raw_bytes)
            part_meta.write_text(json.dumps(meta, indent=2, sort_keys=True) + "\n", encoding="utf-8")
            part_raw.replace(raw_path)
            part_meta.replace(meta_path)
            log_request(
                cache_key,
                url,
                params,
                status=status,
                digest=digest,
                nbytes=len(raw_bytes),
                source="live",
            )
            return json.loads(raw_bytes.decode("utf-8")), meta
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, OSError) as exc:
            last_err = exc
            if isinstance(exc, urllib.error.HTTPError) and exc.code in (400, 401, 403, 404):
                body = exc.read().decode("utf-8", errors="replace")[:400]
                fail(f"HTTP {exc.code} for {url} ({cache_key}): {body}")
            if attempt == max_attempts:
                break
            wait_s = 2 ** (attempt - 1)
            print(
                f"WARN: attempt {attempt}/{max_attempts} failed for {cache_key} ({exc}); "
                f"retrying in {wait_s}s...",
                file=sys.stderr,
            )
            time.sleep(wait_s)

    fail(f"Failed to fetch {url} ({cache_key}) after {max_attempts} attempts: {last_err}")
    raise AssertionError("unreachable")


def log_request(
    label: str,
    url: str,
    params: dict[str, str] | None,
    *,
    status: int,
    digest: str,
    nbytes: int,
    source: str,
) -> None:
    param_str = json.dumps(params or {}, sort_keys=True, ensure_ascii=False)
    print(
        f"REQUEST\t{label}\t{source}\tHTTP {status}\tbytes={nbytes}\tsha256={digest}\t"
        f"url={url}\tparams={param_str}"
    )


def read_verified_2025_headline(claims_path: Path) -> Decimal:
    """Read the verified tropical-primary-loss-2025 headline (Mha) from data/claims.csv."""
    if not claims_path.is_file():
        fail(f"Claims file missing: {claims_path}")
    with claims_path.open(encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            if row["claim_id"] == "tropical-primary-loss-2025":
                if row["status"] not in ("verified", "corrected"):
                    fail(
                        f"Claim tropical-primary-loss-2025 has status={row['status']!r}, "
                        "expected verified or corrected"
                    )
                raw = row["corrected_value"] if row["status"] == "corrected" else row["value"]
                return Decimal(raw.strip())
    fail("Claim tropical-primary-loss-2025 not found in data/claims.csv")
    raise AssertionError("unreachable")


def verify_dataset_versions(refresh: bool, api_key: str) -> dict[str, Any]:
    """Fetch and assert exact versions across all GFW datasets used."""
    tcl_meta, _ = fetch_json_cached(
        f"meta_{TCL_DATASET}_{TCL_VERSION}",
        f"{API_BASE}/dataset/{TCL_DATASET}/{TCL_VERSION}",
        refresh=refresh,
        api_key=api_key,
    )
    tcl_data = tcl_meta.get("data") or {}
    if tcl_data.get("dataset") != TCL_DATASET or tcl_data.get("version") != TCL_VERSION:
        fail(
            f"Unexpected TCL metadata: dataset={tcl_data.get('dataset')!r}, "
            f"version={tcl_data.get('version')!r}"
        )
    if tcl_data.get("status") != "saved":
        fail(f"TCL version {TCL_VERSION} status is {tcl_data.get('status')!r}, expected 'saved'")

    gadm_meta, _ = fetch_json_cached(
        f"meta_{GADM_DATASET}_{GADM_VERSION}",
        f"{API_BASE}/dataset/{GADM_DATASET}/{GADM_VERSION}",
        refresh=refresh,
        api_key=api_key,
    )
    gadm_data = gadm_meta.get("data") or {}
    if gadm_data.get("dataset") != GADM_DATASET or gadm_data.get("version") != GADM_VERSION:
        fail(
            f"Unexpected GADM metadata: dataset={gadm_data.get('dataset')!r}, "
            f"version={gadm_data.get('version')!r}"
        )

    umd_tcl_meta, _ = fetch_json_cached(
        f"meta_{UMD_TCL_DATASET}",
        f"{API_BASE}/dataset/{UMD_TCL_DATASET}",
        refresh=refresh,
        api_key=api_key,
    )
    umd_tcl_versions = (umd_tcl_meta.get("data") or {}).get("versions") or []
    if UMD_TCL_VERSION not in umd_tcl_versions:
        fail(f"Expected {UMD_TCL_VERSION} in {UMD_TCL_DATASET} versions: {umd_tcl_versions}")

    umd_prim_meta, _ = fetch_json_cached(
        f"meta_{UMD_PRIMARY_DATASET}",
        f"{API_BASE}/dataset/{UMD_PRIMARY_DATASET}",
        refresh=refresh,
        api_key=api_key,
    )
    umd_prim_versions = (umd_prim_meta.get("data") or {}).get("versions") or []
    if UMD_PRIMARY_VERSION not in umd_prim_versions:
        fail(f"Expected {UMD_PRIMARY_VERSION} in {UMD_PRIMARY_DATASET} versions: {umd_prim_versions}")

    return {
        "tcl_updated_on": tcl_data.get("updated_on"),
        "umd_tcl_license": ((umd_tcl_meta.get("data") or {}).get("metadata") or {}).get("license"),
        "umd_tcl_learn_more": ((umd_tcl_meta.get("data") or {}).get("metadata") or {}).get("learn_more"),
        "umd_prim_learn_more": ((umd_prim_meta.get("data") or {}).get("metadata") or {}).get("learn_more"),
    }


def get_script_commit() -> str:
    try:
        out = subprocess.check_output(
            ["git", "log", "-n", "1", "--format=%H", "--", "pipeline/gfw_country_loss.py"],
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
        fail(f"Could not determine git commit for pipeline/gfw_country_loss.py: {exc}")
        raise AssertionError("unreachable")


def write_outputs(payload: dict[str, Any], meta_info: dict[str, Any]) -> tuple[str, int]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    encoded = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
    encoded_bytes = encoded.encode("utf-8")
    if len(encoded_bytes) >= MAX_OUTPUT_BYTES:
        fail(
            f"Output {OUT_JSON.relative_to(ROOT)} is {len(encoded_bytes):,} bytes "
            f"(>= {MAX_OUTPUT_BYTES:,} limit)"
        )

    OUT_JSON.write_bytes(encoded_bytes)
    digest = sha256_bytes(encoded_bytes)
    size_bytes = len(encoded_bytes)

    manifest_entry = {
        "file": OUT_JSON.name,
        "sha256": digest,
        "bytes": size_bytes,
        "script": "pipeline/gfw_country_loss.py",
        "commit": get_script_commit(),
        "source": {
            "title": (
                "Global Forest Watch / UMD GLAD humid tropical primary forest loss by country "
                "(gadm__tcl__iso_change)"
            ),
            "doi": "10.1126/science.1244693; 10.1088/1748-9326/aacd1c",
            "version": (
                f"{TCL_DATASET} {TCL_VERSION} "
                f"({UMD_TCL_DATASET} {UMD_TCL_VERSION}; {UMD_PRIMARY_DATASET} {UMD_PRIMARY_VERSION}; "
                f"{GADM_DATASET} {GADM_VERSION})"
            ),
            "url": f"{API_BASE}/dataset/{TCL_DATASET}/{TCL_VERSION}",
            "updated_on": meta_info["tcl_updated_on"],
            "license": "CC-BY-4.0",
        },
        "grain": payload["grain"],
    }

    if MANIFEST_JSON.exists():
        manifest = json.loads(MANIFEST_JSON.read_text(encoding="utf-8"))
        other_files = [e for e in manifest.get("files", []) if e.get("file") != OUT_JSON.name]
    else:
        other_files = []

    all_entries = sorted([*other_files, manifest_entry], key=lambda e: e["file"])
    manifest_out = {"schema_version": 1, "files": all_entries}
    manifest_bytes = (json.dumps(manifest_out, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    MANIFEST_JSON.write_bytes(manifest_bytes)
    return digest, size_bytes


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Fetch and reconcile 2025 & 2024 tropical primary forest loss by country from GFW."
    )
    parser.add_argument("--refresh", action="store_true", help="Ignore cached responses in pipeline/raw/.")
    parser.add_argument(
        "--no-primary-filter",
        action="store_true",
        help="Negative check: omit is__umd_regional_primary_forest_2001 = true (must fail reconciliation).",
    )
    args = parser.parse_args()

    print("$ " + " ".join(shlex.quote(a) for a in [sys.executable, *sys.argv]))

    api_key = os.environ.get("GFW_API_KEY", "").strip()
    meta_info = verify_dataset_versions(refresh=args.refresh, api_key=api_key)

    where_clauses = [
        f"umd_tree_cover_density_2000__threshold = {CANOPY_THRESHOLD}",
        f"umd_tree_cover_loss__year IN ({', '.join(str(y) for y in YEARS)})",
    ]
    prefix = "no_primary" if args.no_primary_filter else "primary"
    if not args.no_primary_filter:
        where_clauses.insert(1, "is__umd_regional_primary_forest_2001 = true")
    where_sql = " AND ".join(where_clauses)

    query_url = f"{API_BASE}/dataset/{TCL_DATASET}/{TCL_VERSION}/download/json"

    global_sql = (
        "SELECT umd_tree_cover_loss__year AS year, "
        "SUM(umd_tree_cover_loss__ha) AS loss_ha, "
        "COUNT(DISTINCT iso) AS country_count "
        f"FROM data WHERE {where_sql} "
        "GROUP BY umd_tree_cover_loss__year "
        "ORDER BY umd_tree_cover_loss__year"
    )
    global_rows, global_meta = fetch_json_cached(
        f"{prefix}_global_{TCL_VERSION}",
        query_url,
        {"sql": global_sql},
        refresh=args.refresh,
        api_key=api_key,
    )

    country_sql = (
        "SELECT iso, umd_tree_cover_loss__year AS year, "
        "SUM(umd_tree_cover_loss__ha) AS loss_ha "
        f"FROM data WHERE {where_sql} "
        "GROUP BY iso, umd_tree_cover_loss__year "
        "ORDER BY iso, umd_tree_cover_loss__year"
    )
    country_rows, country_meta = fetch_json_cached(
        f"{prefix}_countries_{TCL_VERSION}",
        query_url,
        {"sql": country_sql},
        refresh=args.refresh,
        api_key=api_key,
    )

    names_url = f"{API_BASE}/dataset/{GADM_DATASET}/{GADM_VERSION}/download/json"
    names_sql = "SELECT gid_0, country FROM data WHERE adm_level = '0' ORDER BY gid_0"
    name_rows, _ = fetch_json_cached(
        f"gadm_names_{GADM_VERSION}",
        names_url,
        {"sql": names_sql},
        refresh=args.refresh,
        api_key=api_key,
    )

    # Map ISO3 -> GADM country name (deterministic).
    iso_names: dict[str, str] = {}
    for r in name_rows:
        gid = str(r.get("gid_0") or "").strip()
        cname = str(r.get("country") or "").strip()
        if gid and cname:
            iso_names[gid] = ENGLISH_NAME_OVERRIDES.get(gid, cname)

    # Parse global oracle rows.
    global_by_year: dict[int, tuple[Decimal, int]] = {}
    for r in global_rows:
        yr = int(r["year"])
        global_by_year[yr] = (Decimal(str(r["loss_ha"])), int(r["country_count"]))

    for yr in YEARS:
        if yr not in global_by_year:
            fail(f"Global query returned no row for year {yr}")

    # Parse per-country rows and check completeness against global oracle.
    per_iso: dict[str, dict[int, Decimal]] = {}
    year_iso_seen: dict[int, set[str]] = {yr: set() for yr in YEARS}
    year_sums: dict[int, Decimal] = {yr: Decimal("0") for yr in YEARS}

    for r in country_rows:
        iso = str(r["iso"]).strip()
        yr = int(r["year"])
        ha = Decimal(str(r["loss_ha"]))
        if not iso:
            fail(f"Encountered empty ISO code in row: {r!r}")
        if yr not in year_sums:
            fail(f"Unexpected year {yr} in country rows")
        if iso in year_iso_seen[yr]:
            fail(f"Duplicate (iso, year) row for ({iso}, {yr})")
        year_iso_seen[yr].add(iso)
        year_sums[yr] += ha
        per_iso.setdefault(iso, {})[yr] = ha

    # Completeness checks: exact distinct country count and exact sum match.
    for yr in YEARS:
        expected_sum, expected_count = global_by_year[yr]
        actual_count = len(year_iso_seen[yr])
        actual_sum = year_sums[yr]
        diff = abs(actual_sum - expected_sum)
        print(
            f"CHECK\tyear={yr}\tcountries={actual_count}/{expected_count}\t"
            f"sum_ha={actual_sum:.6f}\tglobal_ha={expected_sum:.6f}\tdiff_ha={diff:.9f}"
        )
        if actual_count != expected_count:
            fail(
                f"Truncated response for {yr}: got {actual_count} countries, "
                f"global query reported {expected_count}"
            )
        if diff > SUM_TOLERANCE_HA:
            fail(
                f"Country sum mismatch for {yr}: sum={actual_sum} vs global={expected_sum} "
                f"(diff={diff})"
            )

    # Reconcile 2025 global sum against verified tropical-primary-loss-2025 in data/claims.csv.
    headline_mha = read_verified_2025_headline(CLAIMS_CSV)
    total_2024_ha = global_by_year[2024][0]
    total_2025_ha = global_by_year[2025][0]
    total_2025_mha_rounded = (total_2025_ha / Decimal("1000000")).quantize(
        Decimal("0.1"), rounding=ROUND_HALF_UP
    )
    change_pct = ((total_2025_ha - total_2024_ha) / total_2024_ha) * Decimal("100")

    print(
        f"RECONCILE\t2025_ha={q2(total_2025_ha)}\t2025_mha_rounded={total_2025_mha_rounded}\t"
        f"claims_csv_mha={headline_mha}\tyoy_change_pct={q2(change_pct)}%"
    )
    if total_2025_mha_rounded != headline_mha:
        fail(
            f"2025 global sum {total_2025_ha:,.2f} ha ({total_2025_mha_rounded} Mha) does not "
            f"reconcile to verified tropical-primary-loss-2025 ({headline_mha} Mha)"
        )

    # Deterministic ranking: 2025 loss descending, ties by ISO3 ascending.
    ranked_isos = sorted(
        per_iso.keys(),
        key=lambda iso: (-per_iso[iso].get(2025, Decimal("0")), iso),
    )

    # Compute H14 summary diagnostics over all countries.
    cum_share = Decimal("0")
    countries_to_75 = 0
    for idx, iso in enumerate(ranked_isos, start=1):
        cum_share += per_iso[iso].get(2025, Decimal("0")) / total_2025_ha
        if cum_share >= Decimal("0.75"):
            countries_to_75 = idx
            break

    total_2024_r = q2(total_2024_ha)
    total_2025_r = q2(total_2025_ha)

    top_rows: list[dict[str, Any]] = []
    top_sum_2024_r = Decimal("0")
    top_sum_2025_r = Decimal("0")

    for iso in ranked_isos[:TOP_N]:
        if iso not in iso_names:
            fail(f"Missing GADM country name for ISO3 {iso!r}")
        ha_2024_r = q2(per_iso[iso].get(2024, Decimal("0")))
        ha_2025_r = q2(per_iso[iso].get(2025, Decimal("0")))
        share_2025 = q4(per_iso[iso].get(2025, Decimal("0")) / total_2025_ha)
        top_sum_2024_r += ha_2024_r
        top_sum_2025_r += ha_2025_r
        top_rows.append(
            {
                "iso3": iso,
                "name": iso_names[iso],
                "loss_2024_ha": float(ha_2024_r),
                "loss_2025_ha": float(ha_2025_r),
                "share_2025": float(share_2025),
            }
        )

    rest_2024_r = q2(total_2024_r - top_sum_2024_r)
    rest_2025_r = q2(total_2025_r - top_sum_2025_r)
    if rest_2025_r < 0 or rest_2024_r < 0:
        fail(f"Negative REST loss computed: 2024={rest_2024_r}, 2025={rest_2025_r}")
    rest_share = q4((total_2025_ha - sum(per_iso[iso].get(2025, Decimal("0")) for iso in ranked_isos[:TOP_N])) / total_2025_ha)

    all_rows = [
        *top_rows,
        {
            "iso3": "REST",
            "name": "Rest of the tropics",
            "loss_2024_ha": float(rest_2024_r),
            "loss_2025_ha": float(rest_2025_r),
            "share_2025": float(rest_share),
        },
    ]

    # Verify exact sum of published rows against published totals.
    pub_sum_2025 = sum(Decimal(str(r["loss_2025_ha"])) for r in all_rows)
    pub_sum_2024 = sum(Decimal(str(r["loss_2024_ha"])) for r in all_rows)
    if pub_sum_2025 != total_2025_r or pub_sum_2024 != total_2024_r:
        fail(
            f"Published rows sum mismatch: 2025 {pub_sum_2025} != {total_2025_r} or "
            f"2024 {pub_sum_2024} != {total_2024_r}"
        )

    payload: dict[str, Any] = {
        "grain": (
            "one row = one country (ISO3, name, 2024 ha, 2025 ha) for the top 15 countries "
            "by 2025 humid tropical primary forest loss, plus one REST row (global total minus top 15)"
        ),
        "dataset": TCL_DATASET,
        "version": TCL_VERSION,
        "dataset_updated_on": meta_info["tcl_updated_on"],
        "underlying_datasets": {
            "tree_cover_loss": f"{UMD_TCL_DATASET} {UMD_TCL_VERSION} (GFC-2025-v1.13)",
            "primary_forest_mask": f"{UMD_PRIMARY_DATASET} {UMD_PRIMARY_VERSION}",
            "boundaries": f"{GADM_DATASET} {GADM_VERSION}",
        },
        "filters": {
            "umd_tree_cover_density_2000__threshold": CANOPY_THRESHOLD,
            "is__umd_regional_primary_forest_2001": True,
            "years": list(YEARS),
        },
        "query_date": country_meta["query_date"],
        "totals": {
            "countries_with_primary_forest_loss": global_by_year[2025][1],
            "loss_2024_ha": float(total_2024_r),
            "loss_2025_ha": float(total_2025_r),
            "loss_2025_mha_rounded": float(total_2025_mha_rounded),
            "change_pct": float(q2(change_pct)),
        },
        "countries": all_rows,
    }

    digest, size_bytes = write_outputs(payload, meta_info)

    print("\nrank\tiso3\tname\tloss_2024_ha\tloss_2025_ha\tshare_2025\tcum_share")
    running = Decimal("0")
    for rank, row in enumerate(all_rows, start=1):
        running += Decimal(str(row["loss_2025_ha"])) / total_2025_r
        label = str(rank) if row["iso3"] != "REST" else "-"
        print(
            f"{label}\t{row['iso3']}\t{row['name']}\t{row['loss_2024_ha']:,.2f}\t"
            f"{row['loss_2025_ha']:,.2f}\t{row['share_2025']*100:.2f}%\t{running*100:.2f}%"
        )

    bra_share = (per_iso["BRA"][2025] / total_2025_ha) * Decimal("100")
    top3 = [f"{iso} ({iso_names[iso]})" for iso in ranked_isos[:3]]
    print(
        f"\nH14_SUMMARY\tbrazil_share={bra_share:.2f}%\ttop3={', '.join(top3)}\t"
        f"countries_for_75pct={countries_to_75}"
    )
    print(f"WROTE\t{OUT_JSON.relative_to(ROOT)}\tbytes={size_bytes}\tsha256={digest}")


if __name__ == "__main__":
    main()
