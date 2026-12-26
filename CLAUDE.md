# CLAUDE.md: agent rules for Heartwood

These rules apply to **every agent working in this repo** (Claude, Gemini, Mistral). `GEMINI.md` and `AGENTS.md` point here.

## What this is

*Heartwood* (repo `nihilisticiconoclast/heartwood`; formerly *Weighing the Living World* / `living-world`): a static, scroll-driven forest-biomass atlas on GitHub Pages, styled as an old National Geographic map. See `README.md` for the concept and `ROADMAP.md` for the plan and who owns each task.

## Read before you start

1. `ROADMAP.md`: find your task ID and check that its dependencies are done.
2. `tasks/<ID>.md`: your brief. **Do only what the brief says.** If it is unclear or wrong, stop and say so in a PR comment. Don't guess.
3. `DESIGN.md`: required for any task that touches anything visible. It overrides your instincts and your defaults.

## Roles

- **Claude**: plans, writes briefs, owns `DESIGN.md`, `CLAUDE.md`, `ROADMAP.md` and `.claude/skills/`, reviews every PR, and signs off facts.
- **Gemini**: large implementation tasks: pipelines, components, illustration, bulk research.
- **Mistral**: small, fully specified tasks with a mechanical check, and the Phase 7 ladder (P7-01 to P7-05), where each step gives it more room.

Only Claude edits `DESIGN.md`, `CLAUDE.md`, `ROADMAP.md` and `tasks/`. Other agents propose changes in their PR description.

## Workflow

- Branch: `<ID>-short-name` (e.g. `P0-06-sveltekit-scaffold`). One task per branch.
- PR title: `<ID>: <what it does>`. The PR body links the brief and states how the "done when" check was met, with evidence: command output, test results, file sizes, and screenshots at 375 px and 1440 px for visual work.
- Never push to `main` directly. James merges after Claude approves.
- Keep commits small and messages descriptive.

## Hard rules

1. **No unverified numbers.** Every statistic shown on the page comes from a verified row in `data/claims.csv` via `src/lib/data/sources.json`. Never type a statistic into a component. Never "fill in" a figure from memory: if it isn't in the sources data, leave a visible `TODO(source)` and flag it.
2. **No blue.** See `DESIGN.md` §2.3. This includes library defaults and focus rings. The one exception is the house teal (`--incident`) from cuddly-lamp.
3. **Tokens only.** Use colours from `tokens.css` custom properties, never raw hex in components.
4. **File sizes.** Every file in `static/` is under 25 MB (hard ceiling 50 MiB). Raw downloads go in `pipeline/raw/`, which is git-ignored and never committed.
5. **Static only.** No server code, no API keys, no runtime calls to third-party CDNs. Self-host fonts and wasm. **Exception (James, 29 Nov 2026):** the house style, James's own `nihilisticiconoclast/cuddly-lamp`, is linked from jsDelivr in `src/app.html`, as that repo's own rules require, along with the fonts its `tokens.css` loads. Never copy it into this repo.
6. **Attribution.** Any new dataset gets an entry in `ATTRIBUTION.md` in the same PR.
7. **British English** in all on-page text and docs.
8. **Stay in scope.** Don't refactor, rename or "tidy" files outside your brief. Don't take on another agent's task, even a related one.
9. **Exact file list.** A PR changes exactly the files the brief lists, no more. Check with `git diff --name-status main...HEAD` before opening it.
10. **Confirm the gap is real.** Before building or inferring something, check whether the source already provides it (a dataset may already ship the change map, the height or the identifier). If it does, stop and say so in the PR.
11. **Defined terms.** Any measure named in on-page text uses a term from `docs/GLOSSARY.md` with exactly that meaning. Biomass is not carbon; tree cover loss is not primary forest loss.
12. **Prose follows data.** Any count, date range or figure in on-page text is interpolated from data, never typed. When the data changes, the sentence changes with it.
13. **Fresh branches.** Branch from current `main`, and rebase on `main` before opening a PR.
14. **Sketchbook first.** A new plate goes in `src/lib/components/lab/`, where `/lab/` shows it (P7-03). It moves to the front page only in a separate PR, after James says so.

## What a good submission looks like

Taken from change-ringing, where one PR took twenty minutes to accept and comparable work took hours (`docs/LESSONS.md`, CR 30). **Make your work cheap to check.**

1. **Lead the PR description with the headline result**, then your **worst** number, then where the work should not be trusted.
2. **Commit the raw evidence**, not just the conclusion: the sample, the labels, the reference outputs. A claim that depends on a file not in the repo will be rejected.
3. **Break results down far enough that a reviewer can recompute them**: per class, per stratum, per file, not a single aggregate.
4. **Write predictions in `docs/HYPOTHESES.md` before measuring**, and say afterwards whether they held. Being wrong is normal; not recording the guess wastes the information.
5. **Every figure in your PR description comes from a committed script's output.** Re-run and paste. Never quote numbers from memory or an earlier session.
6. **Show each check failing as well as passing.** For every check in "done when", show that it goes red on the bad input it exists to catch.

