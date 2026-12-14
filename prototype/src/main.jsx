import '../../design/tokens.css'
import '../../design/components.css'
import { ScreenData, StartBranch, SideThread } from './bindings.jsx'
import { Braces, ListChecks } from 'lucide-react'
import { TaskPage, Decision } from './decisions.jsx'
import React, {
  useState,
  useEffect,
  useRef,
  useContext,
  createContext,
} from 'react'
import { createRoot } from 'react-dom/client'
import {
  Sun,
  Sunrise,
  Moon,
  Search,
  Plus,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  BookOpen,
  PanelLeft,
  BookMarked,
  MessagesSquare,
  Network,
  Globe2,
  Server,
  Building2,
  Check,
  FlaskConical,
  ChartNoAxesColumn,
  ArrowUpRight,
  Leaf,
  Menu,
  X,
  Activity,
  Pause,
  Play,
  CircleDot,
  Layers,
  Terminal,
  GitBranch,
  Files,
  Download,
  RotateCcw,
  Copy,
  MessageCircle,
  SlidersHorizontal,
  Clock,
  CloudRain,
  Workflow,
  Database,
  Monitor,
  Users,
  NotebookPen,
  Info,
  CheckCircle2,
  CircleDashed,
  Ellipsis,
  FileText,
} from 'lucide-react'
import { gql, snapshot, mutate, plan, allRuns, command } from './client.mjs'
import garden from '../../design/illustrations/garden-hero.svg'
import rain from '../../design/illustrations/rain-bridge.svg'
import sea from '../../design/illustrations/wave-sea.svg'
import rake from '../../design/illustrations/garden-rakers.svg'
import { Library, Capture, SaveActions } from './library.jsx'
import './style.css'
import { DailyWorkspace, WorkspaceAccess } from './workspace.jsx'

import { Everything, ChatPanel, messageText } from './stream.jsx'
import { Agents, NetworkPage } from './network.jsx'
import {
  PlanCard,
  Row,
  windows,
  RunRow,
  RunStatus as State,
  Branch,
  Replay,
  recent,
  sorted,
} from './controls.jsx'
import { Graph, Checks, ChartLink, Series, ResultCard } from './science.jsx'
import { auto } from './client.mjs'
import { ProjectTree, TreePage, Commons } from './commons.jsx'
import './pilot.css'
import './interaction.css'

