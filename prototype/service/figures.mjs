import { calculateGrid } from "./grid.mjs";
import { hash, read } from "./science.mjs";
import { shunya } from "./dsl/work.mjs";
import { confirmationIntent, figureIntent } from "./figure-intent.mjs";
import { compareEerie } from "./research-tools.mjs";

const sources = {
  icon: [
    "dkrz.json",
    "d6ff5830a994bed90549d210a3f25c19e17824aa66e17bb5440a70f8cb1f638a",
  ],
  map: [
    "era5.json",
    "4f194e45a8b3679ffe15e81e7c5466c33fcbedd7519ec55822ae7bf148be4fc1",
  ],
  rain: [
    "ncep.json",
    "79d4c644f5583e51f504286a5e426726311d2f283635480a816eb0b62294ac20",
  ],
  gems: [
    "nextgems.json",
    "26e6fed48ee537959da847280c167140a9eb5c8677000bcc0d4c9fd956825831",
  ],
};
// Freeze protocol revisions at the last arithmetic change so older receipts
// without packed rows still replay after refactors of this file.
const revision =
  "d252d6fa386a15d677ee4a4f423533559e0177449bf204e541df1178d51b55a1";
const gemsRevision =
  "c2356f9d0f4b68fd4525f55d09c3eda5035b666eebff6ecd3a983eed0fc5ab2d";
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const mean = (xs) => sum(xs) / xs.length;
const check = (ok, msg) => {
  if (!ok) throw Error(msg);
};
const format = (n) => n.toFixed(3);
const range = (x, y) => (x === y ? String(x) : x + "–" + y);

export function registerFigure(input, previous, offer) {
  const spec =
    figureIntent(input, previous) || confirmationIntent(input, offer);
  if (!spec || spec.issue) return spec;
  const { kind, years, unit, paper } = spec;
  if (kind === "gems") {
    const plan = {
      protocol: "indra.nextgems/1",
      revision: gemsRevision,
      kind,
      years,
      unit,
      source: sources.gems[1],
      file: sources.gems[0],
      coverage: "Complete calendar year",
      weighting: "768 equal-area HEALPix cells per day",
      operation: "Daily mean tas and percent of cells strictly above 300 K",
      tolerance: 1e-12,
    };
    return { plan, digest: hash(plan), paper };
  }
  const [file, source] = sources[kind];
  const plan = {
    protocol: "indra.figure/1",
    revision,
    kind,
    years,
    unit,
    file,
    source,
    coverage: "complete months only",
    weighting:
      kind === "icon"
        ? "one point per timestamp"
        : kind === "rain"
          ? "Gregorian day count, Gaussian quadrature"
          : "Gregorian day count, equal-area cells",
    operation:
      kind === "rain"
        ? "later minus earlier by latitude"
        : kind === "icon"
          ? "r3 minus r2 by month"
          : "annual mean by cell",
    tolerance: 1e-12,
  };
  return { plan, digest: hash(plan), paper };
}

function rainProfile(data, start, end) {
  const years = data.pr.filter(([y]) => y >= start && y <= end);
  const days = sum(years.map((r) => r[1]));
  check(
    years.length === end - start + 1 &&
      years.every(
        ([y, d, x], i) =>
          y === start + i &&
          d ===
            (new Date(Date.UTC(y, 1, 29)).getUTCMonth() === 1 ? 366 : 365) &&
          x.length === data.lat.length &&
          x.every(Number.isFinite),
      ),
    "Incomplete precipitation period",
  );
  return data.lat.map(
    (_, i) => (sum(years.map(([, d, x]) => d * x[i])) / days) * 86400,
  );
}

