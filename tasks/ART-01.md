# ART-01: Painted plates, delivered as layers

**Owner:** Gemini (image generation) · **Reviewer:** Claude · **Sign-off:** James

**Closed 25 December 2026.** P8-01 took Gemini's flat painting apart by script instead (`pipeline/plates/opening.py`), so the layers below are no longer needed. The flat painting is now at `pipeline/plates/source/cross-section.webp`.

## What this is

The site's look is set by Gemini's own concept art: the painted cross-section of rainforest, oak woodland and boreal forest under a satellite. The page now uses Gemini's full-resolution redraw of it (`static/plates/cross-section.webp`, 2392 × 1258, no text or marks, received 29 November 2026), with live animation drawn on top of it in code: radar pulses, sunlight rays, the trunk lighting up, the soil breathing, and a height scale.

It is still one flat picture. This task's remaining work is **the same picture split into layers**, so code can move the pieces independently (the satellite drifting, the soil peeling back).

Attach the concept image (`1795968747658_image.png`, the cross-section) to the Gemini conversation as the style reference.

## Plate 1: the opening cross-section (do this first)

### Style
Match the concept exactly: watercolour and ink on warm manila paper, fine pen hatching, muted sage and olive greens, warm browns, soft ochre. Calm, scientific, like a plate from an old National Geographic or Humboldt's *Tableau Physique*. No blue skies, no dark blues anywhere, no gradients that look digital, no lens effects, no photorealism.

### Canvas
- **3000 × 1580 px**, every layer on the same canvas, so they stack exactly.
- **Ground line at y = 1218**, straight and level across the whole width.
- **To scale:** 8.2 px per metre. Menara (100.8 m) reaches **y = 394**. The Elizabeth Tower (96 m) reaches **y = 433**. Menara must stand visibly taller than the tower.

### Layers (one PNG each, transparent background except `00`)

| File | Contents | What code does with it |
|---|---|---|
| `00-paper.webp` | Plain manila paper texture only, no drawing | Background |
| `10-tower.webp` | Elizabeth Tower, faint pencil-and-wash, far left | Fades in for the height comparison |
| `20-rainforest.webp` | Tropical stand with Menara as the tall emergent, left third | Highlight, gentle sway |
| `30-oaks.webp` | Temperate oak woodland, middle third; one large oak at about x = 1975 with a clearly visible trunk and main limbs | Radar "lights up" its trunk |
| `40-boreal.webp` | Spruce/fir stand, right third | Highlight |
| `50-ground.webp` | The ground line, roots, and the soil cross-section: thin pale soil under the rainforest, mid-brown under the oaks, deep dark soil under the boreal forest | Soil carbon breathes; may peel back |
| `60-satellite.webp` | The satellite alone (solar panels, body), about 260 px wide, centred at x = 1510, y = 90 | Drifts slowly across |

### Must not contain
- **No text, labels, numbers, arrows, leader lines or scale bars.** Every word and number on the page is set in code from checked sources. Painted labels can't be corrected, so they can't be used.
- **No radar arcs or light rays.** Code draws and animates those.
- No signature, watermark or border frame.

### Delivery
- WebP (quality about 90) with alpha, each under 2 MB; the whole set under 8 MB.
- Put them in `static/plates/cross-section/` with the file names above.
- In the PR, include one flattened preview (all layers stacked) at 1500 px wide, and say which layers you regenerated and how many attempts it took.

### Done when
1. The flattened stack looks like the concept image at full resolution, with nothing baked in from the "must not contain" list.
2. Each layer is clean on transparent background (no paper halo around trees).
3. Menara's top is at y = 394 ± 10 and the tower's at y = 433 ± 10; ground at y = 1218 ± 4.
4. James likes it.

## Next plates (brief once Plate 1 lands)

- **Plate 2, Act I:** the three tree architectures at true height beside the tower and St Paul's: tall emergent, broad oak, narrow spruce.
- **Plate 3, Act II:** a hectare of Wytham Woods seen from above, with London buses parked between the trunks for weight.
- **Plate 4, Act III:** a painted relief base for Britain (hillshade, coast, rivers; no labels), for the footprint map to sit on.
