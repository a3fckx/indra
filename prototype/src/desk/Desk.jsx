import { datasetIntent } from "../../service/dataset-intent.mjs";
import { publicIntent } from "../../service/public-intent.mjs";
import { PythonResult } from "./PythonCell.jsx";
import { ProjectHome } from "./ProjectHome.jsx";
import {
  acceptsGrid,
  gridDirective,
  gridIntent,
  retryMap,
} from "../../service/grid-intent.mjs";
import { Agents } from "./Agents.jsx";
import { ClimateFigure } from "./ClimateFigure.jsx";
import { PlotData } from "./PlotViews.jsx";
import {
  confirmationIntent,
  figureIntent,
  sourceIntent,
} from "../../service/figure-intent.mjs";
import { useSubmit } from "./useSubmit.mjs";
import {
  Compass,
  Database,
  Settings2,
  PanelLeftClose,
  ListChecks,
  Search,
  Sparkles,
  ArrowUp,
  ArrowUpRight,
  ArrowRight,
  MessageSquarePlus,
  BookOpen,
  ChevronRight,
  GitBranch,
  SquarePen,
  Puzzle,
} from "lucide-react";

import { StudyLink } from "./Discovery.jsx";
import { Commands, ReplyContext, availableInDemo } from "./Commands.jsx";
import { shortcut } from "./intent.mjs";
import { Header, AddMenu } from "./Canvas.jsx";
import { Brief, Signal, configure, RunDecision } from "./Inbox.jsx";
import { CloseButton } from "./Widgets.jsx";
import {
  branchChat,
  History,
  ProjectNotebook,
  ReplyTools,
  locationOf,
} from "./Project.jsx";
import { tasksFor, chatTitle } from "./tasks.mjs";
import { Companion } from "./Companion.jsx";
import { Reply, LiveReply } from "./Reply.jsx";
import { Feedback } from "./Feedback.jsx";
import { Sources, Citations } from "./Sources.jsx";
import React, { useEffect, useRef, useState } from "react";
import { auto, mutate, allRuns } from "../client.mjs";
import { PlanCard, sorted } from "../controls.jsx";
import { Evidence, repo, gap, Curve } from "./Evidence.jsx";
import { SpacePanel, TerminalDock } from "./Panels.jsx";
import { Projects, ProjectTree } from "./Projects.jsx";
import "./desk.css";
import "./companion.css";
import "./project.css";
import "./widgets.css";
import "./assistant.css";
import "./canvas.css";
import "./session.css";

