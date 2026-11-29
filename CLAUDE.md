# CLAUDE.md: agent rules for living-world

These rules apply to **every agent working in this repo** (Claude, Gemini, Mistral). `GEMINI.md` and `AGENTS.md` point here.

## What this is

*Weighing the Living World*: a static, scroll-driven forest-biomass atlas on GitHub Pages, styled as an old National Geographic map. See `README.md` for the concept and `ROADMAP.md` for the plan and who owns each task.

## Read before you start

1. `ROADMAP.md`: find your task ID and check that its dependencies are done.
2. `tasks/<ID>.md`: your brief. **Do only what the brief says.** If it is unclear or wrong, stop and say so in a PR comment. Don't guess.
3. `DESIGN.md`: required for any task that touches anything visible. It overrides your instincts and your defaults.

## Roles

- **Claude**: plans, writes briefs, owns `DESIGN.md`, `CLAUDE.md`, `ROADMAP.md` and `.claude/skills/`, reviews every PR, and signs off facts.
- **Gemini**: large implementation tasks: pipelines, components, illustration, bulk research.
- **Mistral**: small single-file tasks with a mechanical check.

Only Claude edits `DESIGN.md`, `CLAUDE.md`, `ROADMAP.md` and `tasks/`. Other agents propose changes in their PR description.

## Workflow

- Branch: `<ID>-short-name` (e.g. `P0-06-sveltekit-scaffold`). One task per branch.
- PR title: `<ID>: <what it does>`. The PR body links the brief and states how the "done when" check was met, with evidence: command output, test results, file sizes, and screenshots at 375 px and 1440 px for visual work.
- Never push to `main` directly. James merges after Claude approves.
- Keep commits small and messages descriptive.

## Hard rules

1. **No unverified numbers.** Every statistic shown on the page comes from a verified row in `data/claims.csv` via `src/lib/data/sources.json`. Never type a statistic into a component. Never "fill in" a figure from memory: if it isn't in the sources data, leave a visible `TODO(source)` and flag it.
2. **No blue.** See `DESIGN.md` §2.3. This includes library defaults and focus rings.
3. **Tokens only.** Use colours from `tokens.css` custom properties, never raw hex in components.
4. **File sizes.** Every file in `static/` is under 25 MB (hard ceiling 50 MiB). Raw downloads go in `pipeline/raw/`, which is git-ignored and never committed.
5. **Static only.** No server code, no API keys, no runtime calls to third-party CDNs. Self-host fonts and wasm.
6. **Attribution.** Any new dataset gets an entry in `ATTRIBUTION.md` in the same PR.
7. **British English** in all on-page text and docs.
8. **Stay in scope.** Don't refactor, rename or "tidy" files outside your brief.

## Stack

SvelteKit (Svelte 5 runes, TypeScript) + `@sveltejs/adapter-static` · MapLibre GL JS · Protomaps basemaps · PMTiles · d3-geo · DuckDB-Wasm (Web Worker) · Scrollama · Python pipeline (rasterio, pystac-client, duckdb, pmtiles).

Use Svelte 5 runes (`$state`, `$derived`, `$effect`, `$props`), not legacy `export let` or stores, unless a library requires them.

## Commands

*To be filled in by P0-06 (scaffold) and P0-09 (deploy).*

```
npm install
npm run dev        # local dev server
npm run build      # static build to build/
npm run check      # svelte-check + types
```

## Layout

```
DESIGN.md, ROADMAP.md, tasks/   plan and rules (Claude-owned)
data/claims.csv                 every on-page claim and its verification status
pipeline/                       offline Python; raw/ is git-ignored
static/data|fonts|wasm/         published assets
src/lib/styles/tokens.css       colour and type tokens (mirrors DESIGN.md)
src/lib/data/sources.json       citations used by components
src/lib/components/acts/        one component per Act
src/lib/workers/                DuckDB worker
```
