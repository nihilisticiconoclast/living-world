# Heartwood

*Weighing the world's forests from space.*

An interactive atlas, styled like an old National Geographic map and hosted on GitHub Pages, about how satellites are now measuring **how much the world's forests weigh**. Heartwood is the dense, dead core of a trunk: where a big tree keeps much of its weight, and what the Biomass radar is built to see. (The project began as *Weighing the Living World*; renamed 5 December 2026.)

The site is not a dashboard. It reads like a printed fold-out map. Three guided, scroll-driven sections build up the reader's sense of scale, then a fourth opens into a globe they can explore freely. It runs entirely in the browser: no server, no API keys, no hosting bill.

> **Status:** live at <https://nihilisticiconoclast.github.io/heartwood/>. The opening plate, Act II (the hectare) and Act III (the footprint) are built; Act IV (the globe) is next. See [ROADMAP.md](ROADMAP.md) for the build plan and who does what.

---

## Why this subject

For decades, optical satellites such as Sentinel-2 could photograph the top of a forest but not weigh what was underneath. Their signal saturates once the canopy closes. Two recent developments change that:

1. **ESA's Biomass satellite** (launched April 2025) carries a P-band radar with a wavelength of about 70 cm. It passes through leaves and bounces off trunks and large branches, which is where most of a tree's woody carbon is held.
2. **Geospatial foundation models.** DeepMind's *AlphaEarth Foundations* condenses years of multi-sensor imagery into a 64-number "fingerprint" for every 10 m pixel of land. Meta and WRI's *Canopy Height Maps v2* estimates tree height at about 1 m resolution.

The subject also matters commercially. The EU Deforestation Regulation (EUDR) makes plot-level, auditable forest monitoring a real requirement for supply-chain, insurance and climate-risk teams.

The Biomass mission's global biomass maps (Level-2B) are not due to be released publicly until 2027. Until then, the atlas takes its worldwide coverage from **ESA CCI Biomass** and **NASA GEDI L4B**, and shows Biomass radar scenes as feature plates. The data pipeline is designed so that Level-2B tiles can replace those sources when they arrive.

---

## Structure

The story follows the "Martini Glass" pattern from Segel & Heer's 2010 study of narrative visualisation: a narrow, author-led stem first, then an open bowl for the reader to explore.

| Act | Title | What the reader sees |
|---|---|---|
| **I** | Seeing Through the Leaves | An engraved cross-section of tropical, British temperate and boreal forest on one height scale, drawn next to Elizabeth Tower and St Paul's. A radar wave passes through the canopy while an optical beam reflects off the top leaves. The view then drops below the roots to show soil holding a larger share of forest carbon the further north you go. |
| **II** | The Hidden Weight of a Hectare | Woody biomass per hectare shown as London double-decker buses. The central moment is **Wytham Woods, Oxfordshire**: older formulas predicted about 18 buses' worth per hectare, and laser scanning found about 32. Roughly half the weight sits in a small minority of very large trees. |
| **III** | Drag the Footprint Across Home | The reader drags real forest footprints (one Biomass radar scene, one year of tropical primary forest loss) onto Britain, Europe or North America. The shapes keep their true area as they move. The map can switch between Winkel Tripel, Equal Earth and Mercator so the reader can see Mercator's distortion directly. |
| **IV** | Find a Forest's AI Twin | A full-screen globe. The reader clicks any forest patch and the browser finds its 25 most similar patches worldwide by comparing AlphaEarth fingerprints, then draws great-circle arcs to them. |

---

## Technical architecture

Everything is static. GitHub Pages serves files, and the browser does all the computation.

| Layer | Choice | Why |
|---|---|---|
| App | **SvelteKit** (Svelte 5 runes) + `@sveltejs/adapter-static` | Compiles to plain DOM code, so the page ships with a small runtime |
| Globe (Act IV) | **MapLibre GL JS** in globe projection, with Terrarium/Mapterhorn hillshade | Open source and needs no API key |
| Basemap | **Protomaps** `@protomaps/basemaps` with a custom colour flavour | Matches the warm-buff map palette |
| Tiles | **PMTiles** v3 | One file per tile set, streamed in pieces over standard HTTP range requests, which GitHub Pages supports |
| Projection lab (Act III) | **d3-geo** + `d3-geo-projection` over Natural Earth 1:110m and 1:50m | True-area dragging on the sphere and switching between projections |
| Twin search (Act IV) | **DuckDB-Wasm** in a Web Worker, querying GeoParquet | Exact cosine-similarity search over about 30,000 patches, entirely in the browser |
| Scroll | Native CSS scroll-driven animations for visual scrubbing, plus **Scrollama** for logic triggers | Smooth animation where the browser supports it, and a fully static version under `prefers-reduced-motion` |
| Deploy | GitHub Actions → `actions/deploy-pages` | Skips Jekyll and publishes only the built output |

### Repository layout (planned)