function Emblem() {
  return (
    <svg className="dk-mark" viewBox="0 0 36 36" aria-hidden="true">
      <circle cx="18" cy="18" r="18" fill="var(--fern)" />
      <g
        stroke="var(--fern-ink)"
        fill="none"
        strokeWidth="1.6"
        strokeLinecap="round"
      >
        <path d="M8 16Q18 0 28 16M7 20Q12 21 17 17T29 16M8 24Q13 25 19 21T29 20M13 28Q19 27 22 25T27 24" />
      </g>
    </svg>
  );
}
const tabs = { chat: "Chat", notebook: "Notebook", data: "Data" };
const running = (j) => ["RUNNING", "QUEUED"].includes(j.state);
export function Desk({ ctx, dark, toggleTheme }) {
  const { data, preview, navigate, act } = ctx;
  const { project: space, workspace } = locationOf(data);
  const demo = data.scope?.demo;
  function discover() {
    if (preview) {
      const page = new URL("./discover.html", location.href);
      if (data.scope?.active)
        page.searchParams.set("project", data.scope.active);
      location.assign(page.href);
      return;
    }
    open("discover");
  }
  function discoverFrame() {
    const page = new URL("./discover.html", location.href);
    if (data.scope?.active) page.searchParams.set("project", data.scope.active);
    page.searchParams.set("embed", "1");
    page.searchParams.set("theme", dark ? "night" : "paper");
    return page.href;
  }
  function startProject() {
    showRail(false);
    projects.current?.showModal();
    projects.current?.querySelector('[aria-label="Project name"]')?.focus();
  }
  const route = ctx.page.split("/")[1] || "chat";
  const projectHome = !preview && space && route === "project";
  const hasPlots =
    !preview &&
    data.turns.some((j) => (j.figure || j.python) && j.state === "COMPLETE");
  const tab =
    route === "commons" ||
    (route === "data" && !hasPlots && !ctx.page.split("/")[2])
      ? "datasets"
      : route === "agents"
        ? "chat"
        : route;
  const [pythonDrafts, editPython] = useState({});
  const [noteDrafts, setNoteDrafts] = useState({});
  const [panel, setPanel] = useState(
    () => window.history.state?.indraPanel || null,
  );
  // Profile navigation participates in the browser Back/Forward stack.
  useEffect(() => {
    const restore = () => {
      const state = window.history.state;
      setPanel(
        state?.indraPanel ||
          (state?.indraSettings ? { kind: "settings" } : null),
      );
      if (state?.indraSettings) window.history.replaceState(null, "");
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  function show(next) {
    const stack = window.history;
    const old = stack.state?.indraPanel;
    if (next?.kind === "profile" || next?.kind === "researchProfile") {
      if (old?.kind === next.kind) return;
      if (old?.parent?.kind === next.kind) return stack.back();
      if (!old && panel?.kind === "settings")
        stack.replaceState({ indraSettings: true }, "");
      const entry = { kind: next.kind, parent: old };
      stack.pushState({ indraPanel: entry }, "");
      setPanel(entry);
    } else {
      if (old && !next) return stack.go(old.parent ? -2 : -1);
      setPanel(next);
    }
  }
  const tasks = tasksFor(ctx);
  const [collapsed, collapse] = useState(false);
  const urgent = tasks.some((x) => x.status === "Review plan" || x.idea);
  const unread = data.dailyBrief?.unread;
  const initiated = useRef("");
  useEffect(() => {
    if (
      preview ||
      data.dailyBrief ||
      !data.scope ||
      initiated.current === data.scope.active
    )
      return;
    initiated.current = data.scope.active;
    act(() => configure("08:00", true, true));
  }, [data.scope?.active, preview]);
  const coach = data.myProfile?.coach;
  useEffect(() => {
    if (preview) return;
    const search = () => {
      if (!document.querySelector("dialog[open]")) show({ kind: "search" });
    };
    window.addEventListener("indra-search", search);
    return () => window.removeEventListener("indra-search", search);
  }, [preview]);
  const [feedback, setFeedback] = useState(null);
  const target = tab === "chat" ? ctx.page.split("/")[3] : null;
  const [rail, showRail] = useState(false),
    [terminal, showTerm] = useState(false),
    [request, issue] = useState(null),
    [plan, setPlan] = useState(null);
  const [selected, choose] = useState("R2"),
    [drafts, setDrafts] = useState({});
  const [cite, openCite] = useState({});
  const [busy, submit] = useSubmit(act);
  const storageKey =
    "indra.chat." + data.scope?.active + "." + data.scope?.user;
  const [last, setLast] = useState(() => {
    const id = localStorage.getItem(storageKey);
    if (preview) return "I1";
    if (!id && data.scope?.active) {
      const mine = data.turns.findLast(
        (j) =>
          j.requestedBy === data.scope.user &&
          !j.goalId &&
          !data.archivedChats?.includes(j.threadId),
      );
      if (mine && data.threads.some((t) => t.id === mine.threadId))
        return mine.threadId;
    }
    return data.threads.some((t) => t.id === id) &&
      !data.archivedChats?.includes(id)
      ? id
      : "new";
  });
  const routeThread = preview
    ? "I1"
    : projectHome || route === "agents"
      ? "new"
      : (tab === "chat" && ctx.page.split("/")[2]) || last;
  // Old Home links to specific replies still open their original conversation.
  const selectedId =
    routeThread === "home" && target ? data.homeThread : routeThread;
  const t = data.threads.find((x) => x.id === selectedId) ?? {
    id: null,
    question: "",
    messages: [],
    hypotheses: [],
  };
  const tid = t.id || "new";
  const text = drafts[tid] || "";
  const choosing = /^\/[a-z]*$/i.test(text);
  const field = useRef(null),
    projects = useRef(null),
    sources = useRef(null);
  function type(value) {
    setDrafts((d) => ({
      ...d,
      [tid]: typeof value === "function" ? value(d[tid] || "") : value,
    }));
  }
  useEffect(() => {
    if (preview || tab !== "chat") return;
    setLast(tid);
    if (t.id) localStorage.setItem(storageKey, tid);
    showRail(false);
  }, [tid, storageKey, tab, preview]);
  function selectThread(id) {
    showRail(false);
    setPlan(null);
    navigate("desk/chat/" + id);
  }
  function newChat() {
    open("chat/new");
    showTerm(false);
    requestAnimationFrame(() =>
      document.querySelector('[aria-label="Message Indra"]')?.focus(),
    );
  }
  const lastActivity = (t) =>
    Math.max(
      Date.parse(t.branchOf?.at) || 0,
      Date.parse(t.messages.at(-1)?.at) || 0,
    );
  const history = [...data.threads].sort(
    (a, b) => lastActivity(b) - lastActivity(a),
  );
  const completed = sorted(ctx.runs.filter((x) => x.receipt));
  const results = sorted(allRuns(t).filter((x) => x.receipt));
  const jobs = data.turns.filter((j) => j.threadId === t.id && !j.discussionId);
  const active = jobs.find(running);
  const focus = ctx.runs.find((r) => r.id === plan);
  const latest = jobs.at(-1);

  const scroll = useRef(null);
  const end = useRef(null);
  const follow = useRef(true);
  useEffect(() => {
    if (
      follow.current &&
      active &&
      active.id === ctx.stream?.id &&
      tab === "chat" &&
      !target
    )
      end.current?.scrollIntoView({ block: "end" });
  }, [ctx.stream, active, tab, target]);
  function localFigure(q, reply = target) {
    const prior = jobs.findLast(
      (j) => j.state === "COMPLETE" && (!reply || j.id === reply),
    );
    const offered =
      prior?.card?.question ??
      t.messages.findLast((m) => m.actor === "Indra" && m.turn === prior?.id)
        ?.text;
    return (
      !ctx.offline &&
      (sourceIntent(q) ||
        (acceptsGrid(q) &&
          (prior?.figureRequest?.alternative ||
            retryMap(
              offered || "",
              jobs.findLast((j) => j.figure)?.figure.plan,
            ))) ||
        gridIntent(
          q,
          prior?.figure?.plan ?? jobs.findLast((j) => j.figure)?.figure.plan,
        ) ||
        figureIntent(
          q,
          prior?.figure?.plan.kind === "grid"
            ? undefined
            : (prior?.figure?.plan ?? prior?.figureRequest?.pending),
        ) ||
        confirmationIntent(q, offered))
    );
  }
  const ready = data.runtime.ready && !ctx.offline;
  const queue = ctx.runs.filter(
    (r) => r.tid === t.id && (r.state === "NEEDS_APPROVAL" || running(r)),
  );
  const open = (next) => {
    showRail(false);
    setPlan(null);
    navigate("desk/" + next);
  };
  // Remember explicit routes, including unsent new chats and linked replies.
  const viewRoutes = useRef({});
  const view = tab === "datasets" ? "data" : tab;
  useEffect(() => {
    if (Object.hasOwn(tabs, view)) {
      viewRoutes.current[view] =
        route === "agents" ? "chat/new" : ctx.page.slice("desk/".length);
    }
  }, [view, route, ctx.page]);
  function switchView(next) {
    if (next === view) {
      if (next === "notebook" && ctx.page.startsWith("desk/notebook/"))
        open("notebook");
      if (tab === "datasets" && hasPlots) open("data");
      return;
    }
    if (next === "chat") return open(viewRoutes.current.chat || "chat");
    const [, , item, plot] = ctx.page.split("/");
    if (hasPlots && (next === "data" || next === "notebook")) {
      let id;
      if (tab === "notebook" && item === "plots") id = plot;
      if (tab === "data" && item !== "new") id = item;
      if (tab === "chat" && (target || !viewRoutes.current[next]))
        id = jobs.findLast(
          (j) =>
            (j.figure || j.python) &&
            j.state === "COMPLETE" &&
            (!target || j.id === target),
        )?.id;
      if (id) return open((next === "data" ? "data/" : "notebook/plots/") + id);
    }
    open(viewRoutes.current[next] || next);
  }
  useEffect(() => {
    if (tab !== "data") return;
    const cell = data.turns.find(
      (j) => j.id === ctx.page.split("/")[2] && j.pythonPlan,
    );
    if (cell) {
      viewRoutes.current.chat = "chat/" + cell.threadId;
      setLast(cell.threadId);
      if (cell.python)
        viewRoutes.current.notebook = "notebook/plots/" + cell.id;
    }
  }, [tab, ctx.page, data.turns]);
  const inspect = (id) => {
    choose(id);
    open(preview ? "notebook" : "notebook/" + id);
  };
  function review(id) {
    const run = ctx.runs.find((r) => r.id === id);
    if (run?.receipt) return inspect(id);
    selectThread(run?.tid || tid);
    setPlan(id);
  }

  const msgCount = t.messages.length;
  useEffect(() => {
    scroll.current?.scrollTo(0, 0);
    showRail(false);
  }, [tab]);
  useEffect(() => {
    if (!ctx.page.startsWith("desk/notebook/plots/")) return;
    const frame = requestAnimationFrame(() =>
      scroll.current
        ?.querySelector(".dk-notebook-plots")
        ?.scrollIntoView({ block: "start" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [ctx.page]);
  useEffect(() => {
    if (tab !== "chat") return;
    const box = scroll.current;
    const chat = box?.querySelector(".dk-chat");
    const anchor = target && document.getElementById("reply-" + target);
    if (
      !anchor &&
      !((msgCount > 0 && (tid !== "I1" || msgCount > 4)) || active || plan)
    )
      return;
    // Python figures arrive after the message text. Keep the selected reply
    // in view until the reader starts navigating the transcript.
    const align = () => {
      if (anchor) anchor.scrollIntoView({ block: "center" });
      else end.current?.scrollIntoView({ block: "end" });
    };
    align();
    if (!chat || !window.ResizeObserver) return;
    const observer = new ResizeObserver(align);
    observer.observe(chat);
    const stop = () => observer.disconnect();
    const events = ["wheel", "pointerdown", "touchstart", "keydown"];
    events.forEach((name) => box.addEventListener(name, stop));
    return () => {
      stop();
      events.forEach((name) => box.removeEventListener(name, stop));
    };
  }, [
    tab,
    tid,
    target,
    msgCount,
    active?.state,
    plan,
    terminal,
    data.actionSets?.find((a) => a.threadId === t.id)?.status,
  ]);
  useEffect(() => {
    const escape = (e) => {
      if (e.target.closest?.("dialog")) return;
      if ((e.ctrlKey || e.metaKey) && e.key === "`") {
        e.preventDefault();
        showTerm((v) => !v);
      }
      if (e.key === "Escape") {
        showTerm(false);
        showRail(false);
        setPlan(null);
      }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  const actions = data.actionSets?.find((a) => a.threadId === t.id);
  const requested = useRef("");
  const lastReply = t.messages.findLast((m) => m.actor === "Indra" && m.turn);
  const canSuggest =
    !preview &&
    !demo &&
    tab === "environment" &&
    (!latest ||
      (latest.role !== "chat" && latest.report?.citations?.length > 0)) &&
    !target &&
    (results.length > 0 || latest?.report?.citations?.length > 0) &&
    ready &&
    !active &&
    !data.paused;
  useEffect(() => {
    if (
      !canSuggest ||
      actions?.status !== "NEW" ||
      requested.current === actions.digest
    )
      return;
    requested.current = actions.digest;
    act(() =>
      mutate("prepareActions", { threadId: "ID!" }, { threadId: t.id }),
    );
  }, [canSuggest, actions?.digest, actions?.status, t.id]);
  function take(index) {
    if (!canSuggest || busy) return;
    return submit(
      () =>
        mutate(
          "takeAction",
          { threadId: "ID!", digest: "String!", index: "Int!" },
          { threadId: t.id, digest: actions.digest, index },
          "id",
        ),
      () => open("chat"),
    );
  }
  const suggestions =
    canSuggest && actions && !["EMPTY", "FAILED"].includes(actions.status) ? (
      <section className="dk-suggestions" aria-label="Agent suggestions">
        <div className="dk-meta">
          {actions.status === "READY"
            ? "Suggested by Indra"
            : "Indra is preparing suggestions…"}
        </div>
        {actions.questions.map((q, i) => (
          <button disabled={busy} key={q} onClick={() => take(i)}>
            <span>{q}</span>
            <ArrowUpRight />
          </button>
        ))}
      </section>
    ) : null;
  function attach(context, chat = tid, turn) {
    selectThread(turn ? chat + "/" + turn : chat);
    setDrafts((d) => ({
      ...d,
      [chat]: [d[chat], context].filter(Boolean).join(" "),
    }));
    requestAnimationFrame(() =>
      document.querySelector('[aria-label="Message Indra"]')?.focus(),
    );
  }
  function openControl(name, args = "") {
    switch (name) {
      case "discover":
        open("notebook/discover");
        break;
      case "timeline":
      case "settings":
      case "schedules":
        show({ kind: name, thread: t.id });
        break;
      case "profile":
      case "search":
        show({ kind: name, query: args });
        break;
      case "tasks":
        show({ kind: "goals" });
        break;
      case "projects":
        projects.current?.showModal();
        break;
      case "sources":
        sources.current?.open(args);
        break;
      case "datasets":
        open(args ? "datasets/" + encodeURIComponent(args) : "datasets");
        break;
      case "brief":
      case "notebook":
      case "plugins":
      case "environment":
        open(name);
        break;
      case "feedback":
        setFeedback({});
        break;
      case "terminal":
        showTerm(true);
        break;
      default:
        return false;
    }
    return true;
  }
  async function ask(request, reply = target) {
    const q = request.trim();
    if (busy) return;
    const command = shortcut(q);
    if (command) {
      const { name, args } = command;
      if (demo && !availableInDemo(name)) return show({ kind: "settings" });
      if ((!args || name === "search") && openControl(name, args))
        return type("");
      if (name === "note" && args)
        return submit(
          () =>
            mutate(
              "saveEntry",
              { threadId: "ID", text: "String!" },
              { threadId: t.id, text: args },
            ),
          (n) => {
            type("");
            open("notebook/" + n.id);
          },
        );
      if (name === "note") {
        type("/note ");
        field.current?.focus();
        return;
      }
      if (name === "new" && args)
        return submit(
          () => auto(null, args),
          (job) => {
            type("");
            selectThread(job.threadId);
          },
        );
      if (name === "new") newChat();
      else if (name === "theme") toggleTheme();
      else if (name === "goal" || name === "watch")
        show({
          kind: "schedules",
          offer: { text: args, cadence: name === "watch" ? "chats" : "once" },
        });
      else if (name === "learn" && lastReply)
        show({ kind: "learn", id: lastReply.turn, text: lastReply.text });
      else if (name === "branch" && t.messages.length)
        return submit(
          () => branchChat(t.id, t.messages.length - 1),
          (r) => {
            type("");
            selectThread(r.id);
          },
        );
      else if (name === "archive" && t.id)
        return submit(
          () =>
            mutate(
              "archiveChat",
              { threadId: "ID!", archived: "Boolean!" },
              { threadId: t.id, archived: true },
            ),
          () => {
            type("");
            newChat();
          },
        );
      else if (name === "save" && lastReply)
        return submit(
          () =>
            mutate(
              "saveEntry",
              { threadId: "ID!", turnId: "ID!" },
              { threadId: t.id, turnId: lastReply.turn },
            ),
          () => type(""),
        );
      else if (name === "track" && lastReply)
        return submit(
          () =>
            mutate("trackReply", { turnId: "ID!" }, { turnId: lastReply.turn }),
          () => type(""),
        );
      else if (name === "stop" && active)
        return submit(
          () => mutate("stopAgent", { id: "ID!" }, { id: active.id }, "id"),
          () => type(""),
        );
      else if (!q.startsWith("/")) {
        return submit(async () => {
          throw Error("Open a chat with an answer first.");
        });
      } else {
        issue({ command: q.slice(1).trim() || "help" });
        showTerm(true);
      }
      type("");
      return;
    }
    const figure = localFigure(q, reply);
    if (!q || busy || active || (!ready && !figure)) return;
    const id = q.match(/\bR\d+\b/i)?.[0]?.toUpperCase() || results[0]?.id;
    const panel =
      !figure &&
      !/\b(?:precipitation|rainfall|temperature|rain|india|ncep|era5|hovmoller|heatmap)\b/i.test(
        q,
      ) &&
      results.some((r) => r.id === id) &&
      /^(?:(?:can|could|would) you |please )?(?:show|build|make|create|plot|graph|draw|display|visuali[sz]e|chart|render|give)\b/i.test(
        q,
      ) &&
      !/\b(orx|climateclaw|eerie|tas_gmean|dkrz|ssp245|datasets?|source|sources|search|find|cite)\b/i.test(
        q,
      ) &&
      /\b(panel|plot|table|chart|visuali[sz]e|graph)\b/i.test(q);
    return submit(
      () =>
        panel
          ? mutate(
              "askPanel",
              { threadId: "ID!", runId: "ID!", text: "String!" },
              { threadId: t.id, runId: id, text: q },
              "id",
            )
          : mutate(
              "askDesk",
              { text: "String!", id: "ID", resume: "ID" },
              {
                text: q,
                id: t.id,
                resume: jobs.find(
                  (j) => j.id === reply && j.state === "COMPLETE",
                )?.id,
              },
            ),
      (job) => {
        if (!t.id) selectThread(job.threadId);
        else if (target) selectThread(t.id);
        type("");
        setPlan(null);
      },
    );
  }
  const wait = data.paused
    ? "Queue paused"
    : data.turns.some(running)
      ? "Indra working"
      : ready
        ? "Indra ready"
        : ctx.offline
          ? "Reconnecting"
          : "Setup needed";
  const r1 = results.find((r) => r.id === "R1"),
    r2 = results.find((r) => r.id === "R2");
  const seeded = t.id === "I1" && !!r1 && !!r2 && t.messages.length >= 4;
  const [expandedChat, expandHistory] = useState(null);
  // Keep the newest exchanges in view without changing original anchors.
  const start = seeded
    ? 4
    : expandedChat !== t.id && !target && t.messages.length > 12
      ? t.messages.findIndex(
          (m, i) => i >= t.messages.length - 8 && m.actor === "Researcher",
        )
      : 0;
  const offset = Math.max(0, start);
  const log = t.messages.slice(offset);
  const incoming = data.pythonEnabled && !target && datasetIntent(text);
  const externalQuery =
    data.publicSearchEnabled && !target && publicIntent(text);
  const composer = (
    <div className="dk-compose">
      {!ready && !data.runtime.personal && (
        <button className="dk-link" onClick={() => open("environment")}>
          {ctx.offline
            ? "Waiting for the local service"
            : "Connect the agent · " + data.runtime.missing.join(", ")}{" "}
          <ArrowUpRight />
        </button>
      )}
      <Commands
        demo={demo}
        text={text}
        choose={ask}
        dismiss={() => {
          type("");
          field.current?.focus();
        }}
        thread={t.id}
        reply={lastReply}
      />
      {incoming && (
        <small role="status">
          {!data.publicSearchEnabled
            ? "Public imports are disabled."
            : incoming.issue ||
              "Fetch " + incoming.preview + " · Save to this project"}
        </small>
      )}
      {externalQuery && (
        <small role="status">
          Search {externalQuery.indexes.join(" and ")} for “
          {externalQuery.terms}”
        </small>
      )}
      <div className="dk-compose-row">
        <Sources
          modal={sources}
          ctx={ctx}
          key={tid}
          thread={t.id}
          selectThread={selectThread}
          busy={busy || !!active || !ready}
        />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(text);
          }}
        >
          {choosing ? (
            <CloseButton
              aria-label="Close commands"
              onClick={() => {
                type("");
                field.current?.focus();
              }}
            />
          ) : (
            <AddMenu
              key={tid}
              {...{ data, tid, text, type, field }}
              control={openControl}
            />
          )}
          <textarea
            ref={field}
            rows="1"
            placeholder={
              projectHome
                ? "New chat in " + space.name + "…"
                : t.id
                  ? "Ask a follow-up…"
                  : "Ask Indra about your data…"
            }
            aria-description="Type / for commands and @ for a project study or chat"
            title="Type / for commands"
            aria-label="Message Indra"
            value={text}
            maxLength={1200}
            onChange={(e) => type(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "ArrowDown" &&
                (choosing ||
                  field.current
                    .closest(".dk-compose")
                    .querySelector(".dk-popover"))
              ) {
                e.preventDefault();
                field.current
                  .closest(".dk-compose")
                  .querySelector(".dk-commands button")
                  ?.focus();
              }
              if (e.key === "Escape" && choosing) type("");
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                ask(text);
              }
            }}
          />
          <button
            className="dk-send"
            aria-label="Send"
            disabled={
              !text.trim() ||
              (!shortcut(text) &&
                ((!ready && !localFigure(text)) || busy || !!active))
            }
          >
            <ArrowUp />
          </button>
        </form>
      </div>
    </div>
  );
  return (
    <div
      className={
        "desk" +
        (preview ? "" : " dk-session") +
        (collapsed ? " dk-collapsed" : "") +
        (rail ? " dk-open" : "") +
        (terminal ? " dk-console" : "")
      }
    >
      <div className="dk-scenery" aria-hidden="true" />
      {rail && (
        <button
          className="dk-shade"
          aria-label="Dismiss sidebar"
          onClick={() => showRail(false)}
        />
      )}
      <aside className="dk-rail">
        <div className="dk-line">
          <button className="dk-brand" onClick={newChat}>
            <Emblem />
            Indra
          </button>
          <button
            className="dk-collapse dk-icon"
            aria-label="Collapse sidebar"
            onClick={() => collapse(true)}
          >
            <PanelLeftClose />
          </button>
          <CloseButton
            className="dk-mobile"
            aria-label="Close sidebar"
            onClick={() => showRail(false)}
          />
        </div>
        {!preview && (
          <div className="dk-shortcuts">
            <button
              className="dk-new"
              aria-current={tab === "chat" && !t.id ? "page" : undefined}
              onClick={newChat}
            >
              <SquarePen /> New chat
            </button>
            <button
              className="dk-icon"
              aria-label="Search project"
              title="Search project (⌘ K)"
              onClick={() => show({ kind: "search" })}
            >
              <Search />
            </button>
          </div>
        )}
        <div className="dk-railbody">
          <button
            className="dk-goals"
            aria-label="Discover climate studies"
            aria-current={tab === "discover" ? "page" : undefined}
            onClick={discover}
          >
            <Compass /> Discover
          </button>
          {!preview && (
            <>
              <ProjectTree
                scope={data.scope}
                dialog={projects}
                create={
                  data.scope.owner || workspace?.browserOrigin
                    ? startProject
                    : null
                }
                activate={() => open("project")}
              >
                <div className="dk-folder">
                  <History
                    ctx={ctx}
                    selectThread={selectThread}
                    current={tab === "chat" ? t.id : null}
                    history={history}
                    running={running}
                    newChat={newChat}
                  />
                </div>
              </ProjectTree>
            </>
          )}
          {preview && <div className="dk-line dk-caption">Public preview</div>}
          {!preview && (
            <details className="dk-sections">
              <summary>More</summary>
              <button onClick={() => open("data")}>
                <Database /> Data
              </button>
              <button onClick={() => openControl("tasks")}>
                <ListChecks /> Tasks
              </button>
              <button onClick={() => open("brief")}>
                <BookOpen /> Daily brief
              </button>
              <button onClick={() => setFeedback({})}>
                <MessageSquarePlus /> Feedback
                <ChevronRight />
              </button>
              <button
                aria-current={tab === "plugins" ? "page" : undefined}
                onClick={() => open("plugins")}
              >
                <Puzzle />
                Plugins
                <ChevronRight />
              </button>
            </details>
          )}
        </div>
        <div className="dk-foot">
          {preview ? (
            <a
              href="https://indra.phi9.space/app/"
              target="_blank"
              rel="noreferrer"
            >
              Sign in to Indra <ArrowUpRight />
            </a>
          ) : (
            <>
              <button
                data-ready={ready && !data.paused}
                className="dk-person"
                aria-label="Your profile"
                onClick={() => openControl("profile")}
              >
                <span className="dk-avatar">
                  {(data.myProfile.displayName || data.scope.user)
                    .slice(0, 1)
                    .toUpperCase()}
                  {coach?.draft && <Signal label="Suggested profile update" />}
                </span>
                <span>
                  <strong>
                    {data.myProfile.displayName ||
                      data.scope.user.split("@")[0]}
                  </strong>
                  <small>{wait}</small>
                </span>
              </button>
              <button
                className="dk-icon"
                aria-label="Settings"
                onClick={() => openControl("settings")}
              >
                {unread && <Signal label="New brief" />}
                <Settings2 />
              </button>
            </>
          )}
        </div>
      </aside>
      {!preview && <Projects ctx={ctx} dialog={projects} />}
      <main className="dk-main" data-screen="desk">
        <Header
          {...{
            preview,
            urgent,
            unread,
            project: space?.name,
            tab: view,
            tabs,
            open: switchView,
            showRail,
            newChat,
            terminal,
            showTerm,
            toggleTheme,
            dark,
            collapsed,
            collapse,
          }}
          control={openControl}
        />
        <div
          className="dk-scroll"
          ref={scroll}
          onScroll={(e) => {
            const box = e.currentTarget;
            follow.current =
              box.scrollHeight - box.scrollTop - box.clientHeight < 90;
          }}
        >
          {projectHome ? (
            <ProjectHome
              {...{
                data,
                project: space,
                workspace,
                history,
                selectThread,
                composer,
                open,
                control: openControl,
              }}
              prepare={(value) => attach(value, "new")}
            />
          ) : tab === "discover" && !preview ? (
            <div className="dk-discover">
              <iframe
                key={dark ? "night" : "paper"}
                className="dk-discover-frame"
                title="Discover climate studies"
                src={discoverFrame()}
              />
            </div>
          ) : tab === "brief" && !preview ? (
            <section className="dk-doc dk-brief-page">
              <div>
                <small>
                  {workspace?.name} / {space?.name}
                </small>
                <h1>Daily brief</h1>
              </div>
              <Brief
                ctx={ctx}
                data={data}
                open={selectThread}
                show={show}
                review={review}
                save={submit}
                busy={busy}
              />
            </section>
          ) : tab === "notebook" ? (
            <ProjectNotebook
              text={noteDrafts[tid] || ""}
              write={(note) =>
                setNoteDrafts((all) => ({ ...all, [tid]: note }))
              }
              thread={t}
              inspect={inspect}
              selectThread={selectThread}
              ctx={ctx}
              selected={selected}
              choose={choose}
              complete={completed}
              ask={preview ? null : attach}
            />
          ) : tab === "data" ? (
            <PlotData
              ctx={ctx}
              thread={t.id}
              label={locationOf(data).label}
              drafts={pythonDrafts[storageKey] || {}}
              edit={(fn) =>
                editPython((all) => ({
                  ...all,
                  [storageKey]: fn(all[storageKey] || {}),
                }))
              }
            />
          ) : ["datasets", "plugins", "environment", "connections"].includes(
              tab,
            ) ? (
            <SpacePanel
              show={show}
              draftPlot={(value) => attach(value, "new")}
              key={tab}
              ctx={ctx}
              tab={tab}
              actions={suggestions}
            />
          ) : (
            <section className={t.id ? "dk-chat" : "dk-chat dk-agent-home"}>
              {t.id ? (
                <div className="dk-thread">
                  {t.branchOf && (
                    <button
                      className="dk-link dk-parent"
                      onClick={() => selectThread(t.branchOf.threadId)}
                    >
                      <GitBranch />
                      Branched from {t.branchOf.threadId}
                    </button>
                  )}
                  {data.archivedChats?.includes(t.id) && (
                    <button
                      className="dk-link"
                      onClick={() =>
                        act(() =>
                          mutate(
                            "archiveChat",
                            { threadId: "ID!", archived: "Boolean!" },
                            { threadId: t.id, archived: false },
                          ),
                        )
                      }
                    >
                      Archived · Restore chat
                    </button>
                  )}
                  <details key={t.id}>
                    <summary>
                      <span>{chatTitle(t, data)}</span>
                    </summary>
                    <span>
                      Chat {t.id} · {space?.name}
                    </span>
                  </details>
                </div>
              ) : (
                <Agents
                  {...{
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
                  }}
                  disabled={ctx.offline}
                >
                  <details className="dk-sharing">
                    <summary>
                      {demo
                        ? "Personal"
                        : "Shared with " +
                          (workspace?.name || "your workspace")}
                    </summary>
                    <p>
                      {space?.name && <strong>{space.name} · </strong>}
                      {demo
                        ? "Only you can access this space through Indra. The host operates the Mac and can inspect stored data."
                        : "Workspace members can read this chat. The host can review chats and feedback."}
                      {data.myProfile?.recall !== false &&
                        " Indra can use related project chats."}
                      {data.runtime.hosted &&
                        " Messages and selected sources go to the hosted model."}
                    </p>
                  </details>
                </Agents>
              )}
              {seeded && r1 && r2 && (
                <>
                  <div
                    className="dk-user dk-question"
                    role="heading"
                    aria-level="1"
                  >
                    {t.messages[0].text}
                  </div>
                  <div className="dk-speaker">
                    <Emblem />
                    Indra
                  </div>
                  <div className="dk-reply dk-intro">
                    {t.messages[3].text}
                    {!preview && (
                      <div className="dk-reply-actions">
                        <ReplyTools
                          ctx={ctx}
                          thread={t}
                          through={3}
                          selectThread={selectThread}
                        />
                      </div>
                    )}
                  </div>
                  <div className="dk-box dk-compare">
                    <div className="dk-line">
                      <strong>Does the smaller grid hold up?</strong>
                      <span>{r1.total} days</span>
                    </div>
                    {[r1, r2].map((r) => (
                      <button
                        className="dk-comparison"
                        key={r.id}
                        onClick={() => inspect(r.id)}
                      >
                        <span>
                          <b>
                            {r.parameters.metric === "mean"
                              ? "Global mean"
                              : "Area above " + r.parameters.threshold + " K"}
                          </b>
                          <small>
                            Max gap{" "}
                            {r.parameters.metric === "mean"
                              ? gap(r)
                              : r.evidence[0].maxAbsDifference.toFixed(2) +
                                " pp"}
                          </small>
                        </span>
                        <Curve run={r} small />
                        <span
                          className={
                            r.passed === r.total ? "dk-pass" : "dk-error"
                          }
                        >
                          {r.passed}/{r.total}
                          <small>within</small>
                        </span>
                        <ChevronRight />
                      </button>
                    ))}
                    <div className="dk-line dk-meta">
                      <span>Zoom {r1.parameters.zoom} · One simulation</span>
                      <button className="dk-link" onClick={() => inspect("R2")}>
                        Open notebook <ArrowUpRight />
                      </button>
                    </div>
                  </div>
                </>
              )}
              {!seeded && offset > 0 && (
                <button className="dk-link" onClick={() => expandHistory(t.id)}>
                  Show {offset} earlier messages
                </button>
              )}
              {log.map((m, i) => {
                const turn = jobs.find((j) => j.id === m.turn),
                  p = turn?.panel,
                  r = results.find(
                    (v) =>
                      v.id === p?.runId &&
                      v.receipt.outputs[0].sha256 === p.output,
                  );
                const anchor = turn?.id || "m" + (i + offset);
                const failedGrid =
                  turn?.role === "chat" && gridDirective(m.text);
                const retry =
                  failedGrid &&
                  turn === latest &&
                  retryMap(m.text, jobs.findLast((j) => j.figure)?.figure.plan);
                const citeKey = t.id + ":" + anchor;
                const cited = turn?.report?.citations?.length || 0;
                return (
                  <React.Fragment key={anchor}>
                    <div
                      id={"reply-" + anchor}
                      className={
                        m.actor === "Indra"
                          ? "dk-reply" +
                            (target === anchor ? " dk-highlight" : "")
                          : "dk-user" +
                            (target === anchor ? " dk-highlight" : "")
                      }
                    >
                      {m.author && <div className="dk-meta">{m.author}</div>}
                      {turn?.automatic && (
                        <div className="dk-meta">New result · Watched run</div>
                      )}
                      {turn?.goalId && (
                        <button
                          className="dk-link"
                          onClick={() => show({ kind: "goals" })}
                        >
                          <ListChecks />
                          Goal · Step {turn.step}
                        </button>
                      )}
                      {turn?.python ? (
                        <PythonResult ctx={ctx} turn={turn} />
                      ) : failedGrid ? (
                        <>
                          <p>This plot did not run. No figure was saved.</p>
                          {retry && (
                            <button
                              type="button"
                              className="dk-link"
                              disabled={
                                busy || ctx.offline || !!text.trim() || !!active
                              }
                              onClick={() => ask(retry, null)}
                            >
                              {retry} <ArrowUpRight />
                            </button>
                          )}
                        </>
                      ) : turn?.role === "chat" ? (
                        <Reply
                          text={m.text}
                          citations={cited}
                          onCitation={(index) =>
                            openCite((all) => ({
                              ...all,
                              [citeKey]: all[citeKey] === index ? null : index,
                            }))
                          }
                        />
                      ) : (
                        m.text
                      )}
                      {!preview &&
                        m.actor === "Indra" &&
                        turn?.figureRequest?.example && (
                          <button
                            className="dk-link"
                            type="button"
                            disabled={busy || !!active || !!text.trim()}
                            onClick={() => {
                              type(turn.figureRequest.example);
                              field.current?.focus();
                            }}
                          >
                            Prepare example plot <ArrowUpRight />
                          </button>
                        )}
                      {turn?.figure && m.actor === "Indra" && (
                        <ClimateFigure turn={turn} navigate={navigate} />
                      )}
                      {!preview && turn && (
                        <ReplyContext
                          demo={demo}
                          turn={turn}
                          choose={openControl}
                          selectThread={selectThread}
                        />
                      )}
                      {!preview && turn && m.actor === "Indra" && (
                        <StudyLink
                          ctx={ctx}
                          s={data.studies?.find((s) => s.turn === turn.id)}
                        />
                      )}
                      {turn?.goalOffer && !demo && !preview && (
                        <button
                          className="dk-bookmark dk-offer"
                          onClick={() =>
                            show({ kind: "schedules", offer: turn.goalOffer })
                          }
                        >
                          <ListChecks />
                          <span>
                            <strong>
                              Review goal · {turn.goalOffer.cadence}
                            </strong>
                            <small>{turn.goalOffer.text}</small>
                          </span>
                          <ArrowRight />
                        </button>
                      )}
                      {turn?.report && (
                        <Citations
                          ctx={ctx}
                          turn={turn}
                          inspect={inspect}
                          ask={attach}
                          open={cite[citeKey] ?? null}
                          onOpen={(index) =>
                            openCite((all) => ({ ...all, [citeKey]: index }))
                          }
                          selectThread={selectThread}
                        />
                      )}
                      {!preview && turn?.entries?.length > 0 && (
                        <div className="dk-buttons">
                          {turn.entries.map((id) => (
                            <button
                              className="dk-link"
                              key={id}
                              onClick={() => navigate("desk/notebook/" + id)}
                            >
                              <BookOpen />
                              {id}
                            </button>
                          ))}
                        </div>
                      )}
                      {!preview &&
                        m.actor === "Indra" &&
                        !failedGrid &&
                        !(!turn && t.branchOf && i <= t.branchOf.through) && (
                          <details className="dk-actions-more">
                            <summary aria-label="Reply actions">•••</summary>
                            <div className="dk-reply-actions">
                              <ReplyTools
                                ctx={ctx}
                                thread={t}
                                turn={turn}
                                through={i + offset}
                                selectThread={selectThread}
                              />
                              {turn && (
                                <>
                                  <button
                                    className="dk-link dk-give-feedback"
                                    title="Give feedback"
                                    aria-label="Give feedback"
                                    onClick={() =>
                                      setFeedback({
                                        turnId: turn.id,
                                        quote: m.text,
                                      })
                                    }
                                  >
                                    <MessageSquarePlus />
                                  </button>
                                  {!demo && (
                                    <button
                                      className="dk-link dk-give-feedback"
                                      aria-label={
                                        coach?.draft
                                          ? "Review skill"
                                          : "Learn from reply"
                                      }
                                      title={
                                        coach?.draft
                                          ? "Review skill"
                                          : "Learn from reply"
                                      }
                                      onClick={() =>
                                        show(
                                          coach?.draft ||
                                            ["RUNNING", "QUEUED"].includes(
                                              coach?.state,
                                            )
                                            ? { kind: "profile" }
                                            : {
                                                kind: "learn",
                                                id: turn.id,
                                                text: m.text,
                                              },
                                        )
                                      }
                                    >
                                      <Sparkles />
                                      {coach?.draft
                                        ? "Review skill"
                                        : coach?.state === "RUNNING"
                                          ? "Drafting skill"
                                          : null}
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </details>
                        )}
                      {turn?.child && turn.child !== "REVIEW" && (
                        <button
                          className="dk-link"
                          onClick={() => review(turn.child)}
                        >
                          Review {turn.child} <ArrowRight />
                        </button>
                      )}
                    </div>
                    {r && (
                      <div className="dk-box">
                        <Evidence
                          run={r}
                          layout={p.layout}
                          origin={p.origin}
                          ask={attach}
                          open={() => inspect(r.id)}
                        />
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
              {latest?.error && (
                <div className="dk-reply dk-error">{latest.error}</div>
              )}
              {active && (
                <LiveReply
                  active={active}
                  stream={ctx.stream}
                  paused={data.paused}
                >
                  <button
                    className="dk-link"
                    onClick={() =>
                      act(() =>
                        mutate(
                          "stopAgent",
                          { id: "ID!" },
                          { id: active.id },
                          "id",
                        ),
                      )
                    }
                  >
                    Stop
                  </button>
                </LiveReply>
              )}
              {!focus &&
                queue.map((r) => (
                  <button
                    key={r.id}
                    className="dk-run-link"
                    data-id={r.id}
                    onClick={() => review(r.id)}
                  >
                    <Signal
                      urgent={!running(r)}
                      label={running(r) ? "Running" : "Review plan"}
                    />
                    {r.h} · {r.claim}
                    <ChevronRight />
                  </button>
                ))}
              {focus && (
                <div className="dk-box">
                  <div className="dk-line">
                    <strong>{focus.id} · Local CPU</strong>
                    <CloseButton
                      aria-label="Close plan"
                      onClick={() => setPlan(null)}
                    />
                  </div>
                  {preview ? (
                    <p>
                      {focus.claim}. The local app asks for approval before
                      running this calculation. This preview uses published
                      results only.
                    </p>
                  ) : focus.receipt ? (
                    <Evidence run={focus} open={() => inspect(focus.id)} />
                  ) : focus.state === "NEEDS_APPROVAL" &&
                    !focus.decision &&
                    Date.parse(focus.estimate.expiresAt) > Date.now() ? (
                    <>
                      <RunDecision
                        key={focus.id}
                        r={focus}
                        paused={data.paused}
                        busy={busy}
                        save={submit}
                      />
                      <button
                        className="dk-link"
                        onClick={() =>
                          ctx.pop({
                            kind: "test",
                            thread: focus.tid,
                            parentId: focus.h,
                            settings: focus.parameters,
                          })
                        }
                      >
                        Edit plan
                      </button>
                    </>
                  ) : queue.includes(focus) ? (
                    <PlanCard
                      ctx={{ ...ctx, openRun: (r) => review(r.id) }}
                      r={focus}
                      full
                    />
                  ) : (
                    <p>{focus.state}</p>
                  )}
                </div>
              )}
              <div ref={end} />
            </section>
          )}
        </div>
        {tab === "chat" &&
          (preview ? (
            <div className="dk-preview">
              Public preview · Explore the notebook or{" "}
              <a href={repo + "#run-locally"}>
                start a local chat <ArrowUpRight />
              </a>
            </div>
          ) : (
            composer
          ))}
        {panel && (
          <Companion
            key={panel.kind}
            ctx={ctx}
            panel={{ ...panel, thread: t.id }}
            review={review}
            show={show}
            selectThread={selectThread}
          />
        )}
        {feedback && (
          <Feedback
            ctx={ctx}
            target={feedback}
            close={() => setFeedback(null)}
            openReply={(note) => {
              setFeedback(null);
              showRail(false);
              selectThread(note.threadId + "/" + note.turnId);
              if (target === note.turnId)
                document
                  .getElementById("reply-" + target)
                  ?.scrollIntoView({ block: "center" });
            }}
          />
        )}
        <TerminalDock
          ctx={ctx}
          shown={terminal}
          inspect={inspect}
          review={review}
          request={request}
          thread={t.id}
          selectThread={selectThread}
          close={() => showTerm(false)}
        />
      </main>
    </div>
  );
}