## Pipeline standards (Python in `pipeline/`)

- **Fail loudly.** Any error exits non-zero. Never print an error and carry on. An orchestrator stops at the first failed step and exits non-zero.
- **Echo the command you actually run**, not the one you meant to run.
- **Deterministic output.** Seed all sampling, sort all outputs, and use no unordered sets or dicts in output order. Verify by running twice and comparing SHA-256.
- **Completeness against an independent count.** Third-party services truncate and still return success. Check every download or export against an expected count from another source (STAC `numberMatched`, published file checksums, the sampling plan's per-stratum totals). Use exact equality wherever the true number is knowable.
- **Retries and a cache.** Retry with backoff, cache raw downloads in `pipeline/raw/`, and make re-runs cheap.
- **State the grain.** Every output file's header or manifest entry says what one row or one pixel is.
- **`MANIFEST.json` is generated.** If it conflicts with another PR, take `main`'s version and run your script again. Never merge it by hand.
- **Run as** `python3 -I pipeline/<script>.py` from the repo root.
- Processed data follows decision D-001 (`docs/decisions/`).

## How Claude reviews

1. Open the brief **first**, and compare `git diff --name-status main...<branch>` (three dots) against its Outputs list. A missing file is easy to overlook when the rest looks good.
2. Test-merge into a scratch worktree (`git merge --no-commit`) rather than trusting a two-dot diff.
3. Re-run every "done when" check, and break at least one gate to confirm it goes red.
4. Check every identifier and figure in prose against the data. Agents' data and agents' prose are trusted separately.
5. For anything visible, use the DESIGN.md §11 checklist with screenshots.
6. Record any new lesson in `docs/LESSONS.md` with its numbers.

## Stack

SvelteKit (Svelte 5 runes, TypeScript) + `@sveltejs/adapter-static` · pictures painted offline by Python (cairo, numpy, OpenCV; `pipeline/plates/`) · d3-geo and Natural Earth, offline and in tests only · for Act IV: MapLibre GL JS, Protomaps basemaps, PMTiles, DuckDB-Wasm (Web Worker) · Python pipeline (rasterio, pystac-client, duckdb, pmtiles).

Use Svelte 5 runes (`$state`, `$derived`, `$effect`, `$props`), not legacy `export let` or stores, unless a library requires them.

## Commands

Node 22 (`.nvmrc`). SvelteKit 3, Svelte 5, Vite 8, TypeScript 6 (versions pinned in `package-lock.json`; decision D-002). SvelteKit config lives in the `sveltekit()` call in `vite.config.ts` (there is no `svelte.config.js`), and library imports use `#lib/…` rather than `$lib/…`.

```
npm ci             # install exactly what package-lock.json pins
npm run dev        # local dev server at http://localhost:5173/ (base path '')
npm run build      # static build to build/, assets under /heartwood/_app/
BASE_PATH='' npm run build   # build for serving from a domain root (any other value must start with '/'; the build fails otherwise)
npm run preview    # serve the production build locally
npm run check      # svelte-kit sync + svelte-check (types)
npm run verify     # every check CI runs, in one command (added by P0-13)

# With `npm run preview` running, and a browser (see scripts/browser.mjs):
npm run check:moments   # every caption readable, nothing over anything, at nine screen sizes
npm run check:frames    # every plate moves smoothly
npm run check:perf      # nothing blocks the page, at a quarter of the speed
npm run check:audit     # overflow, spelling, stray digits, bytes, jumps while loading
npm run check:contrast  # every control, in every state

python3 -I pipeline/plates/make.py --check   # the painted pictures match their painters
```

Deploys to GitHub Pages on every push to `main` (added by P0-09). The build is not byte-deterministic, because SvelteKit's default `kit.version.name` is a timestamp. That's harmless while `build/` is never committed.

CI and local runs use the same command. Two entry points for one suite drift apart.

## Layout

```
DESIGN.md, ROADMAP.md, tasks/   plan and rules (Claude-owned)
docs/LESSONS.md                 lessons, including those inherited from change-ringing
docs/HYPOTHESES.md              predictions written before measuring
docs/GLOSSARY.md                defined measures used on the page
docs/decisions/                 decision records with numbers and acceptance tests
docs/design/                    design intent for each Act and phase, with sketches
data/claims.csv                 every on-page claim and its verification status
data/research/                  sourced findings that Claude hasn't verified yet; never shown on the page
pipeline/                       offline scripts; raw/ is git-ignored
pipeline/plates/                the painters: make.py runs them all (P8-01)
static/data|plates|wasm/        published assets (fonts come from the linked cuddly-lamp house style, not static/)
src/lib/styles/tokens.css       colour and type tokens (mirrors DESIGN.md)
src/lib/data/sources.json       citations used by components
src/lib/components/Stage.svelte every pinned plate: moments, captions, still version (P8-01)
src/lib/components/acts/        two files a plate: the words (Act2Rope) and the picture (Rope)
src/lib/components/lab/         plates being tried out, shown at /lab/ (added by P7-03)
src/lib/workers/                DuckDB worker
```
