import React, { useState, useEffect } from "react";
import { scoped } from "../scope.mjs";
import { useQuery } from "./useQuery.mjs";
import { download } from "./download.mjs";
import cdsScript from "./era5-cds.py?raw";
import { examples } from "../../service/figure-intent.mjs";

const labels = (items) => items.map((e) => e.value).join(", ");
function Facets({ detail }) {
  const [filter, setFilter] = useState("");
  const groups = [
    ["Variables", detail.variables],
    ["Models", detail.models],
    ["Experiments", detail.experiments],
    ["Frequencies", detail.frequencies],
  ];
  const shown = groups
    .map(([name, items]) => [
      name,
      items.filter((x) =>
        x.value.toLowerCase().includes(filter.trim().toLowerCase()),
      ),
    ])
    .filter(([, items]) => items.length);
  return (
    <>
      <input
        type="search"
        aria-label="Filter catalogue results"
        placeholder="Filter variables, models or experiments"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      {shown.length === 0 && <p>No matching names in this selection.</p>}
      {shown.map(([name, items]) => (
        <p key={name}>
          {name} · {labels(items.slice(0, 32))}
          {items.length > 32 &&
            " … " + (items.length - 32) + " more. Filter to narrow the list."}
        </p>
      ))}
    </>
  );
}

const fields = [
  ["variable", "Variable", "variables"],
  ["experiment", "Experiment", "experiments"],
  ["model", "Model", "models"],
  ["time_frequency", "Frequency", "frequencies"],
];

