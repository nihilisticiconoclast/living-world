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
**🔵 Open** until every derived figure has been recomputed in P1-03.

### H2. At least a fifth of the 2026-dated claims will be corrected or unsupported
**Expected:** ≥ 20% of claims about events after June 2026 (dataset versions, release dates, papers, browser versions) end up `corrected`, `unsupported` or `dropped`.
**Why:** one is already doubtful. "Firefox 159 by October 2026" doesn't fit a four-week release cycle.
**Note added in P1-01 (before any sourcing):** classified strictly, only **3** page claims are dated after June 2026, plus **6** `unknown`. The Firefox claim was left out as engineering, not page content. With n = 3–9, this prediction can only be scored coarsely; most of the brief's "2026" material falls in January–June 2026.
**🔵 Open.**

### H3. Older peer-reviewed figures will mostly hold
**Expected:** claims sourced to papers published before 2025 (Calders et al. 2022 Wytham Woods, Pan et al. 2024, Segel & Heer 2010) verify at ≥ 80%, mostly as `yes` or `partial` with rounding.
**🔵 Open.**

### H4. At least one claim will use the wrong measure
**Expected:** at least one figure will turn out to describe a different measure from the one the sentence names: carbon vs biomass, total vs aboveground, tree cover loss vs primary forest loss, or a different year.
**Why:** change-ringing lesson 32. These terms get swapped casually in secondary writing.
**🔵 Open.**

### H5. "Record", "highest" and "first" claims will be weakest
**Expected:** rank-type claims ("second-highest on record", "tallest known", "first time") will have the lowest verification rate of any claim type.
**🔵 Open.**

---

## Tally

*Computed from the entries above when the first result is in.*
