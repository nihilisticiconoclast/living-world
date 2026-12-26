# Acts II and III: layout brief and component contracts (P2-01)

Written 29 November 2026 by Claude. **Merging this document is James's sign-off** (P2-01's done-when). Briefs P2-05 and P2-06 (Act III) are written against it; Act II's briefs (P2-02 to P2-04) follow once its claims are verified in P1-03.

**Replaced by P8-01 on 25 December 2026, except §0.1.** This is the record of how the two Acts were first built. How a plate is framed, pinned and paced is now in `DESIGN.md` §4–§6 and `src/lib/components/Stage.svelte`; what each plate shows is in `tasks/P8-01.md`. The contract for figures (§0.1) still holds.

Rules that apply throughout: `DESIGN.md` (tokens, type, motion, banned list), `.claude/skills/archival-cartography/SKILL.md` (craft), CLAUDE.md hard rules 1, 11 and 12.

---

## 0. Shared contracts

### 0.1 Figures come from one helper, and unverified ones show as `TODO(source)`

Phase 2 is being built **in parallel with** the fact check (P1-03), so some figures won't be verified when a component is written. That's allowed, as long as no unverified number reaches the page.

`src/lib/data/claims.ts` (created by whichever Phase 2 task lands first, currently P2-05):

```ts
export type Claim = {
  id: string;
  value: number | string;        // corrected value if P1-03 corrected it
  unit: string;
  measure: string;               // term from docs/GLOSSARY.md
  source: { title: string; url: string; locator: string };
};

/** Returns the verified claim, or null if it isn't (yet) in sources.json. */
export function claim(id: string): Claim | null;

/** Numeric value of a verified claim, or null. Throws if the claim exists but isn't numeric. */
export function num(id: string): number | null;
```

- It reads `src/lib/data/sources.json` (produced by P1-05) through `import.meta.glob('./sources.json', { eager: true })`, so the app builds before that file exists and every `claim()` then returns `null`.
- Components never contain a statistic. They call `claim()`/`num()` and render a **`<Fig id="…" />`** component (`src/lib/components/Fig.svelte`, created alongside the helper):
  - verified: the value, formatted per DESIGN.md §5 (British style, thousands separators, unit with a space), with a superscript source marker linking to the source
  - unverified: the literal text **`TODO(source)`** in `--accent-sienna`, so nobody can mistake it for content
- **Derived figures** (multiples, bus counts, areas) are computed in the component from `num()` inputs, and are themselves `TODO(source)` if any input is `null`. Never fall back to a typed number.

### 0.2 The plate frame

Every Act renders inside `Neatline.svelte` (from P0-10) with a title cartouche ("Plate II", "Plate III") and a source line. Until P0-10 merges, use a plain `<figure>`; swapping in the frame is a one-line change.

### 0.3 Scroll mechanics (both Acts)

- Desktop (≥ 768 px): sticky visual stage on the left (≈ 60%), step text scrolling on the right (≈ 40%, max 36ch). Mobile: the visual is sticky at the top (≈ 55 vh), with steps scrolling beneath it, never over it.
- Steps are `<section data-step="n">`. **Scrollama** reports the active step, and the component holds `let step = $state(0)`. Visual changes are derived from `step`.
- Transitions between steps: 300 ms, `cubic-bezier(0.2, 0, 0, 1)`, transform and opacity only.
- `prefers-reduced-motion: reduce`: no scroll-linking. Render the **final plate** with all step text stacked above it.
- Each step's text is ≤ 60 words, with numbers only through `<Fig>`.

---

## 1. Act III: Drag the footprint across home

**The sentence:** *A year of tropical forest loss, laid over Britain, would cover many times the area of Greater London, and the map you grew up with makes it look far bigger than it is.*

