# Hosting smoke test (P0-12)

Measured on 29 November 2026 using `scripts/smoke_hosting.mjs` (zero external dependencies, raw `node:http` / `node:https` with no automatic gzip decompression).

## Headline findings

- **Does GitHub Pages serve HTTP 206 range requests?** **Yes** — verified live on `https://nihilisticiconoclast.github.io/living-world/fonts/jost-latin-400-normal.woff2` (`206`, `Content-Range: bytes 0-126/9404`, `127 B`; suffix range `bytes=-16` → `206`, `bytes 9388-9403/9404`, `16 B`; `Range` + `Accept-Encoding: gzip` → `206`, `Content-Encoding: none`, `127 B`). *Caveat:* the `_smoke/*` fixtures (`tiny.pmtiles`, `tiny.parquet`, `tiny.wasm`, `Case.txt`) are introduced in this PR and therefore return `404` on live Pages until merge and deploy; re-run `node scripts/smoke_hosting.mjs https://nihilisticiconoclast.github.io/living-world` immediately after merge to confirm `.pmtiles`, `.parquet`, and `.wasm` (`application/wasm`) directly.
- **Does DuckDB-Wasm fit under the 25 MB file limit?** **No** (raw). Every `.wasm` bundle in `@duckdb/duckdb-wasm@1.33.1-dev57.0` exceeds 25 MB (`duckdb-eh.wasm` is **35.91 MB / 34.25 MiB**; `duckdb-mvp.wasm` is **41.33 MB / 39.41 MiB**), though all fit under the **50 MiB** hard ceiling (and gzip to **8.09–9.22 MB** over the wire).
- **Local vs live surprise found:** `npm run preview` (SvelteKit 3 / Vite 8 preview server) **misparses suffix byte ranges (`Range: bytes=-16`)** as `bytes 0-16/<size>` (returning 17 bytes from the start of the file instead of the last 16 bytes), whereas live GitHub Pages handles `bytes=-16` correctly. Explicit start-end ranges (`bytes=6174-6181`) work on both.

---

## 1. Local preview vs live GitHub Pages

### Side-by-side comparison (`scripts/smoke_hosting.mjs`)

| # | Check | Expected | Local (`npm run preview` at `http://localhost:4175/living-world`) | Live (`https://nihilisticiconoclast.github.io/living-world`, pre-merge) | Difference / notes |
|---:|---|---|---|---|---|
| 1 | `GET <base>/` | `200`, `text/html` | **PASS** — `200, text/html, 2685 B` | **PASS** — `200, text/html; charset=utf-8, 2687 B` | Same (2 B trailing newline / charset header). |
| 2 | `Range: bytes=0-126` (`tiny.pmtiles`) | `206`, `bytes 0-126/1572`, `127 B`, `PMTiles` | **PASS** — `206, bytes 0-126/1572, 127 B, magic="PMTiles"` | **FAIL** *(pre-merge 404)* — `404, 9379 B` | Fixture not deployed to Pages until PR merges; live `.woff2` probe returns `206, 127 B`. |
| 3 | Suffix range `bytes=-16` (`tiny.pmtiles`) | `206`, `16 B` | **FAIL** — `206, bytes 0-16/1572, 17 B` | **FAIL** *(pre-merge 404)* — `404, 9379 B` | **Real local bug:** Vite preview parses `bytes=-16` as `bytes=0-16` (17 B from start). Live Pages `.woff2` probe returns `206, bytes 9388-9403/9404, 16 B` (correct). |
| 4 | Last 8 bytes `bytes=6174-6181` (`tiny.parquet`) | `206`, `bytes 6174-6181/6182`, `8 B`, ends `PAR1` | **PASS** — `206, bytes 6174-6181/6182, 8 B, tail="PAR1"` | **FAIL** *(pre-merge 404)* — `404, 9379 B` | Explicit start-end range works locally; re-run live post-merge. |
| 5 | `HEAD` `Content-Length` (both) | `200`, `1572` & `6182` | **PASS** — `pmtiles=200/1572, parquet=200/6182` | **FAIL** *(pre-merge 404)* — `404/9379, 404/9379` | Re-run live post-merge; live `.woff2` `HEAD` returns exact `9404` + `Accept-Ranges: bytes`. |
| 6 | `Content-Type` (`_smoke/tiny.wasm`) | `200`, `application/wasm` | **PASS** — `200, application/wasm` | **FAIL** *(pre-merge 404)* — `404, text/html` | **Must confirm live post-merge** (cannot infer `.wasm` MIME from `.woff2`). |
| 7 | `Range: bytes=0-126` + `Accept-Encoding: gzip` | `206`, `Content-Encoding=none`, `127 B` | **PASS** — `206, Content-Encoding=none, 127 B` | **FAIL** *(pre-merge 404)* — `404, Content-Encoding=gzip, 5254 B` | Live `.woff2` probe returns `206, Content-Encoding=none, 127 B`; confirm `.pmtiles` post-merge. |
| 8 | Wrong case (`_smoke/case.txt`) | `404` | **PASS** — `404, 1898 B` | **PASS** — `404, 9379 B` | Same! Even on Windows NTFS, Vite preview's route table is case-sensitive (unlike `python -m http.server`, which returns `200`). |
| 9 | Root path without base (`/_smoke/tiny.pmtiles`) | `404` | **PASS** — `404, 131 B` | **PASS** — `404, 9379 B` | Same: assets must use `/living-world/` base path. |

