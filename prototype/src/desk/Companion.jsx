import { ResearchProfile } from "./ResearchProfile.jsx";
import { figureIntent } from "../../service/figure-intent.mjs";
import { signOut } from "./ModelPicker.jsx";
import { useQuery } from "./useQuery.mjs";
import { Timeline } from "./Timeline.jsx";
import { PanelDialog } from "./Widgets.jsx";
import { Tasks, Settings } from "./Inbox.jsx";
import { locationOf } from "./Project.jsx";
import React, { useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  CircleUserRound,
  Clock3,
  Database,
  MessageCircle,
  Pause,
  Play,
  ScanSearch,
  Sparkles,
} from "lucide-react";
import { mutate } from "../client.mjs";
import { chatIndex, searchableChats } from "./search.mjs";

const titles = {
  timeline: "Timeline",
  search: "Search project",
  profile: "Your profile",
  researchProfile: "Research profile",
  goals: "Tasks",
  settings: "Settings",
  schedules: "Goals and schedules",
  learn: "Learn from this reply",
};
export function Companion({ panel, show, ctx, selectThread, review }) {
  const dialog = useRef(null);
  const [error, fail] = useState(""),
    [busy, lock] = useState(false);
  const close = () => show(null);
  const open = (id) => {
    close();
    selectThread(id);
  };
  async function save(request, next) {
    if (busy) return;
    lock(true);
    fail("");
    try {
      const result = await request();
      await ctx.act(async () => {});
      next?.(result);
    } catch (e) {
      fail(e.message);
    } finally {
      lock(false);
    }
  }
  const props = {
    ctx,
    review,
    data: ctx.data,
    close,
    save,
    busy,
    open,
    show,
    panel,
  };
  const View = {
    timeline: Timeline,
    search: Find,
    profile: Profile,
    researchProfile: ResearchProfile,
    goals: Tasks,
    settings: Settings,
    schedules: Goals,
    learn: Learn,
  }[panel.kind];
  return (
    <PanelDialog
      dialog={dialog}
      title={titles[panel.kind]}
      className="dk-feedback dk-companion"
      onClose={close}
      closeLabel="Close panel"
    >
      {["profile", "researchProfile"].includes(panel.kind) && (
        <button
          type="button"
          className="dk-link"
          onClick={() =>
            window.history.state?.indraPanel ? window.history.back() : close()
          }
        >
          <ArrowLeft />
          Back
        </button>
      )}
      <View {...props} />
      {error && (
        <p className="dk-error" role="alert">
          {error}
        </p>
      )}
    </PanelDialog>
  );
}
function Learn({ panel, busy, save, show }) {
  const [note, write] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(
          () =>
            mutate(
              "learnReply",
              { turnId: "ID!", note: "String!" },
              { turnId: panel.id, note },
            ),
          () => show({ kind: "profile" }),
        );
      }}
    >
      <blockquote>{panel.text.slice(0, 200)}</blockquote>
      <label htmlFor="lesson">What should Indra repeat or change?</label>
      <textarea
        data-first
        id="lesson"
        rows={3}
        value={note}
        onChange={(e) => write(e.target.value)}
        maxLength={320}
        placeholder="Lead with the result and include uncertainty."
      />
      <p>
        Indra will use this answer, your note and your current skill to draft an
        update. Review it before it applies.
      </p>
      <button className="dk-new" disabled={busy}>
        <Sparkles />
        Draft skill
      </button>
    </form>
  );
}
function Profile({ data, save, close, busy, show }) {
  const p = data.myProfile;
  const [
    { displayName = "", depth, skill, specialist, version, recall = true },
    edit,
  ] = useState(p);
  const update = (changes) => edit((old) => ({ ...old, ...changes }));
  const coach = p.coach;
  const pending = ["RUNNING", "QUEUED"].includes(coach?.state);
  return (
    <>
      <div className="dk-identity">
        <CircleUserRound />
        <div>
          <strong>{data.scope.user}</strong>
          <small>Personal settings for this project</small>
        </div>
      </div>
      {data.scope.seed && (
        <button
          type="button"
          className="dk-link"
          onClick={() => show({ kind: "researchProfile" })}
        >
          Research profile · GEMS, papers and device
        </button>
      )}
      {pending && (
        <p role="status">
          Drafting your skill in the background. You can close this window.
        </p>
      )}
      {coach?.state === "FAILED" && (
        <p role="alert">Draft failed. Your current skill is unchanged.</p>
      )}
      {coach?.draft && (
        <section>
          <strong>Suggested update</strong>
          <div className="dk-draft">{coach.draft}</div>
          <button
            className="dk-link"
            onClick={() => update({ skill: coach.draft })}
          >
            <Check />
            Use draft below
          </button>
        </section>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(
            () =>
              mutate(
                "setPreferences",
                {
                  displayName: "String",
                  depth: "String!",
                  recall: "Boolean!",
                  skill: "String!",
                  specialist: "Boolean!",
                  version: "Int!",
                },
                { displayName, depth, skill, specialist, version, recall },
              ),
            close,
          );
        }}
      >
        <label htmlFor="displayName">Display name</label>
        <input
          id="displayName"
          maxLength={60}
          value={displayName}
          placeholder={data.scope.user.split("@")[0]}
          onChange={(e) => update({ displayName: e.target.value })}
        />
        <label htmlFor="depth">Answer length</label>
        <select
          id="depth"
          value={depth}
          onChange={(e) => update({ depth: e.target.value })}
        >
          {["Auto", "Brief", "Detailed"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <label className="dk-invite-toggle">
          <input
            type="checkbox"
            checked={recall}
            onChange={(e) => update({ recall: e.target.checked })}
          />
          Use related chats in this project
        </label>
        <small>
          Indra can quote project chats in replies. Archived chats are excluded
          from new searches.
        </small>
        <label htmlFor="skill">Personal skill</label>
        <textarea
          id="skill"
          maxLength={600}
          rows={5}
          placeholder="How should Indra work with you?"
          value={skill}
          onChange={(e) => update({ skill: e.target.value })}
        />
        <label className="dk-invite-toggle">
          <input
            type="checkbox"
            disabled={!skill.trim()}
            checked={!!skill.trim() && specialist}
            onChange={(e) => update({ specialist: e.target.checked })}
          />
          Add a personal source reviewer
        </label>
        <p>
          This adds an agent to source searches and uses extra credits.
          Preferences go to the model. Anyone with access to this project can
          read replies.
        </p>
        <div className="dk-line">
          <button disabled={busy || pending} className="dk-new">
            Save profile
          </button>
          <button
            type="button"
            className="dk-link"
            onClick={() =>
              update({ depth: "Auto", skill: "", specialist: false })
            }
          >
            Reset
          </button>
        </div>
        {coach?.draft && (
          <small>
            Saving keeps the text in Personal skill and clears the suggested
            update.
          </small>
        )}
      </form>
      {data.scope.browserSession && (
        <section>
          <button type="button" className="dk-link" onClick={signOut}>
            Sign out
          </button>
          <p>
            This signs you out of all apps in this Cloudflare Access account.
            Local forks stay in this browser.
          </p>
        </section>
      )}
    </>
  );
}
function Goals({ data, busy, save, open, panel }) {
  const [text, write] = useState(panel.offer?.text || ""),
    [cadence, set] = useState(panel.offer?.cadence || "once");
  const figure = cadence === "once" && figureIntent(text);
  return (
    <>
      <small>
        {locationOf(data).label} ·{" "}
        {data.paused ? "Queue paused" : figure ? "Indra figures" : "Agent"}
      </small>
      <details open={!!panel.offer || !data.goals.length}>
        <summary>New goal</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save(
              () =>
                mutate(
                  "startGoal",
                  { text: "String!", cadence: "String!" },
                  { text, cadence },
                ),
              (g) => open(g.threadId),
            );
          }}
        >
          <label htmlFor="goal">Research goal</label>
          <textarea
            data-first
            id="goal"
            required
            rows={3}
            maxLength={1200}
            placeholder="Compare EERIE runs and flag new evidence."
            value={text}
            onChange={(e) => write(e.target.value)}
          />
          <div className="dk-line">
            <select
              aria-label="Repeat"
              value={cadence}
              onChange={(e) => set(e.target.value)}
            >
              <option value="once">Run once</option>
              <option value="chats">On new chat questions</option>
              <option value="changes">On project changes</option>
              <option value="daily">Every day</option>
              <option value="weekly">Every week</option>
            </select>
            <button
              className="dk-new"
              disabled={
                busy || !text.trim() || (!figure && !data.runtime.ready)
              }
            >
              <Play />
              Start goal
            </button>
          </div>
          <small>
            {cadence === "chats" &&
              "Reviews new questions in shared project chats. Posts at most one update cycle per hour. "}
            {cadence === "changes" &&
              "Checks new notebook entries, sources and completed runs. Groups changes into at most one follow-up per hour. "}
            {figure ? (
              figure.issue ||
              "Runs once on local data and saves the plot in Notebook. No model credits required."
            ) : (
              <>
                Starts now. Up to three steps per run plus source reviewers.
                Uses model credits.
                {cadence !== "once" ? " Repeats until paused." : ""} Requires
                the Mac to stay online.
              </>
            )}
          </small>
        </form>
      </details>
      {data.goals.map((g) => {
        const active = ["Running", "Scheduled"].includes(g.status);
        const action = active ? "pause" : "run";
        return (
          <section key={g.id}>
            <button className="dk-goal-title" onClick={() => open(g.threadId)}>
              {g.text}
              <ArrowUpRight />
            </button>
            <small>
              {g.owner} ·{" "}
              {g.cadence === "chats"
                ? "On new chat questions"
                : g.cadence === "changes"
                  ? "On project changes"
                  : g.cadence}
            </small>
            <div className="dk-line">
              <span>
                <Clock3 />
                {["changes", "chats"].includes(g.cadence) &&
                g.status === "Scheduled"
                  ? "Watching"
                  : g.status}
                {g.status === "Running" ? " · Step " + g.step : ""}
                {g.next && !["changes", "chats"].includes(g.cadence)
                  ? " · " + new Date(g.next).toLocaleString()
                  : ""}
              </span>
              {data.scope.user === g.owner && (
                <button
                  className="dk-link"
                  disabled={busy}
                  onClick={() =>
                    save(() =>
                      mutate(
                        "manageGoal",
                        { id: "ID!", action: "String!" },
                        { id: g.id, action },
                      ),
                    )
                  }
                >
                  {active ? (
                    <>
                      <Pause />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play />
                      {g.cadence === "once" ? "Run again" : "Resume"}
                    </>
                  )}
                </button>
              )}
            </div>
          </section>
        );
      })}
    </>
  );
}
function Find({ ctx, close, data, open, save, busy, panel }) {
  const [q, type] = useState(panel.query || ""),
    [selected, select] = useState(0);
  const find = useMemo(
    () => chatIndex(searchableChats(data)),
    [data.threads, data.archivedChats, data.myProfile?.recall],
  );
  const question = q.trim();
  const matches = useMemo(() => find(question), [find, question]);
  const { data: result, error } = useQuery(
    question &&
      "query($q:String!){searchSources(question:$q) datasets(question:$q)}",
    { q: question },
    { delay: 180 },
  );
  const { data: semantic, error: mapError } = useQuery(
    question && "query($q:String!){researchMap(question:$q)}",
    { q: question },
    { delay: 340 },
  );
  const mapped = semantic?.researchMap;
  const searching = (!result && !error) || (!mapped && !mapError);
  const catalog = result?.datasets;
  const rows = matches.map((m) => ({
    Icon: MessageCircle,
    label: m.title,
    body: m.excerpt,
    go: () => open(m.thread + (m.target ? "/" + m.target : "")),
  }));
  const shown = new Set(matches.map((m) => m.thread));
  for (const h of [
    ...(mapped?.hits || []),
    ...(result?.searchSources?.hits.slice(0, 5) || []),
  ]) {
    const target = h.studyId || h.runId || (/^N\d+$/.test(h.id) ? h.id : null);
    const key = h.thread || target || h.digest;
    if (shown.has(key)) continue;
    shown.add(key);
    const go = target
      ? () => {
          close();
          ctx.navigate("desk/notebook/" + target);
        }
      : h.thread
        ? () => open(h.thread + (h.target ? "/" + h.target : ""))
        : undefined;
    rows.push({
      Icon: h.thread ? MessageCircle : BookOpen,
      label: h.title,
      body: h.quote,
      go,
      url: go ? undefined : h.url,
    });
  }
  if (catalog && (catalog.terms.length || /eerie|dkrz|dataset/i.test(question)))
    for (const d of catalog.items.slice(0, 4))
      rows.push({
        Icon: Database,
        label: d.id,
        body: d.loaded ? "Loaded dataset" : "DKRZ catalog",
        url: d.url,
      });
  return (
    <>
      <div className="dk-find">
        <ScanSearch />
        <input
          data-first
          type="search"
          aria-label="Search project"
          placeholder="Chats, sources and datasets"
          value={q}
          maxLength={120}
          onChange={(e) => {
            type(e.target.value);
            select(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter")
              e.currentTarget
                .closest("dialog")
                .querySelector('[data-picked="true"]')
                ?.click();
            if (["ArrowDown", "ArrowUp"].includes(e.key) && rows.length) {
              e.preventDefault();
              const index =
                (selected + (e.key === "ArrowDown" ? 1 : -1) + rows.length) %
                rows.length;
              select(index);
              document
                .getElementById("hit-" + index)
                ?.scrollIntoView({ block: "nearest" });
            }
          }}
        />
      </div>
      {!question ? (
        <p>
          Find a previous answer, browse indexed passages or look up a DKRZ
          dataset.
        </p>
      ) : (
        <>
          {mapped && (
            <small>
              {mapped.model
                ? mapped.model + " · " + mapped.embedded + " passages"
                : "Keyword search"}
            </small>
          )}
          {searching && <p>Searching project sources…</p>}
          {error ? (
            <p>Source search is unavailable.</p>
          ) : (
            !searching && !rows.length && <p>No matches in this project.</p>
          )}
          {rows.map(({ Icon, label, body, url, go }, i) => {
            const content = (
              <>
                <Icon />
                <span>
                  <strong>{label}</strong>
                  <small>{body}</small>
                </span>
              </>
            );
            const props = {
              id: "hit-" + i,
              "data-picked": selected === i,
              className: "dk-result",
            };
            return go ? (
              <button key={i} {...props} onClick={go}>
                {content}
              </button>
            ) : url ? (
              <a key={i} {...props} href={url} target="_blank" rel="noreferrer">
                {content}
                <ArrowUpRight />
              </a>
            ) : (
              <details key={i + label}>
                <summary {...props}>{content}</summary>
                <p>{body}</p>
              </details>
            );
          })}
          <button
            className="dk-link"
            disabled={busy || !data.runtime.ready}
            onClick={() =>
              save(
                () =>
                  mutate(
                    "askSources",
                    { text: "String!" },
                    { text: question },
                    "threadId",
                  ),
                (r) => open(r.threadId),
              )
            }
          >
            Ask Indra in a new chat <ArrowUpRight />
          </button>
        </>
      )}
    </>
  );
}
