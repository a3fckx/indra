import { onlineExamples } from "../../service/dataset-intent.mjs";
import React from "react";
import {
  Brain,
  CalendarClock,
  Database,
  Files,
  NotebookPen,
  Plus,
  ChevronDown,
  Plug,
  ArrowUpRight,
} from "lucide-react";
import { chatTitle, activeState } from "./tasks.mjs";
import { savedPlots } from "./figure-export.mjs";
import { figureExamples, modelExamples } from "../../service/figure-intent.mjs";
import "./project-home.css";

function when(at) {
  if (!at) return "";
  const d = new Date(at),
    now = new Date();
  if (!Number.isFinite(+d)) return "";
  return d.toDateString() === now.toDateString()
    ? d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
    : d.toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
      });
}

// A local snapshot is executable. A catalogue pin is a search preference.
const available = (python) =>
  python ? [...modelExamples, ...figureExamples] : figureExamples;
export function PlotSources({ prepare, python, online = false }) {
  return (
    <div className="dk-plot-sources">
      {(online ? onlineExamples : available(python)).map(
        ({ kind, label, detail, question }) => (
          <button
            type="button"
            data-id={kind}
            key={kind}
            onClick={() => prepare(question)}
            title="Prepare an example in a new chat"
          >
            <span>
              {label}
              <small>{detail}</small>
            </span>
            <ArrowUpRight aria-hidden="true" />
          </button>
        ),
      )}
    </div>
  );
}

export function ProjectHome({
  data,
  project,
  workspace,
  history,
  selectThread,
  composer,
  control,
  prepare,
  open,
}) {
  const recent = history.filter(
    (t) =>
      !data.archivedChats?.includes(t.id) &&
      (t.id !== data.homeThread || t.messages.length),
  );
  const [expanded, setExpanded] = React.useState(false);
  const busy = new Set(
    data.turns.filter((t) => activeState(t.state)).map((t) => t.threadId),
  );
  const files = data.sourceLibrary.sources;
  const pins = data.myProfile?.datasets || [];
  const plots = savedPlots(data.turns).items;
  // Saved plots are newest first. Keep the latest verified output for each source.
  const used = [
    ...plots,
    ...data.turns
      .filter(
        (t) =>
          t.python?.title &&
          (t.python.plots || t.python.dataset) &&
          t.state === "COMPLETE",
      )
      .reverse(),
  ].filter(
    (t, i, items) =>
      items.findIndex(
        (row) =>
          (row.figure?.provenance.source ??
            row.python.dataset ??
            row.python.title) ===
          (t.figure?.provenance.source ?? t.python.dataset ?? t.python.title),
      ) === i,
  );
  const count =
    plots.length +
    data.turns.reduce((total, t) => total + (t.python?.plots || 0), 0);
  const scheduled = data.goals.filter((g) =>
    ["Scheduled", "Watching"].includes(g.status),
  );
  return (
    <section
      className="dk-project-home"
      aria-label="Project overview"
      data-id={project.id}
    >
      <header>
        <small>{workspace.name}</small>
        <h1>{project.name}</h1>
      </header>
      <div className="dk-start">{composer}</div>
      <section className="dk-recent" aria-label="Recent chats">
        <h2>Recent chats</h2>
        {(expanded ? recent : recent.slice(0, 8)).map((t) => {
          const at = t.messages.at(-1)?.at || t.branchOf?.at;
          const title = chatTitle(t, data);
          return (
            <button
              type="button"
              data-id={t.id}
              key={t.id}
              title={title}
              onClick={() => selectThread(t.id)}
            >
              <span>{title}</span>
              {busy.has(t.id) ? (
                <small>Running</small>
              ) : (
                <time dateTime={at}>{when(at)}</time>
              )}
            </button>
          );
        })}
        {recent.length > 8 && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "Show fewer chats" : "All chats · " + recent.length}
          </button>
        )}
        {!recent.length && (
          <p>Start a chat above to keep it in this project.</p>
        )}
      </section>
      <section className="dk-project-resources" aria-label="Project resources">
        <details>
          <summary>
            <Database />
            Datasets <small>{available(data.pythonEnabled).length} ready</small>
            <ChevronDown />
          </summary>
          {used.length > 0 && (
            <>
              <small>Used in this project</small>
              <div className="dk-plot-sources">
                {used.map(({ id, figure, python }) => (
                  <button
                    type="button"
                    key={id}
                    data-id={id}
                    onClick={() => open("data/" + id)}
                  >
                    <span>
                      {figure?.provenance.source ?? python.title}
                      <small>{figure?.title ?? "Python · " + id}</small>
                    </span>
                    <ArrowUpRight aria-hidden="true" />
                  </button>
                ))}
              </div>
              <small>Start a plot</small>
            </>
          )}
          <PlotSources prepare={prepare} python={data.pythonEnabled} />
          {data.publicSearchEnabled && data.pythonEnabled && (
            <>
              <small>Fetch public data</small>
              <PlotSources prepare={prepare} online />
            </>
          )}
          {pins.length > 0 && <small>Pinned catalogue entries</small>}
          {pins.map((id) => (
            <button
              key={id}
              type="button"
              data-id={id}
              onClick={() => control("datasets", id)}
            >
              {id}
            </button>
          ))}
          <button type="button" onClick={() => control("datasets")}>
            <Plus />
            Browse and pin datasets
          </button>
        </details>
        <div className="dk-files">
          <button type="button" onClick={() => control("sources")}>
            <Files />
            Project files <small>{files.length || ""}</small>
          </button>
          <button
            type="button"
            aria-label="Add a project file"
            onClick={() => control("sources", "add")}
          >
            <Plus />
            Add
          </button>
        </div>
        {files.map((f) => (
          <button
            className="dk-resource-file"
            type="button"
            key={f.id}
            data-id={f.id}
            onClick={() => control("sources", f.id)}
          >
            {f.title}
          </button>
        ))}
        <button type="button" onClick={() => control("notebook")}>
          <NotebookPen />
          Notebook{" "}
          <small>
            {count ? count + (count === 1 ? " plot" : " plots") : "Open"}
          </small>
        </button>
        <button type="button" onClick={() => control("profile")}>
          <Brain />
          Memory &amp; instructions{" "}
          <small>{data.myProfile.recall === false ? "Off" : "Edit"}</small>
        </button>
        {!data.scope.demo && (
          <button type="button" onClick={() => control("tasks")}>
            <CalendarClock />
            Scheduled <small>{scheduled.length || "Add"}</small>
          </button>
        )}
        <button type="button" onClick={() => open("connections")}>
          <Plug />
          Connections <small>Manage</small>
        </button>
      </section>
    </section>
  );
}