### Raw live GitHub Pages probe on an already-deployed binary asset (`fonts/jost-latin-400-normal.woff2`, 9,404 bytes)

Run on 29 November 2026 against `https://nihilisticiconoclast.github.io/living-world`:

```text
HEAD woff2: 200 cl= 9404 ar= bytes server= GitHub.com
Range 0-126: 206 cr= bytes 0-126/9404 ce= none len= 127
Range -16: 206 cr= bytes 9388-9403/9404 len= 16
Range 0-126 + gzip: 206 cr= bytes 0-126/9404 ce= none len= 127
Wrong case woff2: 404
No base path woff2: 404
```

### Raw output: `npm run preview` (`http://localhost:4175/living-world`)

```text
Target: http://localhost:4175/living-world

| # | Check | Expected | Observed | Result |
|---:|---|---|---|---|
| 1 | GET <base>/ | 200, text/html | 200, text/html, 2685 B | PASS |
| 2 | Range bytes=0-126 (pmtiles) | 206, bytes 0-126/1572, 127 B, PMTiles | 206, bytes 0-126/1572, 127 B, magic="PMTiles" | PASS |
| 3 | Suffix range bytes=-16 (pmtiles) | 206, 16 B | 206, bytes 0-16/1572, 17 B | FAIL |
| 4 | Last 8 bytes bytes=6174-6181 (parquet) | 206, bytes 6174-6181/6182, 8 B, ends PAR1 | 206, bytes 6174-6181/6182, 8 B, tail="PAR1" | PASS |
| 5 | HEAD Content-Length (both) | 200, pmtiles=1572, parquet=6182 | pmtiles=200/1572, parquet=200/6182 | PASS |
| 6 | Content-Type (_smoke/tiny.wasm) | 200, application/wasm | 200, application/wasm | PASS |
| 7 | Range + Accept-Encoding: gzip | 206, Content-Encoding=none, 127 B | 206, Content-Encoding=none, Content-Range=bytes 0-126/1572, 127 B | PASS |
| 8 | Wrong case (_smoke/case.txt) | 404 (case-sensitive) | 404, 1898 B | PASS |
| 9 | Root path without base (/_smoke/tiny.pmtiles) | 404 | 404, 131 B | PASS |

Summary: 8 PASS, 1 FAIL, 0 SKIP
LOCAL_EXIT=1
```

### Raw output: live GitHub Pages (`https://nihilisticiconoclast.github.io/living-world`, pre-merge)

