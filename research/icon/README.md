# Can we use the smaller grid?

Local feasibility study · 12 December 2026 · [Measurements](daily.csv) · [Input hashes](inputs.json) · [Replay](check.py)

## Source and scope

The [Digital Earths Global Hackathon catalogue](https://digital-earths-global-hackathon.github.io/catalog/) lists the Max Planck Institute for Meteorology ICON simulation `icon_d3hp003`, credited to Karl-Hermann Wieners, Marco Giorgietta and Siddhant Tibrewal in the [online catalogue](https://digital-earths-global-hackathon.github.io/catalog/online/catalog.yaml). The catalogue cites [Takasuka et al.](https://doi.org/10.1186/s40645-024-00668-1) and lists [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The derived table contains spatial means, exceedance percentages and differences. The native atmosphere grid was nominally 2.5 km. Its fields were mapped to HEALPix and then aggregated. Both tested levels are much coarser than the native grid.

The source is DKRZ object storage at [zoom 0](https://s3.waterpark.dkrz.de/misc/wcrp-hackathon/ICON/d3hp003.zarr/P1D_mean_z0_atm/.zmetadata) and [zoom 3](https://s3.waterpark.dkrz.de/misc/wcrp-hackathon/ICON/d3hp003.zarr/P1D_mean_z3_atm/.zmetadata). Each contributes consolidated Zarr v2 metadata, one time chunk and 16 temperature chunks. The SHA-256 of the online catalogue consulted was `d267d3cee9f16fbd874ea3857ad39364ed4641f4710bb21728bceae7ec795eef`. Replay uses the object paths and hashes directly.

The quantity is daily mean 2 m air temperature in kelvin. The field advertises `standard_name=tas`, a long name indicating 2 m temperature and `hiopy::time_method=mean`. Preserve raw attributes when mapping to a vocabulary. The calendar is proleptic Gregorian. Record 0 is stamped January 2 even though the simulation starts January 1. I use record indices and time labels because the time attributes do not specify interval bounds.

## Decision fixed before inspecting temperatures

Compare the first 32 daily records with identical timestamps at both zooms. Repeat on records 200–231, chosen after the first comparison and before reading those later values. For each diagnostic the approximation passes only if every daily difference is within tolerance. These are engineering tolerances for a pilot. A participating scientist must agree to the reference and tolerances for a community test.

[HEALPix cells have equal area](https://healpix.sourceforge.io/doc/html/intro_Introduction_HEALPix.htm). With complete global coverage N = 12 × 4ᶻ and each cell gets weight 1/N. See the [easy.gems hierarchy](https://easy.gems.dkrz.de/Processing/healpix/index.html) and [hackathon global mean example](https://digital-earths-global-hackathon.github.io/talks/technical/useful_datasets/index.html). This weighting cannot be assumed on an arbitrary grid or partial mask.

- H1 tests μ(z,t) = Σᵢ T(z,t,i)/N. Require |μ(0,t) − μ(3,t)| ≤ 0.001 K.
- H2 tests A(z,t) = 100 Σᵢ 1[T(z,t,i) > 300 K]/N. Require |A(0,t) − A(3,t)| ≤ 1 percentage point. This measures the share of global area whose grid cells have daily means above a threshold. It says nothing about instantaneous extremes.

| Record labels in 2020 | Mean passes | Max error (K) | Area passes | Mean absolute gap (pp) | Max gap (pp) |
|---|---:|---:|---:|---:|---:|
| Jan 2 – Feb 2 | 32/32 | 0.000005722 | 0/32 | 8.22347 | 10.67708 |
| Jul 20 – Aug 20 | 32/32 | 0.000007212 | 0/32 | 17.07764 | 18.09896 |

Each of the 12 coarse cells contains 64 of the 768 finer cells. Averaging each nested group of 64 reproduced its parent within 0.000018 K. On record 0, 82 of 768 finer cells exceeded 300 K. None of the 12 coarse cells did. Averaging preserves the global sum after weighting, but thresholding after averaging discards within-cell variation. The larger second gap does not establish a seasonal effect. The sample is small, the model configuration changed during 2020 and both windows come from one simulation. Neither grid is ground truth.

**Design consequence.** Record admissible substitutions per quantity, operation order, grid, mask, time support and tolerance. A plan can offer the cheaper mean with a link to its tested scope. For a threshold statistic, compute the indicator on the requested grid before reducing it, preferably on the provider node. If the grid is unavailable, report that limitation.

## Reproduction

From this directory run `uv run --python 3.12 check.py` with public internet access. It fetches 38 hashed objects in temporary storage, checks coordinates, calendar, units, grid layout and finite coverage, then checks xarray against a raw-chunk reader using Python struct and math.fsum. Both routes share the same Blosc decoder and source. The replay compares every row to the CSV to 12 decimal places. A mismatched hash halts replay. A fresh network replay matched all 64 rows locally.

The 38 objects total 246,808 bytes excluding network headers, catalogue and environment setup. Temperature chunks alone were 2,944 vs 141,164 bytes. Total object sizes by level were 54,236 and 192,572 bytes. Cell count, compressed bytes, latency and provider charges are different quantities. No external job was submitted. No native-resolution field, institution-run calculation, second assistant, accepted scientific reference or formal RO-Crate was tested.
