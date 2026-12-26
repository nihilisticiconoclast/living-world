# Hypotheses

Predictions written **before** measuring, and what the measurement then showed. change-ringing found that only 4 of 28 predictions held. The point of this file is to keep the hit rate visible, not to be right.

Rules:
- Write the entry before the work that tests it. If an entry is reconstructed afterwards, say so.
- Don't edit a prediction after the result is in. Add the observation and verdict below it.
- Count the tally from the entries; never type it by hand.

| Verdict | Meaning |
|---|---|
| ✅ Held | Survived measurement |
| ❌ Wrong | Contradicted |
| 🟡 Wrong in size | Right direction, but the magnitude would change what we do |
| 🔵 Open | Not yet measured |

---

## Phase 1: the claims in the original brief

Written 29 November 2026, before P1-01 (listing the claims) and P1-02 (finding sources).

### H1. Arithmetic in the brief is reliable
**Expected:** every derived figure (bus counts, pitch multiples, Mercator factor, contrast ratios) recomputes exactly from its stated inputs.
**Partial evidence so far:** contrast ratios (15 tokens × 3 grounds), bus counts and *k*(φ) all recomputed exactly. In P1-01, all 5 `derived` rows in `data/claims.csv` recompute from their inputs at the brief's stated precision (`pipeline/qa/check_claims.py`). The inputs themselves are not yet verified.
**Observed (P1-03, 29 November 2026):** all 5 derived rows still recompute exactly (`check_claims.py`). What failed was one *input*: the bus weight was 12.65 t in the brief and 12.0 t in TfL's spec, so the bus multiples moved from 32.4 to 34.2 even though the division was right.
**✅ Held**, with the lesson that correct arithmetic on an unverified input is still wrong on the page.

### H2. At least a fifth of the 2026-dated claims will be corrected or unsupported
**Expected:** ≥ 20% of claims about events after June 2026 (dataset versions, release dates, papers, browser versions) end up `corrected`, `unsupported` or `dropped`.
**Why:** one is already doubtful. "Firefox 159 by October 2026" doesn't fit a four-week release cycle.
**Note added in P1-01 (before any sourcing):** classified strictly, only **3** page claims are dated after June 2026, plus **6** `unknown`. The Firefox claim was left out as engineering, not page content. With n = 3–9, this prediction can only be scored coarsely; most of the brief's "2026" material falls in January–June 2026.
**Observed so far (P1-03, 29 November 2026; `python3 -I pipeline/qa/p1_03_report.py`):** strictly after-cutoff, n = 3: 2 verified, 0 failed, 1 open (`biomass-l2b-release`). Including `unknown`, n = 9: 7 verified, 0 failed, 2 open. The threshold can now be reached only if every open row fails (1/3 or 2/9).
**Scored (5 December 2026, same script):** strictly after-cutoff, n = 3: 3 verified, 0 failed (0%). Including `unknown`, n = 9: 8 verified, 0 failed, 1 open (`europe-forest-carbon`, a wrong citation, not a wrong figure); even if it failed, 1/9 = 11%.
**Final (18 December 2026, P2-14, same script):** including `unknown`, n = 9: 9 verified, 0 failed (0%). `europe-forest-carbon` was re-sourced to Besnard et al. 2026, whose abstract states it word for word.
**❌ Wrong.** The 2026 material was more reliable than the older bus specs; the errors were in old reference figures, not recent ones.

### H3. Older peer-reviewed figures will mostly hold
**Expected:** claims sourced to papers published before 2025 (Calders et al. 2022 Wytham Woods, Pan et al. 2024, Segel & Heer 2010) verify at ≥ 80%, mostly as `yes` or `partial` with rounding.
**Observed (P1-03, 29 November 2026; `python3 -I pipeline/qa/p1_03_report.py`):** 23 rows cite six pre-2025 papers. 22 verified, 0 failed, 1 open (`europe-forest-carbon`, whose figure turned out to come from a 2026 paper, not Pan et al.). Even if that row fails, the rate is 22/23 = 96%.
**Final (18 December 2026, P2-14):** that row now cites Besnard et al. 2026, so it leaves this group: 22 rows, 22 verified (100%). Its `match` changed from `partial` (against Pan et al.) to `yes` (against Besnard et al.), so the H6 cross-tab moves by one row: `partial` → verified 9, `yes` → verified 58.
**✅ Held.**