```text
Target: https://nihilisticiconoclast.github.io/living-world

| # | Check | Expected | Observed | Result |
|---:|---|---|---|---|
| 1 | GET <base>/ | 200, text/html | 200, text/html; charset=utf-8, 2687 B | PASS |
| 2 | Range bytes=0-126 (pmtiles) | 206, bytes 0-126/1572, 127 B, PMTiles | 404, (none), 9379 B, magic="<!DOCTY" | FAIL |
| 3 | Suffix range bytes=-16 (pmtiles) | 206, 16 B | 404, (none), 9379 B | FAIL |
| 4 | Last 8 bytes bytes=6174-6181 (parquet) | 206, bytes 6174-6181/6182, 8 B, ends PAR1 | 404, (none), 9379 B, tail="ml>\n" | FAIL |
| 5 | HEAD Content-Length (both) | 200, pmtiles=1572, parquet=6182 | pmtiles=404/9379, parquet=404/9379 | FAIL |
| 6 | Content-Type (_smoke/tiny.wasm) | 200, application/wasm | 404, text/html; charset=utf-8 | FAIL |
| 7 | Range + Accept-Encoding: gzip | 206, Content-Encoding=none, 127 B | 404, Content-Encoding=gzip, Content-Range=none, 5254 B | FAIL |
| 8 | Wrong case (_smoke/case.txt) | 404 (case-sensitive) | 404, 9379 B | PASS |
| 9 | Root path without base (/_smoke/tiny.pmtiles) | 404 | 404, 9379 B | PASS |

Summary: 3 PASS, 6 FAIL, 0 SKIP
LIVE_EXIT=1
```

---

## 2. Negative check (`python -m http.server` on `static/`)

Python's built-in `http.server` ignores HTTP `Range` headers and returns `200` with the full file body. Running `smoke_hosting.mjs` against `http://127.0.0.1:8765` confirms checks 2–4 and 7 fail loudly (exit code `1`), and check 8 also fails on Windows NTFS:

```text
Target: http://127.0.0.1:8765

| # | Check | Expected | Observed | Result |
|---:|---|---|---|---|
| 1 | GET <base>/ | 200, text/html | 200, text/html; charset=utf-8, 375 B | PASS |
| 2 | Range bytes=0-126 (pmtiles) | 206, bytes 0-126/1572, 127 B, PMTiles | 200, (none), 1572 B, magic="PMTiles" | FAIL |
| 3 | Suffix range bytes=-16 (pmtiles) | 206, 16 B | 200, (none), 1572 B | FAIL |
| 4 | Last 8 bytes bytes=6174-6181 (parquet) | 206, bytes 6174-6181/6182, 8 B, ends PAR1 | 200, (none), 6182 B, tail="PAR1" | FAIL |
| 5 | HEAD Content-Length (both) | 200, pmtiles=1572, parquet=6182 | pmtiles=200/1572, parquet=200/6182 | PASS |
| 6 | Content-Type (_smoke/tiny.wasm) | 200, application/wasm | 200, application/wasm | PASS |
| 7 | Range + Accept-Encoding: gzip | 206, Content-Encoding=none, 127 B | 200, Content-Encoding=none, Content-Range=none, 1572 B | FAIL |
| 8 | Wrong case (_smoke/case.txt) | 404 (case-sensitive) | 200, 15 B | FAIL |
| 9 | Root path without base (/_smoke/tiny.pmtiles) | 404 (skipped: no base path) | N/A (base URL has no subpath) | SKIP |

Summary: 3 PASS, 5 FAIL, 1 SKIP
NEG_EXIT=1
```

---

## 3. Fixture determinism (`pipeline/qa/make_smoke_fixtures.py`)

Generated with `pmtiles==3.8.1` and `pyarrow==26.0.1` in a clean Python venv. Two consecutive runs (2 seconds apart) produced byte-identical SHA-256 digests:

```text
=== Run 1 ===
static/_smoke/tiny.pmtiles  1572 bytes  sha256=f2d5c3732ad05c725f96178974a9398dfead11c0134f84291fcc1ad08abf7887
static/_smoke/tiny.parquet  6182 bytes  sha256=1580b570057ead7136264758efd4821d1c909a6e88611c573a67d2649fe7d57f
=== Run 2 ===
static/_smoke/tiny.pmtiles  1572 bytes  sha256=f2d5c3732ad05c725f96178974a9398dfead11c0134f84291fcc1ad08abf7887
static/_smoke/tiny.parquet  6182 bytes  sha256=1580b570057ead7136264758efd4821d1c909a6e88611c573a67d2649fe7d57f
```

