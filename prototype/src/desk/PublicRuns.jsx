import React, { useState, useEffect } from "react";
import { scoped } from "../scope.mjs";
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

export function PublicRuns({ draft, projects = false }) {
  const [opened, show] = useState(false);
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
        if (!signal.aborted) (run ? load : setIndex)(data);
      })
      .catch(() => {
        if (!signal.aborted) fail("Catalogue unavailable. Reopen to retry.");
      });
    return () => controller.abort();
  }, [opened, run, endpoint]);
  const ready =
    run === "era5"
      ? examples.map
      : run === "ngc3028" || !run
        ? examples.gems
        : null;
  return (
    <details
      onToggle={(e) => show(e.currentTarget.open)}
      className={projects ? "dk-public-projects" : "dk-public-runs"}
    >
      <summary>GEMS · Public {projects ? "projects" : "simulations"}</summary>
      <p>
        {projects
          ? "Freva project metadata. Counts exclude personal collections."
          : "Waterpark metadata from DKRZ. Only prepared snapshots run locally."}{" "}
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
      {detail?.run === run && <Facets detail={detail} key={run} />}
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        (!index || (run && run !== detail?.run)) && (
          <p role="status">Reading GEMS…</p>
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
        href="https://gems.dkrz.de/databrowser/"
        target="_blank"
        rel="noreferrer"
      >
        Open GEMS Data Browser ↗
      </a>
    </details>
  );
}