function rain(data, plan) {
  const [a, b, c, d] = plan.years;
  const first = rainProfile(data, a, b),
    second = rainProfile(data, c, d);
  const rows = data.lat.map((x, i) => [
    x,
    first[i],
    second[i],
    second[i] - first[i],
  ]);
  const global = (values) =>
    sum(values.map((v, i) => v * data.weights[i])) / sum(data.weights);
  const x = global(first),
    y = global(second);
  const peak = rows.reduce((best, row) =>
    Math.abs(row[3]) > Math.abs(best[3]) ? row : best,
  );
  const latitude =
    Math.abs(peak[0]).toFixed(1) + "°" + (peak[0] < 0 ? "S" : "N");
  check(
    Math.abs(global(rows.map((r) => r[3])) - (y - x)) < plan.tolerance,
    "Inconsistent area weighting",
  );
  const labels = [range(a, b), range(c, d)];
  return {
    title: "Zonal mean precipitation",
    labels,
    rows,
    columns: [
      "latitude_deg_north",
      ...labels.map((t) => t.replace("–", "_") + "_mm_day"),
      "change_mm_day",
    ],
    finding: `The largest absolute zonal change was at ${latitude} (${format(peak[3])} mm/day, later minus earlier). The area-weighted global mean was ${format(x)} mm/day in ${labels[0]} and ${format(y)} mm/day in ${labels[1]}.`,
    methods: `We used NOAA PSL NCEP/NCAR Reanalysis 1 monthly surface precipitation rate (prate) on a Gaussian grid. We converted kg m⁻² s⁻¹ to mm/day by multiplying by 86,400, weighted monthly means by calendar days and averaged over longitude at each latitude. We used Gaussian quadrature weights for global means.`,
    caption: `NCEP/NCAR precipitation by latitude, ${labels.join(" and ")}. The lower panel shows the later mean minus the earlier mean. Latitude increases northward.`,
    coverage: `${12 * (b - a + d - c + 2)} months · 94 latitudes · 192 longitudes`,
    limit:
      "Precipitation is model-derived in this reanalysis. Changes in observing systems can affect the comparison. These differences are descriptive, with no significance or attribution test.",
  };
}

function icon(data, plan) {
  compareEerie(data);
  const year = plan.years[0],
    offset = plan.unit === "K" ? 0 : 273.15;
  const months = data.series.map((s) =>
    s.rows.filter(([date]) => date.startsWith(year + "-")),
  );
  check(
    months.length === 2 &&
      months.every(
        (m) =>
          m.length === 12 &&
          m.every(
            ([date, t], i) =>
              Number(date.slice(5, 7)) === i + 1 && Number.isFinite(t),
          ),
      ),
    "Missing or duplicate ICON months",
  );
  const rows = months[0].map(([date, t], i) => {
    const a = t - offset,
      b = months[1][i][1] - offset;
    return [date.slice(0, 7), a, b, b - a];
  });
  const unit = plan.unit === "K" ? "K" : "degC";
  return {
    title: "Global 2 m air temperature · " + year,
    labels: ["r2i1p1f1", "r3i1p1f1"],
    rows,
    columns: ["month", "r2_" + unit, "r3_" + unit, "r3_minus_r2_K"],
    finding: `Across the 12 monthly timestamps in ${year}, the mean difference between ICON members (r3 minus r2) was ${format(mean(rows.map((r) => r[3])))} K.`,
    methods: `We paired monthly global 2 m air temperature (tas_gmean) by provider timestamp for two EERIE ICON-ESM-ER SSP2-4.5 simulations. Each timestamp contributes equally to the member comparison. ${offset ? "We subtracted 273.15 from kelvin to display °C." : "Values retain the original kelvin units."}`,
    caption: `Monthly global mean temperature for two ICON SSP2-4.5 members in ${year}. The lower panel shows r3 minus r2 in kelvin.`,
    coverage: "12 paired timestamps · 2 simulation members",
    limit:
      "These are scenario simulations. Two members cannot establish model accuracy or represent the full ensemble spread.",
  };
}

