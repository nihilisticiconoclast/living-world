# D-002: Move from SvelteKit 2 to SvelteKit 3

| | |
|---|---|
| **Status** | Adopted |
| **Date** | 29 November 2026 |
| **Decided by** | Claude (P0-15) |

## Problem

The P0-06 brief pinned SvelteKit 2 from Claude's earlier knowledge (lesson LW-2). By the time it ran, SvelteKit 3 had been stable since **1 October 2026** (now 3.4.1, with `@sveltejs/adapter-static` 4.0.1), and `npx sv create` defaulted to it. The scaffold landed on `@sveltejs/kit` 2.70.4 with `npm audit` reporting **3 vulnerable packages carrying 5 advisories (1 high, 1 moderate, 3 low)**. The high one's affected range is `>=2.42.0 <=3.1.0`, so **the 2.x line has not received the fix**. None of the advisories can be exploited on a static Pages site (they're all in the server runtime), but staying put means growing config on a superseded major version and living with a permanently red `npm audit`.

## What was measured

The official migration (`npx sv@latest migrate sveltekit-3 --tasks all --confirm`), run on a scratch copy of `main` at `f3e8590`:

| Check | SvelteKit 2.70.4 (main) | SvelteKit 3.4.1 (migrated) |
|---|---|---|
| `npm run build` (base `/living-world`) | ✅ | ✅ assets under `/living-world/_app/` |
| `BASE_PATH='' npm run build` | ✅ | ✅ assets under `/_app/`, no `living-world` in `index.html` |
| `npm run check` | 0 errors | **2 errors** straight after the tool → 0 after the two fixes below |
| `npm run dev` | 200 | 200 |
| `npm audit` | 3 packages, 5 advisories (1 high) | **0 vulnerabilities** |
| `#lib/…` import from `+layout.svelte` | n/a | ✅ builds and type-checks (tested with a probe CSS file, then removed) |
| Negative check (type error in a page) | exit 1 | exit 1 |

**What the tool changed:** config moved from `svelte.config.js` (deleted) into the `sveltekit()` plugin call in `vite.config.ts`; `tsconfig.json` now extends `$app/tsconfig`; `package.json` gained an `imports` map (`#lib` → `src/lib`) and the new major versions. **It also rewrote `$lib` to `#lib` inside three Markdown task briefs** (P0-07, P0-08, P0-10). That's correct for us, but it shows the tool edits prose as well as code.

**What it left for a human:** one `@migration-task` comment (remove `rewriteRelativeImportExtensions` from `tsconfig.json`), plus a generated `MIGRATION_TASKS.md`, deleted once done. The other item in it (dev-server CORS for static assets) doesn't apply.

**What it didn't catch:** moving config into a `.ts` file puts it under the type checker for the first time:
1. `process` is undefined without Node types → added `@types/node@22` (matching `.nvmrc`) and `"types": ["node"]`.
2. SvelteKit 3 types `paths.base` as `'' | \`/${string}\``, which a raw environment variable doesn't satisfy. Rather than cast it away, `vite.config.ts` now **validates** `BASE_PATH` and throws on anything malformed. Verified: `living-world`, `/living-world/` and `//x` each fail the build with exit 1 and a clear message.

## Options

| Option | For | Against |
|---|---|---|
| A. Stay on SvelteKit 2 | No work now | Unpatched 2.x line; red audit; every later config change (P0-08, P0-13, Phases 2–4) lands on the old shape and has to migrate later |
| B. Migrate now | 8 files changed, measured above; nothing built on top yet; audit clean | One extra PR before P0-07 |
| C. Migrate later | Nothing now | Same work, more files to touch, and briefs written in between pin the old `$lib`/`svelte.config.js` shape |

## Decision

**B. Migrate now.** P0-15 lands the migration itself, since it has already been done and verified in measuring it. The three affected briefs (P0-07, P0-08, P0-10) are updated in the same PR, so Mistral and Gemini start from the new shape. P0-09's deploy workflow (#13) is unaffected: CI sets `BASE_PATH=/living-world`, which passes the new validation.

## Acceptance test

```
npm ci && npm run check && npm run build && BASE_PATH='' npm run build && npm audit
```
Must report 0 type errors, both builds succeed, and `found 0 vulnerabilities`. `BASE_PATH=living-world npm run build` must exit non-zero. `ls svelte.config.js` must fail.
