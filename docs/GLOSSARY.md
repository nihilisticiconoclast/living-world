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
| **Embedding** | AlphaEarth's 64-number summary of a pixel's multi-year, multi-sensor signal | A biomass value. Similarity of embeddings is not similarity of biomass |

## Rules

1. `data/claims.csv` has a `measure` column naming the term from this table (or the source's own term, if it has none here).
2. If a sentence uses a term from this table, the figure beside it must be that measure. Searching the claim's `measure` for the term should find it.
3. Unit conversions (biomass → carbon, C → CO₂e, Mg → t) are done in code, using factors from `sources.json`, never by hand.
4. When a source's definition differs from this table (e.g. AGB including foliage), say so in the caption.
