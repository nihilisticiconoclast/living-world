# Roadmap

The build is split across three AI agents according to what each does best. A human (James) approves phase gates and merges to `main`.

## Roles

| Agent | Owns | Never does |
|---|---|---|
| **Claude** | Planning, sequencing, task briefs, design-system ownership (`DESIGN.md`, `CLAUDE.md`, the skill), architecture decisions, reviewing every PR, visual quality checks, fact-check sign-off, keeping this roadmap current | Large implementation tasks that Gemini can run |
| **Gemini** | Large, laborious tasks: data pipelines, bulk source research, full Act components, heavy SVG illustration, cross-file refactors | Changing design tokens or the plan; signing off its own research |
| **Mistral** | Small, fully specified, single-file tasks with a mechanical check | Anything that needs judgement, design choices, research, or more than one file at a time |

**Rule for Mistral tasks:** if a task can't be described exactly in a short brief, with a pass/fail check that needs no taste, it isn't a Mistral task.

**Rule for Gemini research:** Gemini wrote the original brief, so it does not verify its own claims alone. Gemini gathers the primary sources, and Claude independently spot-checks them before anything is marked verified.

## How a task moves

1. **Claude** writes a brief in `tasks/<ID>.md` covering inputs, the exact output files, constraints (link to `DESIGN.md`), and the check that defines "done".
2. The **owner** works on a branch named `<ID>-short-name` and opens a PR that references the brief.
3. **Claude** reviews the PR against the brief and `DESIGN.md`, plus screenshots for anything visual. Claude either requests changes or approves.
4. **James** merges. Claude ticks the task off here.

Status key: ☐ to do · ◐ in progress · ☑ done · ⏸ blocked

---

## Phase 0: Foundations

*Gate: an empty warm-manilla page deploys to GitHub Pages from `main`.*

| ID | Task | Owner | Depends on | Done when |
|---|---|---|---|---|
| ☑ P0-01 | Write `DESIGN.md` (tokens, ramps, type rules, banned list) and `CLAUDE.md` (agent rules, link to DESIGN.md, branch/PR workflow) | Claude | — | Both files merged; every token in README matches DESIGN.md |
| ☑ P0-02 | Write `.claude/skills/archival-cartography/SKILL.md` (scale metaphors, Martini Glass pacing, label typography, ramp rules) | Claude | P0-01 | Skill merged |
| ☑ P0-03 | Write the task brief template `tasks/_TEMPLATE.md` and briefs for all Phase 0–1 tasks | Claude | P0-01 | Briefs exist for every P0/P1 task |
| P0-04 | Add `.gitignore` (Node, Python, `.svelte-kit/`, `build/`, `pipeline/raw/`, `.env`) | Mistral | P0-03 | File matches the brief's list exactly |
| ⏸ P0-05 | Add an empty `static/.nojekyll` and a `LICENSE` file (licence chosen by James) | Mistral | P0-03, licence decision | Both files present |
| P0-06 | Scaffold SvelteKit + TypeScript + adapter-static, `prerender = true`, `paths.base = '/living-world'` in production | Gemini | P0-03 | `npm run build` produces `build/index.html`; dev server runs |
| P0-07 | Write `src/lib/styles/tokens.css`, copying every colour token from DESIGN.md into CSS custom properties exactly | Mistral | P0-01, P0-06 | Script diff of hexes against DESIGN.md shows zero mismatches |
| P0-08 | Download Newsreader, Jost and IBM Plex Mono WOFF2 files (weights listed in the brief) into `static/fonts/` and write the `@font-face` rules | Mistral | P0-06 | Fonts load locally with no external requests; total ≤ 200 KB |
| P0-09 | Write `.github/workflows/deploy.yml` (build → upload-pages-artifact → deploy-pages) | Gemini | P0-06 | Push to `main` publishes the site |
| P0-10 | Add the paper grain (pre-baked SVG noise data URI at 3.5% multiply) and the double-line neatline frame utility | Gemini | P0-07 | Screenshot passes Claude's visual check |
| P0-11 | Review the Phase 0 gate | Claude | all P0 | Live URL shows the styled empty page |

---

## Phase 1: Verify the facts

*Gate: every number planned for Acts I–III has a primary source in `data/claims.csv`, marked verified, corrected or dropped.*

This comes before any storytelling code because the story is built around these numbers.