```
CLAUDE.md, DESIGN.md        agent rules, locked design tokens, banned styles
.claude/skills/             archival-cartography skill
pipeline/                   offline Python data preparation (rasterio, pystac-client, duckdb, pmtiles)
static/data/                GeoParquet + PMTiles + JSON (every file < 50 MiB)
static/wasm/, static/fonts/ self-hosted DuckDB-Wasm and WOFF2 fonts
src/lib/styles/             Protomaps flavour, CSS tokens
src/lib/components/acts/    Act1CrossSection, Act2BusScale, Act3TrueSizeDrag, Act4TwinGlobe
src/lib/workers/            duckdb.worker.ts
.github/workflows/          deploy.yml
```

Target size for the published site is about 50 MB, well under the 1 GB GitHub Pages limit. Tiles load only for the area in view, and DuckDB loads only when the reader reaches Act IV.

---

## Design system

The look is National Geographic's *Executive Antique* map style: manilla paper, buff seas, sepia ink, and moss and mineral colours. It uses **no blue anywhere**, including the oceans.

### Colours

The WCAG contrast ratios below were recomputed independently and match the original brief.

| Token | Hex | Role | Contrast on vellum / manilla / cardstock |
|---|---|---|---|
| `--paper-vellum` | `#F7F0DF` | Raised panels, tooltips | — |
| `--paper-manilla` | `#F2E8CF` | Main page background | — |
| `--paper-cardstock` | `#E6D7B5` | Recessed callouts, drawers | — |
| `--map-sea-buff` | `#E8DEC4` | Map ocean | — |
| `--map-land-warm` | `#EFE5CD` | Map land | — |
| `--ink-sepia` | `#241F1A` | Headlines, body text | 14.37 / 13.39 / 11.47 |
| `--ink-umber` | `#3A3128` | Long-form text | 11.20 / 10.44 / 8.94 |
| `--ink-walnut` | `#594D40` | Captions, citations, axis ticks | 7.22 / 6.73 / 5.76 |
| `--border-control` | `#7C6B50` | Buttons, sliders, focus rings | 4.54 / 4.22 / 3.62 |
| `--rule-engraved` | `#B8A684` | 1 px decorative rules only | decorative only |
| `--accent-moss` | `#2D4F38` | Links, active states | 8.08 / 7.53 / 6.45 |
| `--accent-sage` | `#3C5947` | Secondary tags | 6.82 / 6.35 / 5.44 |
| `--accent-ochre` | `#784C0A` | Radar labels, highlights | 6.52 / 6.07 / 5.20 |
| `--accent-sienna` | `#8A3A22` | Forest loss, fire | 6.82 / 6.36 / 5.45 |
| `--accent-radar` | `#9A6314` | Radar wave, arcs (graphics or text ≥ 18 pt only) | 4.43 / 4.13 / 3.54 |

**Biomass density ramp** (0 → 500+ Mg/ha):
`#EFE5CD` `#CBC297` `#9FA76F` `#758B54` `#4E7143` `#2F5638` `#1D3A2A`

**Ten-year gain/loss ramp** (−150 → +150 Mg/ha):
`#8C4A1C` `#C78B4E` `#F2E8CF` `#6E9E8C` `#2B6659`

Both ramps have been tested for colour-vision deficiency and greyscale (`pipeline/qa/ramp_cvd_report.md`). The biomass ramp was rebalanced as a result.

### Type

- **Newsreader**: headlines, body text, and *italic* labels for physical geography (rivers, basins, biomes)
- **Jost**: upright labels for human and political features, scale bars and UI controls
- **IBM Plex Mono** (tabular numerals): coordinates, radar bands and live figures

All three are self-hosted as WOFF2.

### Banned

No blue, indigo or navy. No rounded card grids, `shadow-sm` or glassmorphism. No big-number KPI strips: every figure sits inside a scale visual or a map. No Inter, Roboto, Geist, Space Grotesk or `system-ui`. No emoji icons. No all-caps eyebrow labels. Not the cream-and-terracotta pairing (`#F4F1EA` + `#D97757`).

---

## Data sources

| Dataset | Used for | Licence |
|---|---|---|
| ESA CCI Biomass (latest version) | Global biomass layer and ten-year change | Open access via CEDA; cite Santoro & Cartus |
| ESA Biomass P-band SAR | Act I radar plates and transects | ESA open data via the MAAP portal (free account) |
| Google DeepMind AlphaEarth Foundations | Act IV twin search | CC BY 4.0, with attribution required |
| Meta & WRI Canopy Height Maps v2 | Canopy height profiles | CC BY 4.0 |
| NASA GEDI L4B | LiDAR cross-check and uncertainty | NASA open data |
| Wytham Woods TLS (Calders et al., 2022) | Act II measurements | CC BY 4.0 (Zenodo) |
| Natural Earth 1:110m and 1:50m | Act III base geography | Public domain |

---

## A note on the figures

This project started from a long AI-generated research brief. Its arithmetic checks out: bus conversions, Mercator distortion and contrast ratios. Many of its specific statistics, dates and citations, especially anything dated 2026, have **not yet been checked against primary sources**. Verifying every figure that will appear on the page is a dedicated phase in [ROADMAP.md](ROADMAP.md). No unverified number ships.

---

## Attribution

*The AlphaEarth Foundations Satellite Embedding dataset is produced by Google and Google DeepMind.* Further attributions will be listed in `ATTRIBUTION.md` as data is added.
