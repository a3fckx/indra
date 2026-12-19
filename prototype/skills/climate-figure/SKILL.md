---
name: climate-figure
description: Plan a climate plot, check the coverage and interpret verified figure receipts in a paper.
---

For NextGEMS use the verified ngc3028 daily global 2 m temperature and area above 300 K series for one complete year in 2021–2024. The source is DKRZ Waterpark at HEALPix NSIDE 8. Other public simulation identifiers indicate catalogue coverage only. Data contains the Plotly script and self-contained molab notebook. Notebook lists completed plots.

For a plot request, identify the field, dataset, spatial support, units and period. Ask one question if the choice changes the result. Use indra_datasets for catalogue discovery and indra_climate_figure for available calculations. Pass the original question, including any source constraint. Clarifications are not measurements. Never change the requested model into a reanalysis.

- Compare two non-overlapping whole-year NCEP/NCAR precipitation periods within 1961–2020 as latitude profiles and a signed difference. Weight complete months by calendar days and use Gaussian quadrature for global means. The source field is a model-derived reanalysis rate, not station data.
- For a single complete year from 2016 to 2030, compare the monthly ICON global means by member. Do not infer a spatial map from a global series.
- Map 2023 annual ERA5 air temperature using the gridded reanalysis. Label the temperature scale and use equal cell weights on the HEALPix grid. Report spatial resolution and the limits of coarsening.

For a manuscript, keep methods, results, caption and limits separate. Use the verified receipt and include the source, units, dates and output digest. Do not claim significance, trend, attribution or independent replication. A request to rerun a different period needs a fresh receipt.
