# Glossary of measures

Every quantity on the page uses one of these terms, with exactly this meaning. If a source measures something different, the claim must name the source's measure, or be converted with a sourced factor that is itself recorded in `data/claims.csv`.

This exists because of change-ringing lesson 32: the numbers were right, but the noun attached to them was wrong. In forest science the commonest traps are below.

| Term | Means | Is **not** |
|---|---|---|
| **Aboveground biomass (AGB)** | Oven-dry mass of living woody plant material above the soil: stems, branches, bark. Usually excludes foliage, roots and dead wood. Check each source's own definition | Total biomass; carbon; fresh (wet) mass |
| **AGB density (AGBD)** | AGB per unit area. On the page: **t/ha** (1 Mg/ha = 1 t/ha) | A per-tree value; carbon density |
| **Belowground biomass** | Dry mass of living roots | Soil carbon |
| **Carbon (C)** | Mass of the element carbon. Biomass converts to carbon by a **carbon fraction** (commonly ~0.47–0.5). The factor used must be sourced and recorded | Biomass; CO₂ (1 t C = 44/12 t CO₂) |
| **CO₂-equivalent (CO₂e)** | Carbon expressed as the mass of CO₂ | Carbon mass |
| **Forest carbon stock** | Carbon held in a forest's pools. Always say which pools: living biomass, dead wood, litter, soil | AGB |
| **Carbon sink** | Net uptake of carbon over time (a flow, e.g. Mt CO₂e/yr) | A stock |
| **Primary forest loss** | Loss of mature natural humid tropical forest, as defined by UMD/WRI | Tree cover loss (which includes plantations and secondary forest) |
| **Tree cover loss** | Stand-replacement disturbance of vegetation > 5 m, from any cause | Deforestation (permanent land-use change) |
| **Canopy height** | Height of the top of the canopy above ground, per pixel | Tree height of an individual tree; mean stand height |
| **Allometric estimate** | Biomass predicted from tree measurements (e.g. diameter, height) via an equation | A direct measurement |
| **TLS estimate** | Biomass derived from 3D terrestrial laser scanning reconstructions (QSMs) of individual trees | A direct weighing (also an estimate, with its own uncertainty) |
| **P-band** | Radar at ~435 MHz, wavelength ~70 cm | L-band or C-band radar |
| **Woody volume** | Volume of a tree's stem and branches, reconstructed from terrestrial laser scans as a quantitative structure model (QSM). On the page: **m³** | Biomass (mass = volume × wood density, which varies by species); leaf volume |
| **Tree height** | Height of one tree from the ground to its top, as recorded by whoever measured it. On the page: **m** | Canopy height (a map pixel); a species' usual height |
| **Trunk width** | Diameter of one tree's trunk ("across"). Foresters measure it at 1.3 m up, or above any buttress roots. Where a tree has several stems, Tallo gives one width with the same total cross-section. On the page: **cm** | Girth (distance round the trunk, about three times as much) |
| **Crown width** | Twice the crown radius recorded for a tree. On the page: **m** | Crown depth; the area a tree shades |
| **Typical height** | The median height of a stated group of trees: half are taller, half shorter | The average (mean); the height of a healthy or full-grown tree |
| **The air's thirst** | Potential evapotranspiration: the water a place's climate could evaporate and draw through plants in a year. Rain divided by it is the **aridity index** | Rainfall; humidity; actual evaporation |
| **Dry places** | On *The same hug*: where rain meets less than half the air's thirst (aridity index below 0.5) | Deserts; places with little rain (a cool place can be wet with little) |
| **Leaf, stem and root share** | The part of one plant's oven-dry weight that is leaf, wood and bark above ground (trunk and branches), or root. The three add up to 100% | Shares of its fresh weight; leaf *area*; how a single plant changed over time (each plant was weighed once) |
| **Basic density** | Oven-dry weight of a piece of wood over its volume while green and wet. What biomass sums use. On the page: say "dry wood in green volume", or convert it | Seasoned density; hardness |
| **Seasoned density** | Weight over volume of timber dried in air to 12% moisture, counting the water still in it. Basic density divided by 0.828 (Vieilledent et al., 2018). Water is 1. Whether a plank **floats** depends on this one | Basic density; the density of a freshly cut log, which can be much higher |
| **Ring-width index** | How wide a year's ring was, against what was normal for trees of that age at that site. 1 is normal; 0 means no ring was found for that year | A width in millimetres; rainfall |
| **Embedding** | AlphaEarth's 64-number summary of a pixel's multi-year, multi-sensor signal | A biomass value. Similarity of embeddings is not similarity of biomass |

## Rules

1. `data/claims.csv` has a `measure` column naming the term from this table (or the source's own term, if it has none here).
2. If a sentence uses a term from this table, the figure beside it must be that measure. Searching the claim's `measure` for the term should find it.
3. Unit conversions (biomass → carbon, C → CO₂e, Mg → t) are done in code, using factors from `sources.json`, never by hand.
4. When a source's definition differs from this table (e.g. AGB including foliage), say so in the caption.
