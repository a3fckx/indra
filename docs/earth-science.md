# Earth Science

Open **Plugins → Earth Science** in your Indra project. Enable the plugin, enter a point as latitude and longitude in decimal degrees, and choose two years in ascending order. **Prepare in chat** opens an editable request. Check the location, years and public import notice before sending. No download starts when you enable the plugin.

For example, try “Fetch AlphaEarth at 11.607, 76.085 for 2018 and 2025 and map embedding change.” Hover or tap a cell to see the coordinates and cosine distance. The ring marks the cell containing the requested point. Drag to zoom. Try a follow-up in the same chat, such as “How many locations have a cosine distance above 0.1? Count each location once.”

**Data** holds the editable Python. **Notebook** keeps the result. **Code + data** downloads the saved inputs, program, dependencies and checksums for offline replay. The table has one row per cell per year. The distance is repeated on both rows. Group by row and column or select one year when counting cells.

## Reading the map

The AlphaEarth Foundations Satellite Embedding dataset is produced by Google and Google DeepMind. Indra uses the [Taylor Geospatial copy on Source Cooperative](https://source.coop/tge-labs/aef) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This is an independently hosted copy of the [annual Google Earth Engine product](https://developers.google.com/earth-engine/datasets/catalog/GOOGLE_SATELLITE_EMBEDDING_V1_ANNUAL).

The indexed years are 2017–2025. Coverage varies by year. Each request uses one aligned tile in each year in the UTM zone containing the point. A north-up window covers at most 48 × 48 cells and stops at the tile boundary. The selected 320 m overview summarizes finer embeddings. A window is at most 15.36 km across. It does not represent an administrative area or an entire mountain range.

For each paired cell Indra discards missing or zero vectors, converts each signed byte q to sign(q) × (q / 127.5)², and normalizes the 64 dimensions. The score is one minus the dot product of the two unit vectors. Zero indicates identical directions. Larger values flag differences in the embedding. The scale adjusts to the displayed window. Compare numeric values across windows. This score alone cannot identify a land-cover class, quantify rainfall or explain a change.

## Access and verification

The plugin needs Python and public imports. Enabling it applies to one researcher in one project and one implementation digest. Changing the implementation requires a new review. Disabling it prevents new imports. Existing project results stay available to project members. The coordinates are part of the chat. Source Cooperative receives requests for public tile IDs and years, which reveal the approximate area. Indra sends no project files or chat text to that data provider.

The server resolves tile IDs from a local, compact derivative of the [published index](https://data.source.coop/tge-labs/aef/v1/annual/aef_index.csv). The build script in `scripts/index-alphaearth.py` verifies the input digest. The reader uses the provider's VRT transform to orient the bottom-up TIFF, checks the overview layout, and saves the source URLs and hashes of the fetched prefixes, VRTs and derived CSV. The interactive map uses scores calculated on the server. The Python program recomputes each score independently and requires an absolute difference of at most 1e-10 before plotting.

From `prototype/`, run `node --test tests/earth-plugin.test.mjs` for local checks. Set `INDRA_TEST_ALPHAEARTH=1` for the network replay of the Wayanad example. The network test verifies the CSV against a recorded checksum. The Python worker is exercised separately.

Additional executable plugins require a reviewed server provider, an input validator shared by chat and the composer, a bounded data adapter and an analysis program. User-submitted manifests remain descriptive. They cannot add an endpoint or execute code.
