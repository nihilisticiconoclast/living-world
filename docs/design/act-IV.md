# Act IV: Find a forest's twin. Layout brief and data contract (P4-01)

Written 5 December 2026 by Claude. **Merging this document is James's sign-off** (P4-01's done-when), apart from the one open decision in §6, which James answers in the PR. The pipeline brief `tasks/P4-02.md` is written against it. P4-03 to P4-06 are briefed once P4-02's data exists.

Rules that apply throughout: `DESIGN.md` (house style first, tokens, motion), `.claude/skills/archival-cartography/SKILL.md`, and CLAUDE.md hard rules 1, 10, 11 and 12. Lessons that shaped this brief: LW-2 (a brief from memory pins yesterday's defaults: every dataset fact below was checked on 5 December 2026), LW-12 (house accents aren't data colours), and James's 29 November design feedback (full width, real pictures, life, a reason to read).

---

## 1. The idea in one sentence

**Act II weighed one hectare of Wytham Woods. Act IV asks: where else on Earth looks like Wytham Woods from space, and does it weigh the same?**

The reader picks a forest. The browser finds the 25 places whose year looks most alike to Google DeepMind's AlphaEarth model (the same seasons, canopy, wetness and radar texture) and draws arcs to them across the globe. Then it shows the twist: lookalikes from space can weigh very differently. That's why a radar that measures the wood itself (Biomass, Act I) matters.

## 2. What the reader sees and does

### 2.1 Arrival

- **Full-width plate.** The globe fills the width of the page, with the house paper behind it, and the title and captions come from `Stage`, as in Acts II and III (P8-01). No narrow column.
- **The globe** is MapLibre in globe projection: land in the house paper tones, sea in `--map-sea-buff`, and the CCI 2024 above-ground biomass layer as the one saturated thing on the map (DESIGN.md §2.2 sequential ramp). It turns slowly until the reader touches it (reduced motion: still).
- **The first action is made for them.** On arrival the globe is already centred on Wytham Woods, with Wytham's twins drawn. The step text says so: Act II's wood, and its lookalikes. The reader doesn't face a blank globe and an instruction.

### 2.2 The three steps (scroll-driven, like Acts II and III)

| Step | Kicker | Plate | Step text (the gist; final wording in P4-08, numbers interpolated) |
|---|---|---|---|
| 1 | Wytham's twins | Globe on Wytham; arcs draw outward one by one to its 25 twins; twins pulse once as they land | These are the places whose year looks most like Wytham Woods' to a model that has read every satellite image of the planet |
| 2 | Lookalikes that weigh differently | Arcs recolour by each twin's biomass on the ramp; the drawer opens on a strip of 25 swatches, Wytham marked | Same look, different weight: the twins hold from {min} to {max} t/ha against Wytham's {wytham} t/ha |
| 3 | Your turn | Globe unlocks; chips appear | Click any forest to find its twins, or start from one of these |

### 2.3 Free exploration (step 3)

- **Click or tap any forested place:** it snaps to the nearest patch, the arcs redraw, and the drawer updates. Hovering a twin shows its place (country, biome) and biomass.
- **Starting chips:** *Wytham Woods* (Act II), *Danum Valley* (Menara's forest, the opening plate), *a boreal forest* (the opening plate's third stand). Each chip is a pre-selected patch ID from the data, never typed coordinates.
- **The drawer** (right side on desktop, bottom sheet on phones) holds:
  - the chosen patch's place, biome and 2024 biomass;
  - its ten-year biomass change;
  - the swatch strip of its twins' biomass;
  - one interpolated sentence comparing them;
  - a "What is a twin?" disclosure (§4).
- **No twins found** (ocean, ice, desert): a quiet message in the drawer: no forest here, try somewhere green.

### 2.4 What makes it alive (the delight check)

- Arcs draw outward with eased timing, staggered by distance (near twins first), about 1.2 s in all.
- Each twin pulses once on landing.
- On step 2 the arcs recolour by biomass in a single sweep.

**Reduced motion:** arcs appear at once, with no pulse, no auto-rotate and no sweep.

## 3. Data contract

### 3.1 The patch: one cell of the CCI 10 km grid

**Confirm-the-gap result (rule 10, checked 5 December 2026):** CCI Biomass v7 (published 21 May 2026) already ships its above-ground biomass and biomass-change layers aggregated to 1, 10, 25 and 50 km. So **the patch grid is the CCI 10 km aggregate grid itself**: biomass per patch comes straight from the product, and we don't compute it.

- **One patch = one cell of the CCI v7 10 km AGB aggregate.** P4-02 records the grid definition exactly as found in the files (CRS, cell size, origin).
- **AGB** is CCI's: oven-dry woody biomass of living trees per hectare (t/ha = Mg/ha), as in `docs/GLOSSARY.md`. Biomass is not carbon (rule 11); the drawer never says carbon.
- **Ten-year change** is AGB 2024 minus AGB 2014. 2013–2014 is a gap in v7, so the change is **AGB 2024 − AGB 2015, labelled "2015 to 2024"**. The label always states the years.

### 3.2 The fingerprint: AlphaEarth 2024, averaged over the patch

