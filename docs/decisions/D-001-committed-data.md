# D-001: How processed data is committed

| | |
|---|---|
| **Status** | Proposed (James to confirm) |
| **Date** | 29 November 2026 |
| **Decided by** | Claude, pending James |

## Problem

change-ringing lesson 19: commit the recipe, not the output. A binary that changes wholesale on each rebuild stays in git history forever. A 40 MB database committed there was heading for GitHub's limits within hours.

This site is different in one respect: GitHub Pages serves files from the build, so the processed data (PMTiles, GeoParquet, JSON) **has to reach the deploy job somehow**. The planned total is about 50 MB of static data, split across files of up to 22 MB.

## Options

| Option | For | Against |
|---|---|---|
| A. Commit processed data to `static/data/` | Simplest; the deploy needs no extra step; works offline | Every regeneration adds the full file size to history again |
| B. Store data as GitHub Release assets; the deploy workflow downloads a pinned release | History stays small; data versions are explicit | More moving parts; the deploy depends on the release existing; local dev needs a fetch step |
| C. Git LFS | Transparent in git | LFS bandwidth quotas; Pages doesn't serve LFS files; adds a dependency for every agent |

## Decision (proposed)

**Option A, with discipline.**

1. Raw downloads live only in `pipeline/raw/` (git-ignored).
2. Processed files in `static/data/` change **only** in a PR whose stated purpose is a data update. No incidental regeneration in feature PRs.
3. `static/data/MANIFEST.json` lists every data file with its SHA-256, size, the pipeline script and commit that produced it, and the source dataset versions.
4. Pipeline outputs are deterministic (seeded and sorted), so a regeneration that changes nothing produces identical bytes and no diff.
5. Revisit (move to option B) if the cumulative size of `static/data/` history passes **300 MB**.

## Acceptance test

- `python3 -I pipeline/verify_manifest.py` (to be written with the first data PR) recomputes every SHA-256 and size and exits non-zero on any mismatch or unlisted file.
- `git rev-list --objects --all | git cat-file --batch-check='%(objecttype) %(objectname) %(objectsize) %(rest)' | awk '$4 ~ /^static\/data\// {s+=$3} END {print s/1e6 " MB"}'` stays under 300.
