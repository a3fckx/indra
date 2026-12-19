import React, { useState } from "react";
import { Code2, Play, Download } from "lucide-react";
import { mutate } from "../client.mjs";
import { useQuery } from "./useQuery.mjs";
import { useSubmit } from "./useSubmit.mjs";
import { download } from "./download.mjs";
import { ResultFrame } from "./Widgets.jsx";
import { EarthMap } from "./EarthMap.jsx";

import { scoped } from "../scope.mjs";

function Bundle({ record, id }) {
  if (!record?.climateHash) return null;
  return (
    <a className="dk-link" href={scoped("/python-bundle/" + id)} download>
      Code + data (.zip)
    </a>
  );
}

export function useArtifact(turn) {
  const digest = turn?.python?.digest ?? turn?.figure?.render?.digest;
  return useQuery(
    digest ? "query($id:ID!){pythonArtifact(id:$id)}" : null,
    { id: turn?.id },
    { revision: digest },
  );
}

const problems = {
  empty: "No plotted data detected",
  no_values: "A line panel has no finite values",
  labels: "Labels or legends may overlap",
  x_ticks: "Horizontal tick labels may overlap",
  y_ticks: "Vertical tick labels may overlap",
  wide: "A label extends beyond the figure",
  blank: "The exported PNG is blank",
  unavailable: "Could not inspect the layout",
};
export function VisualNotes({ record }) {
  const issues = [...new Set(record?.visual?.flatMap((v) => v.issues) || [])];
  if (!issues.length) return null;
  return (
    <p role="status">
      Check the figure · {issues.map((i) => problems[i]).join(". ")}.
    </p>
  );
}

