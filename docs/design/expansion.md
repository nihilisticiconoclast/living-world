# Expansion: new plates and features (Phase 6)

Claude, 20 December 2026. This is the design intent for the roadmap's Phase 6. Each item gets a full brief before it starts; this file says what each one is for and what it needs.

James's two reference points set the bar:
- **The grain-corridor map:** one line per voyage, braided into a rope.
- **The Gambler's Ruin phase map:** the whole landscape at once, rich diverging colour, labelled contours, region labels in italic serif, real-world callouts, a marker for the reader's own setting, and one clear finding.

New plates aim for that spirit without copying either look.

Every plate follows the existing rules: verified figures only (`data/claims.csv`), prose interpolated from data, tokens only, no blue, full width, a reduced-motion version, and a phone layout.

## Order and why

| Order | Item | Why this order |
|---|---|---|
| 1 | **Rope draw-in performance** (P2-18) | James reported it; it's a live defect. The cause is already measured |
| 2 | **Where the loss happened** (P6-02 → P6-04) | Finishes Act III's story with the country view we couldn't verify on 18 Dec. The research is unblocked for Gemini, who has web access |
| 3 | **Your tree** (P6-06 → P6-07) | Uses only data already in the repo. Interactive, works on a phone, and statistically honest (a fit with a prediction band) |
| 4 | **The climate of carbon** (P6-08 → P6-10) | Closest to the phase-map spirit. Needs a new pipeline, so it comes after the cheaper wins |
| 5 | **Share cards and poster export** (P6-11, P6-12) | Polish that helps the site travel once there is more to share |

## 1. Rope draw-in performance (P2-18)

**Measured by Claude on 20 Dec** (headless Chrome, software raster, so relative not absolute). The draw-in animates `stroke-dashoffset` on 815 SVG paths at once:

| Viewport | Median frame | p90 frame |
|---|---|---|
| 1920 × 1080 | 73 ms (~14 fps) | 278 ms |
| 1440 × 900 | 58 ms (~17 fps) | 174 ms |
| 375 × 812 | 20 ms (~50 fps) | 34 ms |

- **The dash animation is the cost.** With the same plate shown without the dash animation, frames are 16.7 ms at every size.
- **The blend mode isn't.** Removing `mix-blend-mode` alone barely moves the medians: 58 → 50 ms at 1440.
- **The cost grows with painted area**, which is why desktops suffer and phones don't.
- **The data isn't late.** It arrives in time: the first strands are in the DOM 150–250 ms after a jump-scroll.

**Direction** (the brief leaves the method to Gemini, and fixes the outcome):
- Draw the strands to a `<canvas>`, progressively per frame or with a single mask wipe.
- Keep an invisible SVG layer, or a hit-test, for hover and tap.
- **Target:** median ≤ 20 ms and p90 ≤ 34 ms at 1440 × 900 and 1920 × 1080, with the finished plate pixel-equivalent to today's.

## 2. Where the loss happened (P6-02 → P6-04)

**One sentence:** *2025's tropical primary forest loss, traced back to the countries it came from.*

**Data:**
- **Source:** Global Forest Watch's country statistics for 2025 tropical primary forest loss (UMD/Hansen loss within primary humid tropical forest).
- **Query:** pulled from the GFW Data API, with the query and response checksums logged, the top 15 countries plus a computed "rest of the tropics".
- **The sum must reconcile** with the verified 4.3 Mha total (`tropical-primary-loss-2025`) within the rounding of that headline.
- **New rows:** each country figure becomes a `claims.csv` row that Claude verifies (P6-03) before anything is drawn.
- **Change vs 2024:** each country's 2024 value is also pulled, so the change can be shown.