function temperature(data, plan) {
  const offset = plan.unit === "K" ? 0 : 273.15;
  let k = 0;
  const rows = data.lat.flatMap((lat, i) =>
    Array.from({ length: data.count[i] }, (_, j) => [
      lat,
      data.west[i] + (360 * j) / data.count[i],
      data.tas[k++] - offset,
    ]),
  );
  const values = rows.map((r) => r[2]);
  return {
    globalMean: mean(values),
    title: "Annual mean 2 m air temperature · 2023",
    labels: [],
    rows,
    columns: [
      "latitude_deg_north",
      "longitude_deg_east",
      "temperature_" + (offset ? "degC" : "K"),
    ],
    finding: `The 2023 global mean was ${format(mean(values))} ${plan.unit} across the ERA5 grid. Annual cell means ranged from ${format(Math.min(...values))} to ${format(Math.max(...values))} ${plan.unit}.`,
    methods: `We averaged 12 Copernicus ERA5 monthly 2 m temperatures (tas) using the number of days in each month. The 12,288 equal-area DKRZ HEALPix cells contribute equally to the global mean. ${offset ? "We converted kelvin to °C by subtracting 273.15." : "Values retain the original kelvin units."}`,
    caption: `ERA5 annual mean 2 m air temperature in 2023 (${plan.unit}). Rectangular bands approximate HEALPix cells for display. Coastlines from Natural Earth.`,
    coverage: "12 months · 12,288 cells · NSIDE 32",
    limit:
      "This coarsened reanalysis is a gridded estimate. A single year cannot establish a climate trend.",
  };
}

