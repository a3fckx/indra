import { datasets } from "./eerie.mjs";
import { registerFigure } from "./figures.mjs";
import { examples, modelExamples } from "./figure-intent.mjs";
import { hash, read } from "./science.mjs";

// Read the same pinned input that a plot will use. Searching the broader
// catalogue separately prevents its records being treated as measured values.
export function checkSource(kind, pythonEnabled = false) {
  const ifs = kind === "ifs";
  if (!ifs && !examples[kind]) throw Error("Unknown figure source");
  let example = ifs ? null : examples[kind];
  const { plan } = registerFigure(example || examples.icon);
  if (hash(read(plan.file)) !== plan.source)
    throw Error("Local input differs from the registered snapshot");
  const info = {
    rain: "The built-in zonal rainfall preset uses [NCEP/NCAR Reanalysis 1](https://psl.noaa.gov/data/gridded/data.ncep.reanalysis.html), monthly surface `prate`. The snapshot covers 1961–2020. Monthly rates are converted to mm/day and weighted by days. Use one interval for a timeline, latitude–time heatmap or map, or two disjoint intervals for a comparison. The India region includes surrounding land and ocean.",
    map: "The available temperature map uses [ERA5](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels-monthly-means) monthly 2 m air temperature for 2023. ERA5 is a reanalysis combining observations with a weather model. This snapshot has no individual station measurements. The annual map weights the months by days.",
    gems: "The [DKRZ Waterpark](https://waterpark.dkrz.de/) snapshot has NextGEMS ngc3028 simulated daily 2 m temperature (`tas`). Complete years run from 2021 through 2024. The daily mean and the area above 300 K use 768 equal-area cells. This coarse simulation cannot establish population exposure.",
  };
  let source = plan.source;
  let text = info[kind];
  if (kind === "rain" && pythonEnabled)
    text +=
      "\n\nFor a model comparison, Python also has CMIP6 MPI-ESM1-2-LR precipitation (r1i1p1f1), historical through 2014 and SSP2-4.5 for 2015–2020.";

  if (kind === "icon" || ifs) {
    const d = datasets("EERIE IFS-FESOM");
    let coverage =
      "The [DKRZ EERIE index](" +
      d.guide +
      ") lists " +
      d.total +
      " IFS-FESOM2-SR records. Only catalogue metadata is available here for that model.";
    if (pythonEnabled) {
      const digest = hash(read("climate/ifs-2023.csv"));
      if (digest !== JSON.parse(read("climate/ifs-receipt.json")).csv_sha256)
        throw Error("IFS series differs from its registered snapshot");
      coverage =
        "Python has monthly global 2 m temperature for [EERIE IFS-FESOM2-SR](" +
        d.guide +
        "), two SSP2-4.5 simulations (r2 and r3) for 2023. The loaded series cannot support maps or precipitation plots.";
      if (ifs) {
        source = digest;
        example = modelExamples.find((e) => e.kind === "ifs").question;
      }
    }
    const local =
      "Indra has two EERIE ICON-ESM-ER SSP2-4.5 members (r2 and r3) with monthly global 2 m temperature (`tas_gmean`) for 2016–2030. These are simulations.";
    text = (ifs ? [coverage, local] : [local, coverage]).join("\n\n");
  }
  if (!text) throw Error("Unknown figure source");
  return { text, example, source, version: "indra.source/1" };
}
