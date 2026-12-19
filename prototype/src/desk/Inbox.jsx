import {
  CircleUserRound,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Clock3,
  ChevronRight,
  Circle,
  Inbox,
  Settings2,
  Sunrise,
  MessageCircle,
  Pause,
  Play,
  Activity,
  Puzzle,
} from "lucide-react";
import React, { useRef, useState, useEffect } from "react";
import { mutate, decide } from "../client.mjs";
import { method, unit } from "../controls.jsx";
import { tasksFor, taskGroups, chatTitle } from "./tasks.mjs";
import { ModelPicker } from "./ModelPicker.jsx";

export const zone = () =>
  Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
export const configure = (time, enabled, initialize = false) =>
  mutate(
    "configureBrief",
    {
      time: "String!",
      zone: "String!",
      enabled: "Boolean!",
      initialize: "Boolean",
    },
    { time, zone: zone(), enabled, initialize },
  );
export function Signal({ urgent = false, label }) {
  return (
    <span
      className={"dk-signal" + (urgent ? " urgent" : "")}
      role="img"
      aria-label={label}
      title={label}
    />
  );
}

// Commit only on release after deliberate horizontal travel. Scrolling,
// pointer cancellation and a changing plan all leave the decision untouched.
function Swipe({
  id,
  title,
  body,
  detail,
  inspect,
  yes,
  no,
  commit,
  busy,
  urgent = true,
  children,
}) {
  const drag = useRef(null);
  const [dx, move] = useState(0);
  const threshold = (el) => Math.max(74, el.clientWidth * 0.31);
  function reset() {
    drag.current = null;
    move(0);
  }
  function travel(e) {
    const from = drag.current;
    if (!from || e.pointerId !== from.pointer) return null;
    const x = e.clientX - from.x,
      y = e.clientY - from.y;
    if (Math.abs(y) > Math.max(12, Math.abs(x) * 0.65)) {
      reset();
      return null;
    }
    return x;
  }
  return (
    <div
      className="dk-swipe"
      data-id={id}
      data-direction={dx > 0 ? "right" : dx < 0 ? "left" : ""}
    >
      <span aria-hidden="true" className="dk-under">
        {dx > 0 ? <ArrowRight /> : <ArrowLeft />}
      </span>
      <section
        className="dk-choice"
        style={{ transform: "translateX(" + dx + "px)" }}
        onPointerDown={(e) => {
          if (
            busy ||
            !e.isPrimary ||
            e.button !== 0 ||
            e.target.closest("button,a,summary")
          )
            return;
          drag.current = {
            pointer: e.pointerId,
            x: e.clientX,
            y: e.clientY,
            id,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const x = travel(e);
          if (x !== null)
            move(
              Math.sign(x) *
                Math.min(Math.abs(x), threshold(e.currentTarget) + 12),
            );
        }}
        onPointerCancel={reset}
        onLostPointerCapture={reset}
        onPointerUp={(e) => {
          const x = travel(e);
          const ok =
            drag.current?.id === id &&
            !busy &&
            x !== null &&
            Math.abs(x) >= threshold(e.currentTarget);
          reset();
          if (ok) commit(x > 0);
        }}
      >
        <div className="dk-line">
          <small>
            {urgent && <Signal urgent label="Decision" />} {title}
          </small>
          {inspect && (
            <button className="dk-link" onClick={inspect}>
              Inspect <ArrowUpRight />
            </button>
          )}
        </div>
        <p>{body}</p>
        {children}
        <small>{detail}</small>
        <div className="dk-directions">
          <button disabled={busy} onClick={() => commit(false)}>
            <ArrowLeft />
            {no}
          </button>
          <span aria-hidden="true">Swipe</span>
          <button disabled={busy} onClick={() => commit(true)}>
            {yes}
            <ArrowRight />
          </button>
        </div>
      </section>
    </div>
  );
}
export function Idea({ s, save, busy, inspect }) {
  const idea = s.reviews?.find((r) => r.agent === "scientist");
  if (!idea) return null;
  const choice = s.ideaDecision;
  const urgent = !!s.assessment?.requestReview;
  const critique = s.reviews.find((r) => r.agent === "skeptic");
  if (choice)
    return (
      <small>
        {choice.pursue ? "Tracked as " + choice.task : "Set aside"} ·{" "}
        {choice.by}
      </small>
    );
  return (
    <Swipe
      key={s.ideaDigest}
      id={s.id}
      urgent={urgent}
      title={
        s.id + (urgent ? " · Track this check?" : " · Untested hypothesis")
      }
      body={urgent ? idea.stakes : idea.claim || idea.review}
      inspect={inspect}
      detail="Track adds a shared task. No experiment runs."
      yes="Track"
      no="Pass"
      busy={busy}
      commit={(pursue) =>
        save(() =>
          mutate(
            "reviewIdea",
            { id: "ID!", digest: "String!", pursue: "Boolean!" },
            { id: s.id, digest: s.ideaDigest, pursue },
          ),
        )
      }
    >
      {idea.claim && (
        <>
          {idea.evidence && <small>{idea.evidence}</small>}
          {urgent && <p>{idea.claim}</p>}
          <details>
            <summary>What would change this?</summary>
            {!urgent && <p>{idea.stakes}</p>}
            <p>{idea.check}</p>
            {inspect && critique && <p>{critique.review}</p>}
          </details>
        </>
      )}
    </Swipe>
  );
}
export function RunDecision({ r, busy, save, inspect, paused }) {
  const e = r.estimate,
    p = r.parameters;
  const expired = Date.now() >= Date.parse(e.expiresAt);
  if (expired || r.decision)
    return (
      <button className="dk-link" onClick={inspect}>
        {r.id} · {expired ? "Review expired plan" : "Review approved plan"}{" "}
        <ChevronRight />
      </button>
    );
  return (
    <Swipe
      key={r.estimate.id + r.planDigest}
      id={r.id}
      title={r.h + " · " + r.id + " · Local CPU"}
      body={r.claim}
      inspect={inspect}
      detail={
        <>
          {method(r)} · {12 * 4 ** p.zoom} vs 768 cells · tolerance{" "}
          {p.tolerance} {unit(r)}
          <br />
          {e.maxCoreSeconds} core-s · {e.maxChargeMinor / 100} {e.currency} ·{" "}
          {paused ? "Queue paused" : "Runs on approval"}
        </>
      }
      yes={paused ? "Queue" : "Approve"}
      no="Decline"
      busy={busy}
      commit={(allow) => save(() => decide(r, allow))}
    />
  );
}
export function Tasks({ ctx, data, close, open, review, show, save, busy }) {
  const items = tasksFor(ctx);
  const [notice, say] = useState("");
  const submit = (fn) => save(fn, () => say("Decision saved"));
  const jump = (run) => {
    close();
    review(run);
  };
  const titleOf = (item) => {
    const thread = data.threads.find((t) => t.id === item.thread.split("/")[0]);
    return thread ? chatTitle(thread, data) : "";
  };
  const groups = taskGroups(items);

  return (
    <div className="dk-inbox">
      <div className="dk-line">
        {!data.scope?.demo && (
          <button
            className="dk-link"
            onClick={() => show({ kind: "schedules", offer: {} })}
          >
            <CalendarClock />
            Set a goal
          </button>
        )}
        <button className="dk-link" onClick={() => show({ kind: "settings" })}>
          <Settings2 />
          Settings
        </button>
      </div>
      {ctx.stream?.stage && items.some((i) => i.id === ctx.stream.id) && (
        <div className="dk-workstream">
          <strong>Indra · {ctx.stream.stage}</strong>
        </div>
      )}
      {notice && <small role="status">{notice}</small>}
      {!items.length && (
        <div className="dk-empty">
          <Inbox />
          <h3>Nothing needs you</h3>
          <p>Ask a research question or set a goal when you want a watch.</p>
        </div>
      )}

      {groups.map((group) => (
        <section className="dk-group" key={group.key}>
          <div className="dk-line">
            <strong>{group.label}</strong>
            <small>{group.hint}</small>
          </div>
          {group.items.map((i) => {
            const r = i.run && ctx.runs.find((r) => r.id === i.run);
            if (i.idea)
              return (
                <Idea
                  key={i.id}
                  s={i.idea}
                  save={submit}
                  busy={busy}
                  inspect={() => {
                    close();
                    ctx.navigate("desk/notebook/" + i.id);
                  }}
                />
              );
            if (r && i.status === "Review plan")
              return (
                <RunDecision
                  key={r.id}
                  r={r}
                  busy={busy}
                  save={submit}
                  paused={data.paused}
                  inspect={() => jump(r.id)}
                />
              );
            const status = i.manual ? i.anchor || i.status : i.status;
            const context = titleOf(i);
            return (
              <div className="dk-todo" key={i.id} data-id={i.id}>
                {i.manual ? (
                  <button
                    className="dk-icon"
                    title="Complete task"
                    aria-label={"Complete task " + i.id}
                    disabled={busy}
                    onClick={() =>
                      save(
                        () =>
                          mutate(
                            "respond",
                            { id: "ID!", action: "String!" },
                            { id: i.id, action: "resolve" },
                          ),
                        () => say(i.id + " completed"),
                      )
                    }
                  >
                    <Circle />
                  </button>
                ) : (
                  <Signal label={status} />
                )}
                <button onClick={() => (i.run ? jump(i.run) : open(i.thread))}>
                  <small>
                    {status}
                    {context && context !== i.title
                      ? " · " + context.slice(0, 60)
                      : ""}
                  </small>
                  <span>{i.title}</span>
                </button>
                {i.goal && (
                  <button
                    aria-label="Manage schedule"
                    className="dk-icon"
                    onClick={() => show({ kind: "schedules" })}
                  >
                    <CalendarClock />
                  </button>
                )}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
export function Brief({ ctx, data, open, show, review, save, busy }) {
  const box = data.dailyBrief;
  const [index, select] = useState(0);
  const edition = box?.history[index];
  const date = edition?.date;
  const discussion =
    date &&
    data.turns.findLast(
      (j) =>
        j.briefDate === date &&
        j.requestedBy === data.scope?.user &&
        !data.archivedChats?.includes(j.threadId) &&
        ["COMPLETE", "QUEUED", "RUNNING"].includes(j.state),
    );
  useEffect(() => {
    if (box?.unread && index === 0)
      save(() => mutate("readBrief", { date: "String!" }, { date }));
  }, [date]);
  function go(i) {
    if (i.kind === "task") return show({ kind: "goals" });
    if (i.kind === "goal") return open(i.thread + "/" + i.id);
    if (i.kind === "run") review(i.id);
    else ctx.navigate("desk/notebook/" + i.id);
  }
  const sections = [
    ["study", "Simulation studies"],
    ["run", "Completed runs"],
    ["goal", "Agent updates"],
    ["task", "Follow-ups"],
    ["note", "Notebook"],
  ];
  return (
    <div className="dk-inbox">
      <div className="dk-line">
        {box?.history?.length ? (
          <select
            aria-label="Brief date"
            value={index}
            onChange={(e) => select(+e.target.value)}
          >
            {box.history.map((d, i) => (
              <option key={d.date} value={i}>
                {new Date(d.date + "T12:00:00").toLocaleDateString(undefined, {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                })}
              </option>
            ))}
          </select>
        ) : (
          <span />
        )}
        <button className="dk-link" onClick={() => show({ kind: "settings" })}>
          <Settings2 />
          {box?.enabled ? box.time : "Settings"}
        </button>
      </div>
      {!edition?.total && (
        <div className="dk-empty">
          <Sunrise />
          <h3>{edition ? "A quiet day" : "Your daily brief"}</h3>
          <p>
            {edition
              ? "No new research updates in this edition."
              : box?.enabled
                ? "Your first edition arrives at " +
                  box.time +
                  " · " +
                  box.zone +
                  "."
                : "Enable daily briefs in Settings."}
          </p>
        </div>
      )}
      {edition?.total > 0 && (
        <button
          className="dk-link"
          disabled={busy || (!discussion && !data.runtime.ready)}
          onClick={() =>
            discussion
              ? open(discussion.threadId + "/" + discussion.id)
              : save(
                  () => mutate("discussBrief", { date: "String!" }, { date }),
                  ({ threadId }) => open(threadId),
                )
          }
        >
          <MessageCircle />
          {discussion ? "Continue discussion" : "Discuss this brief"}{" "}
          <ArrowUpRight />
        </button>
      )}
      {sections.map(([kind, title]) => {
        const rows = edition?.items.filter((i) => i.kind === kind);
        return rows?.length ? (
          <section key={kind} className="dk-group">
            <h3>{title}</h3>
            {rows.map((i) => (
              <button
                key={i.id}
                data-id={i.id}
                className="dk-brief-row"
                onClick={() => go(i)}
              >
                <span>
                  <strong>{i.title}</strong>
                  <span>{i.detail}</span>
                </span>
                <ArrowUpRight />
              </button>
            ))}
          </section>
        ) : null;
      })}
      {edition?.total > 20 && (
        <small>Showing the latest 20 of {edition.total} updates.</small>
      )}
      <button className="dk-link" onClick={() => show({ kind: "goals" })}>
        Current tasks <ArrowRight />
      </button>
    </div>
  );
}
export function Settings({ ctx, data, show, close, save, busy, panel }) {
  const b = data.dailyBrief;
  const [time, setTime] = useState(b?.time || "08:00"),
    [on, enable] = useState(b?.enabled ?? true),
    [done, set] = useState(false);
  const t = panel.thread;
  const watching = data.watching.includes(t);
  return (
    <div className="dk-inbox">
      {ctx.data.scope && !ctx.preview && (
        <section className="dk-group">
          <div className="dk-line">
            <strong>Model</strong>
            <ModelPicker ctx={ctx} />
          </div>
          <small>
            Used for chat, source reviews and suggestions in this project.
            A personal model account key applies to foreground chats.
          </small>
        </section>
      )}
      <section className="dk-group">
        <button
          className="dk-group-title"
          onClick={() => show({ kind: "profile" })}
        >
          <CircleUserRound />
          <strong>Your profile</strong>
          <ChevronRight />
        </button>
        {!data.scope?.demo && (
          <button
            className="dk-group-title"
            onClick={() => show({ kind: "schedules" })}
          >
            <CalendarClock />
            <strong>Goals and schedules</strong>
            <ChevronRight />
          </button>
        )}
        <button
          className="dk-group-title"
          onClick={() => show({ kind: "timeline" })}
        >
          <Clock3 />
          <strong>Timeline</strong>
          <ChevronRight />
        </button>
        <button
          className="dk-group-title"
          onClick={() => {
            close();
            ctx.navigate("desk/plugins");
          }}
        >
          <Puzzle />
          <strong>Plugins and agents</strong>
          <ChevronRight />
        </button>
        <button
          className="dk-group-title"
          onClick={() => {
            close();
            ctx.navigate("desk/environment");
          }}
        >
          <Activity />
          <strong>Environment</strong>
          <ChevronRight />
        </button>
      </section>
      <form
        className="dk-group"
        onSubmit={(e) => {
          e.preventDefault();
          save(
            () => configure(time, on),
            () => set(true),
          );
        }}
      >
        <label className="dk-invite-toggle">
          <input
            type="checkbox"
            checked={on}
            onChange={(e) => {
              enable(e.target.checked);
              set(false);
            }}
          />
          Daily brief
        </label>
        <small>
          New findings, agent updates, tasks and notebook entries. Delivered
          here without extra model calls.
        </small>
        <button
          type="button"
          className="dk-link"
          onClick={() => {
            close();
            ctx.navigate("desk/brief");
          }}
        >
          Open daily brief <ArrowRight />
        </button>
        <div className="dk-line">
          <input
            type="time"
            required
            aria-label="Brief time"
            disabled={!on}
            value={time}
            onChange={(e) => {
              setTime(e.target.value);
              set(false);
            }}
          />
          <small>{zone()}</small>
        </div>
        <button className="dk-new" disabled={busy}>
          {done ? "Saved" : "Save schedule"}
        </button>
      </form>
      {!data.scope?.demo && (
        <section className="dk-group">
          <div className="dk-line">
            <strong>Project queue</strong>
            <button
              className="dk-link"
              disabled={busy}
              onClick={() =>
                save(() =>
                  mutate(
                    "pause",
                    { value: "Boolean!" },
                    { value: !data.paused },
                  ),
                )
              }
            >
              {data.paused ? <Play /> : <Pause />}
              {data.paused ? "Resume queue" : "Pause queue"}
            </button>
          </div>
          {t && (
            <button
              className="dk-link"
              disabled={busy}
              aria-pressed={watching}
              onClick={() =>
                save(() =>
                  mutate(
                    "watchResults",
                    { threadId: "ID!", enabled: "Boolean!" },
                    { threadId: t, enabled: !watching },
                  ),
                )
              }
            >
              {watching
                ? "Stop watching this chat"
                : "Watch new runs in this chat"}
            </button>
          )}
        </section>
      )}
    </div>
  );
}
