# <ID>: <short title>

| | |
|---|---|
| **Owner** | Claude / Gemini / Mistral |
| **Depends on** | <task IDs, or —> |
| **Branch** | `<ID>-short-name`, from current `main` |
| **Reviewer** | Claude |
| **Kind** | Measurement **or** artefact, never both (see below) |

## Goal

One or two sentences: what exists after this task that didn't exist before, and why.

## Inputs

Files, URLs or data the owner starts from. Exact paths.

## Outputs

Exact file paths to create or change. **The PR changes exactly N files: these, and nothing else.**

| Path | New / changed | What it contains |
|---|---|---|
| `path/to/file` | new | … |

## Specification

Numbered steps or exact requirements. Be concrete enough that two different agents would produce the same result.

1. …

## Hazards and how you will detect them

Every known way this task can appear to succeed while failing, **each paired with the measurement that catches it**. A hazard without a measurement doesn't belong in a brief: find the measurement or the task isn't ready.

| Hazard | Measurement that detects it |
|---|---|
| e.g. the export truncates silently | Row count equals the sampling plan's total exactly |

## Constraints

- Follow `CLAUDE.md` (hard rules, pipeline standards). For anything visible, follow `DESIGN.md`.
- Check the source doesn't already provide what you're about to build (CLAUDE.md rule 10).
- Task-specific constraints…

## Out of scope

Things the owner must **not** do, even if they seem helpful. Always includes: **don't take on any other task in ROADMAP.md.**

## Predictions (measurement tasks only)

Before measuring, add an entry to `docs/HYPOTHESES.md` saying what you expect. Report afterwards whether it held.

## Done when

Checks that pass or fail without judgement, with the exact command where possible. Use **exact equality** wherever the true value is knowable; use ranges only for values that genuinely vary.

- [ ] …
- [ ] **Negative check:** each check above fails when given the bad input it exists to catch (say how you showed this).
- [ ] `git diff --name-status main...HEAD` lists exactly the Outputs above.

## PR evidence

The PR description must open with:

1. **Headline result** (the number or outcome this task exists to produce)
2. **Worst result**, and where the work should not be trusted
3. Command output for every "done when" check, including the negative checks
4. For visual work: screenshots at 375 px and 1440 px

---

*Brief-writing rule (for Claude): if a task needs both a measurement and an artefact (e.g. "measure X and visualise it"), make it two tasks with the measurement first. Otherwise the artefact absorbs the effort and the measurement is what gets dropped (change-ringing lesson 18).*