**Plate** (Act III coda, after the open plate):
- **Map:** a tropical-belt map (Equal Earth, 1:110m).
- **Ribbons:** one ribbon per country, from its outline into a single stacked column at the right, with ribbon width ∝ hectares lost. This is the grain-corridor fan run in reverse.
- **Colour:** by continent, using tokens only (Americas sienna, Africa ochre, Asia moss).
- **Second column:** a ghost column shows 2024, so growth and decline read at a glance.
- **Interaction:** hover or tap a ribbon for the country's figure and its change.

**Comparator:** each country's loss also shown in Act III's unit (football pitches per day), computed.

## 3. Your tree (P6-06 → P6-07)

**One sentence:** *Wrap a tape round a tree near you; here is how much wood it probably holds, and where it would stand among Wytham's 815.*

**Measurement first (P6-06, Claude):**
- **Fit:** $\log V = a + b \log D$ on Wytham's live trees, where $V$ is TLS woody volume and $D$ is diameter at breast height.
- **Uncertainty:** an 80% prediction interval from the residuals.
- **Checks:** a leave-one-out check of the interval's coverage, and the residual spread by size class.
- **Hypothesis:** the prediction is written into `docs/HYPOTHESES.md` before fitting.
- **Scope note:** the fit is local to Wytham, a temperate broadleaf wood, and the plate must say so.

**Plate (P6-07, Gemini):**
- **The landscape:** a log-log scatter of all 815 trees, coloured by the rope plate's diameter classes, with the fitted line and the prediction band shaded.
- **The reader's input:** girth in cm or inches, converted to diameter by $D = \text{girth}/\pi$, with a slider for phones.
- **The marker:** a bright marker shows the reader's tree on that landscape.
- **The readout:** "about X m³ of wood (likely between A and B), bigger than N% of Wytham's trees", plus a comparator in the house style (fraction of a London bus by volume? Claude decides in the brief from verified dimensions).
- **Honesty:** inputs outside Wytham's range get a clear "beyond the data" state rather than an extrapolated number.

## 4. The climate of carbon (P6-08 → P6-10)

**One sentence:** *Forests hold the most wood where it is both warm and wet, and here is the whole climate landscape at once.*

**Pipeline (P6-08, Gemini):**
- **Inputs:** the CCI Biomass 10 km aggregate AGB (the same release the Act IV design uses), and WorldClim 2.1 BIO1 (annual mean temperature) and BIO12 (annual precipitation) at 10 arc-minutes.
- **Grid:** aligned on one grid, keeping only forested cells (AGB ≥ 20 t/ha, as in the Act IV design).
- **Binning:** binned by temperature (1 °C) × precipitation (100 mm), recording per bin the cell count, area, and median and quartile AGB.
- **Output:** one JSON under 300 KB, with a manifest stating the grain. Deterministic.
- **Hypothesis:** predictions go into `docs/HYPOTHESES.md` before binning.

**Plate (P6-10; design brief P6-09 by Claude):**
- **The field:** the Whittaker-style field shaded by median AGB on the biomass ramp, with labelled contours at round t/ha values.
- **Labels:** biome regions in italic serif (tropical rainforest, boreal, temperate broadleaf…), and callouts at real places (Wytham, Manaus, Borneo, Yakutsk, the Congo basin).
- **The reader's place:** a marker for a place the reader picks from a short list.
- **The finding:** stated in words and interpolated from the data.

## 5. Share cards and poster export (P6-11, P6-12)

- **P6-11:** Open Graph and Twitter card images, one per plate, rendered from the built page by script, plus `<meta>` tags. Each image must be under 300 KB.
- **P6-12:** "Download this plate" saves the plate's SVG with fonts embedded as a print-ready poster, styled as a printed fold-out. It is lower priority, and the brief must check the file opens correctly in a browser and in Inkscape.

## Ideas parked (not scheduled)

- **Wytham through time:** the TLS dataset is a single scan, so there is no time series.
- **Sound:** out of keeping with the printed-atlas idea.
- **A live loss clock** ("pitches lost since you opened this page"): it is an average rate dressed up as a live measurement, and that misleads.