- **Source:** Earth Engine `GOOGLE/SATELLITE_EMBEDDING/V1/ANNUAL`: 64-dimensional, unit-length vectors, one per 10 m pixel per year. Use `DATASET_VERSION` 1.1 and the **2024** layer, which is complete. The 2025 layer has been added zone by zone since 29 January 2026, so don't use it.
- **Per patch:** the mean of the 2024 vectors over the cell (sampled at 100 m in Earth Engine, which is plenty for a 10 km mean), then re-normalised to unit length. Record the number of valid pixels; drop a patch with valid coverage under 50%.
- **Stored as INT8[64]:** `round(127 × v)`, clipped to ±127. That's 64 bytes per patch, which matches AlphaEarth's own quantised size (claim `alphaearth-quantisation`).

### 3.3 Which patches: a seeded, stratified sample of forest cells

- **Forested cell:** CCI 2024 AGB ≥ 20 t/ha and land in at least half the cell. The 20 t/ha threshold is an operational choice and goes in `docs/GLOSSARY.md` as "forested cell (Act IV)".
- **Strata:** RESOLVE Ecoregions 2017 biomes. Sample **30,000** forested cells, allocated in proportion to each biome's forested-cell count, with a floor of 300 per biome that has any. Seed **20261205**.
- **Always included,** whatever the sample draws: the three chip patches (the cells containing Wytham Woods, Danum Valley Conservation Area, and one boreal site James or Gemini proposes; each cell found from the site's published coordinates and cited).

### 3.4 Twin search: one definition, one reference

- **Twins of patch *p*:** the 25 other patches with the highest cosine similarity to *p*, computed on the de-quantised INT8 vectors. Ties are broken by lower `cell_id`.
- **Reference:** `pipeline/act4/twins_reference.py` computes exact twins for 53 seeds: the 3 chips plus 50 drawn with seed 20261205. It writes `static/data/act4/twins_reference.json`. **Whatever runs in the browser must reproduce this file exactly** (same IDs, same order) for all 53 seeds; that's P4-05's acceptance test.
- **Gate:** clicking a forest returns its 25 twins in under 1 s on a mid-range laptop. Brute force over 30,000 × 64 is about 2 million multiply-adds, which is milliseconds in any engine. The 1 s budget is mostly loading.

### 3.5 Files

| File | Grain | Approx. size |
|---|---|---|
| `static/data/act4/patches.parquet` (GeoParquet, ZSTD) | one row per sampled patch | ≤ 6 MB (30k × 64 B of vectors plus metadata) |
| `static/data/act4/twins_reference.json` | one entry per reference seed | < 100 KB |
| `static/data/act4/MANIFEST` entries | via `static/data/MANIFEST.json` | — |

Columns of `patches.parquet`: `cell_id` (int, CCI grid row × width + column), `lon`, `lat` (cell centre, WGS84), `geometry` (cell polygon), `biome_id`, `biome_name`, `country_iso3`, `agb_2024`, `agb_2015`, `agb_sd_2024`, `valid_frac`, `emb` (INT8[64]).

The biomass map layer for the globe (P4-03) comes from the same CCI v7 product, tiled separately.

## 4. Words: what a twin is, honestly

The drawer's "What is a twin?" disclosure (final wording in P4-08) must say:

1. AlphaEarth turns a year of satellite observations of a place (optical, radar, lidar and more) into 64 numbers.
2. Two places are twins when those numbers point the same way.
3. **Twins look alike; they aren't guaranteed to weigh alike.** That gap is the point of Act IV.

It must not say the model "understands" forests, that twins share species, or that twins hold the same carbon. Credit line, verbatim from the dataset's terms: "The AlphaEarth Foundations Satellite Embedding dataset is produced by Google and Google DeepMind."

## 5. Fallbacks

- **Data fails to load:** the plate shows a pre-rendered still of Wytham's twins (P4-06 makes it from the reference file) with one line, "The live globe couldn't load; this is Wytham Woods' result". The step text still reads correctly.
- **No WebGL:** the same still.
- **The export slips** (Phase 4 is the riskiest phase, ROADMAP): the site ships without Act IV, and Act III's open plate is the last thing on the page. Nothing earlier depends on Act IV.

## 6. Open decision for James: is DuckDB-Wasm worth 35 MB here?

The original plan (README, stack table) runs the twin search in **DuckDB-Wasm** in a Web Worker. With the data now sized:

| | DuckDB-Wasm (original plan) | Plain TypeScript in a Web Worker |
|---|---|---|
| Download for Act IV | 34–41 MB of wasm (copied from npm at build), plus ~6 MB data | ~2 MB of vectors, plus metadata |
| Search time | milliseconds | milliseconds |
| Reads the GeoParquet directly | yes | no: a build step writes a flat INT8 binary and a small JSON beside the Parquet |
| What you learn | DuckDB-in-the-browser, SQL over Parquet: a frontier skill and one of the project's stated aims | typed arrays and workers: ordinary |
| Against the 1 s gate on a first visit | wasm download dominates; needs caching tricks | comfortable |

**Recommendation: plain TypeScript for the search**, keeping DuckDB-Wasm for a later, optional "ask the data" panel where SQL earns its weight. If learning DuckDB-Wasm is part of why you wanted this project, say so and the plan stays as it was; P4-02's output works for both.