import { Desk } from './desk/Desk.jsx'
const C = createContext(null)
const useApp = () => useContext(C)
const pages = {
  tree: ['Project tree', GitBranch],
  everything: ['Everything', Layers],
  graph: ['Research graph', ChartNoAxesColumn],
  network: ['Organisations', Building2],
  agents: ['Agents', Users],
  library: ['Library', NotebookPen],
  project: ['Project', BookMarked],
  today: ['Today', Sunrise],
  tasks: ['Tasks', ListChecks],
  threads: ['Threads', MessagesSquare],
  compute: ['Compute', Server],
  hub: ['Hub', Layers],
  atlas: ['Atlas', Globe2],
  benchmark: ['Benchmark', ChartNoAxesColumn],
  journal: ['Journal', BookOpen],
  people: ['People', Users],
  org: ['Organisation', Building2],
}
const menu = [
  'everything',
  'tree',
  'agents',
  'graph',
  'network',
  'today',
  'tasks',
  'threads',
  'compute',
  'project',
  'library',
  'hub',
  'atlas',
  'benchmark',
  'journal',
  'people',
  'org',
]
const illustrations = [sea, rain, rake]
const titles = [
  'What disappears on a smaller grid?',
  'Rain has more than one clock',
  'The people behind the pixels',
]
const types = ['Field notes', 'Methods', 'People']
const label = {
  NEEDS_APPROVAL: 'Review needed',
  QUEUED: 'Queued',
  RUNNING: 'Running',
  SUCCEEDED: 'Complete',
  FAILED: 'Failed',
  CANCELLED: 'Cancelled',
}
const methods = {
  mean: 'Global mean',
  area: 'Average, then threshold',
  first: 'Threshold, then average',
}
const go = (to) => {
  location.hash = to
  window.scrollTo(0, 0)
}
const join = (...a) => a.filter(Boolean).join(' ')
const fmt = (n, k = 3) => Number(n.toFixed(k)).toString()
const short = (x) => x.slice(0, 10) + '…' + x.slice(-5)
const running = (r) => ['QUEUED', 'RUNNING'].includes(r.state)
const waiting = (r) => r.state === 'NEEDS_APPROVAL'
const newId = () => crypto.randomUUID()
function Mark({ size = 33 }) {
  return <img width={size} height={size} src="/indra.svg" alt="" />
}
function IconBtn({ icon: Icon, title, onClick, style }) {
  return (
    <button
      type="button"
      className="icon"
      aria-label={title}
      title={title}
      onClick={onClick}
      style={style}
    >
      <Icon size={18} />
    </button>
  )
}
function Button({
  children,
  primary = false,
  compact = false,
  className = '',
  ...rest
}) {
  return (
    <button
      className={join(
        'btn in-btn',
        primary && 'primary in-btn--primary',
        compact && 'small in-btn--sm',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}
function Head({ tag, title, children, actions }) {
  return (
    <header className="page-head">
      {tag && <small>{tag}</small>}
      <div className="between">
        <h1>{title}</h1>
        {actions}
      </div>
      {children && <p>{children}</p>}
    </header>
  )
}
function Tabs({ items, value, set }) {
  const strip = useRef()
  useEffect(() => {
    const root = strip.current
    const button = root.querySelector('[aria-pressed="true"]')
    if (button && root.scrollWidth > root.clientWidth)
      root.scrollLeft =
        button.offsetLeft - root.firstElementChild.offsetLeft - 12
  }, [value])
  return (
    <div ref={strip} className="tabs">
      {Object.entries(items).map(([k, name]) => (
        <button key={k} aria-pressed={k === value} onClick={() => set(k)}>
          {name}
        </button>
      ))}
    </div>
  )
}
function Modal({ title, children, close }) {
  const ref = useRef()
  useEffect(() => {
    const d = ref.current
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal">
        <div className="between">
          <h2>{title}</h2>
          <IconBtn title="Close" icon={X} onClick={close} />
        </div>
        {children}
      </div>
    </dialog>
  )
}
function CopyBlock({ text }) {
  const [copied, set] = useState(false)
  return (
    <div className="copy">
      <pre>{text}</pre>
      <IconBtn
        icon={copied ? Check : Copy}
        title="Copy"
        onClick={async () => {
          await navigator.clipboard.writeText(text)
          set(true)
          setTimeout(() => set(false), 1500)
        }}
      />
    </div>
  )
}
function App() {
  const [data, setData] = useState(null),
    [page, setPage] = useState(location.hash.slice(1) || 'desk/chat'),
    [popup, pop] = useState(null),
    [sidebar, toggle] = useState(false)
  const [dark, setDark] = useState(localStorage.indraTheme === 'night'),
    [error, err] = useState(''),
    [offline, setOffline] = useState(false)
  const serial = useRef(0)
  const unsent = useRef(new Map())
  const inspections = useRef(new Map())
  const feedTarget = useRef(null)
  async function refresh() {
    const i = ++serial.current
    try {
      const d = await snapshot()
      if (i === serial.current) {
        setData(d)
        setOffline(false)
      }
    } catch {
      setOffline(true)
    }
  }
  async function act(fn, next) {
    try {
      err('')
      const x = await fn()
      await refresh()
      if (next) next(x)
    } catch (e) {
      err(e.message)
    }
  }
  useEffect(() => {
    refresh()
    const feed = new EventSource('/events')
    feed.onmessage = refresh
    feed.onopen = refresh
    feed.onerror = () => setOffline(true)
    const change = () => {
      setPage(location.hash.slice(1) || 'desk/chat')
      toggle(false)
      pop(null)
      err('')
    }
    const keys = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        pop({ kind: 'search' })
      }
      if (e.key === 'Escape') {
        toggle(false)
        err('')
      }
    }
    window.addEventListener('hashchange', change)
    window.addEventListener('keydown', keys)
    return () => {
      feed.close()
      window.removeEventListener('hashchange', change)
      window.removeEventListener('keydown', keys)
    }
  }, [])
  useEffect(() => {
    const theme = dark ? 'night' : 'paper'
    localStorage.indraTheme = theme
    document.documentElement.dataset.theme = theme
  }, [dark])
  if (!data)
    return (
      <div className="blank">
        {offline
          ? 'Start Indra locally with npm start, then reload.'
          : 'Opening your workspace…'}
      </div>
    )
  const [section, id, view, which] = page.split('/'),
    t = data.threads.find((t) => t.id === id) ?? data.threads[0],
    runs = data.threads.flatMap(allRuns)
  const pending = sorted(runs.filter(waiting))
  const needs =
    pending.length +
    data.discussions.filter((d) => d.task && !d.resolved).length +
    data.turns.filter((j) => ['FAILED', 'INTERRUPTED'].includes(j.state)).length
  const navigate = (p) => {
    pop(null)
    toggle(false)
    go(p)
  }
  const close = () => {
    pop(null)
    err('')
  }
  const openRun = (r) => navigate('thread/' + r.tid + '/evidence/' + r.id)
  const activeChat =
    data.threads.find((thread) => thread.id === feedTarget.current) ??
    data.threads.reduce((a, b) =>
      (a.messages.at(-1)?.at ?? '') >= (b.messages.at(-1)?.at ?? '') ? a : b,
    )
  const value = {
    activeChat,
    unsent,
    inspections,
    feedTarget,
    data,
    act,
    pop,
    close,
    runs,
    pending,
    needs,
    openRun,
    navigate,
    t,
    page,
    offline,
  }
  const nav = (k) => {
    const [name, I] = pages[k]
    return (
      <button
        key={k}
        data-id={k}
        className={join(
          'iv-ni',
          (k === section ||
            (k === 'threads' && section === 'thread') ||
            (k === 'journal' && section === 'article')) &&
            'on',
        )}
        onClick={() => navigate(k)}
      >
        <I />
        {name}
        {k === 'tasks' && needs > 0 && <b>{needs}</b>}
      </button>
    )
  }
  if (section === 'desk')
    return (
      <C.Provider value={value}>
        <Desk ctx={value} dark={dark} toggleTheme={() => setDark(!dark)} />
        {popup && <Popup {...popup} error={error} />}
        {error && !popup && (
          <button className="toast" onClick={() => err('')}>
            {error} ×
          </button>
        )}
      </C.Provider>
    )
  const screen = {
    everything: <Everything ctx={value} parts={{ TurnStatus, Composer }} />,
    graph: <Graph ctx={value} id={id} />,
    network: <NetworkPage ctx={value} id={id} />,
    agents: (
      <Agents ctx={value} connect={id === 'connect' || id === 'cluster'} />
    ),
    library: <Library key={id} ctx={value} parts={libraryParts} tab={id} />,
    project: <Project key={id} initial={id} />,
    today: <Today />,
    tasks: <TaskPage ctx={value} Head={Head} />,
    threads: <Threads />,
    thread: <Thread key={t.id} view={view} which={which} />,
    compute: <Compute />,
    journal: <Journal />,
    article: <Article index={Number(id)} />,
    atlas: <Atlas />,
    people: <People />,
    tree: <TreePage ctx={value} />,
    hub: data.profiles.some((p) => p.id === id) ? (
      <Hub key={id} id={id} />
    ) : (
      <Commons ctx={value} id={id} />
    ),
    benchmark: <Benchmark />,
    org: <Organisation />,
  }
  return (
    <C.Provider value={value}>
      <div className="iv pilot">
        {sidebar && <div className="back" onClick={() => toggle(false)} />}
        <aside className={join('iv-nav', sidebar && 'shown')}>
          <div className="between brandline">
            <button className="brand" onClick={() => navigate('desk/chat')}>
              Indra
            </button>
            <IconBtn
              title="New thread"
              icon={Plus}
              onClick={() => pop({ kind: 'new' })}
            />
          </div>
          <nav>
            {nav('everything')}
            {nav('tasks')}
            <button
              className="iv-ni"
              aria-label="Search workspace"
              onClick={() => pop({ kind: 'search' })}
            >
              <Search />
              Search<span className="k">⌘ K</span>
            </button>
            {['project', 'hub', 'agents', 'compute'].map(nav)}
            <div className="between iv-sec">
              Pinned
              <button
                className="tree-shortcut"
                onClick={() => navigate('tree')}
                title="Open project tree"
              >
                View tree <ArrowUpRight />
              </button>
            </div>
            <ProjectTree ctx={value} />
            <div className="iv-sec">Workspace</div>
            {nav('graph')}
            {nav('library')}
            {nav('network')}
            <details>
              <summary className="iv-ni">
                <ChevronRight />
                More
              </summary>
              {[
                'threads',
                'today',
                'atlas',
                'benchmark',
                'people',
                'journal',
                'org',
              ].map(nav)}
            </details>
          </nav>
          {data.threads.length > 1 && (
            <div className="iv-sec">Recent chats</div>
          )}
          {data.threads.length > 1 &&
            data.threads.slice(0, 4).map((x) => (
              <button
                key={x.id}
                className="iv-ni"
                data-id={x.id}
                onClick={() => navigate('thread/' + x.id)}
              >
                <span
                  className={join('dot', allRuns(x).some(waiting) && 'gold')}
                />
                <span className="t">{x.question}</span>
              </button>
            ))}
          <div className="end">
            <button
              className="status"
              onClick={() => pop({ kind: 'settings' })}
            >
              <span
                className={join(
                  'dot',
                  data.paused || offline ? 'gold' : 'green',
                )}
              />
              {offline
                ? 'Offline'
                : data.paused
                  ? 'Queue paused'
                  : 'Local agent'}
            </button>
            <button
              className="person"
              onClick={() => pop({ kind: 'settings' })}
            >
              <span className="face">R</span>
              <div>
                Researcher<div className="minor">Local workspace</div>
              </div>
              <Ellipsis />
            </button>
          </div>
        </aside>
        <main className="iv-main" data-screen={section}>
          <div className="top iv-bar">
            <div className="row">
              <div className="mobile">
                <IconBtn
                  icon={Menu}
                  title="Menu"
                  onClick={() => toggle(true)}
                />
              </div>
              <button className="crumb" onClick={() => navigate('desk/chat')}>
                Indra
              </button>
              <ChevronRight size={14} />
              <span>
                {pages[section]?.[0] ||
                  (section === 'thread' ? 'Threads' : 'Journal')}
              </span>
            </div>
            <div className="row">
              <IconBtn
                title="This screen as data"
                icon={Braces}
                onClick={() =>
                  pop({
                    kind: 'data',
                    thread: /^thread\/I[0-9]+$/.test(page) ? t.id : page,
                  })
                }
              />
              <WorkspaceAccess ctx={value} pages={pages} busy={!!popup} />
              <IconBtn
                title={dark ? 'Paper theme' : 'Night theme'}
                icon={dark ? Sun : Moon}
                onClick={() => setDark(!dark)}
              />
            </div>
          </div>
          <div
            className={join(
              'wrap',
              section === 'thread' && 'wide',
              section === 'today' && 'home',
              section === 'everything' && 'stream-wrap',
            )}
          >
            {screen[section] || <Today />}
          </div>
        </main>
        {popup && <Popup {...popup} error={error} />}
        {error && !popup && (
          <button className="toast" onClick={() => err('')}>
            {error} ×
          </button>
        )}
      </div>
    </C.Provider>
  )
}
function Composer({
  thread,
  capability,
  autofocus = false,
  initial,
  draft = '',
  stay = false,
  contextControl,
}) {
  const { act, pop, navigate, data, unsent } = useApp()
  // Keep a per-conversation draft in this tab when the researcher opens a graph.
  // Modal suggestions are independent of whatever they were already writing.
  const draftKey = thread && !autofocus && !initial ? thread.id : null
  const latest = thread && data.turns.findLast((j) => j.threadId === thread.id)
  const [role, choose] = useState(
    initial || (capability || !data.runtime.ready ? 'icon' : 'auto'),
  )
  const [fresh, reset] = useState(false)
  const isAgent = role !== 'icon'
  const blocked =
    isAgent && (!data.runtime.ready || (latest && agentBusy(latest)))

  const [input, setInput] = useState(
      () => unsent.current.get(draftKey) ?? draft,
    ),
    [busy, lock] = useState(false)
  const set = (text) => {
    if (draftKey) {
      if (text) unsent.current.set(draftKey, text)
      else unsent.current.delete(draftKey)
    }
    setInput(text)
  }
  const ask = async (e) => {
    e.preventDefault()
    if (!input.trim() || busy || blocked) return
    lock(true)
    await act(
      () =>
        role === 'auto'
          ? auto(thread?.id, input)
          : isAgent
            ? mutate(
                'askAgent',
                { id: 'ID', role: 'ID!', text: 'String!', fresh: 'Boolean' },
                { id: thread?.id, role, text: input, fresh },
                'id threadId',
              )
            : thread
              ? mutate(
                  'message',
                  { id: 'ID!', text: 'String!' },
                  { id: thread.id, text: input },
                  'text',
                )
              : mutate(
                  'create',
                  { question: 'String!', capability: 'String' },
                  { question: input, capability },
                  'id',
                ),
      (r) => {
        set('')
        reset(false)
        if (!stay) navigate('thread/' + (thread?.id || r.threadId || r.id))
      },
    )
    lock(false)
  }
  return (
    <form className="composer" onSubmit={ask}>
      <textarea
        aria-label="Message Indra"
        readOnly={busy}
        autoFocus={autofocus}
        maxLength={thread ? 1200 : 320}
        placeholder={
          role === 'auto'
            ? 'Message Indra or describe a test…'
            : isAgent
              ? 'Ask the ' + role + '…'
              : thread
                ? 'Ask about a result, or try “Test 298 K at zoom 2”'
                : 'Ask Indra a question or start an investigation…'
        }
        value={input}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing)
            ask(e)
        }}
      />
      <div className="between">
        <div className="row">
          <IconBtn
            title="Design an ICON test"
            icon={Plus}
            onClick={() => pop({ kind: 'test', thread: thread?.id })}
          />
          <label className="role-chooser">
            <Mark size={16} />
            <select
              aria-label="Research agent"
              value={role}
              onChange={(e) => {
                choose(e.target.value)
                reset(false)
              }}
            >
              {!capability && (
                <option value="auto" disabled={!data.runtime.ready}>
                  Auto · Indra
                </option>
              )}
              <option value="icon">ICON analyst</option>
              {!capability &&
                data.runtime.roles.map((r) => (
                  <option
                    key={r.id}
                    disabled={!data.runtime.ready}
                    value={r.id}
                  >
                    {agentLabel[r.id]} · OpenCode
                  </option>
                ))}
            </select>
            <ChevronDown size={13} />
          </label>
        </div>
        {contextControl}
        <button
          className="send"
          title="Send"
          aria-label="Send message"
          disabled={busy || blocked || !input.trim()}
        >
          <ArrowUp size={20} />
        </button>
      </div>
      {isAgent && role !== 'auto' && (
        <div className="between runtime-hint">
          <span>
            {data.runtime.ready
              ? 'Local model · drafts only'
              : 'Missing ' + data.runtime.missing.join(', ')}
          </span>
          {thread &&
            data.turns.some(
              (j) =>
                j.threadId === thread.id &&
                j.role === role &&
                j.state === 'COMPLETE',
            ) && (
              <label>
                <input
                  type="checkbox"
                  checked={fresh}
                  onChange={(e) => reset(e.target.checked)}
                />
                Fresh session
              </label>
            )}
          <button
            type="button"
            className="link"
            onClick={() => navigate('library/code')}
          >
            Agent code
          </button>
        </div>
      )}
    </form>
  )
}
function Today() {
  const ctx = useApp()
  const { pending, runs } = ctx,
    date = new Date(),
    hour = date.getHours()
  const focus = pending[0] || runs.find(running) || recent(runs)
  return (
    <DailyWorkspace ctx={ctx} parts={{ Composer, Modal, Tabs, IconBtn }}>
      <div className="hero">
        <img
          src={garden}
          alt="Pines and distant peaks above a raked gravel garden"
        />
        <div className="hello">
          <small>
            {date.toLocaleDateString('en-US', {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
          </small>
          <h1>
            Good{' '}
            {hour < 5
              ? 'evening'
              : hour < 12
                ? 'morning'
                : hour < 17
                  ? 'afternoon'
                  : 'evening'}
            ,<br />
            <em>researcher.</em>
          </h1>
          <p>
            {pending.length
              ? pending.length === 1
                ? 'One experiment is waiting for your review.'
                : pending.length + ' experiments need your review.'
              : runs.some(running)
                ? 'Your local queue has work in progress.'
                : 'Your latest findings are ready.'}
          </p>
        </div>
      </div>
      <section>
        <div className="between heading">
          <h2>Research brief</h2>
          <button className="link" onClick={() => go('threads')}>
            All threads <ArrowRight />
          </button>
        </div>
        {focus &&
          (focus.receipt ? (
            <ResultCard key={focus.id} ctx={ctx} r={focus} />
          ) : (
            <PlanCard key={focus.id} ctx={ctx} r={focus} />
          ))}
      </section>
    </DailyWorkspace>
  )
}
function Threads() {
  const { data, pop } = useApp()
  return (
    <>
      <Head
        tag="Workspace"
        title="Threads"
        actions={
          <Button primary onClick={() => pop({ kind: 'new' })}>
            <Plus />
            New thread
          </Button>
        }
      >
        Each investigation keeps its own questions, tests and decisions.
      </Head>
      {data.threads.map((t) => {
        const list = sorted(allRuns(t))
        const current = list.find(waiting) || list.find(running) || list[0]
        return (
          <Row
            id={t.id}
            key={t.id}
            title={t.question}
            subtitle={
              <span className="thread-excerpt">
                {t.id} · {t.hypotheses.length} hypotheses ·{' '}
                {t.messages.length > 0 &&
                  messageText(data, t, t.messages.length - 1)}
              </span>
            }
            end={current ? <State r={current} /> : 'Open chat'}
            onClick={() => go('thread/' + t.id)}
          />
        )
      })}
    </>
  )
}

function Thread({ view = 'thread', which }) {
  const ctx = useApp()
  const { data, t, pop } = ctx
  useEffect(() => {
    ctx.feedTarget.current = t.id
  }, [ctx.feedTarget, t.id])
  const branches = data.discussions.filter((d) => d.threadId === t.id)
  const selectedBranch = branches.find((d) => d.id === which)

  const runs = allRuns(t),
    selected =
      runs.find((r) => r.id === which) ||
      sorted(runs).find(waiting) ||
      sorted(runs)[0]
  const [panel, setPanel] = useState(false)
  const job = data.turns.findLast((j) => j.threadId === t.id)
  const end = useRef()
  useEffect(() => {
    if (view !== 'thread' || !end.current) return
    const target = which && document.getElementById('message-' + which)
    if (target) target.scrollIntoView({ block: 'center' })
    else end.current.scrollTop = end.current.scrollHeight
  }, [t.messages.length, view, which, job?.state])
  useEffect(() => {
    const node = document.querySelector('.runlist .current')
    if (node)
      node.parentElement.scrollLeft =
        node.offsetLeft - node.parentElement.offsetLeft
  }, [view, which])
  const prev = recent(runs)
  const firstPlan = sorted(runs).find(waiting)
  const focus = selected || prev
  return (
    <>
      <div className="between thread-top">
        <div>
          <small>Investigation · {t.id}</small>
          <h1>{t.question}</h1>
        </div>
        <div className="row">
          <Button compact onClick={() => pop({ kind: 'test', thread: t.id })}>
            <Plus />
            New test
          </Button>
        </div>
      </div>
      <div className="thread-tabs">
        <Tabs
          value={view}
          set={(v) => go('thread/' + t.id + '/' + v)}
          items={{
            thread: 'Thread',
            tree: 'Tree',
            notebook: 'Notebook',
            evidence: 'Evidence',
            files: 'Files',
            cli: 'CLI',
          }}
        />
        {view === 'thread' && (
          <button className="link tools" onClick={() => setPanel(!panel)}>
            <PanelLeft />
            {panel ? 'Hide panel' : 'Open tools'}
          </button>
        )}
      </div>
      {view === 'thread' && (
        <div className="chat-grid">
          <div className="chat">
            <div ref={end} className="log">
              {t.attached.map((id) => (
                <button
                  className="link"
                  key={id}
                  onClick={() => go('hub/' + id)}
                >
                  <Database />
                  {data.profiles.find((p) => p.id === id)?.name}
                </button>
              ))}
              {t.messages.map((m, i) => (
                <MessageRow key={i} m={m} i={i} focus={which === String(i)} />
              ))}
              {prev && <ChartLink ctx={ctx} r={prev} />}
              {sorted(runs.filter((r) => waiting(r) || running(r))).map((r) => (
                <PlanCard
                  key={r.id}
                  ctx={ctx}
                  r={r}
                  primary={r === firstPlan}
                />
              ))}
            </div>
            {branches.length > 0 && (
              <div className="branch-bar">
                {branches.map((d) => (
                  <button
                    key={d.id}
                    className={d.id === which ? 'active' : ''}
                    onClick={() => go('thread/' + t.id + '/thread/' + d.id)}
                  >
                    <GitBranch size={13} /> {d.id} ·{' '}
                    {d.resolved ? 'Resolved' : d.replies.length + ' replies'} ·{' '}
                    {d.anchor.slice(0, 30)}
                  </button>
                ))}
              </div>
            )}
            <TurnStatus job={job} />
            <Composer
              key={t.id + (which?.startsWith('role-') ? which : 'chat')}
              thread={t}
              initial={
                which?.startsWith('role-') && agentLabel[which.slice(5)]
                  ? which.slice(5)
                  : null
              }
            />
          </div>
          <div className="inspector">
            {selectedBranch ? (
              <SideThread
                key={selectedBranch.id}
                ctx={ctx}
                d={selectedBranch}
                parts={{ Button, IconBtn }}
              />
            ) : (
              <ChatPanel ctx={ctx} parts={{ Console }} />
            )}
          </div>
        </div>
      )}
      {view === 'thread' && panel && (
        <div className="thread-dock">
          <Toolbox />
        </div>
      )}
      {view === 'tree' && <Tree />}
      {view === 'notebook' && <Notebook runs={runs} />}
      {view === 'evidence' &&
        (focus ? (
          <div className="evidence-grid">
            <div className="runlist">
              <div className="rail-title">
                Runs <span>{runs.length}</span>
              </div>
              {sorted(runs).map((r) => (
                <RunRow
                  dense
                  key={r.id}
                  r={r}
                  ctx={ctx}
                  selected={r.id === focus.id}
                />
              ))}
            </div>
            <Run key={focus.id} r={focus} />
          </div>
        ) : (
          <Empty />
        ))}
      {view === 'files' && <FileList />}
      {view === 'cli' && <Console />}
    </>
  )
}
function Empty() {
  const { pop, t } = useApp()
  return (
    <div className="blank">
      <p>No tests yet. Set a threshold to compare the two ICON grids.</p>
      <Button primary onClick={() => pop({ kind: 'test', thread: t.id })}>
        Design a test
      </Button>
    </div>
  )
}
function Tree({ compact = false }) {
  const { t, pop, act, openRun } = useApp(),
    all = allRuns(t)
  if (!t.hypotheses.length) return <Empty />
  const depth = (h) =>
    h?.parentId ? 1 + depth(t.hypotheses.find((x) => x.id === h.parentId)) : 0
  return (
    <div className="tree">
      {t.hypotheses.map((h) => {
        const r = all.filter((r) => r.h === h.id).at(-1)
        return (
          <div
            key={h.id}
            className="node"
            style={{ marginLeft: Math.min(depth(h), 3) * 18 }}
          >
            <button
              onClick={() => (r ? openRun(r) : null)}
              disabled={!r}
              className="plain"
            >
              <small>
                {h.parentId && h.parentId + ' ↳ '}
                {h.id} · {h.tests[0].id} {compact ? '' : ' · ' + h.mode}
              </small>
              <div className="claim">{h.claim}</div>
              <State r={r} />
            </button>
            {!compact && (
              <div className="row">
                {!r && (
                  <Button
                    compact
                    onClick={() =>
                      act(
                        () => plan(h.tests[0].id),
                        () => go('thread/' + t.id + '/evidence'),
                      )
                    }
                  >
                    Plan
                  </Button>
                )}
                <Button
                  compact
                  onClick={() =>
                    pop({
                      kind: 'test',
                      thread: t.id,
                      parentId: h.id,
                      settings: r?.parameters,
                    })
                  }
                >
                  <GitBranch />
                  Branch
                </Button>
                {all
                  .filter((r) => r.h === h.id)
                  .map((x) => (
                    <button
                      className="link"
                      key={x.id}
                      onClick={() => openRun(x)}
                    >
                      {x.id}
                      <ArrowUpRight />
                    </button>
                  ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
function Run({ r }) {
  const ctx = useApp()
  const { data, pop } = ctx,
    p = r.parameters
  if (waiting(r) || running(r))
    return (
      <PlanCard key={r.id} ctx={ctx} r={r} full>
        <Prior r={r} />
        {waiting(r) && <Decision r={r} ctx={ctx} methods={methods} />}
      </PlanCard>
    )
  return (
    <div className="evidence-body">
      {r.receipt ? (
        <>
          <ResultCard ctx={ctx} mode="evidence" r={r} />
          <Prior r={r} />
          <p className="minor">
            {p.metric === 'first'
              ? 'Both sides use the same fine cells. Agreement checks the order of operations, not forecast accuracy.'
              : 'These results compare two resolutions of one simulation on the selected days.'}
          </p>
          <div className="row links">
            <a href={'/receipts/' + r.id} download={r.id + '-receipt.json'}>
              Evidence JSON <Download />
            </a>
            <a href={'/results/' + r.id} download={r.id + '.json'}>
              Daily results <Download />
            </a>
            <a href={'/replay/' + r.id + '.py'} download>
              Python replay <Download />
            </a>
          </div>
          <details>
            <summary>Replay in Open Terminal</summary>
            <p>
              Download Python replay and inspect the file. It contains the
              public ICON sample, settings and expected results. Run it in a
              trusted Python 3.9+ workspace. It needs no network access or
              packages.
            </p>
            <CopyBlock text={'python3 Indra-' + r.id + '.py'} />
          </details>
          <SaveActions
            ctx={ctx}
            item={{
              title: r.id + ' · ' + r.claim.slice(0, 115),
              sourceRun: r.id,
              threadId: r.tid,
              text: [
                r.claim,
                methods[p.metric] +
                  ' · zoom ' +
                  p.zoom +
                  ' vs 3 · ' +
                  windows[p.window] +
                  (p.metric === 'mean' ? '' : ' · above ' + p.threshold + ' K'),
                r.passed +
                  ' / ' +
                  r.total +
                  ' days within tolerance (' +
                  p.tolerance +
                  (p.metric === 'mean' ? ' K' : ' pp') +
                  ').',
                'One ICON simulation. No observational reference.',
                'Output SHA-256 · ' + r.receipt.outputs[0].sha256,
              ].join('\n\n'),
            }}
          />
          <button
            className="ix-ghost ix-sm"
            onClick={() => pop({ kind: 'skill', settings: r })}
          >
            Save as skill
          </button>
        </>
      ) : (
        <article className="work-card report">
          <div className="work-body">
            <State r={r} />
            <h3 className="work-title">{r.claim}</h3>
            {r.error && <p>{r.error}</p>}
          </div>
          <footer className="work-actions">
            <Branch ctx={ctx} r={r} />
            <Replay ctx={ctx} r={r} />
          </footer>
        </article>
      )}
      <details>
        <summary>Activity & CLI</summary>
        {data.activity
          .filter((e) => e.subjectId === r.id)
          .map((e) => (
            <p className="minor" key={e.id}>
              {new Date(e.at).toLocaleTimeString()} · {e.summary}
            </p>
          ))}
        <CopyBlock
          text={'./indra.mjs logs ' + r.id + '\n./indra.mjs evidence ' + r.id}
        />
      </details>
    </div>
  )
}
function FileList() {
  return (
    <div className="filelist">
      <h3>Research files</h3>
      <p>Local inputs, code and provenance for this workspace.</p>
      {[
        'daily.csv',
        'inputs.json',
        'protocol.md',
        'icon.f32',
        'science.mjs',
        'check.py',
        'capability-profile.schema.json',
        'evidence.schema.json',
      ].map((name) => (
        <a key={name} href={'/files/' + name} target="_blank" rel="noreferrer">
          <FileText />
          {name}
          <ArrowUpRight />
        </a>
      ))}
    </div>
  )
}
function Console() {
  const [input, set] = useState('indra brief'),
    [output, show] = useState(
      'Try indra brief, hyp tree I1, gate ls or evidence R2. Type help for all commands.',
    )
  return (
    <form
      className="terminal"
      onSubmit={async (e) => {
        e.preventDefault()
        try {
          show(JSON.stringify(await command(input), null, 2))
        } catch (e) {
          show(e.message)
        }
      }}
    >
      <div className="row">
        <Terminal />
        <b>Indra CLI</b> · Read only
      </div>
      <pre>{output}</pre>
      <div className="row">
        ${' '}
        <input
          value={input}
          aria-label="CLI command"
          onChange={(e) => set(e.target.value)}
        />
        <button aria-label="Run CLI command">
          <ArrowRight />
        </button>
      </div>
    </form>
  )
}
function Toolbox() {
  const { t, data, pop, inspections } = useApp()
  const latest = recent(allRuns(t))
  const [tab, set] = useState('cli')
  return (
    <>
      <Tabs
        value={tab}
        set={set}
        items={{
          cli: 'Terminal',
          files: 'Files',
          graph: 'GraphQL',
          changes: 'Changes',
          preview: 'Preview',
        }}
      />
      {tab === 'preview' ? (
        latest ? (
          <>
            <small>{latest.id} · Most recent result</small>
            <Series key={latest.id} inspections={inspections} r={latest} />
          </>
        ) : (
          <p>No completed run yet.</p>
        )
      ) : tab === 'changes' ? (
        <>
          <p>Project artifact revisions and agent changes</p>
          {data.drafts
            .filter((d) => d.threadId === t.id)
            .map((d) => (
              <button
                className="listitem"
                key={d.id}
                onClick={() => pop({ kind: 'artifact', settings: d })}
              >
                {d.title} · {d.versions.length} revisions
              </button>
            ))}
          {data.bundle.events.slice(0, 6).map((e, i) => (
            <p className="minor" key={i}>
              {e.kind} · {e.detail}
            </p>
          ))}
        </>
      ) : tab === 'cli' ? (
        <Console />
      ) : tab === 'files' ? (
        <FileList />
      ) : (
        <CopyBlock text={'{ screen(threadId: "' + t.id + '") }'} />
      )}
    </>
  )
}
function Compute() {
  const ctx = useApp()
  const { runs, data, pop } = ctx
  return (
    <div className="compute-screen">
      <Head
        title="Compute"
        actions={
          <div className="row">
            <button className="ix-ghost" onClick={() => go('agents/cluster')}>
              Connect SSH <ArrowUpRight />
            </button>
            <button
              className="ix-ghost"
              onClick={() => pop({ kind: 'settings' })}
            >
              {data.paused ? <Play /> : <Pause />} Queue controls
            </button>
          </div>
        }
      >
        Local CPU · {data.paused ? 'Queue paused' : 'Queue active'} · New
        calculations need your approval.
      </Head>
      {['Needs you', 'Running', 'History'].map((group, i) => {
        const list = sorted(
          runs.filter((r) =>
            i === 0
              ? waiting(r)
              : i === 1
                ? running(r)
                : !waiting(r) && !running(r),
          ),
        )
        return (
          list.length > 0 && (
            <section key={group} className="list-group">
              <h3>
                {group} <span className="minor">{list.length}</span>
              </h3>
              {list.map((r) =>
                i === 2 ? (
                  <RunRow key={r.id} r={r} ctx={ctx} />
                ) : (
                  <PlanCard key={r.id} r={r} ctx={ctx} />
                ),
              )}
            </section>
          )
        )
      })}
      <details>
        <summary>How providers connect</summary>
        <p>
          The local worker can run the ICON diagnostic. Other providers are
          catalogue drafts.{' '}
          <a
            href="https://openwebui.com/open-terminal"
            target="_blank"
            rel="noreferrer"
          >
            Open Terminal
          </a>{' '}
          is a potential execution environment for institutional workspaces. No
          shell or hosted service is connected.
        </p>
        <p>
          For Open WebUI on this computer, use the optional{' '}
          <a
            href="http://127.0.0.1:4320/openapi.json"
            target="_blank"
            rel="noreferrer"
          >
            OpenAPI tool server
          </a>
          . It exposes only the two public ICON comparisons. Start it separately
          with <code>npm run tools</code>.
        </p>
        <button className="link" onClick={() => go('org')}>
          Describe a provider <ArrowRight />
        </button>
      </details>
    </div>
  )
}
function Popup({
  kind,
  thread,
  parentId,
  settings,
  capability,
  error,
  initial,
  draft,
}) {
  const ctx = useApp()
  const { data, close, act, navigate, pop } = useApp()
  const [q, setQ] = useState(''),
    [p, change] = useState(
      settings || {
        metric: 'area',
        zoom: 0,
        threshold: 300,
        window: 'both',
        tolerance: 1,
      },
    )
  const update = (k, v) =>
    change({
      ...p,
      [k]: v,
      ...(k === 'metric' ? { tolerance: v === 'mean' ? 0.001 : 1 } : {}),
    })
  const all = [
    ...menu.map((k) => [pages[k][0], k]),
    ...data.commons.catalog.map((c) => [c.title, 'hub/' + c.id]),
    ...data.threads.map((t) => [t.question, 'thread/' + t.id]),
    ...data.profiles.map((p) => [p.name, 'hub/' + p.id]),
    ...titles.map((t, i) => [t, 'article/' + i]),
  ]
  const names = {
    artifact: settings?.id ? 'Project artifact' : 'New project artifact',
    personal: 'Personal note',
    branch: 'Start a sub-thread',
    data: 'This screen as data',
    skill: 'Save as skill',
    search: 'Search Indra',
    new: 'New thread',
    assistant: 'Ask Indra',
    test: parentId ? 'Branch from ' + parentId : 'Design a test',
    settings: 'Local agent',
  }
  return (
    <Modal title={names[kind]} close={close}>
      {error && <p className="error">{error}</p>}
      {kind === 'data' && <ScreenData id={thread} CopyBlock={CopyBlock} />}
      {kind === 'branch' && (
        <StartBranch item={settings} ctx={ctx} Button={Button} />
      )}
      {['personal', 'artifact'].includes(kind) && (
        <Capture
          key={kind + (settings?.id || '')}
          ctx={ctx}
          parts={libraryParts}
          kind={kind}
          item={settings}
        />
      )}
      {kind === 'skill' && (
        <form
          className="fields"
          onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.target)
            act(
              () =>
                mutate(
                  'saveSkillFromArtifact',
                  { artifactId: 'ID!', name: 'String!', trigger: 'String!' },
                  {
                    artifactId: settings.id,
                    name: f.get('name'),
                    trigger: f.get('trigger'),
                  },
                  'id',
                ),
              () => navigate('project/skills'),
            )
          }}
        >
          <p>
            Capture the procedure and expected result from {settings.id}. Replay
            and review it before recommending it.
          </p>
          <label>
            Name
            <input
              required
              name="name"
              maxLength={120}
              defaultValue={settings.claim}
            />
          </label>
          <label>
            Trigger phrase
            <input
              required
              name="trigger"
              maxLength={90}
              defaultValue={
                settings.parameters.metric === 'mean'
                  ? 'global mean'
                  : 'hot area'
              }
            />
          </label>
          <Button primary>Save private skill</Button>
        </form>
      )}
      {kind === 'search' && (
        <>
          <input
            autoFocus
            placeholder="Find a thread, capability or story"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {all
            .filter(([name]) => name.toLowerCase().includes(q.toLowerCase()))
            .map(([text, target]) => (
              <button
                className="search-result"
                key={target}
                onClick={() => navigate(target)}
              >
                {text}
                <ArrowUpRight />
              </button>
            ))}
        </>
      )}
      {kind === 'settings' && (
        <>
          <div className="row">
            <Mark /> <b>ICON analyst</b> ·{' '}
            {data.paused ? 'Paused' : 'Available'}
          </div>
          <p>
            The ICON analyst uses fixed rules to prepare comparisons. The
            planner, reviewer and explainer use OpenCode with{' '}
            {data.runtime.model}.{' '}
            {data.runtime.ready
              ? 'Local files installed.'
              : 'Missing ' + data.runtime.missing.join(', ') + '.'}{' '}
            Personal notes stay in your browser.
          </p>
          <p>
            The queue runs while the local server is on, even with the browser
            closed. Pausing stops new queue steps. Your thread history stays on
            this Mac.
          </p>
          <Button
            primary
            onClick={() =>
              act(
                () =>
                  mutate(
                    'pause',
                    { value: 'Boolean!' },
                    { value: !data.paused },
                  ),
                close,
              )
            }
          >
            {data.paused ? 'Resume queue' : 'Pause queue'}
          </Button>
          <hr />
          <button className="link" onClick={() => navigate('library/code')}>
            Agent code and configuration <ArrowRight />
          </button>
          <button className="link" onClick={() => navigate('org')}>
            Organisation settings <ArrowRight />
          </button>
        </>
      )}
      {kind === 'assistant' && (
        <>
          <p>
            {thread
              ? 'Continue in ' +
                data.threads.find((t) => t.id === thread)?.question
              : 'Start a new investigation. This page and your private notes stay out of the message.'}
          </p>
          <Composer
            thread={data.threads.find((t) => t.id === thread)}
            initial={initial}
            draft={draft}
            autofocus
          />
        </>
      )}
      {kind === 'new' && (
        <>
          <p>
            {capability
              ? 'Using ' +
                data.profiles.find((p) => p.id === capability)?.name +
                ' as a reference. '
              : ''}
            Start with a research question. Try “Compare hot area above 298 K at
            zoom 2”.
          </p>
          <Composer capability={capability} autofocus />
        </>
      )}
      {kind === 'test' && (
        <form
          className="fields"
          onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.target)
            act(async () => {
              const id = thread || f.get('thread')
              const h = await mutate(
                'test',
                {
                  id: 'ID!',
                  parentId: 'ID',
                  claim: 'String!',
                  settings: 'Settings!',
                },
                {
                  id,
                  parentId,
                  claim:
                    f.get('claim')?.trim() ||
                    methods[p.metric] +
                      ' at zoom ' +
                      p.zoom +
                      (p.metric === 'mean'
                        ? ''
                        : ' above ' + p.threshold + ' K'),
                  settings: p,
                },
                'id tests {id}',
              )
              const estimate = await plan(h.tests[0].id)
              return 'thread/' + id + '/evidence/' + estimate.runId
            }, navigate)
          }}
        >
          <p>
            Fix a comparison against the 768-cell reference. Each change creates
            a new exploratory test.
          </p>
          {!thread && (
            <label>
              Thread
              <select name="thread">
                {data.threads.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.question}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Hypothesis
            <input
              name="claim"
              maxLength={320}
              placeholder="Optional claim or question"
            />
          </label>
          <label>
            Method
            <select
              value={p.metric}
              onChange={(e) => update('metric', e.target.value)}
            >
              {Object.entries(methods).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <div className="pair">
            <label>
              Test grid
              <select
                value={p.zoom}
                onChange={(e) => update('zoom', +e.target.value)}
              >
                {[0, 1, 2].map((z) => (
                  <option key={z} value={z}>
                    Zoom {z} · {12 * 4 ** z} cells
                  </option>
                ))}
              </select>
            </label>
            <label>
              2020 records
              <select
                value={p.window}
                onChange={(e) => update('window', e.target.value)}
              >
                {Object.entries(windows).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="pair">
            {p.metric !== 'mean' && (
              <label>
                Threshold (K)
                <input
                  type="number"
                  required
                  min="200"
                  max="340"
                  step="any"
                  defaultValue={p.threshold}
                  onChange={(e) => update('threshold', +e.target.value)}
                />
              </label>
            )}
            <label>
              Tolerance ({p.metric === 'mean' ? 'K' : 'pp'})
              <input
                key={p.metric}
                type="number"
                required
                min="0.000000001"
                max="100"
                step="any"
                defaultValue={p.tolerance}
                onChange={(e) => update('tolerance', +e.target.value)}
              />
            </label>
          </div>
          <Button primary>
            Prepare local plan <ArrowRight />
          </Button>
        </form>
      )}
    </Modal>
  )
}
function Notes({ subject }) {
  const { data, act } = useApp()
  return (
    <div className="notes">
      <h3>Reviews & suggestions</h3>
      {data.notes
        .filter((n) => n.subject === subject)
        .map((n) => (
          <div className="comment" key={n.at}>
            <b>{n.author}</b>
            <p>{n.text}</p>
          </div>
        ))}
      <form
        className="fields"
        onSubmit={(e) => {
          e.preventDefault()
          const form = e.target,
            f = new FormData(form)
          act(
            () =>
              mutate(
                'note',
                { subject: 'String!', author: 'String!', text: 'String!' },
                { subject, author: f.get('author'), text: f.get('text') },
              ),
            () => form.reset(),
          )
        }}
      >
        <label>
          Name
          <input name="author" defaultValue="Researcher" required maxLength={80} />
        </label>
        <label>
          Local review
          <textarea
            name="text"
            maxLength={1200}
            required
            placeholder="Suggest a method, or leave a review with its evidence."
          />
        </label>
        <Button compact>Save review</Button>
      </form>
    </div>
  )
}
const catalog = 'https://digital-earths-global-hackathon.github.io/catalog/'
function Hub({ id }) {
  const { data, pop } = useApp(),
    [tab, set] = useState('card')
  const p = data.profiles.find((p) => p.id === id)
  if (p)
    return (
      <>
        <button className="link" onClick={() => go('hub')}>
          <ChevronLeft />
          All capabilities
        </button>
        <Head
          tag={p.provides.kind + ' · ' + p.provider.institution}
          title={p.name}
          actions={
            <Button
              primary
              onClick={() => pop({ kind: 'new', capability: id })}
            >
              Use in a thread <ArrowUpRight />
            </Button>
          }
        >
          {p.provides.summary}
        </Head>
        <Tabs
          value={tab}
          set={set}
          items={{
            card: 'Overview',
            use: 'Use this',
            spec: 'Profile',
            review: 'Reviews',
          }}
        />
        {tab === 'card' && (
          <div className="split">
            <div>
              <h2>Access & provenance</h2>
              <dl>
                <dt>Provider</dt>
                <dd>{p.provider.institution}</dd>
                <dt>Location</dt>
                <dd>{p.constraints.data_locality.location}</dd>
                <dt>Data release</dt>
                <dd>{p.constraints.data_locality.data_leaves_provider}</dd>
                <dt>Approval</dt>
                <dd>{p.constraints.permissions[0]?.approval}</dd>
                <dt>Licence</dt>
                <dd>{p.license}</dd>
                <dt>Citation</dt>
                <dd>{p.citation.text}</dd>
              </dl>
              {id === 'local.indra.icon' ? (
                <a href={catalog} target="_blank" rel="noreferrer">
                  Digital Earths catalogue ↗
                </a>
              ) : (
                <p>{p.access.endpoint.url || 'Runs on local CPU'}</p>
              )}
            </div>
            <div className="card">
              {['local.indra.icon', 'local.indra.healpix'].includes(id) ? (
                <>
                  <small>Evidence · 64 records</small>
                  <h2>Can we use zoom 0?</h2>
                  <p>
                    For global mean temperature, the smaller grid passed every
                    test. For area above 300 K, it failed every test.
                  </p>
                  <button
                    className="link"
                    onClick={() => go('thread/I1/evidence/R2')}
                  >
                    Inspect the comparison <ArrowRight />
                  </button>
                </>
              ) : (
                <>
                  <small>Private draft</small>
                  <h2>Metadata only</h2>
                  <p>
                    Validated against the profile schema. Access to this service
                    and its scientific results remain unverified.
                  </p>
                </>
              )}
            </div>
          </div>
        )}
        {tab === 'use' && (
          <>
            <h3>CLI</h3>
            <CopyBlock text={'./indra.mjs hub search ' + p.id} />
            <h3>GraphQL · /graphql</h3>
            <CopyBlock
              text={
                '{ discover(query: "' +
                p.id +
                '") { id purpose locality license } }'
              }
            />
            <h3>Python</h3>
            <CopyBlock
              text={`import requests
query = '{ discover(query: "${p.id}") { id purpose } }'
print(requests.post("http://127.0.0.1:4317/graphql", json={"query": query}).json())`}
            />
          </>
        )}
        {tab === 'spec' && <CopyBlock text={JSON.stringify(p, null, 2)} />}
        {tab === 'review' && <Notes subject={id} />}
      </>
    )
  return null
}
function Organisation() {
  const { act, navigate, data } = useApp()
  const [summary, set] = useState('')
  const submit = async (e) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    const p = {
      profile_version: 'kcp/0.1',
      id: f.id,
      name: f.name,
      version: '0.1.0',
      provider: { institution: f.institution, contact: f.contact },
      provides: {
        kind: f.kind,
        summary: f.purpose,
        scientific_purpose: [f.purpose],
      },
      access: {
        protocol: f.protocol,
        endpoint: { transport: 'https', url: f.endpoint },
        tools: [
          {
            name: f.operation,
            description: f.purpose,
            input_schema: { type: 'object' },
          },
        ],
      },
      constraints: {
        data_locality: {
          data_leaves_provider: f.locality,
          location: f.location,
        },
        authentication: { scheme: f.scheme },
        permissions: [
          { tool: f.operation, scope: f.scope, approval: f.approval },
        ],
        compute: { cost_model: f.cost },
      },
      evidence: {
        format: 'kce/0.1',
        fields: [
          'inputs',
          'outputs',
          'parameters',
          'execution',
          'software',
          'citations',
        ],
      },
      license: f.license,
      citation: { text: f.citation },
      validation: { status: 'experimental', reference_tests: [f.reference] },
    }
    await act(
      () => mutate('saveProfile', { profile: 'JSON!' }, { profile: p }),
      () => navigate('hub/' + p.id),
    )
  }
  const field = (name, label, ph, attrs = {}) => (
    <label>
      {label}
      <input name={name} placeholder={ph} required maxLength={300} {...attrs} />
    </label>
  )
  const select = (name, label, list) => (
    <label>
      {label}
      <select name={name}>
        {list.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  )
  return (
    <>
      <Head tag="Organisation" title="Bring your own infrastructure">
        Describe a resource without moving the data. Profiles stay private on
        this computer. Saving a draft does not contact an endpoint, provision
        access or publish anything.
      </Head>
      <div className="split org">
        <form className="fields" onSubmit={submit}>
          <h3>01 · Who maintains this resource?</h3>
          <div className="pair">
            {field('institution', 'Organisation', 'Your institution')}
            {field('contact', 'Contact', 'Public contact or team')}
          </div>
          {field('id', 'Resource ID', 'org.example.weather', {
            pattern: '[a-z0-9]+(\\.[a-z0-9\\-]+)+',
            title: 'Use lowercase reverse DNS, e.g. org.example.weather',
          })}
          <div className="pair">
            {field('name', 'Resource name', 'Daily precipitation')}
            {select('kind', 'Kind', [
              'data',
              'knowledge',
              'model',
              'diagnostic',
              'evaluation',
              'compute',
              'assistant',
              'catalogue',
            ])}
          </div>
          {field(
            'purpose',
            'What does it provide?',
            'Describe the scientific purpose',
          )}
          <h3>02 · How can it be used?</h3>
          {field('endpoint', 'HTTPS endpoint', 'https://example.org/data', {
            type: 'url',
            pattern: 'https://.+',
          })}
          <div className="pair">
            {select('protocol', 'Interface', [
              'other',
              'mcp',
              'openapi',
              'ogc-api-processes',
              'a2a',
            ])}
            {field('operation', 'Operation', 'read_subset')}
          </div>
          <h3>03 · What stays local?</h3>
          <div className="pair">
            {select('locality', 'Data may leave', [
              'never',
              'aggregates-only',
              'subsets',
              'yes',
            ])}
            {field('location', 'Execution site', 'Institutional cluster')}
          </div>
          <div className="pair">
            {select('scheme', 'Sign-in', ['oauth2', 'other', 'none'])}
            {select('approval', 'Human approval', [
              'always',
              'above-threshold',
              'never',
            ])}
          </div>
          {field('scope', 'Permission scope', 'researchers:read')}
          {field(
            'cost',
            'Compute limits and cost',
            'Read only, or describe thresholds',
          )}
          <h3>04 · What evidence travels with a result?</h3>
          <p>
            Each record requests inputs, outputs, parameters, execution site,
            software version and citations.
          </p>
          {field('reference', 'Reference test', 'Validation method or pending')}
          <h3>05 · What does reuse require?</h3>
          <div className="pair">
            {field('license', 'Licence', 'Terms of reuse')}
            {field('citation', 'Citation', 'How to cite the work')}
          </div>
          <Button primary>
            Validate & save private draft <ArrowRight />
          </Button>
        </form>
        <div>
          <div className="card">
            <small>Local workspace</small>
            <h2>{data.profiles.length} resources</h2>
            <p>
              Only the built-in ICON diagnostic can execute. Sign-in settings
              describe provider policy. Never enter credentials.
            </p>
            <button className="link" onClick={() => go('hub')}>
              Review resources <ArrowRight />
            </button>
          </div>
          <h3>Integration guide</h3>
          {Object.entries({
            JupyterHub:
              'Use the Python query on a Hub card from a notebook on this Mac. Remote hubs need a provider adapter.',
            'Slurm / HPC':
              'Keep jobs and protected fields at the institution. Register a compute capability with its approval policy.',
            'Open WebUI':
              'A proposed host for institutional chat and tools. The built-in CLI here only reads Indra data.',
            'GitHub & Zotero':
              'Link a public repository or reference by entering its citation and HTTPS endpoint. No automatic sync.',
          }).map(([k, v]) => (
            <details key={k}>
              <summary>{k}</summary>
              <p>{v}</p>
            </details>
          ))}
          <a
            target="_blank"
            rel="noreferrer"
            href="https://openwebui.com/sovereign-ai"
          >
            Sovereign AI reference ↗
          </a>
        </div>
      </div>
    </>
  )
}
const models = [
  [
    'Climate emulators',
    'Ai2 Climate Emulator · ACE',
    'Explore long rollouts trained on atmospheric data. Check global budgets and extremes separately.',
    'https://allenai.org/climate-modeling',
  ],
  [
    'Weather downscaling',
    'Vernier · OlmoEarth',
    'Evaluate fine-scale weather estimates against independent stations rather than visual sharpness.',
    'https://allenai.org/blog/weather-downscaling',
  ],
  [
    'Physics simulations',
    'ICON · IFS-FESOM',
    'Use a numerical simulation when you need physical fields and a defined grid. Document resolution, forcing and spin-up.',
    catalog,
  ],
  [
    'AI forecasters',
    'GraphCast · AIFS · Aurora · FengWu',
    'Forecast future atmospheric states from prior conditions. Compare skill at the same lead times against a numerical baseline.',
    'https://weatherbench2.readthedocs.io/en/latest/',
  ],
  [
    'Probabilistic forecasts',
    'GenCast',
    'Study the spread of possible outcomes. Check calibration and skill across an ensemble.',
    'https://deepmind.google/science/gencast/',
  ],
  [
    'Hybrid models',
    'NeuralGCM',
    'Combine atmospheric dynamics and learned processes. Check stability over the intended rollout length.',
    'https://github.com/neuralgcm/neuralgcm',
  ],
  [
    'Generative emulators',
    'cBottle',
    'Explore distributions of plausible atmospheric states. Test extremes and spatial structure against independent data.',
    'https://github.com/NVlabs/cBottle',
  ],
  [
    'Earth observation',
    'OlmoEarth',
    'Use learned representations of Earth observations. Hold out locations and dates when evaluating transfer.',
    'https://allenai.org/olmoearth',
  ],
]
const techniques = [
  [
    'Equal-area averaging',
    'Within tolerance',
    'The global mean was preserved on the tested ICON records. Check masks and missing values before reusing this approach.',
    'R1',
  ],
  [
    'Threshold after averaging',
    'Outside tolerance',
    'The coarser field erased above-threshold area. Treat this as a rejected shortcut for these windows.',
    'R2',
  ],
  [
    'Threshold first',
    'Suggested method',
    'Apply the indicator to the finer grid, then aggregate fractions. This preserves the statistic by construction.',
    'R3',
  ],
]
const media = [
  [
    'Case study',
    'Asta Theorizer · Dew-point anomalies in Peru',
    'https://allenai.org/blog/theorizer-in-asta',
  ],
  [
    'Benchmark',
    'AstaBench · Evaluating scientific agents',
    'https://allenai.org/asta/bench',
  ],
  ['Dataset', 'Digital Earths Global Hackathon catalogue', catalog],
  [
    'Notebook',
    'Getting started with hierarchical HEALPix data',
    'https://easy.gems.dkrz.de/Processing/healpix/healpix_starter.html',
  ],
  [
    'Talk',
    'Building useful datasets for Earth system model output',
    'https://digital-earths-global-hackathon.github.io/talks/technical/useful_datasets/index.html',
  ],
  [
    'Paper',
    'TerraBench · grounded Earth science reasoning',
    'https://arxiv.org/abs/2606.13148',
  ],
  [
    'Paper',
    'ClimateAgent · end-to-end climate data workflows',
    'https://arxiv.org/abs/2511.20109',
  ],
]
function Atlas() {
  const [tab, set] = useState('models'),
    [q, search] = useState(''),
    [focus, choose] = useState('')
  const rows = { models, techniques, media }[tab].filter((a) =>
    a.join(' ').toLowerCase().includes(q.toLowerCase()),
  )
  return (
    <>
      <Head tag="Commons" title="Atlas">
        A field guide to model families, research techniques and source
        material. Model entries are reading references.
      </Head>
      <Tabs
        items={{ models: 'Models', techniques: 'Techniques', media: 'Media' }}
        value={tab}
        set={(v) => {
          search('')
          choose('')
          set(v)
        }}
      />
      <input
        type="search"
        placeholder={'Search ' + tab}
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      {!rows.length && <p>No matching entries.</p>}
      {rows.map(([title, sub, body, url]) =>
        tab === 'media' ? (
          <a
            key={sub}
            className="listitem"
            href={body}
            target="_blank"
            rel="noreferrer"
          >
            <div>
              <small>{title}</small>
              <h3>{sub}</h3>
            </div>
            <ArrowUpRight />
          </a>
        ) : (
          <div key={title}>
            <button
              className="listitem"
              onClick={() => choose(focus === title ? '' : title)}
            >
              <div>
                <small>{sub}</small>
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
              <ChevronDown />
            </button>
            {title === focus && (
              <div className="card">
                {tab === 'models' ? (
                  <a href={url} target="_blank" rel="noreferrer">
                    Explore reference ↗
                  </a>
                ) : (
                  <button
                    className="link"
                    onClick={() => go('thread/I1/evidence/' + url)}
                  >
                    Inspect ICON test <ArrowRight />
                  </button>
                )}
                <Notes subject={title} />
              </div>
            )}
          </div>
        ),
      )}
    </>
  )
}
const tasks = [
  [
    'Discovery',
    'Find a matching dataset and version, then check provider and access.',
  ],
  [
    'Climate indices',
    'Reproduce an index with a fixed definition and reference period.',
  ],
  [
    'Units & calendars',
    'Distinguish 360-day years, leap days and unit conversions.',
  ],
  [
    'Area weighting',
    'Use the correct cell areas. The local study uses complete equal-area HEALPix fields.',
  ],
  ['Ensembles', 'Separate internal spread from differences among models.'],
  [
    'Observations',
    'Align masks, coverage and time support with an independent reference.',
  ],
  ['Plausibility', 'Flag physically implausible or unsupported results.'],
  ['Model code', 'Test a change without modifying the baseline.'],
  [
    'Reproduction',
    'Repeat a published diagnostic from pinned inputs and compare the result.',
  ],
]
function Benchmark() {
  const { runs } = useApp(),
    [a, b] = ['R1', 'R2'].map((id) => runs.find((r) => r.id === id))
  return (
    <>
      <Head tag="Evaluation" title="Earth & climate benchmark">
        Nine proposed tasks for testing assistants against fixed capabilities.
        The local study is a diagnostic baseline. Independent agents have yet to
        be evaluated.
      </Head>
      <div className="card">
        <small>Local baseline · ICON · two windows</small>
        <h2>One calculation, two verdicts</h2>
        <div className="stats">
          {[a, b].map((r) => (
            <button
              key={r.id}
              className="plain"
              onClick={() => go('thread/I1/evidence/' + r.id)}
            >
              <small>{methods[r.parameters.metric]}</small>
              <h2>
                {r.passed} / {r.total} <ArrowUpRight />
              </h2>
              <State r={r} />
            </button>
          ))}
        </div>
        <p>
          These counts test grid substitution. An agent that accurately reports
          the failed substitution should receive credit.
        </p>
      </div>
      <section>
        <h2>Task library</h2>
        {tasks.map(([name, desc], i) => (
          <details key={name}>
            <summary>
              T{i + 1}　{name}
            </summary>
            <p>{desc}</p>
            {[3, 8].includes(i) && (
              <button className="link" onClick={() => go('thread/I1/tree')}>
                Inspect related local tests <ArrowRight />
              </button>
            )}
            <Notes subject={'T' + (i + 1)} />
          </details>
        ))}
      </section>
      <h2>Comparison protocol</h2>
      <p>
        Following{' '}
        <a
          href="https://allenai.org/asta/resources"
          target="_blank"
          rel="noreferrer"
        >
          AstaBench’s standard tool approach
        </a>
        , freeze the literature cutoff, permitted tools and data revision for
        each trial.
      </p>
      <p>
        Record each assistant and language model separately. Hold the inputs and
        tools fixed. Review correctness, traceability, replay, uncertainty,
        resource use and policy compliance. Require independent reference
        calculations before publishing a score.
      </p>
    </>
  )
}
function Stories() {
  return (
    <div className="stories">
      {titles.map((title, i) => (
        <button key={title} onClick={() => go('article/' + i)}>
          <img src={illustrations[i]} alt="" />
          <small>{types[i]}</small>
          <h3>{title}</h3>
        </button>
      ))}
    </div>
  )
}
function Journal() {
  return (
    <>
      <Head tag="The Indra journal" title="Notes from the field">
        Short essays about climate data, how we work with it and the people who
        make it usable.
      </Head>
      <Stories />
      <section>
        <h2>Reading room</h2>
        {media.slice(0, 3).map(([type, name, href]) => (
          <a
            className="listitem"
            key={name}
            href={href}
            target="_blank"
            rel="noreferrer"
          >
            <div>
              <small>{type}</small>
              <h3>{name}</h3>
            </div>
            <ArrowUpRight />
          </a>
        ))}
      </section>
    </>
  )
}
function Article({ index: i }) {
  const copy = [
    [
      'On the first day in our sample, 82 of 768 cells had a daily temperature above 300 K. We looked at the same atmosphere through twelve larger cells. Suddenly there were none.',
      'What changed?',
      'An average can preserve a global mean while hiding every local exceedance. Once the hotter cells mix with the cooler ones, no amount of precision in the final sum can recover the original count.',
      'We repeated the comparison on a second window. The mean passed every check. The area test failed every time. These are two views of one simulation, and neither measures the actual weather.',
      'A better question',
      'Which operations can we safely move to the cheaper grid? For hot area, turn each fine cell into a yes or no first. The average of those answers is a fraction we can keep.',
    ],
    [
      'Imagine rain falling just before midnight. One archive labels the day by its start, another by its end. A join on the printed date can put the same shower a day apart.',
      'Look for the interval',
      'A timestamp is a label. Bounds describe the span of time it represents. A rate needs a duration before it can become a total. This matters when a model calendar does not share the length of our months.',
      'Our temperature example starts with a record labelled January 2. The simulation begins January 1. The absence of explicit bounds is reason enough to preserve both record index and label.',
      'A review habit',
      'Before comparing two fields, ask a second person to reconstruct the interval, units and calendar using only the metadata. If they cannot, carry the ambiguity into the result.',
    ],
    [
      'A global field arrives on a laptop as a few lines of code. The people who made the simulation, chose a grid, maintained the storage and documented the catalogue can disappear behind a variable name.',
      'Follow the record',
      'For this ICON study, the Digital Earths catalogue credits Karl-Hermann Wieners, Marco Giorgietta and Siddhant Tibrewal. The simulation comes from the Max Planck Institute for Meteorology. DKRZ hosts the source objects.',
      'The hierarchy is part of the science. How the data were remapped and aggregated determines which questions a researcher can ask of the smaller copy.',
      'Keep the credit attached',
      'A useful handoff includes the original catalogue, its citation, the method, the people responsible and the limits of the derived result. A plot alone carries very little of that history.',
    ],
  ][i]
  if (!copy) return <Journal />
  return (
    <article className="essay">
      <button className="link" onClick={() => go('journal')}>
        <ChevronLeft />
        Journal
      </button>
      <small>{types[i]} · Indra editorial</small>
      <h1>{titles[i]}</h1>
      <img
        src={illustrations[i]}
        alt={
          [
            'Waves and a rising sun',
            'A figure crossing a bridge in rain',
            'Gardeners raking gravel',
          ][i]
        }
      />
      {copy.map((s, j) =>
        j === 1 || j === 4 ? <h2 key={j}>{s}</h2> : <p key={j}>{s}</p>,
      )}
      <div className="row">
        <Button primary onClick={() => go('thread/I1/tree')}>
          Open investigation <ArrowRight />
        </Button>
        <a href={catalog} target="_blank" rel="noreferrer">
          Source catalogue ↗
        </a>
      </div>
    </article>
  )
}
function People() {
  const { data } = useApp()
  return (
    <>
      <Head tag="Commons" title="People">
        Contributors credited on the source dataset and the researchers working
        locally.
      </Head>
      <div className="people-hero">
        <img src={rake} alt="People tending a gravel garden" />
        <div>
          <small>Journal · People</small>
          <h2>The people behind the pixels</h2>
          <button className="link" onClick={() => go('article/2')}>
            Read the story <ArrowRight />
          </button>
        </div>
      </div>
      {['Karl-Hermann Wieners', 'Marco Giorgietta', 'Siddhant Tibrewal'].map(
        (name) => (
          <a
            key={name}
            className="listitem"
            target="_blank"
            rel="noreferrer"
            href={catalog}
          >
            <div>
              <h3>{name}</h3>
              <p>ICON d3hp003 · Catalogue credit</p>
            </div>
            <ArrowUpRight />
          </a>
        ),
      )}
      <section>
        <h2>Local workspace</h2>
        <p>
          Researcher · {data.threads.length} threads · {data.notes.length} local
          reviews in this workspace
        </p>
        {data.notes.map((n) => (
          <div className="comment" key={n.at}>
            <small>
              {n.author} · {n.subject}
            </small>
            <p>{n.text}</p>
          </div>
        ))}
      </section>
    </>
  )
}
createRoot(document.getElementById('root')).render(<App />)
function Project({ initial }) {
  const { data, runs, openRun, act } = useApp()
  const tab = initial || 'ask',
    set = (v) => go('project/' + v),
    [q, edit] = useState('What happens to hot area?'),
    [answer, show] = useState(null),
    [kind, change] = useState('all')
  return (
    <>
      <Head title="Indra pilot" tag="Local project · Researcher & ICON analyst">
        Test the pinned fields, keep computation local and preserve the evidence
        behind each decision.
      </Head>
      <Tabs
        items={{
          ask: 'Ask',
          agents: 'Agents',
          findings: 'Findings',
          skills: 'Skills',
          directory: 'Connectors',
          models: 'Models',
        }}
        value={tab}
        set={set}
      />
      {tab === 'agents' && <AgentRoles set={set} />}
      {tab === 'ask' && (
        <>
          <form
            className="fields"
            onSubmit={(e) => {
              e.preventDefault()
              act(
                () =>
                  mutate(
                    'ask',
                    { question: 'String!', sources: '[String!]!' },
                    { question: q, sources: ['evidence'] },
                    'text citations wroteFindings {claim scope limits}',
                  ),
                show,
              )
            }}
          >
            <label>
              Search completed local tests
              <input
                maxLength={320}
                required
                value={q}
                onChange={(e) => edit(e.target.value)}
              />
            </label>
            <Button primary>
              <Search />
              Find evidence
            </Button>
          </form>
          {answer && (
            <div className="card" style={{ marginTop: 18 }}>
              <small>Local synthesis · {answer.citations.length} sources</small>
              <p>{answer.text}</p>
              {answer.citations.map((id, i) => (
                <button
                  key={id}
                  className="search-result"
                  onClick={() => openRun(runs.find((r) => r.id === id))}
                >
                  [{i + 1}] {id} · {answer.wroteFindings[i].scope}
                  <ArrowUpRight />
                </button>
              ))}
              <p>
                Limited to a single simulation. These results do not establish
                observational accuracy.
              </p>
            </div>
          )}
          <section>
            <h2>Competing explanations</h2>
            <p>Why can the global mean match while the hot area disappears?</p>
            <div className="split">
              <div className="card">
                <small>01 · Check the data</small>
                <h3>A different set of days?</h3>
                <p>
                  The snapshot preparation checks matching timestamps, complete
                  fields and units. That rules out a simple index mismatch in
                  this comparison.
                </p>
                <a href="/files/check.py" target="_blank" rel="noreferrer">
                  Inspect preparation code ↗
                </a>
              </div>
              <div className="card">
                <small>02 · Check the method</small>
                <h3>Does averaging hide extremes?</h3>
                <p>
                  If thresholding first restores the area share, the order of
                  operations explains the gap on these fields. The fine-grid
                  data are still required.
                </p>
                <button
                  className="link"
                  onClick={() => go('thread/I1/evidence/R3')}
                >
                  Inspect the test <ArrowRight />
                </button>
              </div>
            </div>
            <p className="minor">
              These are curated explanations. The evidence links point to the
              local study.{' '}
              <a
                href="https://allenai.org/blog/theorizer-in-asta"
                target="_blank"
                rel="noreferrer"
              >
                Read the related Ai2 case from Peru ↗
              </a>
            </p>
          </section>
          <Literature />
        </>
      )}
      {tab === 'findings' &&
        data.findings.map((f) => (
          <button
            key={f.id}
            className="listitem"
            onClick={() =>
              openRun(runs.find((r) => r.id === f.evidence[0].runId))
            }
          >
            <div>
              <small>
                {f.id} · {f.scope}
              </small>
              <h3>{f.claim}</h3>
              <p>{f.limits}</p>
            </div>
            <ArrowUpRight />
          </button>
        ))}
      {tab === 'skills' && (
        <>
          <Button onClick={() => go('library/bundles')}>
            Skills & bundles <ArrowUpRight />
          </Button>
          <p>
            Capture a completed test as a private procedure. A matching replay
            confirms reproducibility, even for a rejected hypothesis. Review the
            scientific conclusion separately.
          </p>
          {!data.skills.length && (
            <Button onClick={() => go('thread/I1/evidence/R2')}>
              Start with the hot-area result <ArrowRight />
            </Button>
          )}
          {data.skills.map((s) => {
            const item = data.proposals.find((p) => p.skill === s.id)
            const r = runs.find((r) => r.id === s.runId)
            return (
              <section className="card" key={s.id}>
                <small>
                  {s.id} · v{s.version} · {item.state.replaceAll('_', ' ')}
                </small>
                <h2>{s.description}</h2>
                <p>{s.trigger}</p>
                <CopyBlock
                  text={
                    '# ' +
                    s.description +
                    '\n\nWhen to use: ' +
                    s.trigger +
                    '\nInput: ICON d3hp003\nMethod: ' +
                    methods[r.parameters.metric] +
                    '\nSettings: ' +
                    JSON.stringify(r.parameters) +
                    '\nReference: ' +
                    r.receipt.outputs[0].sha256 +
                    '\nReplay: ./indra.mjs replay ' +
                    r.id +
                    '\nCompare every row with the reference, then inspect the verdict.'
                  }
                />
                {s.lastTest && (
                  <p>
                    {s.lastTest.scope} ·{' '}
                    {s.lastTest.verdict === 'WITHIN_TOLERANCE'
                      ? 'Exact output match'
                      : 'Mismatch'}
                  </p>
                )}
                <div className="row">
                  {item.state === 'PROPOSED' && (
                    <Button
                      primary
                      onClick={() =>
                        act(() =>
                          mutate(
                            'testSkill',
                            { skillId: 'ID!' },
                            { skillId: s.id },
                            'id',
                          ),
                        )
                      }
                    >
                      Run local replay test
                    </Button>
                  )}
                  {item.state === 'AWAITING_REVIEW' && (
                    <>
                      <Button
                        primary
                        onClick={() =>
                          act(() =>
                            mutate(
                              'promote',
                              { proposalId: 'ID!' },
                              { proposalId: item.id },
                              'id',
                            ),
                          )
                        }
                      >
                        Promote for reuse
                      </Button>
                      <Button
                        onClick={() =>
                          act(() =>
                            mutate(
                              'reject',
                              { proposalId: 'ID!', reason: 'String!' },
                              {
                                proposalId: item.id,
                                reason: 'Declined in project review',
                              },
                              'id',
                            ),
                          )
                        }
                      >
                        Reject
                      </Button>
                    </>
                  )}
                  {item.state === 'PROMOTED' && (
                    <Button primary onClick={() => openRun(r)}>
                      Open reusable test
                    </Button>
                  )}
                  <button className="link" onClick={() => openRun(r)}>
                    Reference {s.runId} <ArrowRight />
                  </button>
                </div>
              </section>
            )
          })}
        </>
      )}
      {tab === 'directory' && (
        <>
          <p>
            Only the two local adapters run here. A listed assistant is a
            prospective research peer. Registration and access must come from
            its operator.
          </p>
          <select
            aria-label="Resource type"
            value={kind}
            onChange={(e) => change(e.target.value)}
          >
            <option value="all">All resources</option>
            {[...new Set(data.connectors.map((c) => c.kind))].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          {data.connectors
            .filter((c) => kind === 'all' || kind === c.kind)
            .map((c) => (
              <details key={c.id}>
                <summary>
                  {c.id} · {c.kind.toLowerCase()} ·{' '}
                  {c.status === 'CONNECTED'
                    ? 'Connected locally'
                    : 'Listed in statement'}
                </summary>
                {c.status === 'CONNECTED' ? (
                  <button className="link" onClick={() => go('hub/' + c.id)}>
                    Open capability card <ArrowRight />
                  </button>
                ) : (
                  <p>
                    Provider, revision, interface, data policy, licence and
                    verification scope await confirmation.
                  </p>
                )}
              </details>
            ))}
        </>
      )}
      {tab === 'models' && (
        <>
          <h2>Assistant models</h2>
          <p>
            The local analyst uses deterministic rules. No hosted or local
            language model is connected. Suggested roles for evaluation include
            retrieval with SPECTER3 and report generation with AstaBrief.
          </p>
          <h2>Earth system models</h2>
          <p>
            Indra has a local copy of outputs from ICON. Earth system model
            inference and external computing remain disconnected.
          </p>
          <button className="link" onClick={() => go('atlas')}>
            Browse model families <ArrowRight />
          </button>
        </>
      )}
    </>
  )
}
function Prior({ r }) {
  const [similar, set] = useState([])
  useEffect(() => {
    gql('query($d:String!){prior(planDigest:$d){run{id} exact differences}}', {
      d: r.planDigest,
    })
      .then((x) => set(x.prior.filter((p) => p.run.id !== r.id)))
      .catch(() => set([]))
  }, [r.id])
  const hit = similar[0]
  if (r.reusedFrom)
    return (
      <p className="ai" style={{ padding: 14, borderRadius: 12 }}>
        Reused the result and receipt from {r.reusedFrom}. No new calculation
        ran.
      </p>
    )
  if (r.replays)
    return (
      <p>Explicit replay of {r.replays}. Approval runs the same test again.</p>
    )
  if (!hit || !waiting(r)) return null
  return (
    <p className="minor">
      {hit.exact
        ? 'Matching result available from ' + hit.run.id
        : 'Related run ' +
          hit.run.id +
          ' differs in ' +
          hit.differences.join(', ') +
          '.'}
    </p>
  )
}
function Literature() {
  const [title, setTitle] = useState(
    'Generating Literature-Driven Scientific Theories at Scale',
  )
  const [item, setItem] = useState(null),
    [busy, wait] = useState(false),
    [error, show] = useState('')
  const { data, act } = useApp()
  const saved = data.notes.filter((n) => n.subject === 'Ai2 reference')
  return (
    <section className="card">
      <small>Optional external lookup</small>
      <h2>Look up a paper</h2>
      <p>
        Send only the title below to the{' '}
        <a
          target="_blank"
          rel="noreferrer"
          href="https://allenai.org/asta/resources/mcp"
        >
          Ai2 Asta Scientific Corpus
        </a>
        . Keep private material out of this field. No thread or dataset is
        included.
      </p>
      <form
        className="fields"
        onSubmit={async (e) => {
          e.preventDefault()
          wait(true)
          show('')
          setItem(null)
          try {
            const result = await gql(
              'mutation($title:String!){lookupTitle(title:$title){id title url}}',
              { title },
            )
            setItem(result.lookupTitle)
          } catch (e) {
            show(e.message)
          } finally {
            wait(false)
          }
        }}
      >
        <input
          aria-label="Public paper title"
          required
          maxLength={320}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value)
            setItem(null)
          }}
        />
        <Button disabled={busy}>
          {busy ? 'Looking up…' : 'Send title to Ai2'}
          <ArrowUpRight />
        </Button>
      </form>
      {error && <p>{error}</p>}
      {item && (
        <>
          <p>
            Closest title match ·{' '}
            <a target="_blank" rel="noreferrer" href={item.url}>
              {item.title} ↗
            </a>
          </p>
          <Button
            compact
            disabled={saved.some((n) => n.text.includes(item.id))}
            onClick={() =>
              act(() =>
                mutate(
                  'note',
                  { subject: 'String!', author: 'String!', text: 'String!' },
                  {
                    subject: 'Ai2 reference',
                    author: 'Researcher',
                    text: item.title + ' · ' + item.url,
                  },
                ),
              )
            }
          >
            {saved.some((n) => n.text.includes(item.id))
              ? 'Saved locally'
              : 'Save reference'}
          </Button>
        </>
      )}
      {saved.map((n) => (
        <p key={n.at}>{n.text}</p>
      ))}
    </section>
  )
}
function Notebook({ runs }) {
  const { t, data, openRun } = useApp()
  const notes = data.notes.filter((n) => n.subject === t.id)
  const references = data.notes.filter((n) => n.subject === 'Ai2 reference')
  const line = (r) =>
    r.receipt
      ? r.passed +
        ' of ' +
        r.total +
        ' days within tolerance · ' +
        r.evidence[0].verdict.replaceAll('_', ' ').toLowerCase() +
        (r.reusedFrom
          ? ' · reused ' + r.reusedFrom
          : r.replays
            ? ' · replay of ' + r.replays
            : '')
      : label[r.state]
  function download() {
    const body = [
      '# ' + t.question,
      'Indra · ' + t.id + ' · ' + new Date().toISOString(),
      '## Test record',
      ...runs.flatMap((r) => [
        '### ' + r.h + ' · ' + r.id + ' · ' + r.claim,
        line(r),
        ...(r.decision
          ? [
              r.decision.id +
                ' · ' +
                (r.decision.allowed ? 'Approved' : 'Declined') +
                ' for this plan',
            ]
          : []),
        methods[r.parameters.metric] + ' · ' + JSON.stringify(r.parameters),
        'Plan SHA-256 `' + r.planDigest + '`',
        ...(r.receipt
          ? [
              'Output SHA-256 `' + r.receipt.outputs[0].sha256 + '`',
              '[Daily results](' +
                location.origin +
                '/results/' +
                r.id +
                ') · [Receipt](' +
                location.origin +
                '/receipts/' +
                r.id +
                ')',
            ]
          : []),
      ]),
      ...(runs.length
        ? [
            'ICON d3hp003 · daily mean 2 m air temperature · comparison to HEALPix zoom 3. Both levels are aggregated. This single simulation cannot establish observational accuracy. Thresholding first uses the reference data by construction.',
            '[Source and attribution](' +
              location.origin +
              '/files/protocol.md) · [Catalogue](https://digital-earths-global-hackathon.github.io/catalog/) · CC BY 4.0',
          ]
        : []),
      '## Project artifacts',
      ...data.drafts
        .filter((d) => d.threadId === t.id)
        .map(
          (d) =>
            '### ' +
            d.id +
            ' · ' +
            d.title +
            ' · v' +
            d.versions.length +
            '\n\n' +
            d.versions.at(-1).text,
        ),
      '## Discussion',
      ...notes.map((n) => n.author + ' · ' + n.at + '\n\n' + n.text),
      '## Project references (unreviewed)',
      ...references.map((n) => n.text),
      '## Conversation',
      ...t.messages.map(
        (m) =>
          m.actor +
          (m.turn ? ' · ' + m.turn + ' · Unreviewed model draft' : '') +
          ' · ' +
          m.at +
          '\n\n' +
          m.text,
      ),
      'Local links require the original Indra server. Keep private notes local.',
    ].join('\n\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([body], { type: 'text/markdown' }))
    a.download = 'Indra-' + t.id + '.md'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  return (
    <>
      <div className="between">
        <h2>Lab notebook</h2>
        <Button onClick={download}>
          <Download />
          Export Markdown
        </Button>
      </div>
      <p>
        Includes this conversation, test settings, decisions, reviews and saved
        project references. Evidence links open on this computer.
      </p>
      {runs.map((r) => (
        <button className="listitem" key={r.id} onClick={() => openRun(r)}>
          <div>
            <small>
              {r.h} · {r.id} · {methods[r.parameters.metric]}
            </small>
            <h3>{r.claim}</h3>
            <p>{line(r)}</p>
          </div>
          <ArrowUpRight />
        </button>
      ))}
      <section>
        <div className="between">
          <h3>Project artifacts</h3>
          <button className="link" onClick={() => go('library/artifacts')}>
            Library <ArrowUpRight size={14} />
          </button>
        </div>
        {data.drafts
          .filter((d) => d.threadId === t.id)
          .map((d) => (
            <button
              className="listitem"
              key={d.id}
              onClick={() => go('library/artifacts')}
            >
              <b>
                {d.title} · v{d.versions.length}
              </b>
            </button>
          ))}
        <p className="minor">
          Save a message or result as an artifact to include it here. Personal
          notes stay out of this notebook.
        </p>
      </section>
      <Notes subject={t.id} />
    </>
  )
}
function AgentRoles({ set }) {
  const { pop } = useApp()
  const roles = [
    [
      'Find data',
      'Data & literature',
      'Inspect the ICON revision, source, variable and access conditions.',
      () => go('hub/local.indra.icon'),
    ],
    [
      'Find papers',
      'Data & literature',
      'Look up a public paper by title through Ai2 and save its reference.',
      () =>
        document
          .getElementById('paper-search')
          .scrollIntoView({ behavior: 'smooth' }),
    ],
    [
      'Summarize evidence',
      'Synthesis',
      'Search completed tests for citable results and their limits.',
      () => set('ask'),
    ],
    [
      'Analyze near the data',
      'Data analysis',
      'Design a local ICON comparison. Review the parameters before execution.',
      () => pop({ kind: 'test', thread: 'I1' }),
    ],
    [
      'Reproduce',
      'End-to-end discovery',
      'Inspect the hot-area result and plan a new run on the same fields.',
      () => go('thread/I1/evidence/R2'),
    ],
    [
      'Review',
      'Human review',
      'Read the test record and leave a critique in the notebook.',
      () => go('thread/I1/notebook'),
    ],
  ]
  return (
    <>
      <p>
        Choose a task below or open a thread to use a local planner, reviewer or
        explainer. You control external lookups, execution and review.
      </p>
      <div className="role-links row">
        <Button onClick={() => go('library/code')}>
          Browse agent code <ArrowUpRight />
        </Button>
        <Button onClick={() => go('thread/I1/thread/role-reviewer')}>
          Try reviewer <ArrowRight />
        </Button>
      </div>
      <div className="split">
        {roles.map(([name, group, description, action]) => (
          <button
            className="card"
            style={{ textAlign: 'left' }}
            onClick={action}
            key={name}
          >
            <small>{group}</small>
            <h3>
              {name} <ArrowUpRight size={16} />
            </h3>
            <p>{description}</p>
          </button>
        ))}
      </div>
      <div id="paper-search">
        <Literature />
      </div>
    </>
  )
}
const libraryParts = { Button, Head, Tabs, CopyBlock }
const agentLabel = {
  reviewer: 'Reviewer',
  planner: 'Planner',
  explainer: 'Explainer',
  icon: 'ICON analyst',
}
const agentBusy = (j) => ['RUNNING', 'QUEUED'].includes(j.state)
function TurnStatus({ job }) {
  const { act, data } = useApp()
  if (!job || (!agentBusy(job) && !job.error)) return null
  return (
    <div className="turn-status between" role="status">
      <span>
        {agentLabel[job.role]} ·{' '}
        {job.error ||
          (job.state === 'QUEUED'
            ? data.paused
              ? 'Paused'
              : 'Queued'
            : 'Writing a local draft…')}
      </span>
      {agentBusy(job) && (
        <button
          className="link"
          onClick={() =>
            act(() => mutate('stopAgent', { id: 'ID!' }, { id: job.id }, 'id'))
          }
        >
          Stop
        </button>
      )}
    </div>
  )
}
function MessageRow({ m, i, focus }) {
  const ctx = useApp()
  const { data, act, t } = ctx
  const turn = data.turns.find((j) => j.id === m.turn)
  const bot = m.actor === 'Indra'
  const item = {
    title:
      (turn ? agentLabel[turn.role] + ' · ' : '') + t.question.slice(0, 110),
    text: bot ? m.text : messageText(data, t, i),
    threadId: t.id,
    sourceIndex: i,
    turn: m.turn,
  }
  return (
    <div
      id={'message-' + i}
      data-id={t.id + '-message-' + i}
      className={join(bot ? 'bot' : 'human', focus && 'marked')}
    >
      {bot && <Mark size={23} />}
      <div>
        {turn && <small>{agentLabel[turn.role]} · Draft</small>}
        <div className="message-text">{messageText(data, t, i)}</div>
        {turn?.child && turn.child !== 'REVIEW' ? (
          <button
            className="work-link"
            onClick={() => go('thread/' + t.id + '/evidence/' + turn.child)}
          >
            Follow-up · {turn.child} <ArrowUpRight />
          </button>
        ) : (
          turn?.plan && (
            <Button
              compact
              onClick={() =>
                ctx.pop({
                  kind: 'test',
                  thread: t.id,
                  parentId: ctx.runs.find((r) => r.id === turn.sourceRun)?.h,
                  settings: turn.plan,
                })
              }
            >
              Review proposed test <ArrowRight />
            </Button>
          )
        )}
        {turn && (
          <details>
            <summary>Model and evidence · {turn.id}</summary>
            <p>
              {turn.component && (
                <>
                  {turn.component} → {turn.role} ·{' '}
                  {turn.bundleDigest.slice(0, 10)}
                  <br />
                </>
              )}
              {turn.link?.verified && <>{turn.link.plugin} verified · </>}
              OpenCode {turn.version} · {data.runtime.model} · Agent{' '}
              {turn.revision.slice(0, 10)} ·{' '}
              {turn.usage?.outputTokens ?? 'Unknown'} output tokens
            </p>
            <div className="row">
              {turn.evidence.map((id) => (
                <button
                  key={id}
                  className="link"
                  onClick={() => go('thread/' + t.id + '/evidence/' + id)}
                >
                  {id}
                  <ArrowUpRight size={14} />
                </button>
              ))}
            </div>
            {turn.routerRevision && (
              <p>Auto · routing skill {turn.routerRevision.slice(0, 12)}</p>
            )}
            <button className="link" onClick={() => go('library/code')}>
              Inspect agent code <ChevronRight size={14} />
            </button>
          </details>
        )}
        {turn?.peerJobs?.length > 0 && <Checks ctx={ctx} ids={turn.peerJobs} />}
        <SaveActions
          ctx={ctx}
          item={item}
          explain={
            bot &&
            data.runtime.ready &&
            !data.turns.some((j) => j.threadId === t.id && agentBusy(j))
              ? true
              : null
          }
        />
      </div>
    </div>
  )
}
