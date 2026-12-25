# DESIGN.md: Heartwood

This file is the single source of truth for how the site looks, moves and reads. **Every UI task must follow it exactly.** Only Claude edits this file. If you think a rule is wrong, say so in your PR description and do not work around it.

**House style first (29 November 2026).** The page uses James's cuddly-lamp house style ("Tunnel"): its `tokens.css` and `tunnel-figure.js` are linked from jsDelivr in `src/app.html` and are the locked layer: paper, ink, Fraunces / Public Sans / IBM Plex Mono, hard edges, one red route element, the house mark in the masthead and a seeded doodle. `src/lib/styles/house.css` maps this file's paper, ink and type token names onto the house tokens, so existing components follow it. Where this file and the house style disagree on paper, ink or type, the house style wins, including the house eyebrow (small spaced capitals, from cuddly-lamp's own `.eyebrow`). **Accents are not mapped** (LW-12): the house teal, red and amber fail contrast on the house paper as text or data marks, so text, links, data and active controls keep this file's moss, sienna and radar ochre. The house red (`--route`, "the single red line") is used only for the one primary action and, on a plate, for the one route the reader is following (the threads in *The same hug*, P2-19). The data ramps (§2.2) stay as they are. Painted plates come from Gemini as layered artwork (`tasks/ART-01.md`), and pages use the full width of the screen.

Reference style: National Geographic's *Executive Antique* map style, the engraved cross-sections of Humboldt's *Tableau Physique*, and print-era scale illustration. The site should feel like a fold-out map on warm paper, not a web app.

---

## 1. Narrative structure

The structure is the Martini Glass pattern from Segel & Heer (2010).

- **Acts I–III (the stem):** a pinned visual stage with editorial text steps scrolling past it. Scroll position drives the visual, and the reader never has to find a control to continue the story.
- **Act IV (the bowl):** one full-viewport globe opened by one prompt: *"Click any forest on Earth to ask a foundation model where its twin lives."*
- Each scroll step makes **one point**. A step's text is at most about 60 words.
- **Never** build a dashboard layout, sidebar filter panel, KPI tile row, settings drawer or tabbed control panel.
- Act IV is the only place with more than three controls on screen at once.

---

## 2. Colour

### 2.1 Tokens (locked)

Use these as CSS custom properties from `src/lib/styles/tokens.css`. **Never hard-code a hex value in a component.** Ratios are WCAG 2.x contrast against vellum / manilla / cardstock.

| Token | Hex | Use | Contrast | Permitted for |
|---|---|---|---|---|
| `--paper-vellum` | `#F7F0DF` | Raised panels, inset plates, tooltips | — | Backgrounds |
| `--paper-manilla` | `#F2E8CF` | Page background (default) | — | Backgrounds |
| `--paper-cardstock` | `#E6D7B5` | Recessed callouts, Act IV drawer | — | Backgrounds |
| `--map-sea-buff` | `#E8DEC4` | Map water and map background | — | Map |
| `--map-land-warm` | `#EFE5CD` | Map land | — | Map |
| `--ink-sepia` | `#241F1A` | Headlines, body, city labels | 14.37 / 13.39 / 11.47 | All text |
| `--ink-umber` | `#3A3128` | Long-form prose, legend text | 11.20 / 10.44 / 8.94 | All text |
| `--ink-walnut` | `#594D40` | Captions, citations, graticules, ticks | 7.22 / 6.73 / 5.76 | All text |
| `--border-control` | `#7C6B50` | Control outlines, slider tracks, focus rings | 4.54 / 4.22 / 3.62 | Non-text UI (≥ 3:1) |
| `--rule-engraved` | `#B8A684` | Decorative hairlines and neatlines | 2.09 / 1.95 / 1.67 | **Decoration only.** Never text, never the only boundary of a control |
| `--accent-moss` | `#2D4F38` | Links, active states, living wood | 8.08 / 7.53 / 6.45 | Text and graphics |
| `--accent-sage` | `#3C5947` | Secondary tags, swath notes | 6.82 / 6.35 / 5.44 | Text and graphics |
| `--accent-ochre` | `#784C0A` | Radar labels, archival highlights | 6.52 / 6.07 / 5.20 | Text and graphics |
| `--accent-sienna` | `#8A3A22` | Loss, fire, the Wytham "gap" | 6.82 / 6.36 / 5.45 | Text and graphics |
| `--accent-radar` | `#9A6314` | P-band wave stroke, great-circle arcs | 4.43 / 4.13 / 3.54 | Graphics, and text ≥ 24 px regular or ≥ 18.67 px bold only |

Translucent overlays are made with `color-mix(in oklab, var(--token) N%, transparent)`, never with a new hex.

### 2.2 Data ramps

**Biomass density, sequential, 7 stops, 0 → 500+ t/ha:**

Rebalanced after the P1-04 colour-vision audit (`pipeline/qa/ramp_cvd_report.md`): stops 2–6 are evenly spaced in lightness (ΔL\* 11–13), and every adjacent pair is ΔE2000 ≥ 8.67 under normal vision, protanopia, deuteranopia and tritanopia, and ΔL\* ≥ 10.96 in greyscale. Re-run `python3 -I pipeline/qa/ramp_cvd.py` after any change to these values.

| Stop | Hex | Bin (t/ha) |
|---|---|---|
| 1 | `#EFE5CD` | 0–25 |
| 2 | `#CBC297` | 25–75 |
| 3 | `#9FA76F` | 75–150 |
| 4 | `#758B54` | 150–225 |
| 5 | `#4E7143` | 225–325 |
| 6 | `#2F5638` | 325–450 |
| 7 | `#1D3A2A` | 450+ |

The bin edges are a starting point. Finalise them once the CCI data distribution is known (task P4-03).

**Ten-year change, diverging, 5 stops, −150 → +150 t/ha:**
`#8C4A1C` (severe loss) · `#C78B4E` (loss) · `#F2E8CF` (stable) · `#6E9E8C` (gain) · `#2B6659` (strong gain)

The two ends have almost the same lightness (ΔL\* 0.31), so in greyscale loss and gain are told apart only by labels. That is why the legend rule below is mandatory.

**Dry to wet, diverging around straw, 9 stops, driest home → wettest** (P2-19, *The same hug*):
`#96361B` (driest) · `#BF5A20` (very dry) · `#DD8A2C` (dry) · `#E0AE45` (fairly dry) · `#B9AE55` (middling) · `#7F9F62` (fairly wet) · `#3F8168` (wet) · `#1F6153` (very wet) · `#123F38` (wettest)

Used in 24 interpolated steps (`rampSteps` in `src/lib/geo/hug.ts`). The dry and wet arms stay apart for every kind of colour vision (closest mirrored pair ΔE2000 11.58, stops 4 and 6 under protanopia). Neighbours near the pivot do blur (stops 4 and 5: 3.50 under protanopia), so this ramp never carries meaning alone: position must carry the same order, and both ends are labelled.

Ramp rules:
- Lightness must change monotonically along a sequential ramp.
- Never put a sequential ramp in rainbow order or use red against green.
- Every map that uses a ramp has a legend showing every stop with its bin values.
- Loss and gain are also marked by a symbol or label in the legend, not by hue alone.

### 2.3 Banned colours

No blue, indigo, slate-blue, navy, teal-blue or cyan anywhere: not oceans, not focus rings, not link colours, not library defaults. **Exception:** the house teal `--incident` from cuddly-lamp, used as the house uses it (links, focus, one data line). Check third-party CSS (MapLibre controls, browser focus outlines) and override it.

Banned hue range for any colour: HSL hue 180°–260° at saturation > 12%. Every token in this file falls outside it; the greenest-blue ones are the gain stops `#6E9E8C` (158°) and `#2B6659` (167°).

---

## 3. Typography

### 3.1 Families

**Superseded 29 November 2026 by the house style:** the page's fonts are cuddly-lamp's Fraunces / Public Sans / IBM Plex Mono, loaded by its linked `tokens.css` (CLAUDE.md rule 5 exception). The self-hosted Newsreader / Jost / Plex Mono files from P0-08 (316 KB) were unused after that and were removed. The table below is kept as the record of the original choice; the `--font-serif`, `--font-sans` and `--font-mono` names now resolve to the house families through `house.css`.

| Family | Weights/styles to ship | Role |
|---|---|---|
| **Newsreader** (variable, optical size) | 400, 400 italic, 600, 700 | Headlines, body text, captions, *physical geography labels* |
| **Jost** | 400, 500 | Human and political map labels, UI controls, scale bars, legends |
| **IBM Plex Mono** | 400 | Coordinates, radar bands, live numbers, *k*(φ), areas. Always `font-variant-numeric: tabular-nums` |

**One self-hosted face (P2-19):** the house import loads Fraunces upright only, so `font-style: italic` was a slanted fake. `src/lib/assets/fraunces-italic.woff2` is a 14 KB subset of the true italic (weight 500, basic Latin, SIL OFL), used through `--font-place` for species and place names. If cuddly-lamp ever loads the italic itself, delete this one.

Fallback stacks: `Newsreader, Georgia, serif` · `Jost, "Futura", "Century Gothic", sans-serif` · `"IBM Plex Mono", ui-monospace, monospace`.

### 3.2 Scale

Body text is 18 px on desktop and 17 px on mobile. Use `clamp()` for fluid sizes.

| Role | Family | Size (mobile → desktop) | Weight | Line height |
|---|---|---|---|---|
| Act title | Newsreader | 44 → 64 px | 700 | 1.05 |
| Section heading | Newsreader | 28 → 36 px | 600 | 1.15 |
| Body / step text | Newsreader | 17 → 18 px | 400 | 1.55 |
| Caption, citation | Newsreader | 14 → 15 px | 400 | 1.4 |
| UI control, legend | Jost | 14 → 15 px | 500 | 1.2 |
| Live figure | Plex Mono | 14 → 16 px | 400 | 1.2 |

- The Act title must be at least 3× the body size on desktop (64 / 18 ≈ 3.6).
- The body text column is at most 66ch wide.
- Headlines use sentence case. **Do not italicise a single word for emphasis.**
- No all-caps labels with wide letter-spacing above headings ("eyebrow" kickers). Small caps are allowed only in map country labels (see 3.3).

### 3.3 Map label rules

Typeface, style and colour separate the classes of feature. Never rely on size alone.

| Feature class | Font | Style | Colour |
|---|---|---|---|
| Countries | Jost 500 | Upright, small caps, letter-spacing 0.08em | `--ink-sepia` |
| Cities, towns, landmarks | Jost 400 | Upright, title case, `--paper-manilla` halo 1.5 px | `--ink-sepia` |
| Rivers, seas, lakes | Newsreader 400 | *Italic*, placed along the line where possible | `--ink-walnut` |
| Basins, ranges, biomes, forests | Newsreader 400 | *Italic*, letter-spacing 0.04em | `--accent-moss` |
| Coordinates, scale values | Plex Mono 400 | Tabular | `--ink-walnut` |

---

## 4. Surfaces and framing

- **Paper grain:** a pre-baked 256 × 256 SVG `feTurbulence` tile (`fractalNoise`, `baseFrequency 0.85`, `numOctaves 2`, `stitchTiles stitch`), applied once on `body` as a data URI at 3.5% opacity with `mix-blend-mode: multiply`. Never use a live full-screen SVG filter.
- **Neatline frame** for every map and plate: a 1.5 px `--border-control` outer rule, a 3 px paper gap, then a 0.5 px `--rule-engraved` inner rule. Provide it as one reusable utility or component.
- **Corners:** `border-radius` at most 2 px everywhere.
- **Shadows:** only on floating tooltips and popovers: `0 1px 2px color-mix(in oklab, var(--ink-sepia) 18%, transparent)`. Nothing else casts a shadow.
- **Dividers:** 1 px `--rule-engraved` hairlines. Separate sections with rules and whitespace, never with boxes.
- **No** `backdrop-filter` or gradients on UI chrome. Painted plates (layered artwork, `tasks/ART-01.md`) are the illustrations; there are no photographic backgrounds.

---

## 5. Figures and numbers

- **Every number on the page must trace to a verified row in `data/claims.csv`** and be rendered with a source reference (an id from `src/lib/data/sources.json`). Do not hard-code a statistic in a component. Import it.
- Every figure sits inside a visual: a scale comparison, a map, a cross-section or a labelled plate. Never use a large standalone number as decoration.
- Units: write **t/ha** on the page. If a source uses Mg/ha, note once in the caption that 1 Mg = 1 t. Areas are km² and ha; heights are m.
- British English. Dates as "29 April 2025". Thousands separated with commas ("43,000 km²"). A normal space between number and unit ("409.9 t/ha").
- Quote uncertainty where the source gives it ("870 ± 61 Pg C").
- Physical comparisons (buses, football pitches, Greater London) are computed from inputs stored in `sources.json`, never typed in by hand.

---

## 6. Motion

- Scroll-driven visuals use native CSS scroll-driven animations (`animation-timeline: view()` / `scroll()`) inside `@supports ((animation-timeline: scroll()) and (animation-range: 0% 100%))`. Animate **only `transform` and `opacity`** on these timelines.
- Use Scrollama (IntersectionObserver) only for logic triggers that CSS can't perform: camera moves, layer switches, data loads.
- Do not use `scroll-timeline-polyfill`. Browsers without support get stepwise transitions triggered by Scrollama, or the static version.
- No decorative parallax. No motion that isn't explaining something.
- Transitions not driven by scroll: 200–400 ms, `cubic-bezier(0.2, 0, 0, 1)`.
- `@media (prefers-reduced-motion: reduce)`: remove all scroll-linked and transition motion and show each Act as a stacked series of finished plates. The reduced-motion version must contain all of the content.

---

## 7. Controls (keep them few and quiet)

- Buttons and toggles: Jost 500, `--ink-sepia` text, 1 px `--border-control` outline, transparent or `--paper-vellum` fill, radius ≤ 2 px. The active state uses `--accent-moss` fill with `--paper-vellum` text.
- Focus ring: 2 px `--border-control` outline with a 2 px offset. Never remove focus outlines, and never use the browser's default blue.
- Hit targets are at least 44 × 44 px on touch devices.
- Icons: thin-line SVG drawn in `currentColor`, only where a word won't fit. **No emoji.** No icon fonts.

---

## 8. Layout and responsiveness

- Design at **375 px** (mobile portrait) and **1440 px**, and check 768 px.
- On mobile, pinned stages become stacked: the visual sits above its step text, and the step text never covers the visual.
- No horizontal scrolling at 320 px.
- Maps keep their neatline frame and a visible scale bar at every size.

---

## 9. Accessibility

- Text meets WCAG AA at minimum. Use only the token pairings permitted in §2.1.
- Every SVG figure has a `role="img"` plus an `aria-label` or `<title>`/`<desc>` that states the *finding*, not just "chart".
- Every interactive map feature can be reached by keyboard, or has an equivalent list or table.
- Colour is never the only carrier of meaning (see the ramp rules in §2.2).
- `lang="en-GB"` on `<html>`.

---

## 10. Banned list (reject the output if any appear)

1. Any blue, indigo, slate-blue, navy or cyan (§2.3), including library defaults.
2. The cream + terracotta pairing: `#F4F1EA` with `#D97757` or anything close to it.
3. A single italicised accent word in a headline.
4. Grids of identical rounded cards; `shadow-sm` cards; any card with radius > 2 px.
5. `backdrop-filter` / glassmorphism.
6. Big-number KPI strips or standalone stat tiles.
7. Inter, Roboto, Geist, Space Grotesk, Helvetica/Arial as the primary font, or `system-ui`.
8. Emoji used as icons or decoration.
9. All-caps eyebrow kickers above headings.
10. Tailwind palette defaults (`indigo-*`, `slate-*`, `blue-*`, `sky-*`) or shadcn/ui components left in their default style.
11. A hard-coded statistic not imported from the sources data.
12. Decorative gradients, glows or "AI sparkle" effects.

---

## 11. Review checklist (used by Claude on every visual PR)

- [ ] Screenshots at 375 px and 1440 px attached to the PR
- [ ] Zero items from the banned list (§10)
- [ ] All colours come from tokens; no new hex values
- [ ] Type roles and sizes match §3; Act title ≥ 3× body
- [ ] Map labels follow §3.3
- [ ] Neatlines, radius ≤ 2 px, shadows only on tooltips
- [ ] Every figure traces to `sources.json`; units and format follow §5
- [ ] Scroll animation touches only transform/opacity; reduced-motion version complete
- [ ] Focus rings visible; keyboard path works; SVG labels state findings
- [ ] No horizontal scrolling at 320 px
- [ ] Every sentence describes what the plate actually shows (lesson LW-8: qualitative claims such as "coast to coast" are quantitative claims in disguise)
