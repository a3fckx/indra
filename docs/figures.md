# From a question to a figure

Start with a question in chat. **Explore examples** uses the same tools as a typed question. Indra remembers the latest verified selection in the session. If the agent offers a compatible alternative dataset, you can accept it in the next message without repeating the dates. Indra keeps the source visible on the result.

Repeated plots can reuse a verified image in your own chat when the calculation, inputs and rendering code match. Interactive Python cells still run when requested. Public data imports fetch the source again.

Ask in your own words. For example, “How variable was annual rainfall over India between 1980 and 1990? Give the standard deviation in mm/day.” Then try “Show those annual means as bars.” Indra can choose a checked calculation, write custom Python, answer directly or ask for a missing input. Custom Python requires an enabled worker.

Connected chat asks the agent before a public search, import, calculation, study or experiment proposal. The server limits downloads to the public destination selected by your request and checks the data before analysis. A proposed experiment still needs your approval. Explicit study commands, manually run cells and scheduled measurements retain their own execution controls.

## Check your workspace

Ask “Which project am I in, what files are here and what can I run?” The agent gets the active project and enabled services each turn. It can inspect project uploads, nearby project names for navigation, registered capabilities, climate data and schemas, plugin status, and your recent work. Inspection reads local metadata and can add one model round trip. It runs no calculations or public requests by itself.

Recent work covers up to ten of your turns in this chat and other chats allowed by your recall and archive settings. A requested chart counts only when a saved output exists. File listings show up to twenty recent sources. If the project has one CSV and the agent identifies it, you can refer to that file in your next calculation. Name the files when there are several.

Project chats are shared. Inspection excludes other workspaces, private plugin names in shared projects, member lists and credentials. The catalogue describes available records. Only the listed snapshots, selected project inputs and successful imports supply values for analysis. Configured tools can still fail if a worker or provider is unavailable.

## Working with a grid

1. Ask “Plot zonal mean precipitation for 1961–1990 and 1991–2020”.
2. Send “create for India”. Check the area label. The selection includes centres within 68–97°E and 8–37°N, including sea and neighbouring countries. A country average would require a boundary mask.
3. Send “1990 to 1995 global”. The chart now contains six annual means with a day-weighted period mean. No new baseline is added.
4. For a custom latitude–time diagram try “Plot a latitude-by-year diagram of precipitation for the box [70,90,10,30] over 1990 to 1995. Use a heatmap.” The bounds are west, east, south and north in degrees. A single box cannot cross the date line.

In a connected chat, the agent checks the request against the proposed local calculation. It can select the tool, ask for clarification or explain the data gap. For custom grids the agent can submit a structured program. The server checks supported fields, dates, units and bounds before reducing the pinned grid. In Python-enabled workspaces, a separate offline container renders the verified results with Matplotlib. If the worker is unavailable, the interactive chart uses the same checked values. Custom requests can also use agent-written Python in the isolated worker. The new grid path supports NCEP annual precipitation series, latitude profiles, latitude–time sections and maps, including change maps across two intervals. ERA5 supports a 2023 temperature map. Keep separate datasets on their own grids unless a registered analysis aligns them.

## Fetch a public dataset

Enable the Python worker and public search with `INDRA_KERNEL=1` and `INDRA_PUBLIC_SEARCH=1`. Rebuild the kernel and app, and update the Mac worker for the visual review fields. Members can use **Data → Browse datasets → Fetch public data**, or start in a project chat.

- “Plot annual rainfall from Open-Meteo for 28.61, 77.21 from 1990 to 2020 comparing MPI_ESM1_2_XR and EC_Earth3P_HR”
- “Plot the NOAA Oceanic Niño Index from 1990 to 2020”
- “Import https://raw.githubusercontent.com/vega/vega-datasets/main/data/seattle-weather.csv”

Read the destination preview before sending. The server sends the selected data request to its source. The Python process stays offline. The code-writing model receives your question and input schema, and can see earlier chat context. Public imports are for public identifiers and public coordinates only. Avoid private locations, tokens, expiring links or identifying information. Catalogue searches in Crossref and DataCite still retrieve metadata only.

