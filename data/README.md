# data/

## claims.csv

Every figure, date, rank or factual statement the atlas plans to show, and its verification status. Nothing reaches the page unless its row ends `verified` or `corrected` (CLAUDE.md hard rule 1). Components never read this file directly; they read `src/lib/data/sources.json`, which P1-05 generates from it.

One row is **one checkable claim**. Where the brief bundles several facts into one sentence, they are split so each can pass or fail on its own.

### Columns

**Claude (P1-01).** Others must not edit these.

| Column | Values | Meaning |
|---|---|---|
| `claim_id` | kebab-case, unique | Stable identifier. Never renamed once used in code |
| `act` | `global` · `I` · `II` · `III` · `IV` | Where it appears |
| `claim_type` | `value` · `count` · `date` · `spec` · `rank` · `text` · `derived` | `rank` = "highest", "record", "tallest known"; `derived` = computed from other rows, never sourced directly |
| `headline` | `y` · `n` | A figure the story turns on. P1-03 checks every headline row |
| `after_cutoff` | `y` · `n` · `unknown` | The event, publication or version is dated after 30 June 2026 (used to score H2 in `docs/HYPOTHESES.md`) |
| `claim_text` | text | The claim as planned for the page |
| `value` | text | The number, date or text being claimed |
| `unit` | text | Unit of `value` |
| `measure` | text | Term from `docs/GLOSSARY.md`, or for `derived` rows, the formula over other `claim_id`s |
| `cited_source` | text | What the original brief said the source was (often vague, sometimes absent) |

**Gemini (P1-02):** `source_url`, `source_title`, `source_type`, `locator`, `quote`, `value_found`, `source_measure`, `match`, `confidence`, `notes`. See `tasks/P1-02.md`. `derived` rows are left blank; their inputs are what get sourced.

**Claude (P1-03).** `derived` rows never carry a `status`: they're checked by recomputation, and a status would leak them into `sources.json` without a source (`check_claims.py` enforces this). Rows Claude adds during P1-03 (e.g. `bus-length`) have their source columns filled by Claude.

Columns:

| Column | Values |
|---|---|
| `status` | `verified` · `corrected` · `unsupported` · `dropped` |
| `corrected_value` | Corrected value, for `corrected` rows only |
| `review_notes` | What Claude checked, and why the status was given |

### Checks

`python3 -I pipeline/qa/check_claims.py` validates the columns, allowed values, unique ids and required fields, and recomputes every `derived` row from its inputs. It exits non-zero on any failure.

### Left out of claims.csv

These figures appear in the original brief but are **not planned for the page**, so they aren't verified here. If a later design adds any of them (e.g. a colophon), add a row first.

| Brief claim | Why it's out |
|---|---|
| Browser support for CSS scroll-driven animations (incl. "Firefox 159+, ~89.1%") | Engineering assumption, not page content. Tested in P3-03 by trying it |
| Svelte runtime savings ("~45 KB") and framework comparisons | Engineering, not content |
| GitHub Pages and Git limits, Cloudflare R2 costs | Engineering; checked against GitHub docs when relevant (P0-12, D-001) |
| DuckDB-Wasm, PMTiles and MapLibre capabilities | Measured in P0-12, not asserted |
| Segel & Heer's 58 stories; Humboldt's *Tableau Physique* (1807); Bumstead (1933) and Riddiford typography history | Design provenance for README and DESIGN.md, not page content. Add rows if a colophon is planned |
| Crameri Scientific Colour Maps "v9.0, November 2026" | Design reference; our ramps were measured directly (P1-04) |
| Manhattan (59.1 km²) as an Act III comparator | Dropped: the cartography skill uses UK comparators for a UK reader |
| AlphaEarth "15-task evaluation" performance summary | Not planned for the page; Act IV makes no accuracy claim |
| GEDI "mission resumed into 2026" | Not planned for the page |
| "Distributional convergence" and other claims about how LLMs design | About the build process, not the atlas |