- `static/_smoke/Case.txt`: `15 bytes` (`case-sensitive\n`).
- `static/_smoke/tiny.wasm`: `8 bytes` (`\x00asm\x01\x00\x00\x00`).

---

## 4. DuckDB-Wasm bundle size finding

Measured from `npm pack @duckdb/duckdb-wasm` (`1.33.1-dev57.0`, not added to `package.json`), compressed with `zlib.gzipSync(..., { level: 9 })`:

| Bundle | Raw bytes | Raw (MB / MiB) | Gzip (level 9) | Fits `< 25 MB` soft limit? | Fits `< 50 MiB` hard ceiling? |
|---|---:|---:|---:|---|---|
| `duckdb-coi.wasm` | 35,644,774 | 35.64 MB / 33.99 MiB | 8.17 MB / 7.79 MiB | **No** | **Yes** |
| `duckdb-eh.wasm` | 35,913,747 | 35.91 MB / 34.25 MiB | 8.09 MB / 7.72 MiB | **No** | **Yes** |
| `duckdb-mvp.wasm` | 41,325,187 | 41.33 MB / 39.41 MiB | 9.22 MB / 8.79 MiB | **No** | **Yes** |

**Plain answer:** **No** — none of the DuckDB-Wasm `.wasm` bundles fit under the `CLAUDE.md` 25 MB soft limit in `static/` (though all three fit under the 50 MiB hard ceiling and gzip to 8–9 MB). For **P4-05**, the cleanest path is to install `@duckdb/duckdb-wasm` as a devDependency and copy the required `.wasm` bundle(s) from `node_modules/` into `build/wasm/` during `npm run build` (keeping `static/` and Git history free of 36–41 MB binaries whilst still self-hosting with zero third-party CDNs on GitHub Pages).

---

## Added in review: check 10 (29 November 2026, Claude)

`tasks/P0-12.md` gained check 10 after lesson LW-7: two Pages deployments were racing, and a Jekyll rendering of the branch replaced the SvelteKit build. The script now also asserts that `GET <base>/_app/version.json` returns 200 with JSON containing `version`. Verified both ways in review:

| Target | Check 10 |
|---|---|
| `npm run preview` (SvelteKit build) | PASS (200, version present) |
| `python3 -m http.server` on `static/` (not a SvelteKit build) | FAIL (404), exit 1 |

The live run of checks 2–10 against `https://nihilisticiconoclast.github.io/living-world` happens after merge, once `static/_smoke/` is deployed.

## Live run after merge (29 November 2026, Claude, from a browser)

Run from the browser pane at `https://nihilisticiconoclast.github.io/living-world/` (the workspace can't reach `github.io`):

| # | Check | Live result |
|---|---|---|
| 1 | GET base | PASS 200 |
| 2 | `Range: bytes=0-126` on `tiny.pmtiles` | PASS 206, `bytes 0-126/1572`, 127 B, `PMTiles` magic |
| 3 | Suffix `bytes=-16` | PASS 206, `bytes 1556-1571/1572`, 16 B |
| 4 | Parquet tail | PASS 206, 8 B, ends `PAR1` |
| 5 | HEAD lengths | *Browser artefact:* 589 / 6015 B. Browsers always send `Accept-Encoding` (a page script can't remove it), so Pages compressed the full responses. The Node script, which sends no encoding, is the canonical check 5 |
| 6 | `.wasm` MIME | PASS `application/wasm` |
| 7 | Range + gzip | Covered by 2–3: the browser *did* send `Accept-Encoding`, and ranges still came back as raw bytes |
| 8 | Wrong case | PASS 404 |
| 9 | No base path | PASS 404 |
| 10 | `_app/version.json` | PASS 200, version present |

**Conclusion:** on the live site, byte ranges (explicit and suffix) are served as raw bytes even to browsers that accept compression, while full downloads are compressed. That's the ideal behaviour for PMTiles and DuckDB over HTTP. **P0-12 done.**