function FrevaSelection({ detail, draft, ctx, era5 }) {
  const [filters, select] = useState(() => {
    if (!era5 || detail.run !== "waterpark") return {};
    const preset = {
      variable: "tas",
      experiment: "era5",
      time_frequency: "mon",
    };
    return fields.every(
      ([key, , name]) =>
        !preset[key] || detail[name].some(({ value }) => value === preset[key]),
    )
      ? preset
      : {};
  });
  const [year, setYear] = useState("2023");
  const { data, error } = useQuery("{plugins}");
  const enabled = data?.plugins?.domains?.some(
    (p) => p.id === "earth-science" && p.status === "ENABLED",
  );
  const parameters = fields
    .filter(([key]) => filters[key])
    .map(([key, label]) => label.toLowerCase() + " " + filters[key]);
  const selection = ["project " + detail.run, ...parameters].join(", ");
  const monthly =
    detail.run === "waterpark" &&
    filters.time_frequency === "mon" &&
    filters.variable;
  const request =
    "Search live DKRZ Freva for " +
    selection +
    ". " +
    (monthly
      ? "Inspect the matching public grids. If supported, plot monthly global means for " +
        year +
        " using equal-area cells and report the source and units."
      : "Report the indexed count, available data and access requirements. Use metadata only.");
  return (
    <>
      <div className="dk-freva-fields">
        {fields.map(([key, label, name]) => (
          <label key={key}>
            {label}
            <select
              value={filters[key] || ""}
              onChange={(e) => select({ ...filters, [key]: e.target.value })}
            >
              <option value="">Any</option>
              {detail[name].map(({ value }) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {monthly && (
        <label>
          Analysis year
          <input
            type="number"
            min="1000"
            max="9999"
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
        </label>
      )}
      <p>Indra checks the selected combination when you send the request.</p>
      {error ? (
        <p role="alert">Could not check Earth Science access.</p>
      ) : !ctx.data.pythonEnabled || !ctx.data.publicSearchEnabled ? (
        <p>Chat requests require Python and public imports in this project.</p>
      ) : !data ? (
        <p role="status">Checking Earth Science access…</p>
      ) : !enabled ? (
        <button
          type="button"
          className="dk-link"
          onClick={() => ctx.navigate("desk/plugins")}
        >
          Enable Earth Science in Plugins
        </button>
      ) : (
        <button
          type="button"
          className="dk-new"
          disabled={!!monthly && !/^[1-9][0-9]{3}$/.test(year)}
          onClick={() => draft(request)}
        >
          {monthly ? "Draft analysis" : "Draft catalogue search"}
        </button>
      )}
    </>
  );
}

export function Copernicus({ expanded = false }) {
  return (
    <details open={expanded}>
      <summary>Copernicus CDS and Earthkit</summary>
      <p>
        Download a Python example for monthly ERA5 2 m temperature. It previews
        the request, retrieves GRIB with your own CDS account or opens a local
        file with Earthkit.
      </p>
      <p>
        For downloads, follow the{" "}
        <a
          href="https://cds.climate.copernicus.eu/how-to-api"
          target="_blank"
          rel="noreferrer"
        >
          CDS setup guide ↗
        </a>{" "}
        and accept the{" "}
        <a
          href="https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels-monthly-means?tab=download"
          target="_blank"
          rel="noreferrer"
        >
          dataset terms ↗
        </a>
        . Keep your key out of chat.
      </p>
      <code>uv run era5-cds.py --help</code>
      <div className="dk-buttons">
        <button
          type="button"
          className="dk-link"
          onClick={() => download("era5-cds.py", cdsScript)}
        >
          Download Python
        </button>
        <a href="https://earthkit.ecmwf.int/" target="_blank" rel="noreferrer">
          Earthkit ↗
        </a>
      </div>
    </details>
  );
}

export function PublicRuns({ draft, projects = false, ctx, era5 = false }) {
  const [opened, show] = useState(era5);
  const [run, choose] = useState("");
  const [index, setIndex] = useState(null);
  const [detail, load] = useState(null);
  const [error, fail] = useState("");
  const endpoint = projects ? "/public-projects" : "/public-runs";
  useEffect(() => {
    if (!opened) return;
    const controller = new AbortController();
    const { signal } = controller;
    fail("");
    load(null);
    fetch(scoped(endpoint + (run ? "/" + encodeURIComponent(run) : "")), {
      signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (signal.aborted) return;
        if (run) load(data);
        else {
          setIndex(data);
          if (era5 && !index && data.runs.some((p) => p.value === "waterpark"))
            choose("waterpark");
        }
      })
      .catch(() => {
        if (!signal.aborted) fail("Catalogue unavailable. Reopen to retry.");
      });
    return () => controller.abort();
  }, [opened, run, endpoint, era5]);
  const ready =
    run === "era5"
      ? examples.map
      : run === "ngc3028" || !run
        ? examples.gems
        : null;
  return (
    <details
      open={opened}
      onToggle={(e) => show(e.currentTarget.open)}
      className={projects ? "dk-public-projects" : "dk-public-runs"}
    >
      <summary>
        {projects ? "Freva · Public projects" : "GEMS · Public simulations"}
      </summary>
      <p>
        {projects
          ? "Choose waterpark for public monthly grids. Other projects list data locations."
          : "Explore Waterpark simulations and prepare a saved example."}{" "}
        Counts refer to indexed objects.
      </p>
      {index && (
        <>
          <label>
            {projects ? "Project" : "Simulation ID"}
            <select value={run} onChange={(e) => choose(e.target.value)}>
              <option value="">
                All {index.runs.length} {projects ? "projects" : "simulations"}
              </option>
              {index.runs.map((item) => (
                <option value={item.value} key={item.value}>
                  {item.value} · {item.count.toLocaleString()}
                </option>
              ))}
            </select>
          </label>
          {!run && (
            <p>
              {index.total.toLocaleString()} objects ·{" "}
              {projects ? labels(index.runs) : labels(index.experiments)}
            </p>
          )}
        </>
      )}
      {detail?.run === run &&
        (projects ? (
          <FrevaSelection
            key={run}
            detail={detail}
            draft={draft}
            ctx={ctx}
            era5={era5}
          />
        ) : (
          <Facets detail={detail} key={run} />
        ))}
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        (!index || (run && run !== detail?.run)) && (
          <p role="status">Reading {projects ? "Freva" : "GEMS"}…</p>
        )
      )}
      {!projects &&
        (ready ? (
          <button
            type="button"
            className="dk-link"
            onClick={() => draft(ready)}
          >
            Prepare {run === "era5" ? "ERA5 map" : "ngc3028 daily plot"} · 2023
          </button>
        ) : (
          <p>Metadata only · No local plot for this simulation.</p>
        ))}
      <a
        href={
          projects
            ? "https://freva.dkrz.de/databrowser/"
            : "https://gems.dkrz.de/databrowser/"
        }
        target="_blank"
        rel="noreferrer"
      >
        Open {projects ? "Freva" : "GEMS"} Data Browser ↗
      </a>
    </details>
  );
}
