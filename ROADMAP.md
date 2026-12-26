# Roadmap

The build is split across three AI agents according to what each does best. A human (James) approves phase gates and merges to `main`.

## Roles

| Agent | Owns | Never does |
|---|---|---|
| **Claude** | Planning, sequencing, task briefs, design-system ownership (`DESIGN.md`, `CLAUDE.md`, the skill), architecture decisions, reviewing every PR, visual quality checks, fact-check sign-off, keeping this roadmap current | Large implementation tasks that Gemini can run |
| **Gemini** | Large, laborious tasks: data pipelines, bulk source research, full Act components, heavy SVG illustration, cross-file refactors | Changing design tokens or the plan; signing off its own research |
| **Mistral** | Small, fully specified tasks with a mechanical check; **from 25 December, also the Phase 7 ladder** (P7-01 to P7-05), where each step gives it more room | Research; signing off its own work; anything outside its brief |

**From 20 December 2026, Gemini and Mistral are back.** Between 12 and 19 December Claude was the only builder (Gemini and Mistral couldn't be run from James's phone) and took over their open tasks; those rows now say Claude. Claude returns to planning, briefs and reviews, and builds only where a row says so. Mistral's first tasks (P5-08, P5-04, P5-09, P5-11, P5-10) are a graded test of what it can do: each is one or two files with an exact specification and a mechanical check, ordered from easiest to hardest. **Result, 25 December:** four of five right first time. The fifth (P5-10) followed its brief to the letter, but the brief had a bad rule, and the script let an unexpected row vanish without an error. Mistral also stopped and said so when a check in P5-11's brief couldn't pass. It can take tasks at P5-10's level, as long as Claude has tried every rule and check in the brief on the real data first (LW-6).

**Mistral's second test, from 25 December (James: "let's test mistral a bit").** Five tasks, each asking for something the last one didn't:

| Step | Task | What it tests |
|---|---|---|
| 1 | P7-01 | Following one change through five files, and stopping if the count is wrong. **Right first time** |
| 2 | P7-02 | A real data job. **Right first time.** In 77 heights it differed from Claude's finished file, and Mistral's were the correct ones |
| 3 | P7-03 | A page: the machinery is specified, the look is its own. **Next** |
| 4 | P7-04 | The brief says what must be true, not how to do it. It has to choose a method. **In (#65), before step 3** |
| 5 | P7-05 | A whole plate, its first |

If a step goes badly, the next one waits. Then comes the contest (P7-10), against Gemini and Claude.

**Rule for every other Mistral task:** if it can't be described exactly in a short brief, with a pass/fail check that needs no taste, it isn't a Mistral task.

**Rule for Gemini research:** Gemini wrote the original brief, so it does not verify its own claims alone. Gemini gathers the primary sources, and Claude independently spot-checks them before anything is marked verified.

## Where things stand (26 December 2026, morning)

**Live:** the opening plate (Act I's four stories); Act II (the hectare and its buses, *The same hug*, the rope, the EU's tree promise); Act III (true size, with the open plate); and the colophon. Every plate was repainted in P8-01. All at <https://nihilisticiconoclast.github.io/living-world/> until the repo is renamed.

**Merged today:** #64 (P8-01, Claude: every plate repainted), with #60 (P7-01, Mistral) inside it; #61 (P7-02, Mistral: 8,641 weighed plants); #62 (P7-06, Gemini: tree rings and dates); #63 (P7-08, Gemini: how heavy each kind of wood is); #57 (P6-02, Gemini: forest loss by country).

**Data in hand for five new plates:** *Turning into wood* (the contest), *Eight thousand rings*, *Float or sink*, *Where the loss happened* and, once P7-04 is in, *Seen from above*. Each set was checked against a second source or an independent copy. What each still needs is a page to hang on (P7-03) and a painter.

**Needs James:**
| # | Decision or action | Unblocks |
|---|---|---|
| 1 | Start Mistral on P7-03. **Everything new hangs on that page** | P7-05, P7-07, P7-10 |
| 2 | Start Gemini on P7-07 | *Eight thousand rings* |
| 3 | Open the live page on your phone and say what looks wrong | P8-02 |
| 4 | Act IV: DuckDB-Wasm or plain TypeScript (`docs/design/act-IV.md` §6; Claude recommends TypeScript) | P4-05, P4-06 |
| 5 | Act IV: a Google Cloud project registered for Earth Engine, for Gemini's export | P4-02 |
| 6 | Rename the repo to `heartwood`, then rerun the deploy workflow (Claude re-attaches the repo) | Live URL `/heartwood/` |
| 7 | Optional: turn on *Settings → General → Automatically delete head branches*; more than 50 merged branches are still on the remote | Tidiness |

**Left over from the previous plan:**
| Task | State | What happens to it |
|---|---|---|
| Painted, layered plates (P3-02 → P3-05) | Done in P8-01 | Gemini's opening painting, taken apart by script; Act III's relief maps |
| Act IV brief (P4-01) | Waiting on James (3 and 4 above) | Unchanged |
| Act IV tiles, map style, radar plates (P4-03, P4-04, P4-07) | **Not blocked**: they depend only on P1-03 and P0-07, both done | Gemini, after briefs (Claude writes them when Gemini is ready) |
| Pre-launch audit (P5-01) | Local run done; the live-site re-run (real fonts, Pages compression) is open | Claude, after the repo rename |
| README (P5-06) | Not started | Claude, last |

**Next up, per agent.** Work from left to right. Each task has a full brief in `tasks/` unless it says otherwise.
| Agent | Queue |
|---|---|
| **Mistral** | P7-03 → P7-05 → P7-10 (contest entry). P7-04 is in (#65) |
| **Gemini** | P7-07 (start with the pictures, which don't wait for P7-03) → P7-10 (contest entry, once P7-03 is in) → P6-04 (brief to come) |
| **Claude** | Reviews as they arrive → own contest entry, opened first, once P7-03 is in → briefs for P6-04 and P7-09 → P6-06 |

## How a task moves

1. **Claude** writes a brief in `tasks/<ID>.md` covering inputs, the exact output files, constraints (link to `DESIGN.md`), and the check that defines "done".
2. The **owner** works on a branch named `<ID>-short-name` and opens a PR that references the brief.
3. **Claude** reviews the PR against the brief and `DESIGN.md`, plus screenshots for anything visual. Claude either requests changes or approves.
4. **James** merges. Claude ticks the task off here.

Status key: ☐ to do · ◐ in progress · ☑ done · ⏸ blocked

---

## Phase 0: Foundations

*Gate: an empty warm-manilla page deploys to GitHub Pages from `main`.*

**Gate passed 29 November 2026 (P0-11, Claude)** on commit `845eb9f`: `Verify` and `Deploy to GitHub Pages` both succeeded on the push, with **no** `pages-build-deployment` run for that commit or in the 15 most recent runs (LW-7 fixed). The live site serves the SvelteKit build (`_app/version.json` 200), and the hosting smoke test passed live (`docs/hosting_smoke_test.md`). It shows the styled page and Act III. All 13 other Phase 0 tasks are done or folded.

| ID | Task | Owner | Depends on | Done when |
|---|---|---|---|---|
| ☑ P0-01 | Write `DESIGN.md` (tokens, ramps, type rules, banned list) and `CLAUDE.md` (agent rules, link to DESIGN.md, branch/PR workflow) | Claude | — | Both files merged; every token in README matches DESIGN.md |
| ☑ P0-02 | Write `.claude/skills/archival-cartography/SKILL.md` (scale metaphors, Martini Glass pacing, label typography, ramp rules) | Claude | P0-01 | Skill merged |
| ☑ P0-03 | Write the task brief template `tasks/_TEMPLATE.md` and briefs for all Phase 0–1 tasks | Claude | P0-01 | Briefs exist for every P0/P1 task |
| ☑ P0-04 | Add `.gitignore` (Node, Python, `.svelte-kit/`, `build/`, `pipeline/raw/`, `.env`) | Mistral | P0-03 | File matches the brief's list exactly |
| ☑ P0-05 | Add an empty `static/.nojekyll` and an MIT `LICENSE` file | Mistral | P0-03 | Both files present |
| ☑ P0-06 | Scaffold SvelteKit + TypeScript + adapter-static, `prerender = true`, `paths.base = '/living-world'` in production | Gemini | P0-03 | `npm run build` produces `build/index.html`; dev server runs |
| ☑ P0-07 | Write `src/lib/styles/tokens.css`, copying every colour token from DESIGN.md into CSS custom properties exactly | Mistral | P0-01, P0-06 | Script diff of hexes against DESIGN.md shows zero mismatches |
| ☑ P0-08 | Self-host Newsreader (opsz), Jost and IBM Plex Mono WOFF2 in `static/fonts/` and write the `@font-face` rules (*reassigned from Mistral*) | Gemini | P0-06, P0-07 | Five font URLs correct under both base paths; total ≤ 320 KB; no external font requests |
| ☑ P0-09 | Write `.github/workflows/deploy.yml` (build → upload-pages-artifact → deploy-pages) | Gemini | P0-06 | Push to `main` publishes the site |
| ☑ P0-10 | Add the paper grain (pre-baked SVG noise data URI at 3.5% multiply) and the double-line neatline frame utility | Gemini | P0-07 | Screenshot passes Claude's visual check |
| ☑ P0-12 | Hosting smoke test: confirm on the live site that Pages serves HTTP 206 range requests, `application/wasm` and base-path assets; record local vs live differences and whether DuckDB-Wasm fits the file limit | Gemini | P0-09 | Both result tables in `docs/hosting_smoke_test.md`; negative check against a server without range support |
| ☑ P0-13 | Verification suite: `npm run verify`, source-level design lint (D1–D11), repo hygiene checks (R1–R6), each with a failing fixture; CI on PRs **and** pushes to `main` | Gemini | P0-06, P0-07, P0-08 | Every rule has a passing and a failing fixture test; CI green on the PR |
| ☑ P0-14 | Adopt lessons from change-ringing: `docs/LESSONS.md`, `HYPOTHESES.md`, `GLOSSARY.md`, decisions template and D-001, CLAUDE.md standards, brief template, P0-12/P0-13 briefs | Claude | P0-03 | Merged |
| ☑ P0-15 | Decide SvelteKit 2 vs 3 (decision D-002). `sv create` now defaults to Kit 3, which moves config into `vite.config.ts`; all of P0-06's audit advisories are fixed only in Kit ≥ 3.1. Measure what a migration touches, decide before P0-13 and Phase 2 add more config | Claude | P0-06 | D-002 adopted, with the measured migration diff; if migrating, a brief for it |
| ☑ P0-11 | Review the Phase 0 gate | Claude | all P0 | Live URL shows the styled empty page; `npm run verify` green in CI; smoke test says range requests work (or a decision record says what changes if not); exactly one deployment (no `pages-build-deployment` run) for the gating commit |

---

## Phase 1: Verify the facts

*Gate: every number planned for Acts I–III has a primary source in `data/claims.csv`, marked verified, corrected or dropped.*

This comes before any storytelling code because the story is built around these numbers.

| ID | Task | Owner | Depends on | Done when |
|---|---|---|---|---|
| ☑ P1-01 | Extract every figure, date and citation the Acts plan to show into `data/claims.csv` (claim, act, value, unit, **measure** from `docs/GLOSSARY.md`, cited source) | Claude | P0-03, P0-14 | List complete and agreed with James |
| ☑ P1-02 | For each claim, find the primary source (paper, dataset page, ESA/NASA release), record the URL, the exact quote or table reference, and the value found | Gemini | P1-01 | Every row has a source URL and the value found |
| ☑ P1-03 | Independently spot-check P1-02, **in Act order: Act III's five claims first, then Act II's**, then the rest: every headline figure, every `partial` and rank claim, plus a random 30% of the rest, oversampling `high` confidence. Mark rows verified / corrected / unsupported / dropped; split bundled rows (e.g. `wytham-large-tree-threshold`); add bus length and width. Record results against H1–H6 | Claude | P1-02 | No row left unmarked; unsupported claims removed from the plan; hypothesis verdicts recorded. **Status 5 Dec:** 71 of 72 non-derived rows marked (66 verified, 5 corrected); H1, H3, H4 held, H2 and H5 wrong. `biomass-l2b-release` and `bolivia-fires-el-beni` confirmed by direct fetch. One open: `europe-forest-carbon` needs re-sourcing (P2-14). **Closed 18 Dec by P2-14: all 72 non-derived rows marked (67 verified, 5 corrected)** |
| ☑ P1-04 | Check the colour ramps for colourblind safety: compute CIE L\* and ΔE between adjacent stops under protanopia, deuteranopia and tritanopia simulation (e.g. `colorspacious`) | Gemini | P0-01 | Script and results committed; Claude adjusts the ramps if any adjacent pair is too close |
| ☑ P1-05 | Reformat `data/claims.csv` into `src/lib/data/sources.json` (id, short citation, URL) using the given schema. **Run once Act III's claims are marked, and again after each P1-03 batch**, so footprints appear as soon as their figures are verified | Mistral | P1-03 (first batch) | Valid JSON, same row count as the verified rows |

Known items to resolve in P1: Biomass L2A/L2B release dates, the current CCI Biomass version and its release date, the three European forest-sink papers and their percentages, the 2025 tropical primary forest loss figure, the Wytham Woods 409.9 vs 231.9 t/ha comparison, the African plot biomass figures, Pan et al. (2024) soil/biomass shares, Menara's height, and the bus kerb weight.

---

## Phase 2: Acts II and III (build first)

*Gate: both Acts work at 1440 px and 375 px, with a static fallback under `prefers-reduced-motion`.*

**Reordered 29 November 2026:** Phase 2 now runs **in parallel with** P1-03 rather than after it. Components render unverified figures as a visible `TODO(source)` (and Act III draws no footprint) until P1-03 verifies them and P1-05 regenerates `sources.json`. No unverified number can reach the page. Act III goes first because it needs only five claims.

These two Acts need the least data and are the most original, so they come first. Either one could stand alone as a portfolio piece.

| ID | Task | Owner | Depends on | Done when |
|---|---|---|---|---|
| ☑ P2-01 | Layout brief and component contracts for Acts II and III: `docs/design/acts-II-III.md` (steps, comparators, the `claims.ts`/`<Fig>` contract, `TODO(source)` rule) | Claude | P1-01 | James signs off (merging the doc) |
| ☑ P2-02 | Extract a tree table (position, DBH, volume, live) from the Wytham TLS dataset (Zenodo 7307956, TreeQSM models) into `static/data/wytham_trees.json`, with MANIFEST and `verify_manifest.py` (D-001) | Gemini | P1-03 batch 2 | 835 trees / 815 live exactly; live volume within 1% of the paper's 1,039.6 m³; deterministic |
| ☑ P2-03 | Build `Act2BusScale.svelte` + `BusGlyph.svelte`: a true-scale hectare with ghost buses (old formulas) becoming solid buses (laser scan), the fractional bus cropped, zoom with a live scale bar, then the giant trees from P2-02 | Gemini | P2-02 (step 4) | Bus count and scale checks pass; screenshots with step text quoted; `verify` green |
| ~~P2-04~~ | *Folded into P2-03 (`BusGlyph.svelte`): the plate needs a plan view, not a side elevation* | — | — | — |
| ☑ P2-05 | `claims.ts` + `<Fig>` (verified value or `TODO(source)`) and `geo/footprints.ts` (area-preserving disc, rectangle, sphere rotation, *k*), with tests. Natural Earth comes from `world-atlas`, so no pipeline is needed | Gemini | P2-01 | `npm test` covers every hazard in the brief; negative check shows a planar move failing area preservation |
| ☑ P2-06 | Build `Act3TrueSizeDrag.svelte`: four scroll steps, then an open plate with draggable true-size footprints, a projection toggle (Equal Earth / Winkel Tripel / Mercator) and a live cartouche | Gemini | P2-05 | Area constant while dragging; Mercator *k* over Britain ≈ 2.70; `TODO(source)` and no footprint when unverified; DESIGN §11 screenshots |
| ~~P2-07~~ | *Folded into P2-05, whose brief requires a test for every geometry hazard* | — | — | — |
| ☑ P2-11 | `<Fig>` unit override (e.g. show `tropical-primary-loss-2025` as "4.3 million hectares", not "4.3 Mha"), and load the Act III world map on demand instead of inlining 264 KB gzipped into the first page load. **Built by Claude 12 Dec:** first-load JS 312,364 → 79,413 bytes gzipped (−233 KB); `index.html` 491 → 17 KB gzipped, because the prerendered land paths went with it | Claude | P2-06 | Act III reads "million hectares"; first-load JS for `/` drops by ≥ 200 KB gzipped; `npm run verify` passes |
| ☑ P2-12 | **Added 29 Nov (after James's design feedback).** Opening plate and house style: full-width layout; Gemini's painted cross-section with live overlays and four stories; pinned hero that tours the stories on scroll; cuddly-lamp linked (CLAUDE.md rule 5 exception); per-Act pinned headings (`ActHeader`); shared step typography; Act II woodland rings; Act III fade-swap projections, callouts and a Europe open plate (#33, #35, #36, #37) | Claude | P2-03, P2-06 | James's feedback lists addressed; `verify` green |
| ☑ P2-13 | Mobile pinned stages: at 375 px the pinned plate in Acts II and III covers the start of each step's text. Pin only a compact drawing (≤ 42svh) and trigger steps below it. **Built by Claude 12 Dec:** the check failed 18 of 18 steps on old `main` and passes 18 of 18; pinned plate 36% (Act II) and 26% (Act III) of a 375 × 812 screen | Claude | P2-12 | `scripts/check_mobile_steps.mjs` exits 0 at 375 × 812 and 390 × 844 (and non-zero on the old `main`); desktop unchanged |
| ☑ P2-15 | **Added 12 Dec (James: "something novel, colourful, exciting").** Act II coda, *One rope, two halves*: every live Wytham tree as one strand, rising from where it stands, twisted into a rope striped by diameter class, cut at the large-tree threshold into two ropes whose cut faces have area ∝ woody volume (49% / 51%). Draw-in on view, hover a tree, highlight a group. Brief `tasks/P2-15.md` | Claude | P2-02, P2-03 | Tests (incl. H10) pass; screenshots at 1440 and 375; verify + axe pass |
| ☑ P2-16 | **Added 12 Dec.** Act III's world map without the freeze: map data in `$state.raw` (LW-13), drawing clipped to the view, `digits(1)`, 1:110m for the world view with 1:50m fetched in idle time for the close views. `scripts/perf_longtasks.mjs` measures long tasks per phase at 4× throttle. Worst rope-phase task 2,297 → 338 ms; Act III swaps ≤ 408 ms | Claude | P2-11, P2-15 | Script exits 1 on old `main`, 0 on the branch |
| ☑ P2-17 | **Added 19 Dec (James: another hand-built plate).** Act II, Europe, *The promise and the planting*: the EU's tree pledge as 3,000 marks over the EU-27 in equal-area projection (one per million trees), 38 filled in one by one (one per million planted); the EU forest sink as cut-log faces (2010, and the 2030 target ring with the business-as-usual log inside, shortfall hatched); three verified notes. Brief `tasks/P2-17.md` | Claude | P1-03, P2-15, P2-16 | Tests (incl. H12) pass; screenshots at 1440 and 375; verify, axe, phone check and perf check pass |
| ☑ P2-14 | Re-source `europe-forest-carbon`: "nearly 40 PgC" is in Besnard et al. 2026 (Biogeosciences 23, 5983), not Pan et al. Update the Gemini-owned source columns; Claude then verifies. **Done by Claude 18 Dec:** the published abstract's first sentence states it word for word; Pan et al.'s own table sums to 37.7 Pg C for the same scope | Claude | P1-03 | Row's source quotes the figure; Claude marks it |
| ☑ P2-08 | Visual quality check of Acts II and III: desktop and mobile screenshots against DESIGN.md; list violations as surgical edits. **Gemini's audit on #37 covered most of it; Claude applied the fixes in #37** (contrast: accents unmapped from the house palette, LW-12; mobile biome labels; overlay positions; sunlight from the sun, not the radar satellite; image edge; no timed auto-tour; mobile doodle). Mobile stages finished in P2-13 | Claude | P2-03, P2-06 | Zero banned-list violations |
| ~~P2-09~~ | *Overtaken: the P2-08 fixes were applied by Claude in #37, #42, #43 and #49* | — | — | — |
| ☑ P2-19 | **Added 25 Dec (James approved the proposal: "let's build this into the repo / page").** Act II, *The same hug*: 4,136 real trees from the Tallo database, all with a trunk about 40 cm across, as the leaves of one tree, each hung at its own true height, driest home to wettest. Shows why a formula fed by trunk width goes wrong: typically 9.5 m tall in dry places, 23.2 m elsewhere. Trace two Scots pines, four trees from Wytham Woods, or any leaf. Brief `tasks/P2-19.md` | Claude | P2-03, P2-15, P2-16 | Tests, `scripts/check_hug.mjs` and H14 pass; `verify`, axe, contrast, phone check and audit pass; screenshots at 375, 768 and 1440 |
| ☑ P2-18 | **Added 20 Dec (James: the rope "loads slowly" on desktop).** Make the rope's draw-in smooth on desktop. **Done by Gemini (#53):** drawn on a canvas a little at a time, then handed to the finished drawing; median frame 16.7 ms at every size. Measured cause: animating `stroke-dashoffset` on 815 paths at once, median frame 58 ms at 1440 px and 73 ms at 1920 px (phones 20 ms); without that animation, 16.7 ms everywhere. Canvas or a single mask reveal; the finished plate must look the same. Brief `tasks/P2-18.md` | Gemini | P2-15 | `scripts/rope_frames.mjs` exits 1 on `main`, 0 on the branch (median ≤ 20 ms, p90 ≤ 34 ms at 1440 and 1920); pixel difference ≤ 1.5%; hover and buttons still work |
| ☑ P2-10 | Accessibility pass: alt text and ARIA labels for every figure. **Reassigned to Claude (12 Dec):** an axe-core audit (`scripts/a11y_axe.py`, WCAG 2.2 AA + best practice) found 4 issues on `main`, each a one-line fix across 4 files: smaller than the brief Mistral would have needed. Fixed; 0 violations at 1440 and 375 px | Claude | P2-08 | `python3 -I scripts/a11y_axe.py …` exits 0 (and 1 on the old `main`) |

---

## Phase 3: Act I (the cross-section plate)

**Re-scoped 29 November 2026.** Act I now *is* the opening plate (P2-12): Menara beside the Elizabeth Tower, sunlight against P-band radar, and soil against living carbon are its four scroll-driven stories. Building a separate Act I below it would repeat the same facts (Gemini's suggestion on #37, agreed). What's left is the artwork and the motion it allows.

*Gate: the layered plate animates (satellite crossing, radar reaching the trunk, soil peeling back) and falls back to a readable static plate under reduced motion.*

| ID | Task | Owner | Depends on | Done when |
|---|---|---|---|---|
| ~~P3-01~~ | *Folded into P2-12 (the opening plate's four stories are Act I)* | — | — | — |
| ☑ P3-02 | **Done in P8-01, 25 Dec, from the flat painting:** a script lifts it off its paper and finds the sunlit leaves and the wood in it. *As first planned:* Painted cross-section as layers: `tasks/ART-01.md` Plate 1 (replaces the engraved-SVG plan; heights to scale per the brief) | Gemini | ART-01 | ART-01's done-when list |
| ☑ P3-03 | **Done in P8-01, 25 Dec:** sunlight stops at the leaves, radar goes on to the wood, carbon is counted out in dots. *As first planned:* Animate the layers in `OpeningPlate.svelte`: satellite crossing, radar reaching the trunk, soil peeling back; re-pin overlays to the layered canvas | Claude | P3-02 | Works in Chrome, Safari and Firefox; reduced-motion static plate checked |
| ☑ P3-04 | Visual check and fix list. Done in P8-01 | Claude | P3-03 | Passes |
| ☑ P3-05 | **Replaced in P8-01, 25 Dec:** Act II's wood hangs on a balance, and Act III has painted relief maps. *As first planned:* Plates 2–4 from `tasks/ART-01.md` (Act II hectare from above, Act III relief base), briefed once Plate 1 lands | Gemini | P3-02 | ART-01 follow-up brief |

---

## Phase 4: Act IV (the AlphaEarth twin globe)

*Gate: clicking a forest returns 25 twins in under 1 second on a mid-range laptop.*

This is the riskiest phase because the data export is heavy. If it slips, Acts I–III ship without it.

| ID | Task | Owner | Depends on | Done when |
|---|---|---|---|---|
| ⏸ P4-01 | Act IV brief: sampling design (stratified by biome, roughly 30k × 10 km patches), parquet schema, query contract, drawer copy rules, fallback if the export fails. **Written 5 Dec: `docs/design/act-IV.md` + `tasks/P4-02.md`; awaiting James's sign-off and the DuckDB decision (§6)** | Claude | P1-03 | James signs off |
| ⏸ P4-02 | Earth Engine pipeline: sample AlphaEarth embeddings (2024) for the patches, join CCI biomass (latest year and ten-year change) and canopy height stats, quantise to INT8[64], write ZSTD GeoParquet | Gemini | P4-01 | File ≤ 5 MB; schema matches the brief; row count **exactly** equals the sampling plan, per biome stratum; two runs give identical SHA-256 (seeded sampling); manifest entry per D-001 |
| P4-03 | Build the global biomass raster PMTiles (z0–z6, WebP) and the gain/loss layer from CCI | Gemini | P1-03 | Each file < 25 MB; renders in MapLibre locally **and** on the live site; tile count matches the expected count for z0–z6; deterministic rebuild |
| P4-04 | Write `archivalMapFlavor.ts` (Protomaps flavour, colour values from DESIGN.md) and the hillshade layer | Gemini | P0-07 | No blue anywhere in the rendered map |
| P4-05 | Write `duckdb.worker.ts`: self-hosted wasm, lazy init, memoised promise, cosine query from the brief, error fallback | Gemini | P4-02 | The query lives in one `.sql` file read by **both** the worker and the Python reference; top-25 identical for 10 test patches; wasm vendored per the P0-12 size finding |
| P4-06 | Build `Act4TwinGlobe.svelte`: globe, click → query → arcs, bottom drawer, three-option layer toggle, lazy-load on entering Act IV | Gemini | P4-03, P4-04, P4-05 | Meets the gate timing |
| P4-07 | Biomass radar showcase plates: query the MAAP STAC, compute Pauli RGB, tile the six plates | Gemini | P1-03 | Six PMTiles plus captions; total ≤ 25 MB |
| P4-08 | Write captions for the six plates and the drawer explanation template | Claude | P4-07 | Every caption cites `sources.json` |
| P4-09 | Add all dataset attributions to `ATTRIBUTION.md` using the exact wording listed in the brief | Mistral | P4-07 | Every dataset in the README is listed |
| P4-10 | Visual check and fix list | Claude | P4-06 | Passes |

---

## Phase 5: Polish and launch

| ID | Task | Owner | Depends on | Done when |
|---|---|---|---|---|
| ◐ P5-01 | Full-site visual check (desktop and mobile), Lighthouse report, WCAG contrast audit of every interactive state, and **bytes transferred** per Act on the live site (the Pages bandwidth budget, not just load time). **Local run done 19 Dec: `docs/audits/P5-01.md`** (scripts `prelaunch_audit.mjs`, `contrast_states.py`). Lighthouse mobile 84 → 93 after the fixes, a11y and SEO 100, contrast 104/104 states pass, no overflow at 320 px. Remaining: re-run against the live site with real fonts | Claude | P2–P4 | Report committed; blocking issues listed |
| ☑ P5-02 | Implement the fixes from P5-01. **Done by Claude 19 Dec in the same PR:** responsive opening plate (`srcset`, 1,200/1,600 px copies: mobile LCP 4.2 → 2.6 s), 16 typed years now `claimYear()` from verified sentences, Europe plate placement sped up (worst rope-phase task 448–503 → 291–337 ms) | Claude | P5-01 | Claude re-checks |
| ~~P5-03~~ | *Moved into P0-13 (rules R1 and R2), so the size check exists from the start rather than at launch* | — | — | — |
| ☑ P5-04 | **Merged 25 Dec (#54), right first time.** **Rewritten 20 Dec.** Add 40 American spellings to the audit's word list (`scripts/prelaunch_audit.mjs`), so the check catches more; the 19 Dec audit found none from the current 47. Brief `tasks/P5-04.md` | Mistral | P5-08 | List has 87 unique words; audit still ends `failures 0`; shown flagging a planted `honor` |
| ☑ P5-05 | Final fact re-check: every figure on the page traces to a verified row in `claims.csv`. **Done 19 Dec:** all 81 digit-bearing text nodes traced (table in `docs/audits/P5-01.md`); 16 typed years fixed; zero untraced | Claude | P5-02 | Zero untraced figures |
| P5-06 | Update the README (live link, screenshots, final data versions; link `docs/CLAIMS.md`) | Claude | P5-05, P5-10 | Merged |
| ☑ P5-08 | **Added 20 Dec. Mistral test 1 (easiest).** Merged in #51. Four `npm run check:*` aliases for the check scripts. Brief `tasks/P5-08.md` | Mistral | — | JSON parses; `npm run` lists all four; only `package.json` changed |
| ☑ P5-09 | **Added 20 Dec. Mistral test 3.** Merged in #52. Ten table-driven test cases for `parseCounts()`. Brief `tasks/P5-09.md` | Mistral | #48 | New test passes and goes red when the `million` multiplier is broken |
| ☑ P5-10 | **Merged 25 Dec (#56), with two small changes by Claude.** **Added 20 Dec. Mistral test 5 (hardest).** `pipeline/qa/claims_ledger.py` writes `docs/CLAIMS.md`: the fact-check ledger as readable tables per Act. Brief `tasks/P5-10.md` | Mistral | — | 72 claims; deterministic SHA-256; exits 1 without the CSV |
| ☑ P5-11 | **Merged 25 Dec (#55), right first time.** **Added 20 Dec. Mistral test 4.** Remove the three unused `@fontsource` packages (fonts now come from the house style). Brief `tasks/P5-11.md` | Mistral | — | `npm run verify` passes; only the three packages leave the lock file |
| ☑ P5-07 | Title: **Heartwood** (James, 5 Dec 2026). Docs, package name, default base path (`/heartwood`) and script defaults renamed; James renames the GitHub repo to `heartwood`. Historical records (P0 briefs, D-002, the hosting smoke test, LESSONS) keep the old name as written at the time | James → Claude | — | One title everywhere; site live at `/heartwood/` after the repo rename |

---

## Phase 6: Expansion (new plates and features)

**Added 20 December 2026.** Design intent for every item is in `docs/design/expansion.md`, aiming at James's two reference points: the grain-corridor rope map and the Gambler's Ruin phase map (the whole landscape at once, rich colour, annotated in place, one clear finding). As in Phase 1, measurement tasks come before the plates built on them, and Gemini's research is verified by Claude before anything is drawn.

*Gate: each new plate passes the same checks as Acts II and III (verify, axe, contrast, moments, frames, long tasks, pre-launch audit), with every figure traced.*

| ID | Task | Owner | Depends on | Done when |
|---|---|---|---|---|
| ☑ P6-01 | Expansion design note `docs/design/expansion.md` | Claude | — | Merged with the 20 Dec roadmap refresh |
| ☑ P6-02 | **Merged 26 Dec (#57).** **Where the loss happened, research.** 2025 and 2024 tropical primary forest loss by country from the GFW Data API (top 15 plus rest), every request logged, reconciled to the verified 4.3 Mha; rows added to `claims.csv` unverified. Brief `tasks/P6-02.md` | Gemini | — | Global sum rounds to 4.3 Mha; deterministic; shown failing without the primary-forest filter |
| ☑ P6-03 | Verify P6-02's country rows independently. **Done 26 Dec:** all 16 rows `verified`. For six countries the change from 2024 matches the one WRI printed. Totals agree exactly. The service itself couldn't be queried a second time, and each row says so. Print two figures at most: Mongabay gives Bolivia 0.2% less | Claude | P6-02 | Every new row `verified` or `corrected` with a note |
| P6-04 | **Where the loss happened, plate** (Act III coda): country ribbons from a tropical-belt map into one stacked column, width ∝ hectares, 2024 as a ghost column; brief by Claude. **The finding, from P6-02:** three countries hold nearly two-thirds of the loss (Brazil, Bolivia and the DR Congo, 65.5%), and Brazil and Bolivia account for most of the fall from 2024 | Gemini | P6-03 | Brief's checks; screenshots at 375 and 1440 |
| P6-05 | *Reserved* (a second Act III coda if P6-04's data suggests one) | — | — | — |
| P6-06 | **Your tree, measurement.** Fit $\log V = a + b\log D$ on Wytham's live trees with an 80% prediction interval; leave-one-out coverage; prediction in `HYPOTHESES.md` first | Claude | — | Coverage within 75–85%; numbers in a committed script's output |
| P6-07 | **Your tree, plate:** girth in → wood out, the reader's tree marked on the Wytham landscape with the fitted band; "beyond the data" state outside the fitted range; brief by Claude | Gemini | P6-06 | Brief's checks; works with one thumb at 375 px |
| P6-08 | **The climate of carbon, pipeline:** CCI 10 km AGB × WorldClim 2.1 (annual mean temperature, annual precipitation), forested cells, binned 1 °C × 100 mm (count, area, median and quartile AGB); brief by Claude | Gemini | — | JSON ≤ 300 KB; deterministic; bin counts sum to the forested-cell total exactly |
| P6-09 | The climate of carbon, design brief (contours, biome labels, callouts, reader's marker, the stated finding) | Claude | P6-08 | Brief written; finding measured from P6-08's output |
| P6-10 | **The climate of carbon, plate** | Gemini | P6-09 | Brief's checks |
| P6-11 | Share cards: an Open Graph image per plate, rendered by script from the built page, plus meta tags | Gemini | P5-01 | Each image ≤ 300 KB; validator shows the card |
| P6-12 | Poster export: "Download this plate" as print-ready SVG with fonts embedded | Gemini | P6-11 | Opens correctly in a browser and Inkscape |

---

## Phase 7: More plates like *The same hug*

**Added 25 December 2026** (James: "Come up with some new ideas like the same [hug] to get the other agents working, let's test mistral a bit"). What each plate is for, what was tested, what weakens it, and sketches from the real data: `docs/design/expansion.md` §7.

- **The sketchbook.** New plates are tried at `/lab/` first (P7-03). They move to the front page only when James says so.
- **Measurement before artefact.** Each data task ends in a small file and a set of figures. The brief for a plate that depends on new data is written once that data is in.
- **Claude holds an independent copy** of each dataset's key numbers, or of the whole file, and compares.

*Gate for every plate that moves to the front page: the same checks as Acts II and III (verify, axe, contrast, moments, frames, long tasks, pre-launch audit), with every figure traced.*

| ID | Task | Owner | Depends on | Done when |
|---|---|---|---|---|
| ☑ P7-01 | **Merged 26 Dec (#60, inside #64), right first time.** **Mistral, step 1.** Teach the type checker the name of every file on the site: one setting and seven paths, so a misspelt data file fails the check. Brief `tasks/P7-01.md` | Mistral | — | 5 files, 7 lines each way; the `tsconfig_invalid` notice is gone; a misspelt file name goes red |
| ☑ P7-02 | **Merged 26 Dec (#61), right first time.** **Mistral, step 2.** *Weighed to the last root*: 8,641 plants from the BAAD database, each as leaf, stem and root. Data for the contest. Brief `tasks/P7-02.md` | Mistral | — | Every row matches Claude's file; deterministic; figures recomputed by tests |
| P7-03 | **Mistral, step 3.** The sketchbook page at `/lab/`. Brief `tasks/P7-03.md` | Mistral | P7-01 | A plate that throws doesn't take the page down; audit, axe and contrast pass; not linked from the front page |
| ◐ P7-04 | **In review (#65).** **Mistral, step 4.** *Seen from above*, the geometry: plant two model plots of real trees, and tilt them. The brief says what must be true, not how. Brief `tasks/P7-04.md` | Mistral | — | Every rule tested on both plots with four seeds; each rule shown failing on a bad plot |
| P7-05 | **Mistral, step 5.** *Seen from above*, the plate: from above you can't tell a dry wood from a wet one; then it tilts. In the sketchbook first. Brief `tasks/P7-05.md` | Mistral | P7-03, P7-04 | Smooth on a slowed phone; ten heights measured against their records; the three design problems in the brief answered |
| ☑ P7-06 | **Merged 26 Dec (#62).** All 7,980 widths and all 12 dates right; the notes beside the dates reworded by Claude (LW-25). ***Eight thousand rings*, data and dates:** a growth record for every year since 6001 BC, and 8 to 12 dates that were themselves worked out by counting rings. Brief `tasks/P7-06.md` | Gemini | — | Matches the independent copy exactly; every date sourced; BC years can't land one ring off |
| P7-07 | ***Eight thousand rings*, the plate:** a tray of forty tree-ring cores, twelve tags, and 28 rings for the reader to count. In the sketchbook first. Brief `tasks/P7-07.md` | Gemini | P7-06; P7-03 to hang it | No ring out of place, shown failing on a file one year out; no tag over another at nine screen sizes; works with one thumb |
| ☑ P7-08 | **Merged 26 Dec (#63).** ***Float or sink*, data:** how heavy nearly 17,000 kinds of seasoned timber are. Brief `tasks/P7-08.md` | Gemini | — | MD5 and row count exact; 15 woods within about 0.05 of Claude's separate estimates |
| P7-09 | *Float or sink*, the plate. Owner decided after P7-05 and P7-07 | Gemini or Mistral | P7-03, P7-08 | Brief's checks |
| P7-10 | **The contest, *Turning into wood*:** Claude, Gemini and Mistral each design a plate from P7-02's data, unsigned. James picks at `/lab/`. Brief `tasks/P7-10.md` | All three | P7-02, P7-03 | Three entries hang in the sketchbook; James has chosen |
| P7-11 | The winning entry moves into Act II, with a full review | The winner | P7-10 | The gate above |

---

## Phase 8: One standard for every plate

**Added 25 December 2026** (James: "review the visuals we have already made and see if you can give them the Opus 5.6 treatment … I want the whole site to benefit").

| ID | Task | Owner | Depends on | Done when |
|---|---|---|---|---|
| ☑ P8-01 | **Merged 26 Dec (#64).** The opening's four stories, Act II's balance, rope and Europe, and Act III, repainted and rebuilt; one way of pinning and captioning for all of them; a frame check for every plate. Brief `tasks/P8-01.md` | Claude | — | Every check in the brief; before and after pictures; James says yes |
| P8-02 | Look at the merged page on a real phone, in Safari and in Firefox, and fix what differs. James's phone is the only one there is, so this starts with what he sees | James, then Claude | P8-01 | A list, then an empty list |

---

## Load at a glance

Open tasks only, as of the morning of 26 December 2026. A task stays here until its pull request is merged. The contest counts once for each agent.

| Agent | Open tasks |
|---|---|
| Claude | 8: P5-01 (live re-run), P5-06, P6-06, P6-09, P4-08, P4-10, P7-10, P8-02, plus briefs and reviews |
| Gemini | 14: P7-07, P7-10, P6-04, P6-07, P6-08, P6-10, P6-11, P6-12, P4-03, P4-04, P4-07, plus P4-02, P4-05 and P4-06 once unblocked. P7-09 as well, if it gets it |
| Mistral | 5: P7-03, P7-04, P7-05, P7-10, P4-09 |
