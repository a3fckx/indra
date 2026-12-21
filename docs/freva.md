# Freva in Indra

Indra queries the [DKRZ Freva Databrowser](https://freva.dkrz.de/databrowser/)
directly. The Data tab and the Earth Science chat tool share the same public
project list and [client](../prototype/service/earth/freva.mjs). No OpenClaw
installation or Freva credentials are required.

## Try monthly ERA5 temperature

1. Enable **Earth Science** in **Plugins**. Approve the updated permissions
   if the project used an older version. Chat also needs Python and public
   imports enabled.
2. Open **Data** and choose **Browse datasets** if a figure is open.
   Expand **Freva · Public projects**.
3. Choose project `waterpark`, variable `tas`, experiment `era5`, frequency
   `mon` and year `2023`. Leave model set to **Any**.
4. Select **Draft analysis**. Review the request in Chat and send it.
   Indra checks the combination when the search runs. The selectors show
   project-wide options, so some combinations can have no matches.

## What can be read

The Data tab caches project counts and filter options for 15 minutes.
Counts refer to indexed objects. For a search with more than 150 objects,
the chat tool returns counts and example filters to help narrow the search.
Smaller searches return up to 12 choices at a time, with coarser grids first.

Only supported monthly Waterpark HEALPix Zarr grids are readable. Indra
checks the grid resolution before loading and limits requests to 30,000
cell-months. A full year at level 3 contains 768 equal-area cells per month.
Other records, including paths on the DKRZ archive, provide catalogue
information only. Indra never opens those paths as local files.

Run the client tests from `prototype/`. The live test compares the 2023
global mean, weighted by cell area and days per month, with the bundled
ERA5 reference. The tolerance is 0.001 K.

```sh
node --test tests/freva.test.mjs
INDRA_TEST_FREVA=1 node --test tests/freva.test.mjs
```

## Copernicus and Earthkit

Under **Data → Copernicus CDS and Earthkit**, download the
[Python example](../prototype/src/desk/era5-cds.py). Run it locally with
`uv`. The default command prints the ERA5 request and its SHA-256 digest.
The second command opens an existing GRIB file with
[Earthkit](https://earthkit.ecmwf.int/) and prints the Xarray dataset.

```sh
uv run era5-cds.py --year 2023
uv run era5-cds.py --file existing.grib
```

For a new download, follow the [CDS account setup guide](https://cds.climate.copernicus.eu/how-to-api)
and accept the [dataset terms](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels-monthly-means?tab=download).
Keep credentials on your own machine. Run `uv run era5-cds.py --year 2023 --retrieve`
to save a GRIB file, print its checksum and inspect its contents.
