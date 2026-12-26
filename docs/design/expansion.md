# Expansion: new plates and features (Phases 6 and 7)

Claude, 20 December 2026; Phase 7 added 25 December. This is the design intent for the roadmap's Phases 6 and 7 (Phase 7 is section 7). Each item gets a full brief before it starts; this file says what each one is for and what it needs.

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

## 7. Phase 7: four plates in the spirit of *The same hug*

Claude, 25 December 2026. James asked for more ideas like *The same hug*, to get Gemini and Mistral building.

What made that plate work was not the tree. It was **one plain sentence, every record on show, and a shape you already know how to read**. Each idea below was put through the same three steps before it got a place here: find a real dataset, try to break the story, then draw it once. The pictures are sketches from the real numbers. **They show the idea, not the layout to copy.**

New plates are tried in the sketchbook at `/lab/` first (P7-03), and move to the front page when James says so.

### 7.1 Seen from above (P7-04, P7-05, Mistral)

![Two square plots of woodland seen from directly above, nearly identical](sketches/seen-from-above.webp)

**The sentence:** *From above you can't tell them apart. From the side, one wood stands more than twice as tall.*

- **What the reader sees.** Two plots of real trees from the *same hug* records, all with trunks about 40 cm across: one from dry places, one from everywhere else. From above they are the same soft green carpet. Then the view tilts to the side, the colours of dry and wet bloom, and one wood towers over the other.
- **Why it belongs.** It is the reason for the whole satellite. A photograph from space sees the carpet.
- **Tested.** Typical crowns are 7.0 m wide in dry places and 7.4 m elsewhere; typical heights are 9.5 m and 23.2 m. Take one tree from each group: the one from the wetter place has the wider crown 53% of the time, close to a coin toss, but is the taller 88% of the time.
- **What weakens it.** Spain's holm oaks do some of the work: they are three in ten of the dry trees, typically 7 m tall and 8 m across. Without Spain it is 65% and 83%, so the crowns are no longer a coin toss. The plate has to say so.
- **Honesty.** The trees are real; the plots are planted by us. Crown depth is a drawing convention.
- **Form.** One movement, driven by scroll or a single slider. No other controls. Reduced motion shows both views, one above the other.

### 7.2 Eight thousand rings (P7-06, P7-07, Gemini)

![A shallow wooden tray of forty tree-ring cores with paper tags on twelve of the rings; below it, one core close up with its rings counted from 993 to 1021](sketches/eight-thousand-rings.webp)

**The sentence:** *One pine wood in California has kept a calendar for eight thousand years, and we date our own past by calendars like it.*

- **What the reader sees.** A tray of forty cores of wood, 200 rings to a core, one ring for each year from 6001 BC to AD 1979. Each ring is as wide as that year's growth was, compared with normal. Paper tags mark things people did and storms on the sun, and **every tag's date was itself worked out by counting rings.** Then the reader counts: 28 rings from the storm of 993 to the year the Norse cut wood in Newfoundland.
- **Why it belongs.** Wood is a record as well as a weight. It also has two links to the look of this site. *National Geographic* sent the expedition that collected the first beams at Mesa Verde for dating, in 1923. In 1977 it told its readers how these pines had made ancient Europe older.
- **Why a tray.** The first idea was a page of stripes, a hundred years to a line. It looked like a barcode. Drawn as wood, a hundred to a core looked like a brick wall on a laptop, because each ring was longer than the core was thick. Two hundred looks like wood at every size.
- **Tested.** P7-06's 7,980 widths all match an independent copy of the record. Every date and quotation was read in its source, and twelve rows were reworded where the note said more than the source did. The trial picture is 275 KB for a sharp laptop screen and 85 KB for a phone.
- **What weakens it.** It is a poor story about climate: whole centuries differ by only about 10%. So it is a story about **dates**, and one ring speaks for one year. Each ring is an average of 11 to 56 samples, and the oldest years may be one out.

### 7.3 Float or sink (P7-08, P7-09)

![A tank of water with every kind of timber floating in a raft, lightest to heaviest, and the heaviest lying on the bottom](sketches/float-or-sink.webp)

**The sentence:** *Put a plank of every kind of tree in the water and nearly all of them float. About one in thirty-four goes to the bottom.*

- **What the reader sees.** A long tank. Nearly 17,000 woods float side by side, lightest to heaviest, each riding as low in the water as it really would. Balsa rides with three-quarters of itself in the air. At the far right the raft breaks off and lies on the floor.
- **Why it belongs.** Height and width still don't give you weight. This is the last thing you have to know about a tree, and it is why "a cubic metre of wood" is not an answer.
- **Measured (P7-08).** 494 of 16,905 species sink once seasoned. An independent table gives 483 of 16,882.
- **What nearly broke it.** The published numbers are *basic* density (dry weight over wet volume). By that measure only seven woods in the table are heavier than water. A real plank has shrunk and still holds some water, so the figures are converted to seasoned timber, and show how much the answer moves with the factor: 702 sink at 0.80, 207 at 0.86.
- **What the data won't allow,** for the brief:
  - *The heaviest is a palm.* It has one sample behind it, and the second table puts it far lower. Name lignum vitae, on which the two agree.
  - *Tap any wood to meet its species.* Six rows aren't species: four are a genus alone, and two are everyday names.
  - *A smooth slope.* The densities come in 94 steps, and the biggest step holds 543 species. The raft is layers, not a line.
- **A good aside.** "Hardwood" says nothing about hardness: balsa is one. Yew is a "softwood", and three times as dense.

### 7.4 Turning into wood: the contest (P7-02, P7-10, all three agents)

**The sentence:** *As plants get bigger they turn from leaf into wood.*

There is **no sketch here on purpose.** Claude, Gemini and Mistral each design a plate from the same 8,641 weighed plants, unsigned, and James picks one at `/lab/`.

- **Tested.** Typical leaf share falls from 39% under 10 g to 3% at 100 kg and over; stem rises from 27% to 80%. It holds for broadleaves and conifers separately, without the glasshouse plants (33% to 3%), and when any one study is left out.
- **What weakens it.** Trees over a tonne lean heavily on one study, so quote "100 kg and over" (16 studies), not "over a tonne".

### Where they would go

Act II, in this order: the hectare → *The same hug* → **Seen from above** → **Float or sink** → the rope → **Turning into wood** → **Eight thousand rings** → the promise and the planting. Too many for one Act, probably: when two of them are ready, Claude proposes a split.

### Tried and dropped

| Idea | What it looked like | What broke it |
|---|---|---|
| **A court of leaves** | One big tree carries a tennis court of leaves | The figure mixed conifers and broadleaves, whose leaf area is counted differently. Broadleaves alone give anything from 150 to 255 m² |
| **Pole to pole** | Half a million trees hung by latitude, tallest at the equator | The gaps are places nobody measured, and some of the tallest trees known in Asia aren't in it |
| **Your share of the trees** | Several hundred trees for every person alive | It rests on one estimate from 2015 |

## Ideas parked (not scheduled)

- **Wytham through time:** the TLS dataset is a single scan, so there is no time series.
- **Sound:** out of keeping with the printed-atlas idea.
- **A live loss clock** ("pitches lost since you opened this page"): it is an average rate dressed up as a live measurement, and that misleads.