function Dataset({ record, id }) {
  const d = record.dataset;
  if (!d) return null;
  return (
    <details className="dk-snapshot">
      <summary>
        Dataset {id} · {d.rows.toLocaleString()} rows
        {d.start && " · " + d.start + " – " + d.end}
      </summary>
      <p>{d.note}</p>
      <p>
        <a href={d.url} target="_blank" rel="noreferrer">
          {d.spec.label}
        </a>{" "}
        · Retrieved {d.fetchedAt.slice(0, 10)}
      </p>
      <small>
        Use “Plot dataset {id}” in this project to reuse the saved table.
      </small>
      <p>{d.columns.join(" · ")}</p>
      <div className="dk-plot-links">
        <button
          type="button"
          className="dk-link"
          onClick={() =>
            download(
              "indra-" + id + ".csv",
              record.files["dataset.csv"],
              "text/csv",
            )
          }
        >
          Download CSV
        </button>
        <button
          type="button"
          className="dk-link"
          onClick={() =>
            download(
              "indra-" + id + "-source.json",
              JSON.stringify(d, null, 2),
              "application/json",
            )
          }
        >
          Source and checksums
        </button>
      </div>
    </details>
  );
}
function Output({ record, id, findings = false }) {
  const lines = record.output.trim().split("\n").filter(Boolean);
  const compact =
    findings &&
    lines.length > 0 &&
    lines.length <= 5 &&
    lines.every(
      (line) => line.length < 500 && !/^(?:\s|\[|\{|Traceback)/.test(line),
    );
  return (
    <div className="dk-python-result">
      {compact ? (
        <ul>
          {lines.map((line, i) => (
            <li key={i}>
              {line.replace(/^(?:FINDING \d+:|[-•]|\d+[.)])\s+/i, "")}
            </li>
          ))}
        </ul>
      ) : (
        record.output && <pre>{record.output}</pre>
      )}
      {record.error && <pre role="alert">{record.error}</pre>}
      {record.review && (
        <details>
          <summary>
            {record.review.status === "returned"
              ? "Second calculation and methods review"
              : "Specialist review incomplete"}
          </summary>
          {record.review.comment && <p>{record.review.comment}</p>}
          {record.review.output && (
            <>
              <small>Calculated separately using the same data</small>
              <pre>{record.review.output}</pre>
            </>
          )}
          {record.review.error && <pre role="alert">{record.review.error}</pre>}
          {record.review.code && (
            <details>
              <summary>Review code</summary>
              <pre>{record.review.code}</pre>
            </details>
          )}
        </details>
      )}
      <VisualNotes record={record} />
      {record.images.map((png, i) => (
        <figure key={i}>
          {record.domain === "earth-science" && !record.error && i === 0 ? <EarthMap record={record}/> : <img
            src={"data:image/png;base64," + png}
            alt={"Python output " + (i + 1) + " from " + id}
          />}
          <a
            download={"indra-" + id + "-" + (i + 1) + ".png"}
            href={"data:image/png;base64," + png}
          >
            Download PNG
          </a>
        </figure>
      ))}
    </div>
  );
}

export function PythonResult({ turn, ctx, notebook = false }) {
  const { data, error } = useArtifact(turn);
  const record = data?.pythonArtifact;
  if (!record) return <p role="status">{error || "Opening Python output…"}</p>;
  return (
    <ResultFrame
      title={
        turn.python.failed
          ? "Python error"
          : turn.python.title || "Python · " + turn.id
      }
      label="Python result"
    >
      <div className="dk-cell" data-id={turn.id}>
        <Output
          record={record}
          id={turn.id}
          findings={turn.model !== "Python"}
        />
        <div className="dk-plot-links">
          <button
            type="button"
            className="dk-link"
            onClick={() => ctx.navigate("desk/data/" + turn.id)}
          >
            <Code2 /> View code
          </button>
          <Bundle record={record} id={turn.id} />
          {notebook && (
            <button
              type="button"
              className="dk-link"
              onClick={() =>
                ctx.navigate("desk/chat/" + turn.threadId + "/" + turn.id)
              }
            >
              Source chat
            </button>
          )}
          {turn.python.attempts > 1 && <small>Two Python attempts</small>}
          {record.retried && <small>Retried model request</small>}
        </div>
        <Dataset record={record} id={turn.id} />
      </div>
    </ResultFrame>
  );
}

export function RunCell({
  ctx,
  thread,
  source,
  file,
  code,
  disabled,
  submitted,
  reuse,
}) {
  const [busy, submit] = useSubmit(ctx.act);
  const [reset, clear] = useState(false);
  const running = ctx.data.turns.some(
    (j) => j.threadId === thread && ["QUEUED", "RUNNING"].includes(j.state),
  );
  return (
    <div className="dk-run-cell">
      {thread &&
        ctx.data.turns.some(
          (j) =>
            j.threadId === thread &&
            j.python &&
            j.requestedBy === ctx.data.scope.user,
        ) && (
          <label>
            <input
              type="checkbox"
              checked={reset}
              onChange={(e) => clear(e.target.checked)}
            />{" "}
            Fresh session
          </label>
        )}
      <button
        type="button"
        className="dk-new"
        disabled={
          disabled ||
          ctx.offline ||
          busy ||
          !code.trim() ||
          running ||
          code.length > 24000
        }
        onClick={() =>
          submit(
            () =>
              mutate(
                "runPython",
                {
                  id: "ID",
                  reuse: "ID",
                  source: "ID",
                  file: "ID",
                  code: "String!",
                  reset: "Boolean",
                },
                { id: thread, reuse, source, file: file || null, code, reset },
              ),
            (job) => {
              submitted?.();
              ctx.navigate("desk/data/" + job.turn);
            },
          )
        }
      >
        <Play /> {busy || running ? "Running…" : "Run Python"}
      </button>
    </div>
  );
}

export function PythonCell({ turn, ctx, thread, draft, edit }) {
  const { data, error } = useArtifact(turn);
  const record = data?.pythonArtifact;
  const files = ctx.data.sourceLibrary.sources.filter((s) =>
    /\.csv$/i.test(s.title),
  );
  const [file, select] = useState(turn?.inputFile || "");
  const code = draft ?? record?.code ?? "";
  const id = turn?.threadId || thread;
  if (turn?.python && !record)
    return <p role="status">{error || "Opening cell…"}</p>;
  if (turn && !turn.python)
    return (
      <p role="status">
        {turn.error || (turn.state === "QUEUED" ? "Queued" : "Running Python…")}
      </p>
    );
  return (
    <section className="dk-code-panel" data-id={turn?.id || "new"}>
      <div className="dk-line">
        <strong>Python {turn && "· " + turn.id}</strong>
        {ctx.data.pythonEnabled && (
          <RunCell
            {...{ ctx, code, file, thread: id, source: turn?.inputTurn }}
            reuse={turn?.id}
            submitted={turn ? undefined : () => edit(undefined)}
          />
        )}
      </div>
      {record?.dataset && <Dataset record={record} id={turn.id} />}
      {files.length > 0 && !turn?.inputTurn && !record?.dataset && (
        <label>
          Project CSV
          <select
            aria-label="Project CSV"
            value={file}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">No CSV selected</option>
            {files.map((f) => (
              <option key={f.id} value={f.id}>
                {f.title}
              </option>
            ))}
          </select>
        </label>
      )}
      {record &&
        Object.keys(record.files)
          .filter((k) => /^table[2-5]\.csv$/.test(k))
          .map((name) => (
            <small key={name}>
              Additional input · <code>{name}</code>
            </small>
          ))}
      {turn?.inputTurn && (
        <small>
          Input · Saved plot {turn.inputTurn} as <code>data</code>
        </small>
      )}
      <textarea
        aria-label="Python code"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        value={code}
        maxLength={24000}
        placeholder={
          file
            ? "print(data.head())"
            : "# Run Python in this chat\nprint(rain().sizes)"
        }
        onChange={(e) => edit(e.target.value)}
      />
      <div className="dk-plot-links">
        {record && code === record.code && (
          <Bundle record={record} id={turn.id} />
        )}
        {record && code !== record.code && (
          <button
            type="button"
            className="dk-link"
            onClick={() => edit(undefined)}
          >
            Reset edits
          </button>
        )}
        <button
          type="button"
          className="dk-link"
          disabled={!code.trim()}
          onClick={() =>
            download(
              "indra-" + (turn?.id || "cell") + ".py",
              code,
              "text/x-python",
            )
          }
        >
          <Download /> Python (.py)
        </button>
        {record && (
          <button
            type="button"
            className="dk-link"
            onClick={() => ctx.navigate("desk/chat/" + id + "/" + turn.id)}
          >
            Source chat
          </button>
        )}
      </div>
      <small>
        Variables are private to your chat and expire after 10 idle minutes or
        when capacity is needed. Code and results are saved to this project.
      </small>
      <details>
        <summary>Available data and packages</summary>
        <p>
          Use <code>rain()</code> for the NCEP/NCAR annual grid (1961–2020),{" "}
          <code>mpi()</code> for simulated precipitation on the MPI-ESM1-2-LR
          grid (1961–2014 historical, 2015–2020 SSP2-4.5), <code>ifs()</code>{" "}
          for two IFS-FESOM2-SR monthly global temperature series in 2023,{" "}
          <code>era5()</code> for 2023 temperature cells,{" "}
          <code>nextgems()</code> for daily summaries or <code>eerie()</code>{" "}
          for monthly global temperatures.
        </p>
        <p>
          NumPy, pandas, xarray and Matplotlib are loaded as np, pd, xr and plt.
          SciPy is installed. Select a CSV to load it as <code>data</code>. The
          kernel is offline and allows 20 seconds per cell.
        </p>
      </details>
      {record && (
        <>
          <strong>
            {code === record.code ? "Saved output" : "Output before edits"} ·{" "}
            {turn.python.resumed ? "Continued session" : "New session"}
          </strong>
          <Output record={record} id={turn.id} />
          <details>
            <summary>Run record</summary>
            <p>
              Plan <code>{turn.python.plan}</code>
            </p>
            <p>
              Runtime <code>{record.image}</code>
            </p>
            {record.visual?.map((v, i) => (
              <p key={i}>
                Figure {i + 1} ·{" "}
                {v.issues.length
                  ? v.issues.map((x) => problems[x]).join(". ")
                  : "No layout issues detected"}
                {v.corrected.length > 0 &&
                  " · Adjusted " +
                    v.corrected.map((x) => x.replaceAll("_", " ")).join(", ")}
              </p>
            ))}
            {record.attempts
              .filter((a) => a.digest !== turn.python.plan)
              .map((a) => (
                <pre key={a.digest}>{a.code + "\n" + a.error}</pre>
              ))}
            <button
              type="button"
              className="dk-link"
              onClick={() =>
                download(
                  turn.id + ".json",
                  JSON.stringify(record, null, 2),
                  "application/json",
                )
              }
            >
              Download run record
            </button>
          </details>
        </>
      )}
    </section>
  );
}
