import {
  useArtifact,
  PythonCell,
  PythonResult,
  RunCell,
} from "./PythonCell.jsx";
import React, { useRef, useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import { ClimateFigure } from "./ClimateFigure.jsx";
import { usePlotRows } from "./usePlotRows.mjs";
import {
  csv,
  plotBundle,
  plotName,
  plotPython,
  printPython,
  savedPlots,
} from "./figure-export.mjs";
import { download } from "./download.mjs";
import coast from "./coast.json";

function outputs(turns, requested) {
  const saved = savedPlots(turns, requested);
  const selected = new Set(saved.items);
  const items = turns
    .filter((j) => selected.has(j) || (j.python && j.state === "COMPLETE"))
    .reverse();
  return {
    items,
    turn: requested ? items.find((t) => t.id === requested) : items[0],
  };
}

function PlotPicker({ items, turn, choose }) {
  return (
    <select
      aria-label="Saved plot"
      value={turn.id}
      onChange={(e) => choose(e.target.value)}
    >
      {items.map(({ id, figure: r, python }) => (
        <option key={id} value={id}>
          {python
            ? python.title ||
              "Python · " +
                id +
                (python.failed
                  ? " · Error"
                  : python.plots
                    ? " · " +
                      python.plots +
                      " figure" +
                      (python.plots > 1 ? "s" : "")
                    : "")
            : r.title +
              " · " +
              (r.plan.kind === "rain" ? r.labels.join(" / ") : r.plan.unit)}
        </option>
      ))}
    </select>
  );
}

function MissingPlot({ navigate }) {
  return (
    <p role="alert">
      This plot is unavailable in this project.{" "}
      <button
        type="button"
        className="dk-link"
        onClick={() => navigate("desk/notebook")}
      >
        Open Notebook
      </button>
    </p>
  );
}

export function NotebookPlots({ ctx }) {
  const { page, navigate, data } = ctx;
  const [, , section, id] = page.split("/");
  const { items, turn } = outputs(data.turns, section === "plots" ? id : null);
  if (!turn)
    return section === "plots" ? <MissingPlot navigate={navigate} /> : null;
  return (
    <details
      className="dk-notebook-plots"
      open={!section || section === "plots"}
      data-id={turn.id}
    >
      <summary>
        {items.some((t) => t.python) ? "Saved plots and cells" : "Saved plots"}{" "}
        <span>{items.length}</span>
      </summary>
      <PlotPicker
        {...{ items, turn }}
        choose={(value) => navigate("desk/notebook/plots/" + value)}
      />
      {turn.python ? (
        <PythonResult key={turn.id} turn={turn} ctx={ctx} notebook />
      ) : (
        <ClimateFigure
          key={turn.id}
          turn={turn}
          navigate={navigate}
          inNotebook
        />
      )}
    </details>
  );
}

export function PlotData({ ctx, label, drafts, edit, thread }) {
  const { data, navigate, page } = ctx;
  const selected = page.split("/")[2];
  const { turn, items } = outputs(data.turns, selected);
  const active = data.turns.find(
    (t) =>
      t.id === selected && t.pythonPlan && !t.python && t.state !== "COMPLETE",
  );
  const draftKey = turn?.id || "new-" + (thread || "new");
  const cell =
    (selected === "new" && data.pythonEnabled) || turn?.python || active;
  return (
    <section className="dk-doc dk-plot-data">
      <div className="dk-line">
        <div>
          <small>{label}</small>
          <h1>Data</h1>
        </div>
        {data.pythonEnabled && selected !== "new" && (
          <button
            type="button"
            className="dk-link"
            onClick={() => navigate("desk/data/new")}
          >
            New Python cell
          </button>
        )}
        <button
          type="button"
          className="dk-link"
          onClick={() => navigate("desk/datasets")}
        >
          Browse datasets
        </button>
      </div>
      {turn && (
        <>
          <div className="dk-line">
            <PlotPicker
              {...{ items, turn }}
              choose={(value) => navigate("desk/data/" + value)}
            />
            <button
              type="button"
              className="dk-link"
              onClick={() => navigate("desk/notebook/plots/" + turn.id)}
            >
              {turn.python ? "Open in Notebook" : "View plot in Notebook"}
            </button>
          </div>
        </>
      )}
      {cell ? (
        <PythonCell
          key={draftKey}
          turn={turn || active}
          ctx={ctx}
          thread={thread}
          draft={drafts[draftKey]}
          edit={(v) => edit((all) => ({ ...all, [draftKey]: v }))}
        />
      ) : turn ? (
        <PythonPanel
          ctx={ctx}
          key={turn.id}
          turn={turn}
          draft={drafts[turn.figure.output]}
          edit={(value) =>
            edit((all) => ({ ...all, [turn.figure.output]: value }))
          }
        />
      ) : (
        <MissingPlot navigate={navigate} />
      )}
    </section>
  );
}

function PythonPanel({ ctx, turn, draft, edit }) {
  const { rows, error } = usePlotRows(turn);
  const [copied, setCopied] = useState(false);
  const [message, report] = useState("");
  const field = useRef(null);
  const r = turn.figure;
  const name = plotName(r);
  const artifact = useArtifact(turn);
  const original =
    artifact.data?.pythonArtifact?.code ??
    (r.render || ctx.data.pythonEnabled ? printPython(r) : plotPython(r));
  const code = draft ?? original;
  const changed = code !== original;
  async function copy() {
    report("");
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      field.current.select();
      report("Code selected. Copy it with your keyboard.");
    }
  }
  async function save() {
    report("");
    try {
      download(
        name + ".zip",
        await plotBundle(r, rows, coast, code),
        "application/zip",
      );
    } catch {
      report(
        "Could not package the plot. Download the individual files below.",
      );
    }
  }
  return (
    <section className="dk-code-panel" data-id={turn.id}>
      <div className="dk-line">
        <strong>
          {r.render || ctx.data.pythonEnabled ? "Matplotlib" : "Plotly"} ·
          Python {changed && "· Edited"}
        </strong>
        <div className="dk-buttons">
          {changed && (
            <button
              type="button"
              className="dk-link"
              onClick={() => {
                edit(undefined);
                setCopied(false);
                report("");
              }}
            >
              Reset
            </button>
          )}
          <button
            type="button"
            className="dk-link"
            onClick={copy}
            disabled={!code.trim()}
          >
            {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
          </button>
          <button
            type="button"
            className={ctx.data.pythonEnabled ? "dk-link" : "dk-new"}
            disabled={!rows || !code.trim()}
            onClick={save}
          >
            <Download /> Code + data
          </button>
          {ctx.data.pythonEnabled && (
            <RunCell
              ctx={ctx}
              thread={turn.threadId}
              source={turn.id}
              code={code}
              disabled={!rows}
            />
          )}
        </div>
      </div>
      <textarea
        key={r.output}
        ref={field}
        aria-label="Python code"
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        wrap="soft"
        value={code}
        onChange={(e) => {
          edit(e.target.value);
          setCopied(false);
          report("");
        }}
      />
      {message && <small role="status">{message}</small>}
      <small>
        {ctx.data.pythonEnabled
          ? "Run in the source chat to save a new result. The original plot stays unchanged."
          : changed
            ? "Edits stay in this tab until reload. Download to keep them. The saved plot stays unchanged."
            : "Unzip Code + data, install requirements.txt and run the Python file for offline Plotly HTML. Run print_figure.py for the original PDF."}
      </small>
      {error ? (
        <p role="alert">{error}</p>
      ) : rows ? (
        <>
          <div className="dk-plot-links">
            <button
              type="button"
              className="dk-link"
              disabled={!code.trim()}
              onClick={() => download(name + ".py", code, "text/x-python")}
            >
              Python (.py)
            </button>
            <button
              type="button"
              className="dk-link"
              onClick={() =>
                download(name + ".csv", csv(r.columns, rows), "text/csv")
              }
            >
              Data (.csv)
            </button>
            {(r.plan.kind === "map" || r.plan.view === "map") && (
              <button
                type="button"
                className="dk-link"
                onClick={() =>
                  download(
                    "coast.json",
                    JSON.stringify(coast),
                    "application/json",
                  )
                }
              >
                Coastlines (.json)
              </button>
            )}
          </div>
          <details>
            <summary>
              Plotted data <span>{rows.length.toLocaleString()} rows</span>
            </summary>
            <small>
              {r.provenance.source} · {r.coverage}
            </small>
            <div className="dk-table" tabIndex={0}>
              <table>
                <thead>
                  <tr>
                    {r.columns.map((col) => (
                      <th key={col}>{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 12).map((row, i) => (
                    <tr key={i}>
                      {row.map((v, j) => (
                        <td key={j}>{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length > 12 && (
              <small>First 12 rows. Download the CSV for all values.</small>
            )}
          </details>
        </>
      ) : (
        <p>Checking saved rows…</p>
      )}
    </section>
  );
}
