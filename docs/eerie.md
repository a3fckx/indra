# Comparing two EERIE simulation members

## Question and decision rule

Does the absolute mean difference between two members stay within 0.1 K over their common monthly timestamps? This exploratory threshold was chosen for this demonstration before downloading the temperature chunks. It is not a climate validation standard. The measure weights each shared calendar month equally. The calculation requires at least 12 shared months for the full comparison.

The [import plan](../scripts/index-eerie.py) has SHA-256 digest `205e718a5ab6e1dc1138ccf70615adfa105e5e3d5b14a4c603e9b425829f7555`. The [snapshot](../prototype/service/dkrz.json) preserves the time coordinates, Kelvin values, metadata and chunk hashes, collection time and catalogue hash.

## Data

The [DKRZ km-scale cloud guide](https://easy.gems.dkrz.de/simulations/EERIE/eerie_data-access_online.html) uses ICON's monthly global 2 m air temperature field `tas_gmean`. The guide's v20240618 atmospheric example returned 404 at import. The [catalogue](https://km-scale-cloud.dkrz.de/datasets) contained 955 entries across multiple projects. We chose the following two high-resolution future SSP2-4.5 members with compatible units and timestamps.

- [ICON-ESM-ER r2i1p1f1 metadata](https://km-scale-cloud.dkrz.de/datasets/icon-esm-er.highres-future-ssp245.r2i1p1f1.atmos.native.mon/kerchunk/.zmetadata)
- [ICON-ESM-ER r3i1p1f1 metadata](https://km-scale-cloud.dkrz.de/datasets/icon-esm-er.highres-future-ssp245.r3i1p1f1.atmos.native.mon/kerchunk/.zmetadata)

The provider metadata attributes these ICON simulations to the Max Planck Institute for Meteorology and Deutscher Wetterdienst. The importer reads only the two time and two temperature chunks, plus metadata and dataset names. Month labels follow provider timestamps. The data are model output, including future scenario dates.

## Result and limits

The import aligned 192 pairs dated February 2015 through January 2031. The arithmetic mean of member 3 minus member 2 was −0.027971744537353516 K. Its magnitude met the exploratory threshold. Individual monthly differences can be larger. This is a comparison of two realizations of one scenario. It establishes neither model accuracy nor a trend.

A year or year range in chat restricts the displayed statistic and curve to available paired timestamps. The MCP tool verifies the full archived calculation. The answer records its own selected time range and plan digest. Inspect a single timestamp for the original pair. The member labels r2 and r3 are distinct from Indra's pilot run numbers.

Indra's R2 tests the daily fraction of grid cells above 300 K. Monthly global averages discard both spatial distribution and daily variability. Reproducing R2 on EERIE would require a daily gridded temperature field, a compatible calendar and a method for weighting cell areas. Catalogue entries can help find such inputs. Their presence alone provides no measurements.