(Corrected after review of #27. The first version said "from coast to coast", but a 43,000 km² disc is about 234 km across, and the step-2 screenshot showed it over the middle of England. Lesson LW-8.)

(The design sentence uses no numbers on purpose. Every figure on the plate comes through `<Fig>` or a computed value; see hard rule 12.)

**What makes it visible:** a footprint of the true area, moved on the sphere so its area never changes, dropped onto Britain, and then shown again on Mercator.

### 1.1 Base map

- **Geometry:** `world-atlas` `countries-50m.json` (Natural Earth 1:50m, ISC) via `topojson-client`. This is already published as TopoJSON, so it needs no pipeline (CLAUDE.md rule 10). Bundled through Vite import; ~1 MB raw and much less gzipped. The size must be reported in the PR.
- **Projections** (`d3-geo`, `d3-geo-projection`): Equal Earth (default), Winkel Tripel (`geoWinkel3`), Mercator (clamped to ±80°).
- **Styling:** sea `--map-sea-buff`; land `--map-land-warm`; coastlines and borders 0.5 px `--ink-walnut`; 30° graticule in `--rule-engraved` above the land fill; the United Kingdom outlined 1 px `--ink-sepia`. No hillshade in this Act.
- **View:** world, centred on 0° longitude. Steps 2–4 zoom to a frame around Britain and the footprint (fit to bounds with padding), still in the chosen projection.

### 1.2 Footprints

Two features, each built **in code** from verified claims. No hand-drawn coordinates.

| Id | Shape | Size from | Origin (illustrative, and labelled so) |
|---|---|---|---|
| `loss-2025` | Disc (spherical cap) of equal area | `num('tropical-primary-loss-2025')` (Mha → km²) | Centred on the Amazon at roughly 8° S, 63° W, labelled *"Same area as 2025's tropical primary forest loss. Shape and position illustrative."* |
| `biomass-scene` | Rectangle on the sphere, `a × b` km | `claim('biomass-scene-dimensions')` (parse `a × b`) | Northern Brazil at roughly 2° N, 60° W, labelled *"One Biomass radar scene, about the size of its first image over northern Brazil."* |

Geometry helpers (`src/lib/geo/footprints.ts`, P2-05):
- `disc(center, areaKm2)` and `rect(center, widthKm, heightKm)` are built in a local **azimuthal equal-area** projection centred on `center` (exact km), then inverted to lon/lat. 64 vertices for the disc; 4 sides × 16 vertices for the rectangle, so edges stay smooth after rotation.
- `moveTo(feature, from, to)` rotates every vertex by the sphere rotation that takes `from` to `to`. This preserves area and shape exactly (it's a rigid motion of the sphere).
- `trueAreaKm2(feature) = d3.geoArea(feature) × R²`, with `R = num('earth-mean-radius')`. **Ring winding matters in d3:** a reversed ring is read as "everything except this shape", with area ≈ 510 million km². Helpers must produce d3's winding and assert `geoArea < 2π`.
- `localAreaScale(projection, point)` is the ratio of the projected area of a small cap (radius 10 km) at `point` to the same cap at (0°, 0°). This is *k* for any projection. For Mercator it must match 1/cos²φ (k ≈ 2.58 at 51.5° N); for Equal Earth, 1 everywhere.

### 1.3 Steps

| Step | Visual | Text (≤ 60 words; figures via `<Fig>`) | Comparator (one per step) |
|---|---|---|---|
| 1 | Equal Earth world. `loss-2025` disc at its Amazon origin, `--accent-sienna` fill at 35% plus a 1 px sienna outline | In 2025 the tropics lost `<Fig tropical-primary-loss-2025>` of primary forest. Here it is gathered into a single shape of the same area. | (none: introduces the shape) |
| 2 | The disc travels to Britain (centred on 52.5° N, 1.5° W) along a great-circle animation; a dashed ghost stays at the origin; the view zooms to Britain | Moved onto Britain, the same area spreads across the middle of England. It is **N** times the size of Greater London. | Greater London: N = area / `num('greater-london-area')`, computed |
| 3 | Same position; the projection switches to **Mercator**; the disc visibly swells | On the Mercator map most of us grew up with, Britain sits where the map inflates area by about **k** times. The shape hasn't grown: its true area is unchanged. | k from `localAreaScale` at the disc's centroid |
| 4 | Back to Equal Earth; the `biomass-scene` rectangle moves from Brazil onto Gloucestershire (51.8° N, 2.2° W); the loss disc fades to 15% | The radar that weighs forests sees in strips. Its first image covered `<Fig biomass-scene-dimensions>`, about **M** times the area of ceremonial Gloucestershire. | Gloucestershire: M = area / `num('gloucestershire-area')`, computed |

**After step 4, the open plate (Act III's free play, ≤ 3 controls):**
- three-option projection toggle (Equal Earth · Winkel Tripel · Mercator)
- both footprints draggable anywhere (pointer and touch)
- "Reset" button
- The **cartouche** (bottom-left, inside the neatline, Plex Mono, tabular) shows for the selected footprint: true area (km²), the active projection, and *k* at its centroid. It updates live while dragging.

**Accessibility:** footprints are focusable (`tabindex=0`); arrow keys move the focused footprint by 1° (Shift: 5°); Enter jumps it to Britain. `aria-live="polite"` on the cartouche. The SVG's `<title>`/`<desc>` state the finding, not "map".

**Reduced motion:** the final plate (both footprints over Britain, Equal Earth, ghosts at their origins), with the step text stacked above. Controls still work; nothing animates.

**Out of scope for Act III:** UK county or London boundary polygons (comparisons are numeric in v1), hillshade, the Wytham inset, any basemap other than `world-atlas`.

### 1.4 Claims Act III needs

`tropical-primary-loss-2025`, `greater-london-area`, `gloucestershire-area`, `biomass-scene-dimensions`, `earth-mean-radius`. These are first in P1-03's queue. Until they're verified, the footprints can't be sized, so the component shows the base map, the step text with `TODO(source)`, and **no footprint** (never a placeholder-sized one).

---

## 2. Act II: The hidden weight of a hectare

**The sentence:** *The old formulas missed almost half the wood in Wytham Woods, and it was hiding in a few giant trees.*

**What makes it visible:** a hectare drawn in plan view at true scale, filled with London buses parked to its weight. Ghost buses (the old estimate) become solid (the laser-scanned weight), and then the giants light up.

### 2.1 The plate

- One 100 m × 100 m square in plan view (1 px = *s* m, shared scale; scale bar "0 · 10 · 20 m"), with a faint 10 m grid in `--rule-engraved`.
- Buses in plan view (rounded rectangles at the real footprint), in rows. **At true scale they're small:** one bus is about 28 m², so 34 buses cover about 1,000 m², roughly 1% of the hectare. Park them as a block near the centre, and in steps 2–3 zoom the stage onto the block with the scale bar updating. The smallness is part of the story (all that wood, the weight of a small car park of buses), so don't enlarge the buses. **Bus length, width and weight must be verified claims.** P1-02 found the brief's 12.65 t "kerb weight" contradicted by TfL's 12,000 kg *unladen*, and length and width aren't in `claims.csv` yet (P1-03 adds them). The count is `num('wytham-agb-…') / num(bus weight)`. A fractional bus is drawn cropped, never rounded away.

### 2.2 Steps

| Step | Visual | Text | Comparator |
|---|---|---|---|
| 1 | Empty hectare, scale bar, football-pitch outline for scale | This square is one hectare of Wytham Woods, Oxfordshire: 100 metres a side, about **P** football pitches. | Football pitch: P computed from `football-pitch-dimensions` |
| 2 | Ghost buses (0.5 px `--ink-walnut` outlines) fill to the allometric estimate | Weighed with the formulas foresters have used since 1968, its trees come to `<Fig wytham-agb-allometric>`: the weight of **B₁** London buses. | Bus |
| 3 | Solid buses (`--accent-moss`) fill to the laser-scanned figure; the extra buses beyond the ghost count are marked in `--accent-sienna` | Laser scanning of every tree found `<Fig wytham-agb-tls>`: **B₂** buses. The formulas missed **(B₂ − B₁)** of them. | Bus |
| 4 | The square's tree positions as dots sized by stem diameter; trees above the threshold glow ochre, the rest fade | `<Fig wytham-large-tree-biomass-share>` of that weight stands in the trees wider than `<Fig wytham-large-tree-diameter>`, which are under `<Fig wytham-large-tree-stem-share>` of all stems: giants, larger than any tree the old formulas were built on. | (tree data from P2-02) |

The final plate is step 3's buses, with step 4's giants overlaid as a toggle. The reduced-motion version is the same, stacked.

### 2.3 Claims Act II needs (P1-03, second in the queue)

`wytham-agb-tls`, `wytham-agb-allometric`, `wytham-plot-area`, `wytham-large-tree-biomass-share`, and `wytham-large-tree-threshold` **split by P1-03 into** `wytham-large-tree-diameter` (cm) and `wytham-large-tree-stem-share` (%) so each `<Fig>` shows one value, `wytham-large-trees-exceed-calibration`, `football-pitch-dimensions`, bus weight (with the measure settled: kerb vs unladen), and **new rows** for bus length and width.

---

## 3. Build order

1. **P2-05** (Gemini): `claims.ts` + `Fig.svelte` + `geo/footprints.ts`. Pure, testable, no UI.
2. **P2-06** (Gemini): `Act3TrueSizeDrag.svelte` on the route `/` below the title (temporarily, until the Acts are assembled).
3. P1-03 (Claude) verifies Act III's five claims first, then P1-05 regenerates `sources.json`, and the footprints appear.
4. Act II briefs (P2-02 to P2-04) once its claims are settled.
