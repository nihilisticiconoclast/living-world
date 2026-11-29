---
name: archival-cartography
description: Editorial cartography craft for the living-world atlas. Use before designing, building or reviewing any visible part of the site (an Act component, map style, SVG plate, scale comparison, legend or step text), alongside DESIGN.md.
---

# Archival cartography

`DESIGN.md` sets the **rules**: tokens, type, banned list. This skill is about **craft**: how to make a plate that explains something the way a good printed fold-out does. If the two ever disagree, DESIGN.md wins. Don't copy tokens from here. There are none here on purpose, so they can't drift out of sync.

Read DESIGN.md first. Then use the sections below for the part you're working on.

---

## 1. Start from the sentence, not the component

Before drawing anything, write the one sentence the plate must make obvious, for example: *"Old formulas missed almost half the wood in Wytham Woods."* Then ask:

- What **physical thing** makes that sentence visible? (Buses, a tower, a county outline.)
- What does the reader **compare**? Every plate puts at least two things side by side on one scale.
- What is the **one moment** of change? (Ghost outlines become solid; a beam passes through.)

If you can't name the comparison, you're about to build a chart with a nice background. Stop and rethink.

---

## 2. Scale metaphors

A good comparator is **familiar, physical, roughly the same size as the quantity, and countable**.

| Quantity | Use | Avoid |
|---|---|---|
| Height (10–120 m) | Elizabeth Tower, St Paul's, a double-decker bus stood on end, a person | Skyscrapers abroad, "football fields tall" |
| Mass per hectare | Buses parked on a 100 m × 100 m square drawn in plan view | Elephants, blue whales: cliché, and not countable |
| Area (1–100 ha) | Football pitches, the Wytham plot itself | Abstract squares |
| Area (1,000–50,000 km²) | Greater London, the Cotswolds National Landscape, Gloucestershire, Wales | "X times the size of Belgium" for a UK reader |
| Rate | Pitches per minute, only if the source supports it | Invented per-second rates |

Rules:
- Every multiple (e.g. 32.4 buses) is **computed in code** from values in `sources.json`. Never type a computed multiple by hand.
- Show fractional units honestly: draw 0.4 of a bus as a cropped outline. Don't round to make the picture tidier.
- Use **one comparator per plate**. A second comparator dilutes the first.
- Draw comparators in `--ink-walnut` outline or as faint silhouettes. The subject (the forest, the loss) carries the colour.

---

## 3. Pacing the Martini Glass

- **Acts I–III:** one idea per step. The visual changes on *every* step. If a step only changes text, merge it with the step before.
- The order inside each Act is **familiar → strange → why it matters**: show the tree next to the tower, then the radar seeing through it, then the carbon underground.
- Each Act ends on a held "finished plate" that would work as a printed page by itself. That is also its reduced-motion version.
- Act IV is offered, not imposed: one sentence of invitation, one obvious first action (click a forest), and nothing else on screen until the reader acts.

### Writing step text

- At most about 60 words. Plain English. Present tense.
- Open with the concrete thing ("These are the trees the old formulas were built on."), not the method.
- Put any number inside the sentence with its unit and a footnote-style source marker. Never put a number in a heading.
- No rhetorical questions as headings. No "Let's dive in". No exclamation marks.
- Name the source in the caption, not the body: "Calders et al., 2022."

---

## 4. Drawing plates (SVG)

- **Engraved, not illustrated.** Use thin strokes (0.5–1.5 px at 1× scale), flat fills from tokens, and hatching or stippling for shade. No gradients and no soft shadows.
- **Group for animation.** Each element that moves gets its own `<g id="…">`. Scroll animations act on groups with `transform` and `opacity` only.
- **Real proportions.** Heights and widths come from data or cited dimensions, using one `scale` function shared across the plate. State the scale on the plate (a scale bar, or "1 mm : 1 m" style).
- **Labels belong to the drawing.** Use leader lines (0.5 px `--ink-walnut`) to small labels, the way an engraving does, not a separate legend box, where possible.
- **Cross-sections** follow Humboldt's convention: ground line as a firm rule, everything above it on one vertical scale, soil below with its own clearly labelled depth scale. Never mix the two vertical scales without a visible break.
- Trees are drawn as recognisable silhouettes of their type: tall emergent with an umbrella crown (tropical), broad rounded crown (oak), narrow conical crown (boreal spruce). Use simple paths, not clip-art.

---

## 5. Map composition

- **Projection by purpose:** use Equal Earth when area matters, Winkel Tripel for general world views, and the globe for Act IV. Use Mercator only in Act III, and only to show its distortion.
- **Figure-ground:** land `--map-land-warm` over sea `--map-sea-buff`, separated by a 0.5 px `--ink-walnut` coastline and hillshade. Never separate them with colour saturation.
- **Every map has:** a neatline, a scale bar (or a distortion note where scale varies), a north indicator only when the map is rotated, a title cartouche, and a source line in the bottom margin.
- **Label hierarchy:** follow DESIGN.md §3.3. Label sparingly. A map with every city labelled is a road atlas, not an argument.
- **Graticule:** a 30° grid in `--rule-engraved`, under the data, over the land fill.
- **Data over basemap:** the data layer is the only saturated thing on the map. Muted basemap; ramp from DESIGN.md §2.2.
- **Hillshade:** lit from the north-west, subtle (opacity 0.15–0.3), never dark enough to compete with the data ramp.

---

## 6. Ramps in practice

- Use the sequential ramp for amounts (biomass density). Use the diverging ramp only for change around zero.
- Bin edges should make sense to a reader ("150–225 t/ha"), not be computed quantiles with ugly decimals.
- The legend is a strip of swatches with bin labels in Plex Mono, placed in the map margin inside the neatline. Loss and gain ends also carry words ("Loss", "Gain").
- For a ramp over hillshade, apply the hillshade *under* the data at low opacity, so ramp colours stay true.

---

## 7. Self-check before opening a PR

1. Can someone say the plate's one sentence back after five seconds of looking at it?
2. Is there a familiar comparator, drawn to the same scale?
3. Would it survive being printed in black and white? (Check with a greyscale screenshot.)
4. Does every number trace to `sources.json`?
5. Run the DESIGN.md §11 checklist and attach 375 px and 1440 px screenshots.

If any answer is no, fix it before asking for review.
