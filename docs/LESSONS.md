# Lessons

## Inherited from change-ringing

[change-ringing](https://github.com/nihilisticiconoclast/change-ringing) was built by the same three agents (Claude, Gemini, Mistral) on a shared repository. Its [`docs/LESSONS.md`](https://github.com/nihilisticiconoclast/change-ringing/blob/main/docs/LESSONS.md) records 32 lessons, each paid for with a real failure. The ones below carry over to this project. Each row says where the lesson is applied here, so it is enforced rather than just remembered.

Lessons that were specific to SQL, libSQL or Turso (CR 9's driver mismatch, 10's row-read billing, 28's SQL splitter) are left out, except where the general form applies.

### Briefs and handover

| CR # | Lesson | Applied here |
|---|---|---|
| 3 | **Give an agent an oracle, not a warning.** A brief that names a hazard without giving the measurement that detects it is close to useless. Mistral's backfill captured 16% of the corpus and reported success. | Template: every hazard has a measurement (`tasks/_TEMPLATE.md` → *Hazards*) |
| 5 | **State the boundaries.** Two agents' work in one branch defeats the split. | Template: exact file list, file count, "do not take on other tasks" |
| 6 | **Give each agent a queue, not a single task.** Specify the next task fully and sketch the later ones thinly; three tasks there were rewritten once earlier work changed the picture. | `ROADMAP.md` is the queue; briefs are written one phase ahead |
| 18 | **Don't put a measurement and an artefact in the same brief.** The attractive artefact arrives and the measurement is quietly dropped. It took a day to notice. | Template rule; Claude's review compares the diff with the brief's file list |
| 30 | **Make work cheap to check.** Commit the raw evidence, break results down far enough to be recomputed, write predictions down first, lead with the worst number. | `CLAUDE.md` → *What a good submission looks like*; `docs/HYPOTHESES.md` |
| 2 | **Confirm the gap is real before filling it.** Three tasks there were planned around inference the source already provided. | `CLAUDE.md` standing rule; e.g. check whether CCI already ships change maps before computing them |

### Trusting outputs

| CR # | Lesson | Applied here |
|---|---|---|
| 7 | **An agent's data can be right while its prose is invented.** The CSV rows were correct, but the write-up cited towers that don't exist. | Every number in on-page text comes from `sources.json`; Claude checks every identifier in prose |
| 8 | **Insist on the whole confidence scale.** A run with no `low` band and two wrong `high` rows. | P1-02 must report the distribution of `match`; P1-03 oversamples `yes` |
| 32 | **The code was right; the sentence over it was wrong.** "Peal" was used where the data meant any performance, overstating the figure 3.7 times. | `docs/GLOSSARY.md`; `claims.csv` gains a `measure` column. Biomass vs carbon, AGB vs total, primary forest vs tree cover are exactly this trap |
| 14 | **A total is robust; a ranking is not.** "September is busiest" was 49% one event. | Fact-check rule: ranks and "record" claims need direct source support, or a robustness check if we compute them |
| 17 | **Publish the bound, not the estimate,** when your own pipeline could cause the result. | DESIGN §5 (quote uncertainty); Act IV twin results are reported as depending on the sample |
| 16 | **Establish what one row is before aggregating.** Counting events as methods was wrong by a factor of eight. | Pipeline standard: every output file states its grain |
| 11 | **A wrong identifier is worse than a missing one.** | Unsupported claims are dropped or marked `TODO(source)`, never approximated |

### Checks and gates

| CR # | Lesson | Applied here |
|---|---|---|
| 23 | **Check the product against its source exactly.** A range on a value that can be known exactly is a weak check disguised as a strong one. | tokens.css ⇔ DESIGN.md, sources.json ⇔ claims.csv, parquet row count ⇔ sampling plan: all equality checks |
| 25 | **A gate you haven't tried to break is decoration.** For each thing a check protects, delete it and confirm the check goes red. | Template: every check in "done when" comes with a negative demonstration |
| 31 | **A single source of truth that governs only part of the thing is a liability.** Nav markup was unified while eleven pages kept their own nav CSS. The check compared markup only. | Design lint reads **source** files (P0-13): no hex, font or radius declarations outside the token files |
| 24 | **A silent step is worse than a missing one.** A pipeline printed its errors, continued, exited 0, and announced success. | Pipeline standard: fail with a non-zero exit; echo the command actually run |
| 13 | **Third-party APIs lie in ways that look like success.** Truncated bodies came back with HTTP 200. | Pipeline standard: retries, a disk cache, and a completeness check against an independent expected count (STAC item counts, checksums, per-stratum totals) |
| 29 | **Non-deterministic builds train people to ignore the diff.** | Pipeline and build outputs are deterministic (seeded sampling, sorted output); verified by two runs with identical SHA-256 |
| 9 | **Local testing is weaker than production testing; find out how.** | Pages-specific risks (base path, HTTP 206 range requests, wasm MIME type, case-sensitive paths) are tested on the live site early (P0-12) |
| 10 | **Latency and cost are different problems.** A "fix" that was faster read exactly the same 139 million rows. | Performance checks measure **bytes transferred** (the Pages bandwidth budget), not only load time |
| — | **A gate only on pull requests has a door beside it.** A direct push to main broke the build. | CI runs on pull requests **and** on push to `main` (P0-13) |
| — | **One command for local and CI.** Two entry points for one suite drift apart. | `npm run verify` is the single entry point |

### Repository hygiene

| CR # | Lesson | Applied here |
|---|---|---|
| 19 | **Commit the recipe, not the output.** A 40 MB database committed to git stays in history forever. | Raw data never committed; processed static data is committed only in data-update PRs, with a manifest (decision D-001) |
| 20 | **Recorded queries must be the queries that run.** | Act IV's twin query lives in one `.sql` file read by both the worker and the Python reference test (P4-05) |
| 21 | **Write decisions down with the numbers in them.** | `docs/decisions/` |
| 22 | **License data and code separately.** | MIT for code (pending), dataset licences in `ATTRIBUTION.md` |
| 26 | **When the window changes, the prose does not.** | Any date range or count in prose is interpolated from data, never typed |
| 27 | **`git diff main branch` is not what a merge does.** It showed 2.2 million false "deletions". | Claude reviews with three-dot diffs (`main...branch`) and test-merges in a scratch worktree |
| 28 | **When a bug recurs, ask whether the shape of the fix can be right**, not who forgot. | Review habit |
| — | **No local filesystem paths or credentials in the repo.** 55 links to one contributor's machine reached main. | CI scan (P0-13) |

## This project

*Lessons from living-world go here as they are learned, with the numbers in them.*

### LW-1. A parser of human-edited docs breaks on the first edit, and says so only if you re-run it

29 November 2026. `pipeline/qa/ramp_cvd.py` reads the ramps from DESIGN.md §2.2. Adopting its suggested biomass ramp meant adding one explanatory sentence under the "Ten-year change" heading. The parser takes the first non-empty line after that heading as the colour line, found 0 of 5 stops, and exited 1. The committed report stayed byte-identical to the old one (SHA-256 `8a41c705…`), so it looked current while describing ramps that no longer existed.

It was caught only because the report was regenerated **and its exit code and hash checked** after the edit. Moving the sentence below the colour line fixed it (new SHA-256 `0211f400…`, zero `LOW` pairs).

Taken forward: any PR that edits a section of DESIGN.md that a script reads must re-run that script and show its exit code. The CR 23 rule (check the product against its source) applies to docs as sources too. P0-13's D2 rule parses DESIGN.md as well, and its fixtures should include a DESIGN.md with prose between a heading and its data.

### LW-2. A brief written from memory pins yesterday's defaults

29 November 2026. `tasks/P0-06.md` specified "SvelteKit 2" and a `svelte.config.js`, written from Claude's knowledge. By the time Gemini ran it, `npx sv create` defaulted to **SvelteKit 3**, which drops `svelte.config.js`. Gemini followed the brief (correctly) and flagged the divergence (also correctly). The cost: we start on a superseded major version, whose **1 high, 1 moderate and 3 low** `npm audit` advisories are fixed only in Kit ≥ 3.0–3.1. None of them can be exploited on a static Pages site, because all are in the server runtime.

Two things kept this cheap: the brief asked for exact versions in the PR, and the agent reported a divergence rather than silently picking one. Taken forward: when a brief names a tool version, Claude checks the current release before handing it over (CLAUDE.md rule 10, applied to tooling), and any brief that pins a version says why. The Kit 2 vs 3 decision was P0-15, which migrated to Kit 3 (D-002): 8 files, audit 5 advisories → 0. The migration tool missed two type errors that only appeared once config moved into a type-checked `.ts` file, so its "All tasks applied successfully!" was not the end of the check.

### LW-3. Reproducible is a property of the thing you commit, not of everything

29 November 2026. Two builds of identical source produced different `build/` trees (tree hashes `6d68f78c…` and `29314f55…`). The only cause is `_app/version.json`, which defaults to `Date.now()` and changes the hashes of the bundles that import it. Following CR 29 blindly would say "fix it". But `build/` is git-ignored and built fresh by CI, so nothing anyone reviews in a diff depends on it. Recorded and left alone. The determinism rule stays binding for anything committed: pipeline outputs, `static/data/`, generated docs and reports.

### LW-4. The type check passed and the build failed; only one of them was being trusted

29 November 2026. Mistral's P0-07 branch was cut from `f3e8590`, one commit before the SvelteKit 3 migration (#14). Its `import '$lib/styles/tokens.css'` passed `npm run check` (0 errors) and built on its own base. Merged onto `main`, `npm run build` failed with `module_removed_lib`. Had it merged unreviewed, the next push would have failed the deploy job. Caught by test-merging into a scratch worktree (CLAUDE.md review step 2), which is exactly what that step is for.

Two days of lessons in one: CR 27 (judge the merge, not the branch) and CR 9 (the check you run isn't the check that matters). Taken forward: P0-13's `npm run verify` runs the build, not just the type check, and CI runs it on pull requests. When work is reassigned (P0-08, Mistral → Gemini), the new branch starts from `main`, never from the previous agent's branch.

### LW-5. A size budget written before measuring was wrong by 57%

29 November 2026. P0-08 set fonts at "≤ 200 KB" without measuring. The Latin files come to 313,460 B, of which Newsreader's optical-size axis is about 156 KB, and subsetting to the characters we use saves only ~8 KB. Gemini stopped and reported it, as the brief said. The budget is now 320 KB, set from the measured files. Taken forward: a numeric limit in a brief comes from a measurement or is labelled as a guess, matching the CR 23 rule for checks.

### LW-6. A negative check written from belief, not trial, would have passed on broken output

29 November 2026. The first revision of the P0-08 brief said "rename a font file and show `npm run build` failing". Tried before handing it over, the build **exits 0** in both URL styles:
- With `url('../fonts/x.woff2')` (module-relative), Vite warns `didn't resolve at build time` and leaves a broken relative URL.
- With `url('/fonts/x.woff2')` into `static/` (the style P0-08 merged in #17), Vite emits the URL **without the base path** (`/fonts/…` in a `/living-world` build), which 404s on Pages.

Either way the site looks built and the fonts are gone. What goes red (exit 1) is a check on the emitted CSS: exactly 5 font URLs, each under the base path and present in `build/`. That is now rule R7 in P0-13. This is CR 25 applied to my own briefs: a negative check goes into a brief only after it has been seen failing.

**Again, 25 December 2026, the other way round (P5-11, #55).** I specified a check that could never *pass*: it filtered a lock-file diff by package name, but the lines it looked at don't contain the name. Mistral stopped and reported it instead of guessing. The same day P5-10 (#56) followed my brief to the letter and printed "26 January 2026 date", because I had never looked at what the `unit` column holds. **So: run every check in a brief, and every formatting rule on every row, before handing it over.**

### LW-7. Two green deploys racing for one site

29 November 2026. After #17 merged, the live site served a Jekyll rendering of the repository (`/living-world/assets/css/style.css?v=62e7f38…`) instead of the SvelteKit build, and `/living-world/_app/version.json` returned 404. Nothing was wrong with #17. Since P0-09, **every push to `main` had triggered two deployments**: our `Deploy to GitHub Pages` workflow, and GitHub's built-in `pages build and deployment` (Jekyll, from the branch). Both concluded `success` on all four pushes (`e59efdc`, `0bc8979`, `e8f7150`, `62e7f38`). The site showed whichever finished last: ours on the first three, Jekyll on the fourth.

The P0-09 done-when ("the placeholder loads") passed honestly three times while the setup was broken, because a race looks fine until it doesn't. The cause was a setting, not code: Pages **Source** was still "Deploy from a branch" rather than "GitHub Actions". Taken forward: P0-12 (hosting smoke test) asserts that `/living-world/_app/version.json` is served on the live site after each run, and P0-11's Phase 0 gate requires that exactly **one** deployment ran for the gating commit (`gh api repos/{owner}/{repo}/actions/runs?head_sha=<sha>` lists no `pages-build-deployment`).

### LW-8. The picture disproved the sentence

29 November 2026. Act III's design (written by Claude) said a year of tropical forest loss laid over Britain "would cover Britain from coast to coast". It contained no number, so hard rule 12 (prose follows data) didn't catch it. The numbers were all right (43,000 km², 27.4× Greater London). But a 43,000 km² disc is about 234 km across, and Gemini's step-2 screenshot showed it sitting over the middle of England. Gemini implemented the sentence faithfully; the reviewer caught it by **looking at the plate and reading the words next to it**. CR 32's lesson again, in a form with no number at all: a qualitative claim (*coast to coast*, *most of*, *dwarfs*) is a quantitative claim in disguise. Taken forward: the visual review (DESIGN.md §11) now includes "does every sentence describe what the plate shows?", and design sentences prefer a verified comparator ("many times the area of Greater London") to a vivid phrase.

### LW-9. A browser can't run a no-compression test

29 November 2026. Re-running the P0-12 hosting checks from a browser (the workspace can't reach `github.io`), the HEAD-length check "failed": 589 B instead of 1,572 B. Browsers always send `Accept-Encoding` and scripts can't remove it, so Pages compressed the response. It wasn't a hosting fault; the test harness had changed. The useful result hiding inside it: the range requests in the same run, sent with `Accept-Encoding`, came back as raw bytes. Taken forward: record *which client* ran a check, alongside its result.


### LW-10. A PR stacked on a merged branch merges into nowhere

29 November 2026. PR #32 (the opening plate) was opened against the P1-03 batch branch so it could use that batch's figures. #30 had already been merged from that branch 26 minutes earlier, so when James merged #32 it landed on a branch that goes nowhere, and the live site didn't change. Nobody saw an error: GitHub reported "merged". Re-landed as #33. Taken forward: before opening a stacked PR, check the base branch's PR is still open (`gh api …/pulls?head=…&state=all`); if it's merged, rebase onto `main` instead.

### LW-11. A squashed prediction can't prove it came first

29 November 2026. P2-02's PR said hypothesis H8 was committed before the download, in `b39e55e`. That commit isn't in the branch: both remaining commits are timestamped 17:30, 21 seconds apart, so the before/after order of the prediction can't be shown. The prediction happened to be right, which is exactly when it's tempting to believe it. Taken forward: the prediction lands in its own commit and stays there; never squash it into the result.

### LW-12. A house style's accents aren't data colours

29 November 2026. Mapping DESIGN.md's accent tokens onto cuddly-lamp's (moss → teal, sienna → red, radar → amber) made every component "on brand" in one file, and broke contrast in three places: on the house paper #EDE7D3, teal text measured 3.80:1, red 4.16:1, amber marks 2.04:1 (Gemini's audit on #37, recomputed). It also turned Act II's buses and trees steel-blue under a painted green forest. The house layer now carries paper, ink, type, hard edges, the mark and the one red action; data and text keep DESIGN.md's accents (7.42, 6.27, 4.07:1). Taken forward: map identity, not semantics, and run the contrast numbers before adopting another palette's accents.

### LW-13. A reactive proxy over a map is a slow map

12 December 2026 (P2-16). Act III kept its parsed world map in Svelte 5 `$state`, which wraps objects in a deep proxy. `geoPath` reads every coordinate, so every read went through a proxy trap. At 4× CPU throttle, scrolling to the rope plate cost a **2,297 ms** long task, and each projection swap cost 600–1,100 ms.

Changing that one declaration to `$state.raw` cut the worst rope-phase task to **732 ms** on its own. Adding the planned fixes (clip to the view, `digits(1)`, a 1:110m world tier) brought it to **338 ms**, and every Act III swap is now under 410 ms.

Nobody had suspected the proxy. It only showed up because the long-task script timed each phase separately, and the 50m import itself took 76 ms while the swap that used it took 1.8 s.

**Rule:** large immutable data (geometry, tables, tree lists) goes in `$state.raw`, or in a plain `let` if it never changes. Reactivity belongs on the reference, not on the coordinates.

**Second lesson from the same PR:** clipping a projection (`clipExtent`) also clips the probe that `localAreaScale` measures, so an off-screen probe has zero area and the component throws. Keep measurement projections unclipped and clip only the one you draw with. No unit test caught this; the perf script did, because Act III disappeared halfway through its run.

### LW-14. The licence belongs to the column, not the file

25 December 2026 (P2-19). The Tallo tree database is CC BY 4.0, so the plate looked clear to publish. But the plate is *ordered* by a column that isn't in that release. The aridity index sits in the authors' GitHub repository (GPL-3.0), extracted from a dataset "provided for non-commercial use". It only came to light when writing `ATTRIBUTION.md` field by field, before anything was committed.

The site now ships each tree's place in the order and a colour step, never an index value. "Of the tropics" is decided from latitude, not from the GPL table's biome column.

**Rule:** before committing derived data, trace **every column** to where it came from and that source's terms. One file can carry three licences.

### LW-15. Taking the neighbour away let the next one in

25 December 2026 (P2-19). Scrolling to the new plate on a desktop screen gave a worst task of **461 ms**. A profile by function name showed most of it was `buildRope`: the next plate down was already within its loading distance. So the script removed the rope and measured again: **349–378 ms**. That was `buildPledge`: with the rope gone, the Europe plate had slid up into range. With 5,000 px of blank space under the plate instead, its own worst task was **118–155 ms**.

**Rule:** isolate by adding space, not by removing things. Before believing a phase's name, look at which functions ran in it.

### LW-16. An effect that reads a width runs on every pixel

25 December 2026 (P2-19). The effect that fetched the drawing for "this screen's layout" also read the exact width, only to check it wasn't zero. Every pixel of a window drag therefore fetched the sheet, rebuilt 4,136 leaves and repainted: **130–190 ms per step**. Every test passed, and nothing looked wrong until a script dragged the window.

Deriving the *layout name* and reading only that, and repainting once a resize settles, brought it to **no long tasks at all**.

**Rule:** make an effect depend on the thing it needs (which layout?), not on the number behind it (how many pixels?). A `$derived` value stops the ripple when its answer hasn't changed.

### LW-17. Break the story before drawing it

25 December 2026 (planning Phase 7). Six ideas for new plates looked good on the first query. Three didn't survive a second one, and a fourth was wrong by definition:

- **"One big tree carries a tennis court of leaves"** (274 m²). The figure mixed conifers with broadleaves, whose leaf area is measured differently. Broadleaves alone gave anything from 150 to 255 m², depending on which trees counted as big.
- **"The tallest trees stand on the equator."** The gaps in the picture were places nobody had measured, and two of the tallest trees known in Asia weren't in the data.
- **"Several hundred trees for every person alive."** One estimate, ten years old.
- **"Only six kinds of wood sink."** True of the published numbers in that table, which are dry weight over *wet* volume. A real plank has shrunk and still holds water: by that measure it is nearer 500.

Each check took minutes. Drawing any of them first would have cost a day, and the picture would have made the wrong sentence look convincing.

**Rule:** before sketching, ask three things of the headline number. Does it hold without the biggest source? Does it hold in each group separately? Is it measured the way the sentence sounds? Write down what weakened it next to the idea, so the plate can say so.

### LW-18. Switch things off before fixing anything

25 December 2026 (P8-01). Act III froze for **700 ms** on a phone as the map began its dive. The likely cause was the painted map being drawn for the first time, so I had it drawn early, out of sight. The freeze stayed at 700 ms.

Then a script hid one part at a time and timed each: no map paint, 683 ms; no lettering, 683; no hole, 700; **no coastline, 17**. Each inked coast was a single SVG path of up to 16,700 points. A browser paints a tile at a time, and reads the whole of every path that touches the tile. Cut into pieces no more than 150 px across, the same coast costs **100 ms**.

**Rule:** when something is slow and the profile only says "painting", hide the parts one by one and time each. It took two minutes, and the wrong guess had taken fifteen. In SVG, many short paths are far cheaper than one long one.

### LW-19. To uncover a picture, move the paper

25 December 2026 (P8-01). The rope grew out of the wood behind an animated `mask`. A mask makes the browser paint the picture again for every frame: at 1920 × 1080 the 90th-percentile frame was 33–50 ms. A sheet of paper-coloured `div`, sliding off the same picture, looks identical and took it to **17 ms**, because the browser only moves two finished layers.

In the same hour the opening was slow partly because labels and marks at `opacity: 0` were still being painted. `visibility: hidden` costs nothing.

**Rule:** move, scale or fade finished pictures. Hide with `visibility`, not only `opacity`.

### LW-20. Nobody had measured it, so nobody knew

25 December 2026 (P8-01). Two faults had been live since November, through an audit, an accessibility review and a Lighthouse run. The page jumped as it loaded (layout shift **0.94**, where 0.1 is the limit for "good"), because the logo arrived late and the pinned section got its height from a script. And on a phone the opening painting was **197 px tall**: the desktop picture, shrunk.

Every check we had was green, because no check asked. The first now has a number in `prelaunch_audit.mjs`. The second needed somebody to look at the phone as its own page.

**Rule:** a set of green checks says what was asked, not that the page is good. For each screen size, look at the page as if it were the only one.

### LW-21. A second job in the background is in your measurement

25 December 2026 (P8-01). The first run of the new frame check failed four plates at 1920 × 1080. An earlier timing run had been moved to the background and hadn't finished. With nothing else running, the same build failed one.

Three hours later the machine itself had slowed. A change that drew *less* seemed to make Act III slower, five runs out of five. The build from before the change was just as slow when timed at that moment.

**Rule:** before timing anything, check that nothing else is running, and run it twice. To compare two builds, alternate them: old, new, old, new. If two runs disagree by more than the limit's margin, the result is "don't know".

### LW-22. Look for the pull request before editing the brief

26 December 2026 (P8-01). P8-01 replaced most of the files that P7-01's brief named, so I rewrote the brief: new counts, a new hazard, and a rehearsal of the whole task. Mistral had opened its pull request for the original brief more than three hours earlier. The rewrite was thrown away.

Its branch and mine had changed the same lines. Merging Mistral's branch *into* mine settled that once: the two can now go into `main` in either order, and Mistral's commit keeps its name.

**Rule:** before changing a brief, or a file that a queued brief names, list the open pull requests. If two branches must touch the same lines, merge the finished one into the other rather than leaving the clash for whoever merges.

### LW-23. Test the window people have, and count what the test covered

26 December 2026 (P8-01). Every moment passed at six screen sizes, the shortest 720 px tall. The first look in the window James would use for a preview, 1185 × 609, showed the opening's painting 525 px wide in a 745 px column. A fixed 344 px had been set aside for the words, and the labels kept their size while the painting shrank, so a marker stood on "Elizabeth Tower". A Windows laptop at 150% has a window about that tall.

The test I then wrote for words lying over words passed the old build too. At 1280 × 585 the opening wasn't pinned, and the test skipped it without saying so. It now also fails when one size has fewer pinned plates than another.

It found a second fault by itself. With Google's fonts blocked, the map measured its town names in one font and drew them in another, and names ran into each other at seven of the nine sizes.

**Rule:** include a short laptop window in every check. Set no height aside by guess: let the picture take what the words leave, and scale its labels with it. Measure text in the page's own list of fonts. And make a check report what it covered, not only what passed.

### LW-24. The answer sheet can be the one that's wrong

26 December 2026 (P7-02 review). Claude kept a finished copy of *Weighed to the last root* to compare with Mistral's. They differed in 77 heights out of 8,641. All 77 were Claude's mistakes: heights that end in exactly half a unit, rounded the wrong way because the computer holds 0.145 as slightly less than 0.145. Had the review been a comparison of fingerprints, correct work would have been sent back.

**Rule:** when a result differs from the reference, find the first row that differs and work it out by hand from the source. Only then say who is wrong. Put the raw values in a brief as well as the fingerprint.

### LW-25. The date was right, the quotation was right, and the sentence between them wasn't

26 December 2026 (P7-06 review). All twelve tree-ring dates were correct, and every quotation was in its source. All twelve rows were still reworded, because the plain-English sentence said more than the source did. One storm was "the strongest known", where the paper only says it was the stronger of the two it studied. The Oseberg row buried "two women", and the page it cited doesn't say who was in the grave.

This is change-ringing's lesson about identifiers in prose, one step further on. The figures came from the source and the words round them came from memory.

**Rule:** a source is checked against the *sentence* the reader will see, not only the number in it. Watch for superlatives, for people, and for reasons.

### LW-26. A check for one page isn't a check for another

26 December 2026 (P7-07 brief). Three briefs told agents to run the browser checks on the sketchbook, `/lab/`. Nobody had tried it. Two of the scripts would have crashed there, because they look for the front page's own plates by name. A third would have passed while looking at only the first sketch or two, since each sketch is fetched when the reader comes near.

Tried on a stand-in page with a slow sketch planted in it, the first repair still blamed the wrong one: a sketch loads while the reader is looking at its neighbour, so the delay was charged to the neighbour. Each sketch is now timed with the others taken off the page.

The same trial showed that the check for words over words ignored one paper tag lying on another. The tree-ring plate has twelve.

**Rule:** LW-6 again, and one step further. Try each check on the page it will be used on. If that page doesn't exist yet, build a stand-in, plant the fault in it, and throw it away.