### H4. At least one claim will use the wrong measure
**Expected:** at least one figure will turn out to describe a different measure from the one the sentence names: carbon vs biomass, total vs aboveground, tree cover loss vs primary forest loss, or a different year.
**Why:** change-ringing lesson 32. These terms get swapped casually in secondary writing.
**Observed (P1-03, 29 November 2026):** three cases. `europe-harvest-share-of-losses` said "forest biomass" where the paper measures above-ground biomass (total vs aboveground). `biomass-first-scene` gave the release date as the capture date (a different event). `eu-sink-2030-target` presented the authors' own estimate as "the EU's target". All three were fixed by rewording the claim text.
**✅ Held.**

### H5. "Record", "highest" and "first" claims will be weakest
**Expected:** rank-type claims ("second-highest on record", "tallest known", "first time") will have the lowest verification rate of any claim type.
**Observed (P1-03, 29 November 2026; `python3 -I pipeline/qa/p1_03_report.py`):** verified as stated, by type: rank 2/2, text 3/3, count 1/1, value 31/33, spec 19/21, date 8/9 (5 December, after closing two rows: text 4/4, date 9/10; verdict unchanged). Rank claims tie for the highest rate. With n = 2 this says little about rank claims in general, but it does say the brief's two rank claims were made by their own sources.
**❌ Wrong.**

