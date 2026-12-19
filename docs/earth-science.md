# Earth Science

Open **Plugins → Earth Science** in your project, review the data services and enable the plugin. In chat, describe the question, dataset if known, time period and area. Indra uses project inputs when available. Ask for live data to query a public provider. Enabling the plugin alone makes no requests. Each researcher must review version 2 before using its expanded access.

## Discovery and analysis

| Service | Available in chat |
| --- | --- |
| [Copernicus CDS](https://cds.climate.copernicus.eu/api/catalogue/v1/docs) | Search public collections and inspect date coverage, licensing and the provider’s variable and request options. CDS orders require a separate authorized account. |
| [ESGF](https://esgf.github.io/nodes.html) | Search the federation’s STAC index by collection and published facets. Inspect model, variant, variable, coverage, units and file metadata for up to 12 current results. Follow the dataset link to obtain NetCDF assets. |
| [DKRZ](https://discover.dkrz.de/) | Search the km-scale cloud by dataset ID terms, inspect Zarr arrays and load supported monthly single series. The Waterpark adapter also serves ERA5 monthly HEALPix fields with native units. |
| [Climate Resource](https://www.climate-resource.com/tools/esm-model/cmip7-availability) | Load live CMIP7 model and experiment counts. The separate local index carries its own date. Neither index supplies climate values. |
| [CMIP Rapid Evaluation Framework](https://wcrp-cmip.org/cmip-phases/cmip7/rapid-evaluation-framework/) and [dashboard](https://dashboard.climate-ref.org/) | Inspect diagnostic methods and references. Analyze published scalar or indexed outputs from the [public REF API](https://climate-ref.readthedocs.io/en/latest/how-to-guides/using-pre-computed-results/). Local REF execution is outside this plugin. |

The agent selects a server adapter, inspects the available fields and chooses data for offline Python. A comparison can include up to three compatible selections with a common field, unit, schema and time coverage. Check reference labels, units, time bounds and model membership before interpreting differences. Index counts and diagnostic outputs are distinct from physical measurements.

The monthly reader accepts consecutive Gregorian timestamps and supported numeric Blosc arrays. It preserves published month labels and rejects unresolved conversions. The ERA5 monthly grid uses equal-area cell centres at NSIDE 2, 4 or 8. Check the saved resolution before drawing regional conclusions. The separately validated 1961–2020 ERA5 annual precipitation table remains available for whole-year analysis. Large fields, pressure-level arrays and raw NetCDF files require separate preprocessing. REF reads require complete pages within 2,000 scalars or 100 series. The table limit is 30,000 rows and 2,250,000 JSON-encoded bytes.

**Data** holds the editable Python, CSV and source receipt. **Notebook** keeps the plot. Ask the agent to package a completed result for the project. After a clean replay matches, members can open **Plugins → Shared** and download the [workflow](project-workflows.md). The ZIP contains the exact selected inputs and code for offline replay. Outside recipients receive nothing automatically.

## AlphaEarth

The point form prepares an editable AlphaEarth request. Enter latitude and longitude in decimal degrees and two years in ascending order. Check the location, years and public import notice before sending. Hover or tap the map to inspect cosine distance. The ring marks the cell containing the point. A distance appears on both rows of a yearly pair, so count each cell once.

## Reading the map

The AlphaEarth Foundations Satellite Embedding dataset is produced by Google and Google DeepMind. Indra uses the [Taylor Geospatial copy on Source Cooperative](https://source.coop/tge-labs/aef) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This is an independently hosted copy of the [annual Google Earth Engine product](https://developers.google.com/earth-engine/datasets/catalog/GOOGLE_SATELLITE_EMBEDDING_V1_ANNUAL).

The indexed years are 2017–2025. Coverage varies by year. Each request uses one aligned tile in each year in the UTM zone containing the point. A north-up window covers at most 48 × 48 cells and stops at the tile boundary. The selected 320 m overview summarizes finer embeddings. A window is at most 15.36 km across. It does not represent an administrative area or an entire mountain range.

For each paired cell Indra discards missing or zero vectors, converts each signed byte q to sign(q) × (q / 127.5)², and normalizes the 64 dimensions. The score is one minus the dot product of the two unit vectors. Zero indicates identical directions. Larger values flag differences in the embedding. The scale adjusts to the displayed window. Compare numeric values across windows. This score alone cannot identify a land-cover class, quantify rainfall or explain a change.

## Access and verification

The plugin needs Python and public imports. Enabling it applies to one researcher in one project and one implementation digest. Changing the implementation requires a new review. Disabling it prevents new imports. Existing project results stay available to project members. The server builds URLs from reviewed provider endpoints. Public resource identifiers, field names, chunk numbers, CMIP eras or published ESGF facets can be visible to providers. Free-text search words are matched locally. Do not enter credentials in chat. Saved source receipts include the fetched URLs, hashes and selection. For AlphaEarth, the coordinates are part of the chat. Source Cooperative receives requests for public tile IDs and years, which reveal the approximate area. Indra sends no project files or chat text to that data provider.

The server resolves tile IDs from a local, compact derivative of the [published index](https://data.source.coop/tge-labs/aef/v1/annual/aef_index.csv). The build script in `scripts/index-alphaearth.py` verifies the input digest. The reader uses the provider's VRT transform to orient the bottom-up TIFF, checks the overview layout, and saves the source URLs and hashes of the fetched prefixes, VRTs and derived CSV. The interactive map uses scores calculated on the server. The Python program recomputes each score independently and requires an absolute difference of at most 1e-10 before plotting.

From `prototype/`, run `node --test tests/earth-plugin.test.mjs tests/earth-catalog.test.mjs` for local checks. Set `INDRA_TEST_ALPHAEARTH=1` for the network replay of the Wayanad example. The network test verifies the CSV against a recorded checksum. Set `INDRA_TEST_EARTH=1` to compare the live 2023 ERA5 temperature series against the independently stored annual grid within 0.001 K. The Python worker is exercised separately.

For another public catalog, register its discovery function, optional schema inspector and bounded loader in `prototype/service/earth/catalogs.mjs`. Include reviewed adapter files in the domain digest and update the permission description. Questions are handled by the planner and editable Python. Additional executable plugins require a reviewed server provider, an input validator shared by chat and the composer, a bounded data adapter and an analysis program. User-submitted manifests remain descriptive. They cannot add an endpoint or execute code.
