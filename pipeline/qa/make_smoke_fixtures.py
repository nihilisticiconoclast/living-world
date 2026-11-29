"""Generate deterministic binary smoke-test fixtures for P0-12.

Writes:
  - static/_smoke/tiny.pmtiles  (valid PMTiles v3 archive, < 200 KB)
  - static/_smoke/tiny.parquet  (valid ZSTD Parquet with 1,000 rows: id INT32, v FLOAT32, < 100 KB)

Dependencies (run in a Python venv with pyarrow and pmtiles installed):
    python3 -I pipeline/qa/make_smoke_fixtures.py
"""

from __future__ import annotations

import gzip
import hashlib
import math
from pathlib import Path

import pyarrow as pa
import pyarrow.parquet as pq
from pmtiles.reader import MmapSource, Reader
from pmtiles.tile import Compression, TileType, zxy_to_tileid
from pmtiles.writer import Writer

REPO_ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = REPO_ROOT / "static" / "_smoke"
PMTILES_PATH = OUT_DIR / "tiny.pmtiles"
PARQUET_PATH = OUT_DIR / "tiny.parquet"

PARQUET_ROW_COUNT = 1_000


def _gzip_deterministic(data: bytes) -> bytes:
    """Compress with gzip using mtime=0 so output bytes are deterministic."""
    return gzip.compress(data, compresslevel=9, mtime=0)


def _minimal_mvt_tile(z: int, x: int, y: int) -> bytes:
    """Build a tiny deterministic synthetic tile payload (gzipped JSON/MVT-like bytes)."""
    payload = f'{{"z":{z},"x":{x},"y":{y},"smoke":"living-world"}}\n'.encode("utf-8")
    return _gzip_deterministic(payload)


def build_tiny_pmtiles(path: Path) -> None:
    """Create a valid, deterministic PMTiles v3 archive covering z0–z2."""
    # Patch gzip.compress inside pmtiles.writer? pmtiles.writer uses zlib/gzip;
    # let's verify determinism directly and enforce mtime=0 if pmtiles uses gzip.
    import pmtiles.writer as pw

    orig_gzip_compress = pw.gzip.compress

    def _det_compress(data: bytes, compresslevel: int = 9, *, mtime: int | None = 0) -> bytes:
        return orig_gzip_compress(data, compresslevel=compresslevel, mtime=0)

    pw.gzip.compress = _det_compress  # type: ignore[assignment]
    try:
        with path.open("wb") as f:
            writer = Writer(f)
            for z in range(0, 3):
                n = 1 << z
                for x in range(n):
                    for y in range(n):
                        tid = zxy_to_tileid(z, x, y)
                        writer.write_tile(tid, _minimal_mvt_tile(z, x, y))
            writer.finalize(
                header={
                    "tile_type": TileType.MVT,
                    "tile_compression": Compression.GZIP,
                    "min_lon_e7": -180 * 10_000_000,
                    "min_lat_e7": -85 * 10_000_000,
                    "max_lon_e7": 180 * 10_000_000,
                    "max_lat_e7": 85 * 10_000_000,
                    "min_zoom": 0,
                    "max_zoom": 2,
                    "center_zoom": 0,
                    "center_lon_e7": 0,
                    "center_lat_e7": 0,
                },
                metadata={
                    "name": "living-world-smoke",
                    "description": "Deterministic z0-z2 PMTiles v3 smoke fixture",
                    "format": "pbf",
                },
            )
    finally:
        pw.gzip.compress = orig_gzip_compress  # type: ignore[assignment]

    # Verify archive reads back cleanly and starts with PMTiles v3 magic
    raw = path.read_bytes()
    if not raw.startswith(b"PMTiles\x03"):
        raise RuntimeError("Generated tiny.pmtiles does not start with PMTiles v3 magic")
    if len(raw) >= 200_000:
        raise RuntimeError(f"tiny.pmtiles exceeds 200 KB: {len(raw)} bytes")
    with path.open("rb") as f:
        reader = Reader(MmapSource(f))
        hdr = reader.header()
        if hdr["max_zoom"] != 2 or reader.get(0, 0, 0) is None:
            raise RuntimeError("tiny.pmtiles round-trip verification failed")


def build_tiny_parquet(path: Path) -> None:
    """Create a deterministic ZSTD Parquet file with 1,000 rows (id INT32, v FLOAT32)."""
    ids = pa.array(list(range(PARQUET_ROW_COUNT)), type=pa.int32())
    vals = pa.array(
        [round(math.sin(i * 0.1) * 100.0, 4) for i in range(PARQUET_ROW_COUNT)],
        type=pa.float32(),
    )
    table = pa.table({"id": ids, "v": vals})
    pq.write_table(
        table,
        path,
        compression="zstd",
        compression_level=3,
        use_dictionary=False,
        write_statistics=True,
        store_schema=True,
    )

    raw = path.read_bytes()
    if not (raw.startswith(b"PAR1") and raw.endswith(b"PAR1")):
        raise RuntimeError("Generated tiny.parquet missing PAR1 magic bytes")
    if len(raw) >= 100_000:
        raise RuntimeError(f"tiny.parquet exceeds 100 KB: {len(raw)} bytes")
    back = pq.read_table(path)
    if back.num_rows != PARQUET_ROW_COUNT:
        raise RuntimeError(f"Expected {PARQUET_ROW_COUNT} rows, got {back.num_rows}")


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    build_tiny_pmtiles(PMTILES_PATH)
    build_tiny_parquet(PARQUET_PATH)
    for p in (PMTILES_PATH, PARQUET_PATH):
        print(f"{p.relative_to(REPO_ROOT).as_posix()}  {p.stat().st_size} bytes  sha256={_sha256(p)}")


if __name__ == "__main__":
    main()