| ID | Task | Owner | Depends on | Done when |
|---|---|---|---|---|
| P1-01 | Extract every figure, date and citation the Acts plan to show into `data/claims.csv` (claim, act, value, cited source) | Claude | P0-03 | List complete and agreed with James |
| P1-02 | For each claim, find the primary source (paper, dataset page, ESA/NASA release), record the URL, the exact quote or table reference, and the value found | Gemini | P1-01 | Every row has a source URL and the value found |
| P1-03 | Independently spot-check P1-02: every headline figure plus a random 30% of the rest. Mark rows verified / corrected / unsupported | Claude | P1-02 | No row left unmarked; unsupported claims removed from the plan |
| P1-04 | Check the colour ramps for colourblind safety: compute CIE L\* and ΔE between adjacent stops under protanopia, deuteranopia and tritanopia simulation (e.g. `colorspacious`) | Gemini | P0-01 | Script and results committed; Claude adjusts the ramps if any adjacent pair is too close |
| P1-05 | Reformat `data/claims.csv` into `src/lib/data/sources.json` (id, short citation, URL) using the given schema | Mistral | P1-03 | Valid JSON, same row count as the verified rows |

Known items to resolve in P1: Biomass L2A/L2B release dates, the current CCI Biomass version and its release date, the three European forest-sink papers and their percentages, the 2025 tropical primary forest loss figure, the Wytham Woods 409.9 vs 231.9 t/ha comparison, the African plot biomass figures, Pan et al. (2024) soil/biomass shares, Menara's height, and the bus kerb weight.

---

## Phase 2: Acts II and III (build first)

*Gate: both Acts work at 1440 px and 375 px, with a static fallback under `prefers-reduced-motion`.*

These two Acts need the least data and are the most original, so they come first. Either one could stand alone as a portfolio piece.

| ID | Task | Owner | Depends on | Done when |
|---|---|---|---|---|
| P2-01 | Write the layout brief and component contracts for Acts II and III (props, scroll steps, data shapes, mobile stacking) | Claude | P1-03 | James signs off the brief |
| P2-02 | Fetch the Wytham Woods summary tree table from Zenodo and write `pipeline/wytham.py` to produce `static/data/wytham_trees.json` (diameter, biomass, live/dead) and the size-class summary | Gemini | P1-03 | Script reproduces the verified per-hectare totals |
| P2-03 | Build `Act2BusScale.svelte`: bus outlines (formula prediction) → solid buses (laser-scanned), large-tree highlight, Scrollama steps | Gemini | P2-01, P2-02 | Matches the brief; bus counts come from the data, not hard-coded |
| P2-04 | Draw a single bus silhouette SVG (side elevation, single colour, to the dimensions in the brief) | Gemini | P2-01 | One clean SVG file with no embedded raster images |
| P2-05 | Prepare the Natural Earth 1:50m TopoJSON and the footprint GeoJSONs (Biomass scene, 2025 loss as an equal-area disc or real region, Wytham inset) | Gemini | P1-03 | Files committed; areas from `d3.geoArea × R²` within 1% of target |
| P2-06 | Build `Act3TrueSizeDrag.svelte`: d3-geo rotation dragging, antimeridian unwrapping, origin ghost, projection switch (Winkel Tripel / Equal Earth / Mercator), area and *k*(φ) cartouche | Gemini | P2-01, P2-05 | Dragged area stays constant; no tears at ±180° |
| P2-07 | Write unit tests for the area and antimeridian helper functions (cases provided in the brief) | Mistral | P2-06 | Tests pass |
| P2-08 | Visual quality check of Acts II and III: desktop and mobile screenshots against DESIGN.md; list violations as surgical edits | Claude | P2-03, P2-06 | Zero banned-list violations |
| P2-09 | Apply the fixes from the P2-08 review | Gemini | P2-08 | Claude re-checks and passes |
| P2-10 | Accessibility pass: alt text and ARIA labels for every figure, from the wording Claude supplies | Mistral | P2-08 | Every SVG and interactive control has the specified label |

---

## Phase 3: Act I (the cross-section plate)

*Gate: the radar wave and soil-carbon transitions scrub smoothly where supported and fall back to a readable static plate elsewhere.*