[Open-Meteo climate data](https://open-meteo.com/en/docs/climate-api) are downscaled, bias-corrected CMIP6 HighResMIP simulations. Choose one to three models, signed decimal latitude and longitude, and whole years in 1950–2049. Use daily precipitation totals (mm) or daily mean temperature (°C). Results identify the grid point returned by the provider. A point does not estimate an area mean. Before analysis Indra checks coordinates, units, calendar coverage, unique dates and finite values. The annual rainfall comparison sums the daily amounts in each full calendar year. Check the provider's terms and model attribution when publishing.

[NOAA PSL ONI](https://psl.noaa.gov/data/correlation/oni.data) and [SOI](https://psl.noaa.gov/data/correlation/soi.data) are monthly indices. ONI is a three-month anomaly indexed by centre month. [NOAA GML Mauna Loa](https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_mm_mlo.csv) supplies the monthly atmospheric CO₂ series. Indra checks month order, removes missing padding at the ends and records internal gaps without interpolation.

Direct public CSV imports accept a rectangular, comma-separated UTF-8 file with 2–80 named columns, up to 60,000 rows and 1.9 MB. Use a direct HTTPS URL without redirects, authentication or query parameters. Supported origins are raw.githubusercontent.com, zenodo.org/records, data.nasa.gov, gml.noaa.gov, psl.noaa.gov, www.ncei.noaa.gov, ourworldindata.org and datahub.io. Check the source and units yourself before drawing conclusions or opening a downloaded CSV in spreadsheet software.

Expand **Dataset** on the result for the source link, retrieval date, table and hashes. The project retains the exact CSV used by the worker. The original response hash and the transformed table hash are separate. **View code** lets you change the calculation and rerun it on the saved input. Use “Plot dataset A5” with your own result ID from another chat in the project. A new import fetches the source again. **Code + data** includes dataset.csv, dataset.json and an offline replay that verifies the table hash before running.

## Figure review and recovery

Indra checks the rendered PNG for blank output and inspects Matplotlib artists for empty panels, missing values, crowded tick labels and overlapping labels or legends. The editable code for custom charts includes the layout helper. It can rotate ticks and fit source notes. For unresolved issues, the agent has one correction attempt. Failed or worse corrections retain the original usable figure. Remaining issues are shown with the result. See **Data → Run record** for checks and earlier attempts. These geometric checks cannot judge scientific validity or every possible visual defect.

Code generation has a bounded retry on a transient model timeout. This does not issue a second download. If code generation stalls twice after an import, Indra opens the table in a Python cell and reports the incomplete analysis. The request can be continued on that snapshot.

## Compare reanalysis and a climate simulation

Ask “Plot zonal mean precipitation for 1961–1990 and 1991–2020”, then “Can you add model data in the above plot?” in the same chat. The comparison is also available under **Project → Datasets → CMIP6** in workspaces with Python enabled. The NCEP/NCAR product is a reanalysis. The MPI-ESM1-2-LR series is a single simulation. The comparison uses calendar-day weights and the native latitude grid for each source. The change panel compares periods within each source. The two grids are never subtracted from each other.

- `mpi()` supplies annual precipitation on the native 96 × 192 grid, 1961–2020. The MPI-M r1i1p1f1 member combines the [historical run](https://doi.org/10.22033/ESGF/CMIP6.6595) through 2014 with [SSP2-4.5](https://doi.org/10.22033/ESGF/CMIP6.6693) from 2015. See `prototype/service/climate/mpi.json` for source hashes, grid, attribution and licence. To verify the snapshot from the pinned public Zarr sources, run `uv run --python 3.12 service/climate/import_mpi.py /path/to/cache` from `prototype`.
- `ifs()` supplies EERIE IFS-FESOM2-SR global monthly 2 m temperature for 2023 in °C. Two SSP2-4.5 members are available. The series contains no regional fields or precipitation.
- **Code + data (.zip)** for Python cells includes the saved cell, snapshots, input files and replay script. Inspect the files before running or sharing them. In a fresh Python 3.12 environment run `python -m pip install -r requirements.txt` and `python run.py`. The replay writes PNG and PDF figures. A custom cell that depends on earlier session variables may need the earlier cells.

## Other examples

| Question | Input | What to inspect |
| --- | --- | --- |
| Plot zonal mean precipitation for 1961–1990 and 1991–2020 | [NCEP/NCAR Reanalysis 1](https://psl.noaa.gov/data/gridded/data.ncep.reanalysis.html) monthly surface `prate` | Two latitude profiles and the later period minus the earlier one in mm/day |
| Plot global ICON temperature in 2023 | [EERIE via DKRZ](https://easy.gems.dkrz.de/simulations/EERIE/eerie_data-access_online.html) ICON-ESM-ER SSP2-4.5 `tas_gmean` | Monthly global means and r3 minus r2 in K |
| Map ERA5 annual mean temperature for 2023 | [Copernicus ERA5](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels-monthly-means) via [DKRZ Waterpark](https://waterpark.dkrz.de/) | Annual 2 m temperature and its area-weighted mean |
| Plot NextGEMS ngc3028 daily global temperature and area above 300 K in 2023 | [Waterpark](https://waterpark.dkrz.de/) daily `tas` at HEALPix level 3 | Daily global temperature and percent of area above the threshold |

Hover for values, drag to zoom or double-click to reset. Expand the chart or open **Code, data and methods**. Ask “What about 2024?” on an ICON figure or “Draft the methods and results section” after a measurement.

When an answer offers a specific supported figure (for example, “Should I render the global EERIE r2/r3 2026 line for context?”), a short acceptance such as “do that”, “yes” or “go ahead” registers that figure. Ambiguous choices, single-member subsets and unsupported regions stay on the chat route; the reply text never stands in for a computed chart.

## Reopen a plot and its Python

Completed climate figures appear automatically in **Saved work → Saved plots**. The selector lists each distinct output once, including figures made with **Run once**. Opening a plot from a chat preserves the link to that reply, even when several replies share one figure. **Save reply text** adds a separate note.

Choose **View code** to see the plotting script. **Data** also has a plot selector, a preview of the first 12 rows and a link to **Browse datasets**. Before the first figure, Data opens the catalogue.

**Code + data** downloads the script shown in the editor, the full CSV, pinned Python dependencies, the run record and any map coastlines. Unzip into a new folder and run the following commands in that folder with Python 3.11 or 3.12.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python indra-*.py
```

Grid bundles include `annual.f64` and `verify.py`. Run `.venv/bin/python verify.py` to check the selected input hash and recompute every plotted row and period mean from the annual fields. The tolerance is 1e-10 in the plotted units. This check starts after the monthly import. For the import check, `scripts/index-annual-grid.py` reads the exact pinned NOAA file cached by `index-ncep.py` and verifies all 60 years against the earlier zonal archive.

The Matplotlib script writes a PDF next to the CSV. On workspaces without Python the interactive export writes [standalone Plotly HTML](https://plotly.com/python/interactive-html-export/) next to the CSV. Open the HTML offline to zoom and inspect the series. Run `.venv/bin/python print_figure.py` to render the original data to a Matplotlib PDF. The import scripts below cover the earlier raw-data reduction. Indra keeps Python edits in the current tab until reload. Download your edits to keep them. Running an edited script locally leaves the original Notebook plot and its run record intact.

## Working on a paper

Download the SVG for a vector figure, CSV for the plotted values, **Paper draft** for Markdown and **Run record** for the plan, input hashes, calculation and evidence. Keep the record with your analysis.

For a reactive paper draft, choose **Data → molab notebook (.py)**. This optional export embeds the original plotted rows, receipt and any map coastlines. It uses the same Plotly code as the original script. Edits in Data apply to the Python download and the script in Code + data. Open it in a local marimo editor or import it yourself into [molab](https://docs.marimo.io/guides/molab/). Review the publication settings before uploading. Indra makes no hosted notebook or share link.

```sh
uvx marimo@0.20.4 edit --sandbox path/to/figure.py
```

Use the notebook to show or hide the lower panel or coastline, edit the methods, results, caption and limitations, then download the PDF and edited Markdown together. Check the caption whenever you change the view. The hashes identify the original plan and computed rows. They do not cover subsequent prose edits.

## Execution and agent access

The server recognizes the original four presets and grid programs and records the kind, date selection, units, source hash, code revision, weighting, test tolerance and plan digest before execution. It runs the plan on the existing queue. On first save it replays the plan, verifies the output digest and compresses the rows once per distinct output in the project store. On read it checks the plan and output digests. Older figures with only a receipt still require a matching implementation and input snapshot for replay. A one-time figure task finishes locally. Other goals keep their existing OpenCode behavior.

In connected chat, the preset parser proposes a calculation. Only an exact `RUN_FIGURE` response selects the proposed tool. The agent cannot supply its own result, file or replacement parameters. An unsupported selection goes to the agent with coverage evidence. An invalid program gets one opportunity for a plain-language explanation. An answer can complete without a plot. Only a verified receipt adds a result to Notebook.

In projects with Python enabled, the agent also sees a catalog of verified tables. It selects a table by ID, interprets the question and writes an editable Python cell. Indra checks the selection against the offered metadata digest and supplies the CSV as `data`. Data and Notebook retain the code and figure. A shared workflow includes the source table, metadata, code and original output after a clean replay. Replaying the calculation checks reproducibility. Scientific interpretation still needs review.

For a private analysis, add a CSV under **Project sources** and name the file in chat. To supply a table across workspaces, deploy a reviewed UTF-8 CSV and a matching JSON file in `prototype/service/tables/`. Use a lowercase ID with letters, digits and hyphens, starting with a letter. Include `label`, an HTTPS source `url`, `unit`, `note`, integer `rows` and the CSV byte `sha256`. Use `start` and `end` for temporal coverage. Describe the columns, grain, weights, missing values and limitations in `note`. Include provenance and redistribution terms. The server validates the pair at startup. Use 2–80 unique columns, 1–60,000 rows and at most 2,250,000 characters after JSON encoding the CSV. New file formats and larger live sources need an importer or a scoped plugin. New questions about an existing table need no routing changes.

Foreground requests can use model credits. Confirmed selections, verified replays and one-time scheduled measurements can run directly. If the runtime is unavailable, a supported local preset still works offline.

For a standalone ACP profile, run `node indra.mjs setup /path/to/new-folder` from `prototype/` and use the generated `client.json` with your ACP client. The Indra agent has a [plotting skill](../prototype/skills/climate-figure/SKILL.md) and the read-only `climate_figure` research tool. It accepts a `question` string and returns the result or a clarification. The map tool returns the summary. The app serves the full cell table. Ordinary model conversations can use a hosted provider. The four figure calculations and their structured drafts require no hosted model or generated Python.

To enable the optional Shunya arithmetic check, set `INDRA_SHUNYA_ROOT` to a checkout containing `.venv/bin/python` and `src/shunya/kernel/typed_dsl.py` before starting Indra. With Shunya configured, each displayed difference, ERA5 cell conversion and NextGEMS daily temperature conversion must match the typed subtraction program to relative or absolute tolerance `1e-12`. The NextGEMS area count is checked during import and stays outside this subtraction program. The checker has no role in choosing datasets or interpreting climate science. Grid programs use the independent reduction check described above. Shunya checks apply to the original presets.

## Scientific checks

- **NCEP/NCAR precipitation** supports one whole-year interval or two ordered, non-overlapping whole-year periods in 1961–2020. The import verifies all 720 months, units, surface level, missing values and the 94 × 192 Gaussian grid. Multiply kg m⁻² s⁻¹ by 86,400 for mm/day. Weight monthly means by calendar days. Global means use Gaussian quadrature. Reversing the order of temporal and spatial averaging must agree within `1e-10` mm/day for every year. The run also checks that the weighted change equals the difference of weighted means. These descriptive differences do not establish significance or attribution.
- **ICON** uses 12 aligned monthly timestamps in any complete year from 2016 to 2030. Each timestamp has equal weight in the mean member difference. The two members are scenario simulations. They cannot constrain full ensemble spread.
- **ERA5 temperature** uses all 12 monthly means in 2023, weighted by calendar days. Each of the 12,288 NSIDE 32 HEALPix cells has equal area. The time-first and space-first means must agree within `1e-10` K. Rectangular bands approximate cell boundaries only for display. The map uses [Natural Earth 1:110m coastlines](https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_110m_coastline.geojson) rounded to 0.001°.
- **NextGEMS** supports complete years from 2021 to 2024. The importer registers the store, filter and tolerance, resolves the exact public URI and checks units, time spacing and HEALPix layout. It takes daily means over 768 equal-area cells and counts daily values strictly above 300 K before averaging. The mean over the 12 face means must agree with the global mean within `1e-10` K. The area percentage depends on grid resolution. This single simulation cannot measure population exposure.
- **ERA5 precipitation** uses [ERA5 total precipitation](https://doi.org/10.24381/cds.adbb2d47) via [DKRZ Waterpark](https://waterpark.dkrz.de/). The supplied table contains annual mean daily rates on 3,072 equal-area HEALPix cells for 1961–2020. Average cells equally within each latitude ring and weight annual rates by calendar days. This coarse grid has 63 latitudes and cannot resolve local extremes or seasons. Contains modified Copernicus Climate Change Service information, CC BY 4.0. The European Commission and ECMWF are not responsible for this use.

The previous monthly conversion remains excluded after 207 of 8,640 checks exceeded 0.05 mm/day. The new importer reverses Waterpark's documented conversion of the original metre accumulations and converts depths to mm. It checks daily means over 12 parent cells against hourly totals from 01 UTC through the following 00 UTC, following the [ECMWF accumulation conventions](https://confluence.ecmwf.int/spaces/CKB/pages/76414402/ERA5+data+documentation). It rebuilds entire years with any failing day using hourly data on the same fine grid. Both daily and monthly checks must then pass the same tolerance. The checks test aggregation consistency at parent resolution. They do not validate individual cells against observations. The table metadata records rebuilt years, errors, source chunks and hashes.

## Discovery and refresh

Open **Data → Browse datasets** and expand **GEMS · Public projects** or **GEMS · Public simulations**. Select a project or Waterpark simulation to filter available variables, models, frequencies and experiments. These are metadata queries to the public index. Counts refer to indexed objects. They do not establish access to private runs, compute nodes or job history. Plotting requires actual data in the workspace or a supported import.

The Datasets panel links to [CDS](https://cds.climate.copernicus.eu), [DKRZ STAC](https://swift.dkrz.de/v1/dkrz_7fa6baba-db43-4d12-a295-8e3ebb1a01ed/apps/stac-browser/index.html#/?.language=en), [CMIP7 REF](https://wcrp-cmip.org/cmip-phases/cmip7/rapid-evaluation-framework/#using_the_ref), [ESGF at ORNL](https://esgf-node.ornl.gov/search), [CMIP7 availability](https://www.climate-resource.com/tools/esm-model/cmip7-availability) and the [REF dashboard](https://dashboard.climate-ref.org). The searchable CMIP7 snapshot has 63 model and experiment pairs as of 15 December 2026. These are availability counts. The IFS-FESOM2 catalogue entries are metadata. The two 2023 series described above are bundled separately. Use the portals to verify current variables, licence, membership and access.

From the repository root, the first commands rebuild the snapshots. The last command is a separate diagnostic expected to fail on the audited snapshot.

```sh
uv run --python 3.12 scripts/index-nextgems.py
uv run --python 3.12 scripts/index-ncep.py
uv run --python 3.12 scripts/index-era5.py
uv run --python 3.12 scripts/index-era5-rain.py
python3 scripts/index-cmip7.py
uv run --python 3.12 scripts/index-era5.py --audit-precipitation
```

For a fresh upstream check, move the existing `prototype/.indra/figures/noaa.nc` or `prototype/.indra/era5/` cache aside. Review any changes before updating the pinned snapshot hashes in the single `prototype/service/figures.mjs` engine (all four kinds). Its protocol revisions are frozen constants so older receipts replay after refactors; bump a revision only when the arithmetic changes. The existing [EERIE workflow](eerie.md) maintains the ICON input. Run `npm test` and `npm run build` in `prototype/` before restarting. Keep old code and snapshots together to replay earlier results.
