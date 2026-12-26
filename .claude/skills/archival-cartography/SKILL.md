---
name: archival-cartography
description: Editorial cartography craft for the Heartwood atlas. Use before designing, building or reviewing any visible part of the site (an Act component, map style, SVG plate, scale comparison, legend or step text), alongside DESIGN.md.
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
| Mass | Buses on the other side of a balance, enough to level the beam. Weight should look heavy: put it on something that gives way | Elephants, blue whales: cliché, and not countable. Buses parked on a square: they show area, not weight |
| Area (1–100 ha) | Football pitches, the Wytham plot itself | Abstract squares |
| Area (1,000–50,000 km²) | Greater London, the Cotswolds National Landscape, Gloucestershire, Wales | "X times the size of Belgium" for a UK reader |
| Rate | Pitches per minute, only if the source supports it | Invented per-second rates |

Rules:
- Every multiple (e.g. 32.4 buses) is **computed in code** from values in `sources.json`. Never type a computed multiple by hand.
- Show fractional units honestly: draw 0.4 of a bus as a cropped outline. Don't round to make the picture tidier.
- Use **one comparator per plate**. A second comparator dilutes the first.
- The subject (the forest, the loss) carries the strongest colour. A comparator can be painted, but it stays quieter, or it stands on the other side of the picture.

---

## 3. Pacing the Martini Glass

- **Acts I–III:** one idea per moment, three to five moments a plate (`Stage.svelte`). The picture changes at *every* moment. If a moment only changes text, merge it with the one before.
- **Set up, then turn.** The strongest plates show the same thing twice with one difference: the beam that won't level, then does; one rope, then two halves; the oaks as sunlight sees them, then as radar does. Hold everything else still, so the difference is all there is to see.
- The order inside each Act is **familiar → strange → why it matters**: show the tree next to the tower, then the radar seeing through it, then the carbon underground.
- Each Act ends on a held "finished plate" that would work as a printed page by itself. That is also its reduced-motion version.
- Act IV is offered, not imposed: one sentence of invitation, one obvious first action (click a forest), and nothing else on screen until the reader acts.

### Writing captions

- At most about 60 words, and nearer 30 on a plate. Plain English. Present tense.
- Open with the concrete thing ("These are the trees the old formulas were built on."), not the method.
- Put any number inside the sentence with its unit and a footnote-style source marker. Never put a number in a heading.
- No rhetorical questions as headings. No "Let's dive in". No exclamation marks.
- Name the source in the caption, not the body: "Calders et al., 2022."

---

## 4. Painting plates

*Rewritten 25 December 2026 (P8-01), when the site went from drawn SVG to painted pictures. The rules are in DESIGN.md §4.1. This is how to do it well.*

- **Paint ahead, move live.** Write a painter in `pipeline/plates/` and add it to `make.py`. Look at the picture on its own, at full size, before building any page round it. Expect to repaint three or four times; it takes seconds.
- **Ink and watercolour.** A slightly broken ink outline, two or three flat washes that don't quite meet it, then hatching or dabs for shade and texture. Every wash a little uneven. Seed everything, so the same script paints the same picture.
- **Texture comes from data where it can.** 815 crowns, 4,300 stumps, 3,000 saplings: a crowd of real things looks better than any pattern, and it rewards a second look.
- **Cut the picture where it will move.** Whatever moves by itself is its own file: the beam, the bus, the bark. Whatever fades between two states is two files, painted from one seed, so only the difference changes.
- **Real proportions.** Sizes and positions come from data or cited dimensions, through one scale for the whole plate. If a painted thing is out of proportion with the thing it's compared to, correct the painting (the opening's tower was 4% too tall) or say so in the caption.
- **Labels belong to the picture.** Set them over it, beside what they name, with a 1 px leader line if they can't touch it. No legend box unless a label truly won't fit. Behind a label that crosses other marks, leave a little bare paper.
- **Numbers on the picture carry the finding.** One or two, large, exactly where the eye lands.
- **Cross-sections** follow Humboldt's convention: ground line as a firm rule, everything above it on one vertical scale, soil below with its own clearly labelled depth scale. Never mix the two vertical scales without a visible break.
- Trees are recognisable as their type: tall emergent with an umbrella crown (tropical), broad rounded crown (oak), narrow conical crown (boreal spruce). `pipeline/plates/wood.py` grows them limb by limb; reuse it.

---

## 5. Map composition

- **Projection by purpose:** Equal Earth for the world, Lambert azimuthal equal-area for a region, and the globe for Act IV. Use Mercator only in Act III, and only to show its distortion.
- **Figure-ground:** painted relief over a sea of bare paper (`--map-sea-buff`), with an ink coastline and an engraver's water lines round it (`pipeline/plates/relief.py`).
- **Every map has:** ruled edges, a scale bar (or a distortion note where scale varies), a north indicator only when the map is rotated, a title cartouche on wide screens, and its sources in `ATTRIBUTION.md`.
- **One place stays put when maps change.** Pin a point and a scale that both maps share, and a change of map becomes one long zoom (`align` in `src/lib/geo/sheets.ts`). Land that jumps makes the reader start again.
- **Label hierarchy:** follow DESIGN.md §3.3. Label sparingly. A map with every city labelled is a road atlas, not an argument.
- **Graticule:** a 30° grid in `--rule-engraved`, under the data, over the land fill.
- **Data over basemap:** the data is the strongest thing on the map: darker, or a colour the land doesn't have. The relief stays soft. Ramps are in DESIGN.md §2.2.
- **Hillshade:** lit from the north-west, subtle (opacity 0.15–0.3), never dark enough to compete with the data ramp.

---

## 6. Ramps in practice

- Use the sequential ramp for amounts (biomass density). Use the diverging ramp only for change around zero.
- Bin edges should make sense to a reader ("150–225 t/ha"), not be computed quantiles with ugly decimals.
- The legend is a strip of swatches with bin labels in Plex Mono, placed on the map's empty corner. Loss and gain ends also carry words ("Loss", "Gain").
- For a ramp over hillshade, apply the hillshade *under* the data at low opacity, so ramp colours stay true.

---

## 7. Self-check before opening a PR

1. Can someone say the plate's one sentence back after five seconds of looking at it?
2. Is there a familiar comparator, drawn to the same scale?
3. Would it survive being printed in black and white? (Check with a greyscale screenshot.)
4. Does every number trace to `sources.json`?
5. Is it a different picture from the last one on the page? Two plates in a row shouldn't share a form.
6. Run the DESIGN.md §11 checklist and attach 375 px and 1440 px screenshots of every moment.

If any answer is no, fix it before asking for review.