### H6. P1-02 match distribution across the 69 non-derived claims (Gemini)
Written 29 November 2026, before running any primary-source searches for P1-02.
**Expected:** across the 69 non-derived rows in `data/claims.csv`, roughly **55%** (`yes`, ~38 rows), **22%** (`partial`, ~15 rows — rounding, version/date drift, measure mismatch, or unstated rank), **10%** (`no`, ~7 rows), and **13%** (`not_found`, ~9 rows — mostly recent 2026 agency releases, gallery specifics, or paywalled/unverifiable 2026 European sink studies).
**Why:** pre-2025 peer-reviewed papers, physical/geographic specs, and 2025 launches (Biomass, AlphaEarth) are well-documented, whereas 2026 release dates (EUDR, CCI Biomass v7.0, Biomass L2A/L2B, anniversary gallery) and three 2026 European sink papers carry much higher risk of drift, version supersession, or missing primary verification.
**Observed (P1-02, 29 November 2026, n = 69 non-derived rows):** **78.3%** `yes` (54), **17.4%** `partial` (12), **4.3%** `no` (3), **0.0%** `not_found` (0). Every 2026 agency release and peer-reviewed paper (Ritter et al., Kowalski et al., Besnard et al., Brandt et al. CHMv2, CCI Biomass v7.0, WRI/UMD GLAD April 2026) existed and was retrieved directly; however, 6 of 8 European sink rows ended `partial` on measure/scope caveats, and the three outright `no` rows were `biomass-first-scene` (captured 22 May 2025, released 23 June 2025), `bus-kerb-weight` (12.0 t unladen in official Wrightbus/TfL specs vs 12.65 t), and `bus-height` (4.42 m vs 4.39 m).
**❌ Wrong** — `yes` was 23 percentage points higher than expected and `not_found` was 0% vs 13% predicted; the sharpest errors were in the bus specs and capture-vs-release date rather than missing 2026 papers. (Pending Claude's independent spot-check in P1-03.)
**Spot-check (P1-03, Claude, 29 November 2026; `python3 -I pipeline/qa/p1_03_report.py`):** Gemini's labels were well calibrated. `yes` → 56 verified, 1 open, 0 corrected. `partial` → 8 verified (most after narrowing the claim text), 2 corrected, 2 open. `no` → 3 corrected. The verdict on the prediction stands.

---

## Phase 0: GitHub Pages hosting assumptions

### H7. GitHub Pages range requests, MIME types, compression, and path case (P0-12, Gemini)
Written 29 November 2026, before running live range/MIME/case probes for P0-12.
**Expected on GitHub Pages (`https://nihilisticiconoclast.github.io/living-world`):**
- **Check 2 (`Range: bytes=0-126` on `.pmtiles`):** returns HTTP **206** with `Content-Range: bytes 0-126/<size>` and exactly 127 raw bytes starting with `PMTiles`.
- **Check 6 (`Content-Type` of `.wasm`):** returns **`application/wasm`**.
- **Check 7 (`Range: bytes=0-126` with `Accept-Encoding: gzip`):** returns HTTP **206** with **no `Content-Encoding`** (uncompressed 127 bytes), because `.pmtiles` is not in Fastly's auto-gzip MIME list.
- **Check 8 (`_smoke/case.txt` wrong case):** returns HTTP **404** on GitHub Pages, whereas local `npm run preview` on Windows returns HTTP **200** (case-insensitive NTFS).
**Partial observation (P0-12, 29 November 2026, pre-merge):** live probe against an existing deployed binary (`fonts/jost-latin-400-normal.woff2`) returned `206` (`bytes 0-126/9404`, `127 B`), `206` on suffix range `bytes=-16` (`16 B`), `206` with `Content-Encoding: none` under `Accept-Encoding: gzip`, and `404` on wrong case. However, local `npm run preview` on Windows returned **`404`** on Check 8 (contradicting the Windows-local part of the prediction — Vite preview's route table is case-sensitive, whereas `python -m http.server` returned `200`), and unexpectedly failed Check 3 (`bytes=-16` misparsed as `bytes=0-16`, `17 B`). Checks 2, 6, and 7 on `/_smoke/tiny.{pmtiles,parquet,wasm}` remain to be re-run live after PR merge deploys `static/_smoke/`.
**🔵 Open** (partial contradiction on local Check 8; final verdict after post-merge live `_smoke/` run).

---

## Phase 2: Act II Wytham Woods tree dataset (P2-02)

### H8. Wytham Woods live woody volume and large-tree count (P2-02, Gemini)
Written 29 November 2026, before downloading `analysis_and_figures.zip` or running any extraction on Zenodo `10.5281/zenodo.7307956`.
**Expected:**
- **Live-tree woody volume sum (n = 815 live trees):** **1,039.6 m³** (within ±1.0 m³, accounting for rounding to 3 decimals or TreeQSM run-mean precision — well within the ±1% oracle band of 1,029.2–1,050.0 m³).
- **Live trees with DBH > 53.1 cm:** **55 trees** (expected range 49–57, i.e. 6.0%–7.0% of 815, since the paper reports `< 7%` of trees rather than `< 6%`), holding roughly **46%–52%** of live woody volume (close to the ~50% AGB share, with a slight offset possible from species wood-density differences).
**Why:** Calders et al. (2022) §3.1 reports leaf-off QSM woody volume as 1,039.6 ± 5.4 m³ across all 815 live standing trees, and the Zenodo record description indicates `analysis_and_figures.zip` ships the paper's own `trees_summary.csv` (#835 trees) produced by `TLS_Inventory.ipynb`, so summing its mean volume column over the 815 live trees should match the paper's published total closely.
**Observed (P2-02, 29 November 2026, `python3 -I pipeline/wytham_trees.py`):** 835 total trees, **815 live**, 20 dead. Live woody volume summed to **1,039.574 m³** from the 3-decimal JSON values (**1,039.580 m³** unrounded), differing by **−0.0025%** (−0.026 m³) from 1,039.6 m³. Live trees with `dbh_cm > 53.1` numbered **54** (**6.63%** of 815 live stems; one tree, `tree_id = "838"`, sits at exactly 53.10 cm and is excluded by strict `>`), holding **513.571 m³** (**49.40%** of live woody volume).
**✅ Held** — live woody volume fell within 0.03 m³ of 1,039.6 m³, the large-tree count (54) fell inside the 49–57 range (one below the 55 point estimate), and the 49.40% live volume share landed inside 46%–52%.


---

## Phase 4: Act IV twins (P4-01 / P4-02)

### H9. Wytham Woods' twins (Claude, P4-01)
Written 5 December 2026, before any AlphaEarth data has been exported or seen.
**Expected:** of Wytham Woods' 25 twins, **at least 18 (72%) lie in RESOLVE's "Temperate Broadleaf & Mixed Forests" biome**, **at least 3 lie outside Europe** (most likely the eastern United States or north-east Asia), and their AGB 2024 spans **at least a factor of 2** from lightest to heaviest.
**Why:** AlphaEarth summarises a year of seasons and texture, which should track climate and canopy type more than wood mass; and Act II showed that Wytham's own biomass was badly underestimated by method, so lookalikes needn't weigh alike.
**🔵 Open** until P4-02's `twins_reference.json` exists.

---

## Phase 2: Act II coda, the rope (P2-15)

### H10. Ten giants against five hundred saplings (Claude, P2-15)
Written 12 December 2026, before computing any per-tree ranking or share from `static/data/wytham_trees.json` (H8 only checked the total and the > 53.1 cm split).
**Expected:** the **10 largest live trees by woody volume hold more wood than the 500 smallest live trees combined**. Point guesses: top 10 ≈ **15%** of live woody volume (range 11–20%), smallest 500 ≈ **12%** (range 8–16%).
**Why:** stem volume grows roughly with diameter to the power 2.5, and the plot has a long tail of thin understorey stems (hazel, sycamore and ash regrowth) under a few very large oaks and ash. If it holds, the rope plate can say so in words, with both numbers interpolated from the data.
**Observed (12 December 2026, `npx vitest run src/lib/geo/rope.test.ts`, which prints the line):** `H10 top10=21.79% bottom500=8.25%` of 1,039.6 m³ live woody volume. The 10 largest trees hold more than two and a half times the wood of the 500 smallest; it takes the smallest **641** trees to match the top 10. The largest tree alone (tree 446, 127.4 cm across) holds 65.5 m³, 6.3% of the plot.
**🟡 Wrong in size** — the claim held, and the bottom-500 share fell inside its range (8–16%, near the low end), but the top-10 share (21.8%) overshot my range of 11–20%. I underestimated how heavy the very largest oaks are: at the top end volume seems to rise faster than diameter to the power 2.5, probably because big crowns add a lot of branch wood (not tested here).

---

## Phase 2: Act III performance (P2-16)

### H11. Where the freeze goes (Claude, P2-16)
Written 12 December 2026, before changing any code or measuring in the browser. Baseline from P2-15: the longest task after scrolling to the rope was 1.9 s at 375 px and 2.3 s at 1440 px, at 4× throttle.
**Expected:**
- Clipping to the view plus `digits(1)` alone will **not** halve the post-scroll long task, because the world view (Act III's first step) is unclipped and still draws all of 1:50m.
- Adding the 1:110m world tier will cut it by **more than 70%**, to under 500 ms at both sizes.
- The later idle-time 1:50m import will itself be a long task of **300–700 ms** at 4× throttle, but it will land after the rope has finished drawing.
**Why:** Node profiling puts about two-thirds of the unthrottled cost in `geoPath` and the 917 KB path string, and the world view is what is on screen when the atlas arrives.
**Observed (12 December 2026, `node scripts/perf_longtasks.mjs`, 4× throttle):**

| Build | Worst long task, rope phase (375 / 1440 px) | Worst Act III step |
|---|---|---|
| `main` (`b2bc91e`) | 2,297 / 1,736 ms | 1,097 ms |
| `main` + `$state.raw` only | 688 / 732 ms | 646 ms |
| Branch (raw + clip + `digits(1)` + 110m world tier) | 320 / 338 ms | 408 ms |

The idle-time 1:50m import produced a 76 ms long task, landing at 7.97 s on the 1440 px run, after the rope had drawn in.

**❌ Wrong** — the end state passed (under 500 ms, an 85% cut), but my model of the cause was wrong:
- **The biggest single cause was one I hadn't listed.** The parsed map sat in a deep reactive `$state` proxy (LW-13). Fixing that alone cut the worst task by 68%, and it was what made every projection swap slow.
- **I didn't measure "clip plus `digits(1)` alone"**, so that part of the prediction is untested.
- **The 1:50m import cost 76 ms, not 300–700 ms.** The expensive part was drawing through the proxy, not loading.

---

## Phase 2: Act II, Europe (P2-17)

### H12. Where the promise lands (Claude, P2-17)
Written 19 December 2026, before placing any marks or computing any area from Natural Earth.
**Expected:** spread evenly over EU-27 land in an equal-area projection, the 3,000 marks fall:
- **France gets the most**, about **400** (range 360–440), because it is the largest EU country in Europe at about 13–14% of EU land;
- **France, Spain, Sweden, Germany and Finland together get more than half** (point guess 54%);
- **Malta gets 0 or 1 mark** and **Luxembourg 1 or 2**.

**Why:** from memory, France (metropolitan) is about 550,000 km² of the EU's roughly 4.1 million km², Spain about 500,000, Sweden 450,000, Germany 357,000 and Finland 338,000. Natural Earth 1:50m and the exact-count trimming will move each number by a few marks.
**Observed (19 December 2026, `npx vitest run src/lib/geo/pledge.test.ts --reporter verbose`, which prints the line):**
- France **399**, inside my 360–440 range.
- The top five are France, Spain (373), Sweden (316), Germany (261) and Finland (249), which together hold **1,598 of 3,000 (53.3%)**. My point guess was 54%.
- Malta **0**, Luxembourg **2**.

On an earlier, 0.3% looser grid spacing, Luxembourg got 3 and France 402. Counts for the smallest countries move by a mark or so with the grid; the per-country test bounds every country's mark share to within 1 percentage point of its area share.
**✅ Held** — all four parts, on the grid the page uses.

---

## Phase 2: Act II coda, rope draw-in performance (P2-18)

### H13. Rope draw-in frame time with an incremental DPR canvas (Gemini, P2-18)
Written 20 December 2026, before changing `Act2Rope.svelte` or `rope.ts`. Baseline measured on `main` (`node scripts/rope_frames.mjs`, headless Chrome with software raster): 1920 × 1080 median 133.3 ms / p90 280.5 ms; 1440 × 900 median 66.7 ms / p90 233.2 ms; 375 × 812 median 50.0 ms / p90 66.7 ms.
**Expected:**
- **1440 × 900:** median **16.7 ms** (range 16–18 ms), p90 **≤ 25 ms**.
- **1920 × 1080:** median **16.7 ms** (range 16–19 ms), p90 **≤ 33.4 ms** (at most an occasional 2-frame tick).
**Why:** stroking only each strand's newly revealed arc-length delta per frame onto a DPR-scaled `<canvas>` (~300–500 short segments total per frame instead of repainting 815 animated SVG `stroke-dashoffset` paths) keeps per-frame work well under one 16.7 ms vsync even under software rasterisation.
**Observed (20 December 2026, `node scripts/rope_frames.mjs`, headless Chrome with software raster):**
- First pass (unbatched incremental canvas with CSS `mix-blend-mode: multiply` active during draw-in): 1440 × 900 hit 16.7 ms / 33.2 ms, but 1920 × 1080 missed vsync at **33.3 ms median / 33.4 ms p90**. Isolation testing showed CSS `mix-blend-mode: multiply` on the mutating 1824 × 1026 canvas was the bottleneck (removing it alone dropped 1920 × 1080 from 33.3 ms to 16.7 ms).
- Final branch (strokes batched into ~25 `(class, width)` buckets per frame, canvas draws without CSS `mix-blend-mode: multiply`, then hands off to static vector SVG strands once settled at 3.5 s):
  - **1920 × 1080:** 156 frames, median **16.7 ms**, p90 **33.4 ms**, max **133.3 ms**.
  - **1440 × 900:** 194 frames, median **16.7 ms**, p90 **16.7 ms**, max **133.4 ms**.
  - **375 × 812:** 193 frames, median **16.7 ms**, p90 **16.8 ms**, max **133.4 ms**.
  - Finished pixel difference vs `main`: **0.1458%** at 1440 px, **0.0061%** at 375 px.
**✅ Held** — all four predicted bounds met on the final branch, with the important caveat that per-frame CSS `mix-blend-mode: multiply` on the mutating canvas had to be deferred to the settled SVG handoff for 1920 × 1080 to hit 16.7 ms.

---

## Phase 2: Act II, The same hug (P2-19)

### H14. What the plate costs a phone (Claude, P2-19)
Written 25 December 2026, before the plate existed in this repo. The only earlier measurement is of the stand-alone proposal page: at 4× throttle its worst long task was 741 ms, with a median frame of 16.8 ms while the tree grew.
**Expected**, for the plate built into the page:
- **Worst long task under 300 ms** at 4× throttle, at 375 and 1440 px, in the plate's own phase of `scripts/perf_longtasks.mjs`.
- **Median frame at or under 17 ms** while the tree grows, unthrottled, at both sizes.
- **90–110 KB over the network** for the plate on a phone: tree records, one sheet of branches, the italic and the code, compressed.

**Why:** the proposal did all its work in one go: parse everything, sort twice, build the labels as a string, paint. Shipping one sheet per layout instead of three, sorting packed numbers instead of comparing objects, and letting Svelte place the labels should split that single block. The painting itself was already smooth.
**Observed (25 December 2026, three runs of each script on the final build, headless Chrome without a GPU):**

| | 375 × 812 | 1440 × 900 | Expected |
|---|---|---|---|
| Worst long task at 4× throttle, the plate alone (`perf_longtasks.mjs`, "hug alone") | 93, 93, 118 ms | 118, 147, 130 ms | < 300 ms |
| Median frame while growing (`check_hug.mjs`, "frames") | 16.7 ms (p90 16.7) | 16.7 ms (p90 33.3–33.4) | ≤ 17 ms |
| Over the network (`prelaunch_audit.mjs`, whole page: 625.2 KiB here, 536.9 on `main`): 29.5 KiB at first load for code, markup and the italic, 58.9 on reaching the plate for the trees and one sheet | 88.3 KiB (90.4 KB) | 94.4 KiB | 90–110 KB on a phone |

**✅ Held**, the third part only just: 90.4 thousand bytes is the very bottom of the range.
- **Not covered by the prediction:** on a desktop screen the *rope* starts building while this tree is growing. That costs one task of 482–515 ms at 4× throttle ("hug" phase). Unthrottled, it shows as one pause of 183–217 ms, 0.1 s after the plate comes into view, when the tree is still a sprout; with the rope kept out of range the longest frame is 50–83 ms ("frames 1440 alone"). On a phone the longest is 33 ms. The growth clock carries on after a pause instead of jumping ahead.
- **This machine was slow that day.** The rope phase, unchanged by this plate, failed its own 500 ms limit on old `main` too. Five alternating runs of each build at 375 px gave medians of 511 ms (19 December's build, which measured 291–337 ms on the day), 711 ms (`main`) and 565 ms (this branch), with overlapping ranges.

---

## Phase 6: Where the loss happened (P6-02)

### H15. 2025 tropical primary forest loss concentration by country (Gemini, P6-02)
Written 25 December 2026, before issuing any query to the GFW Data API or inspecting any country breakdown for 2025. Known from verified rows in `data/claims.csv`: global humid tropical primary forest loss was 4.3 Mha in 2025, down 36% from 2024's fire-driven record high.
**Expected:**
- **Brazil's 2025 share of global loss:** **38%** (range **32%–44%**).
- **Top 3 countries in 2025:** **1. Brazil (`BRA`), 2. Democratic Republic of the Congo (`COD`), 3. Bolivia (`BOL`)**.
- **Countries needed to reach 75% of 2025 global loss:** **6 countries** (range **5–7**).
**Why:** Brazil holds roughly a third of the world's humid tropical primary forest and has topped GFW's annual primary-loss table every year since 2002; DRC has been persistently second or third (~0.5 Mha/yr from shifting agriculture); Bolivia surged to second during the 2024 fires and likely remains top three even after a 2025 drop; and the concentration of remaining primary humid tropical forest across the Amazon, Congo Basin and Maritime Southeast Asia typically pushes cumulative loss past 75% within 5–7 countries.
**Observed (25 December 2026, `python3 -I pipeline/gfw_country_loss.py` against `gadm__tcl__iso_change v20260424`):**
- Global 2025 humid tropical primary forest loss (>30% canopy density): **4,286,331.28 ha** across **89 countries** (rounds to **4.3 Mha**, down **36.32%** from **6,731,252.70 ha** in 2024).
- **Brazil's 2025 share:** **37.95%** (`1,626,784.83 ha`) — within 0.05 percentage points of the 38% point guess (range 32%–44%).
- **Top 3 countries in 2025:** **1. Brazil (`BRA`, 37.95%)**, **2. Bolivia (`BOL`, 14.51%, `622,092.62 ha`)**, **3. Democratic Republic of the Congo (`COD`, 13.05%, `559,439.24 ha`)** — the exact three countries predicted, but #2 and #3 swapped (even after falling 58% from its 2024 fire peak of `1,480,900.53 ha`, Bolivia still exceeded DRC by `62,653.38 ha`).
- **Countries needed to reach 75% of 2025 global loss:** **5 countries** (`BRA`, `BOL`, `COD`, `IDN` 6.90%, `PER` 4.06% = **76.47%**; top 4 = 72.41%) — inside the predicted 5–7 range.
(`gfw_country_loss.py` prints its summary as `H14_SUMMARY`: this entry was H14 when it was written, and became H15 because two were written on the same day.)

**✅ Held** — Brazil's share (37.95% vs 38%), the top-3 country set, and the count to 75% (5, inside 5–7) all held; only the #2/#3 ordering between Bolivia and DRC was reversed.

---

## Phase 8: every plate, one standard (P8-01)

### H16. Do the painted plates move smoothly? (Claude, P8-01)
Written 25 December 2026, after the five plates were rebuilt but before `scripts/check_frames.mjs` or the new `scripts/perf_longtasks.mjs` had been run on any of them. What I knew: dragging the hole in Act III had a median frame of 33.3 ms at 4× throttle. Nothing else had been timed.
**Expected**, in headless Chrome without a GPU:
- **At 1440 × 900 and 375 × 812, unthrottled:** every plate has a median frame of 16.7 ms and a 90th percentile at or under 34 ms, in its worst moment.
- **At 1920 × 1080:** the same, except Act III. Its dive from the world to Britain scales a painted map three screens wide, so I expect a median of 33 ms there and a longest frame over 100 ms. It will fail the 20 ms limit that the old rope was held to.
- **At 4× throttle:** the longest task is under 300 ms for every plate. The old rope took 500.
- **The opening is the one I'm least sure of.** It blends a painting onto the page while waves cross it.

**Why:** the pictures are painted beforehand, so a plate only fades, slides or masks an image. That is the compositor's work, except where a mask grows or a canvas is drawn on.
**Observed (25 December 2026, headless Chrome without a GPU).** The first runs went badly, and four things were fixed because of them. "Final" is two runs of the finished build.

| | First run | Fixed by | Final |
|---|---|---|---|
| Act III on a phone, longest frame | 700 ms | cutting each coastline into short pieces (LW-18) | 117, 133 ms |
| The rope at 1920 × 1080, median / p90 | 33 / 50 ms | sliding paper off it instead of masking it (LW-19) | 17 / 33, 17 / 33 ms |
| The rope's layout at 4× throttle, longest task | 385 ms (phone), 423 (desktop) | working it out in slices | 160, 120 ms; none on desktop |
| The opening at 1920 × 1080, median / p90 | 50 / 83 ms | painting it on the page's paper, hiding what is clear | 33 / 50, 33 / 50 ms |

Final figures for every plate, worst moment. The machine drifted by half over the evening, so these are ranges over six runs, not one good one:
- **375 × 812:** medians and p90 all 17 ms, in every run.
- **1440 × 900:** the balance and the rope 17 ms (p90 17–33); Europe 17 (33–50); the opening 17 in five runs and 33 in one; Act III 17 in two and 33 in four.
- **1920 × 1080:** the balance and the rope 17 ms (p90 33–50); Europe 17 (50–67); the opening 33 (33–67); Act III 33 in the first two runs and 50 in the rest. The opening it replaced measured 33 / 33 there.
- **4× throttle**, two runs: the longest task in any plate was 262 ms, in one run of the balance (62 in the other). Everything else was under 200. Loading the page itself takes one of 627–781 ms, against 474–732 for the old build.

`check_frames.mjs` first had limits at 20 and 34 ms, and the same build passed or failed by the hour. They now sit where a reader would notice.

**❌ Wrong**, on three counts. The opening missed at 1920 × 1080, where I had only doubted it. Act III's dive does too, more often than not, at 1440 × 900. And two tasks were over 300 ms until they were broken up. I was right that Act III would be the slowest plate, but the freeze it had was on the *phone*, which I had expected to be fine.
- **Not covered by the prediction:** the page jumped as it loaded, by 0.94 on a desktop screen, and had done since November (LW-20). It is now 0. The first load went from 1.1 MB to 764 KiB on a phone and 567 KiB on a desktop screen, after two plates were found to be loading before anyone was near them.

---

## Tally

Counted from H1–H16 above (16 entries): **8 ✅ Held · 5 ❌ Wrong · 1 🟡 Wrong in size · 2 🔵 Open**.