| ID | Task | Owner | Depends on | Done when |
|---|---|---|---|---|
| P3-01 | Act I brief: tree architectures and heights, landmark scale, scroll timeline, soil-carbon stages (using verified figures) | Claude | P1-03 | James signs off |
| P3-02 | Illustrate the engraved cross-section SVG: tropical emergent tree (Menara), British oak woodland, boreal taiga, Elizabeth Tower, St Paul's, root and soil layers. Use layered groups so each can be animated | Gemini | P3-01 | Heights to scale within 2%; Claude's visual check passes |
| P3-03 | Build `Act1CrossSection.svelte`: CSS `view()` timelines inside `@supports`, radar vs optical beam, soil vault expansion, reduced-motion static version | Gemini | P3-02 | Works in Chrome, Safari and Firefox; static fallback checked |
| P3-04 | Visual check and fix list | Claude | P3-03 | Passes |

---

## Phase 4: Act IV (the AlphaEarth twin globe)

*Gate: clicking a forest returns 25 twins in under 1 second on a mid-range laptop.*

This is the riskiest phase because the data export is heavy. If it slips, Acts I–III ship without it.

| ID | Task | Owner | Depends on | Done when |
|---|---|---|---|---|
| P4-01 | Act IV brief: sampling design (stratified by biome, roughly 30k × 10 km patches), parquet schema, query contract, drawer copy rules, fallback if the export fails | Claude | P1-03 | James signs off |
| P4-02 | Earth Engine pipeline: sample AlphaEarth embeddings (2024) for the patches, join CCI biomass (latest year and ten-year change) and canopy height stats, quantise to INT8[64], write ZSTD GeoParquet | Gemini | P4-01 | File ≤ 5 MB; schema matches the brief; row count and biome split reported |
| P4-03 | Build the global biomass raster PMTiles (z0–z6, WebP) and the gain/loss layer from CCI | Gemini | P1-03 | Each file < 25 MB; renders in MapLibre locally |
| P4-04 | Write `archivalMapFlavor.ts` (Protomaps flavour, colour values from DESIGN.md) and the hillshade layer | Gemini | P0-07 | No blue anywhere in the rendered map |
| P4-05 | Write `duckdb.worker.ts`: self-hosted wasm, lazy init, memoised promise, cosine query from the brief, error fallback | Gemini | P4-02 | Query returns correct top-25 against a Python reference for 10 test patches |
| P4-06 | Build `Act4TwinGlobe.svelte`: globe, click → query → arcs, bottom drawer, three-option layer toggle, lazy-load on entering Act IV | Gemini | P4-03, P4-04, P4-05 | Meets the gate timing |
| P4-07 | Biomass radar showcase plates: query the MAAP STAC, compute Pauli RGB, tile the six plates | Gemini | P1-03 | Six PMTiles plus captions; total ≤ 25 MB |
| P4-08 | Write captions for the six plates and the drawer explanation template | Claude | P4-07 | Every caption cites `sources.json` |
| P4-09 | Add all dataset attributions to `ATTRIBUTION.md` using the exact wording listed in the brief | Mistral | P4-07 | Every dataset in the README is listed |
| P4-10 | Visual check and fix list | Claude | P4-06 | Passes |

---

## Phase 5: Polish and launch

| ID | Task | Owner | Depends on | Done when |
|---|---|---|---|---|
| P5-01 | Full-site visual check (desktop and mobile), Lighthouse report, and WCAG contrast audit of every interactive state | Claude | P2–P4 | Report committed; blocking issues listed |
| P5-02 | Implement the fixes from P5-01 | Gemini | P5-01 | Claude re-checks |
| P5-03 | Add a CI check that fails if any file in `static/` exceeds 50 MiB or the site exceeds 200 MB | Mistral | P0-09 | CI fails on an oversized test file |
| P5-04 | Spelling and British English pass over all on-page text (word list in the brief) | Mistral | P5-02 | Diff shows only spelling fixes |
| P5-05 | Final fact re-check: every figure on the page traces to a verified row in `claims.csv` | Claude | P5-02 | Zero untraced figures |
| P5-06 | Update the README (live link, screenshots, final data versions) | Claude | P5-05 | Merged |

---

## Load at a glance

| Agent | Tasks |
|---|---|
| Claude | 16: briefs, design system, reviews, fact sign-off, captions |
| Gemini | 20: pipelines, components, illustration, research, fixes |
| Mistral | 10: config files, token copying, fonts, tests, labels, attribution, CI size check, spelling |
