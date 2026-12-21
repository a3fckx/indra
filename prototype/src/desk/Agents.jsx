import React, { useState } from "react";
import {
  ChartNoAxesCombined,
  BookOpen,
  FilePenLine,
  Check,
  ArrowUpRight,
  Play,
  Square,
  SquareCheck,
  Pause,
  SlidersHorizontal,
  ChevronRight,
  ChevronDown,
  ListChecks,
  Telescope,
} from "lucide-react";
import {
  examples,
  figureExamples,
  sourceQuestions,
} from "../../service/figure-intent.mjs";
import { mutate } from "../client.mjs";
import { workQueue, graphSteps } from "./agent-work.mjs";
import "./agents.css";

const modes = [
  ["graph", "Graph", ChartNoAxesCombined],
  ["evidence", "Evidence", BookOpen],
  ["paper", "Paper", FilePenLine],
];

function Work({ ctx, tasks, open, review, all, busy, submit }) {
  const queue = workQueue(tasks, ctx.data, ctx.stream);
  if (!queue.length) return null;
  return (
    <section className="dk-work" aria-label="Project to-do list">
      {queue.slice(0, 3).map((i) => {
        const canPause = i.goal && i.owner === ctx.data.scope.user;
        const detail = [
          !i.status?.startsWith(i.label) && i.label,
          !i.manual && i.status,
          ...i.agents.map((a) => a.id + (a.done ? " done" : " working")),
        ]
          .filter(Boolean)
          .join(" · ");
        return (
          <div key={i.id} data-id={i.id} className="dk-work-item">
            {i.manual && (
              <button
                className="dk-link"
                type="button"
                disabled={busy}
                aria-label={"Complete task " + i.id}
                onClick={() =>
                  submit(() =>
                    mutate(
                      "respond",
                      { id: "ID!", action: "String!" },
                      { id: i.id, action: "resolve" },
                    ),
                  )
                }
              >
                <Square />
              </button>
            )}
            <button
              className="dk-work-open"
              type="button"
              onClick={() =>
                i.idea
                  ? ctx.navigate("desk/notebook/" + i.id)
                  : i.run && !i.manual
                    ? review(i.run)
                    : open(i.thread)
              }
            >
              <span title={i.title}>{i.title || i.id}</span>
              <small>{detail}</small>
              {!canPause && <ArrowUpRight aria-hidden="true" />}
            </button>
            {canPause && (
              <button
                className="dk-link"
                type="button"
                disabled={busy}
                aria-label={"Pause goal " + i.id}
                onClick={() =>
                  submit(() =>
                    mutate(
                      "manageGoal",
                      { id: "ID!", action: "String!" },
                      { id: i.id, action: "pause" },
                    ),
                  )
                }
              >
                <Pause />
              </button>
            )}
          </div>
        );
      })}
      <button className="dk-link" type="button" onClick={all}>
        All tasks <ChevronRight />
      </button>
    </section>
  );
}

export function FigureWork({ turn }) {
  const r = turn.figure;
  const steps = graphSteps(r.plan, turn.figureRequest?.paper);
  return (
    <details className="dk-work-receipt">
      <summary>Graph · {steps.length} steps completed</summary>
      {steps.map((s) => (
        <div key={s}>
          <Check />
          {s}
        </div>
      ))}
    </details>
  );
}

export function Agents({
  ctx,
  text,
  type,
  field,
  ask,
  tasks,
  selectThread,
  review,
  show,
  busy,
  submit,
  disabled,
  children,
}) {
  const { data } = ctx;
  const seed = data.scope?.seed;
  const [mode, select] = useState(
    seed?.purpose === "paper" ? "paper" : "graph",
  );
  const [chosen, pick] = useState(null);
  const kind = chosen || seed?.kind || "rain";
  const example = kind === seed?.kind ? seed.question : examples[kind];
  const query =
    mode === "graph"
      ? example
      : mode === "paper"
        ? example + " and draft the methods and results section"
        : sourceQuestions[kind];
  const [panel, setPanel] = useState(null);
  const writing = !!text.trim();
  const examplesOpen = !writing && panel === "examples";
  const tasksOpen = tasks.length > 0 && panel === "tasks";
  const ready = data.runtime.ready;
  const canRun = !disabled && !busy && ready && !data.paused;
  const profile = () => show({ kind: "researchProfile" });
  return (
    <div className="dk-agents">
      <div className="dk-line">
        <h1>What shall we investigate?</h1>
        {seed?.reviewWorks && (
          <button type="button" className="dk-link" onClick={profile}>
            <SlidersHorizontal />
            {seed.reviewWorks
              ? "Review ORCID"
              : seed.linked || seed.paperCount
                ? "Research profile"
                : "Connect GEMS or personalize"}
          </button>
        )}
      </div>
      {children}
      {(!writing || tasks.length > 0) && (
        <div className="dk-starters">
          {!writing && (
            <button
              type="button"
              aria-expanded={examplesOpen}
              onClick={() => setPanel(examplesOpen ? null : "examples")}
            >
              <Telescope /> Explore examples <ChevronDown />
            </button>
          )}
          {tasks.length > 0 && (
            <button
              type="button"
              aria-expanded={tasksOpen}
              onClick={() => setPanel(tasksOpen ? null : "tasks")}
            >
              <ListChecks /> To do · {tasks.length} <ChevronDown />
            </button>
          )}
        </div>
      )}
      {tasksOpen && (
        <Work
          {...{ ctx, tasks, review, busy, submit }}
          open={selectThread}
          all={() => show({ kind: "goals" })}
        />
      )}
      {examplesOpen && (
        <>
          <section className="dk-agent-sheet">
            <div
              className="dk-agent-modes"
              role="group"
              aria-label="Choose how to start"
            >
              {modes.map(([key, title, Icon]) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={key === mode}
                  onClick={() => select(key)}
                >
                  <Icon />
                  {title}
                </button>
              ))}
            </div>
            <div
              className="dk-example-grid"
              role="group"
              aria-label="Choose a shared dataset"
            >
              {figureExamples.map((item) => (
                <button
                  type="button"
                  key={item.kind}
                  className="dk-example-option"
                  aria-pressed={item.kind === kind}
                  onClick={() => pick(item.kind)}
                >
                  <strong>{item.label}</strong>
                  <span>{item.detail}</span>
                </button>
              ))}
            </div>
            {seed && !chosen && (
              <div className="dk-agent-pick">
                <small>{seed.reason}</small>
              </div>
            )}
            <button
              className="dk-agent-question"
              type="button"
              title="Edit in composer"
              onClick={() => {
                type(query);
                field.current.focus();
              }}
            >
              {query}
              <FilePenLine />
            </button>
            <div className="dk-line">
              <small>
                {data.paused
                  ? "Queue paused"
                  : !ready
                    ? "Agent setup needed"
                    : "Agent · Uses model credits"}
              </small>
              <button
                className="dk-new"
                type="button"
                disabled={!canRun}
                onClick={() => ask(query)}
              >
                <Play />
                Run once
              </button>
            </div>
          </section>
          {seed?.recent && (
            <button
              type="button"
              className="dk-link dk-agent-recent"
              onClick={() =>
                ctx.navigate("desk/notebook/plots/" + seed.recent.id)
              }
            >
              <SquareCheck />
              <span>Latest plot · {seed.recent.title}</span>
              <ArrowUpRight />
            </button>
          )}
        </>
      )}
    </div>
  );
}