function gemsRows({ plan, digest }) {
  check(
    plan && plan.revision === gemsRevision && hash(plan) === digest,
    "NextGEMS plan or source changed",
  );
  const [file, source] = sources.gems;
  const raw = read(file);
  check(
    plan.file === file && plan.source === source && hash(raw) === source,
    "NextGEMS plan or source changed",
  );
  const packet = JSON.parse(raw);
  const year = plan.years[0];
  const days = packet.days.filter(([d]) => d.startsWith(year + "-"));
  const offset = plan.unit === "K" ? 0 : 273.15;
  const rows = days.map(([date, value, n], i) => {
    if (
      date !== new Date(Date.UTC(year, 0, i + 1)).toISOString().slice(0, 10) ||
      !Number.isFinite(value) ||
      !Number.isInteger(n) ||
      n < 0 ||
      n > 768
    )
      throw Error("Invalid NextGEMS day");
    return [date, value - offset, (n / 768) * 100];
  });
  if (
    rows.length !==
    (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86400000
  )
    throw Error("Incomplete NextGEMS year");
  const columns = [
    "date",
    plan.unit === "K" ? "tas_K" : "tas_degC",
    "area_above_300_K_percent",
  ];
  return {
    packet,
    days,
    rows,
    columns,
    offset,
    output: hash([digest, columns, rows]),
  };
}

// Reopen exactly the inputs registered before the queue ran. Reconstruct rows
// on demand so workspace polling and project history only carry receipts.
function calculate(registration) {
  if (registration.plan?.kind === "grid") return calculateGrid(registration);
  const { plan, digest } = registration;
  if (plan?.kind === "gems") {
    const { packet, days, rows, columns, offset, output } =
      gemsRows(registration);
    const peak = rows.reduce((a, b) => (a[2] >= b[2] ? a : b));
    return {
      rows,
      pairs: rows.map((r, i) => [days[i][1], offset, r[1]]),
      failure: "Saved NextGEMS figure differs from replay",
      fields: {
        output,
        columns,
        labels: ["Global mean", "Area above 300 K"],
        title: "NextGEMS ngc3028 · " + plan.years[0],
        coverage: rows.length + " days · 768 cells per day",
        methods:
          "We averaged daily 2 m air temperature over 768 equal-area HEALPix cells of the NextGEMS ngc3028 simulation. We counted cells strictly above 300 K on each day before spatial averaging.",
        finding:
          "The largest daily share above 300 K was " +
          peak[2].toFixed(3) +
          "% on " +
          peak[0] +
          " (first maximum).",
        caption:
          "Daily global temperature (" +
          plan.unit +
          ") and fraction of simulated area above 300 K (%) in " +
          plan.years[0] +
          ".",
        limit:
          "This is one simulation on a coarse grid. The threshold share depends on resolution and does not measure population exposure.",
        provenance: {
          source: "NextGEMS · DKRZ Waterpark",
          url: "https://waterpark.dkrz.de/",
          ids: [packet.plan.source],
          importPlan: packet.planDigest,
          hashes: packet.hashes,
        },
      },
    };
  }
  check(
    plan && plan.revision === revision && hash(plan) === digest,
    "Figure plan changed. Run the question again.",
  );
  const [file, source] = sources[plan.kind];
  const raw = read(file);
  check(
    plan.file === file && plan.source === source && hash(raw) === source,
    "Climate snapshot changed",
  );
  const data = JSON.parse(raw);
  const result = { rain, icon, map: temperature }[plan.kind](data, plan);
  check(
    result.rows.every((r) =>
      r.slice(plan.kind === "icon" ? 1 : 0).every(Number.isFinite),
    ),
    "Invalid plotted value",
  );
  const { rows, ...rest } = result;
  const provenance =
    plan.kind === "icon"
      ? {
          source: "EERIE · DKRZ",
          url: data.guide,
          ids: data.plan.ids,
          importPlan: data.planHash,
          hashes: data.series.map((x) => x.hashes),
        }
      : plan.kind === "rain"
        ? {
            source: "NCEP/NCAR Reanalysis 1 · NOAA PSL",
            url: "https://psl.noaa.gov/data/gridded/data.ncep.reanalysis.html",
            ids: [data.plan.source],
            importPlan: data.planDigest,
            hashes: data.hashes,
          }
        : {
            source: "Copernicus C3S · ERA5 via DKRZ",
            url: "https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels-monthly-means",
            ids: [data.plan.source],
            importPlan: data.planDigest,
            hashes: data.hashes,
          };
  const output = hash([digest, rest.columns, rows]);
  const pairs =
    plan.kind === "map"
      ? JSON.parse(read("era5.json")).tas.map((v, i) => [
          v,
          plan.unit === "K" ? 0 : 273.15,
          rows[i][2],
        ])
      : rows.map(([, a, b, d]) => [b, a, d]);
  return {
    rows,
    pairs,
    failure: "Saved figure differs from replay",
    fields: { ...rest, provenance, output },
  };
}

export async function runFigure(
  registration,
  signal,
  root = process.env.INDRA_SHUNYA_ROOT,
) {
  if (registration.issue) return { text: registration.issue };
  const { plan, digest, paper } = registration;
  const { pairs, fields, issue } = calculate(registration);
  if (issue) return { text: issue };
  let kernel = null;
  if (root && pairs) {
    kernel = await shunya(
      root,
      { kind: "figure", op: "sub", rows: pairs },
      signal,
    );
    check(
      kernel.matches === pairs.length,
      plan.kind === "gems"
        ? "NextGEMS temperature conversion check failed"
        : "Shunya disagrees with figure arithmetic",
    );
  }
  let receipt;
  if (plan.kind === "gems") {
    const { output, columns, ...rest } = fields;
    receipt = { plan, digest, output, columns, kernel, ...rest };
  } else receipt = { plan, digest, ...fields, kernel };
  const text = paper
    ? manuscript(receipt)
    : "- " + fields.finding + "\n- " + fields.limit;
  return { receipt, text };
}
export function manuscript(r) {
  return [
    "## Methods",
    r.methods,
    "## Results",
    r.finding,
    "## Figure 1",
    r.caption,
    "## Limitations",
    r.limit,
    "## Data",
    r.provenance.source,
    r.provenance.url,
    ...r.provenance.ids,
  ].join("\n\n");
}
export function figureData(receipt) {
  const { rows, fields, failure } = calculate(receipt);
  check(fields.output === receipt.output, failure);
  return rows;
}
