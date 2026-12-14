import { useDictation } from './Voice.jsx'
import { StudyLink } from './Discovery.jsx'
import { FlaskConical } from 'lucide-react'
import { Commands, ReplyContext } from './Commands.jsx'
import { shortcut } from './intent.mjs'
import { Plus } from 'lucide-react'
import { CloseButton, Segments } from './Widgets.jsx'
import {
  branchChat,
  History,
  ProjectNotebook,
  ReplyTools,
  locationOf,
} from './Project.jsx'
import { tasksFor } from './tasks.mjs'
import { ListChecks } from 'lucide-react'
import { Companion } from './Companion.jsx'
import { Reply, LiveReply } from './Reply.jsx'
import { Feedback } from './Feedback.jsx'
import { Sources, Citations } from './Sources.jsx'
import React, { useEffect, useRef, useState } from 'react'
import {
  Search,
  CircleUserRound,
  Sparkles,
  ArrowUp,
  ArrowUpRight,
  ArrowRight,
  MessageSquarePlus,
  BookOpen,
  PanelLeft,
  Sun,
  Moon,
  Terminal,
  ChevronRight,
  Clock3,
  GitBranch,
  SquarePen,
  Puzzle,
  Pause,
  Play,
  Bell,
  BellOff,
  Cpu,
} from 'lucide-react'
import { auto, mutate, allRuns } from '../client.mjs'
import { PlanCard, sorted } from '../controls.jsx'
import { Evidence, repo, gap, Curve } from './Evidence.jsx'
import { SpacePanel, TerminalDock } from './Panels.jsx'
import { Projects, ProjectSwitch } from './Projects.jsx'
import './desk.css'
import './companion.css'
import './project.css'
import './widgets.css'
import './assistant.css'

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
  )
}
const tabs = { chat: 'Chat', notebook: 'Notebook', datasets: 'Datasets' }
const running = (j) => ['RUNNING', 'QUEUED'].includes(j.state)
export function Desk({ ctx, dark, toggleTheme }) {
  const { data, preview, navigate, act } = ctx
  const { project: space, workspace } = locationOf(data)
  const route = ctx.page.split('/')[1] || 'chat'
  const tab = route === 'commons' ? 'datasets' : route
  const [panel, show] = useState(null)
  const tasks = tasksFor(ctx)
  const goals = data.goals || []
  const ongoing = goals.filter((g) =>
    ['Running', 'Scheduled'].includes(g.status),
  ).length
  const coach = data.myProfile?.coach
  useEffect(() => {
    if (preview) return
    const search = () => {
      if (!document.querySelector('dialog[open]')) show({ kind: 'search' })
    }
    window.addEventListener('indra-search', search)
    return () => window.removeEventListener('indra-search', search)
  }, [preview])
  const [feedback, setFeedback] = useState(null)
  const target = tab === 'chat' ? ctx.page.split('/')[3] : null
  const [rail, showRail] = useState(false),
    [terminal, showTerm] = useState(false),
    [request, issue] = useState(null),
    [plan, setPlan] = useState(null)
  const [selected, choose] = useState('R2'),
    [drafts, setDrafts] = useState({}),
    [busy, lock] = useState(false)
  const storageKey = 'indra.chat.' + data.scope?.active + '.' + data.scope?.user
  const [last, setLast] = useState(() => {
    const id = localStorage.getItem(storageKey)
    return preview ? 'I1' : id && !data.archivedChats?.includes(id) ? id : 'new'
  })
  const tid = preview
    ? 'I1'
    : (tab === 'chat' && ctx.page.split('/')[2]) || last
  const t = data.threads.find((x) => x.id === tid) ?? {
    id: null,
    question: '',
    messages: [],
    hypotheses: [],
  }
  const text = drafts[tid] || ''
  const choosing = /^\/[a-z]*$/i.test(text)
  const field = useRef(null),
    projects = useRef(null),
    sources = useRef(null)
  const voice = useDictation(
    storageKey + ' / ' + tab + ' / ' + tid,
    type,
    field,
  )
  function type(value) {
    setDrafts((d) => ({
      ...d,
      [tid]: typeof value === 'function' ? value(d[tid] || '') : value,
    }))
  }
  useEffect(() => {
    if (preview || tab !== 'chat') return
    setLast(tid)
    localStorage.setItem(storageKey, tid)
    showRail(false)
  }, [tid, storageKey, tab, preview])
  function selectThread(id) {
    showRail(false)
    setPlan(null)
    navigate('desk/chat/' + id)
  }
  function newChat() {
    selectThread('new')
    showTerm(false)
    requestAnimationFrame(() =>
      document.querySelector('[aria-label="Message Indra"]')?.focus(),
    )
  }
  const lastActivity = (t) =>
    Math.max(
      Date.parse(t.branchOf?.at) || 0,
      Date.parse(t.messages.at(-1)?.at) || 0,
    )
  const history = data.threads
    .filter((x) => x.id !== 'I1')
    .sort((a, b) => lastActivity(b) - lastActivity(a))
  const completed = sorted(ctx.runs.filter((x) => x.receipt))
  const results = sorted(allRuns(t).filter((x) => x.receipt))
  const jobs = data.turns.filter((j) => j.threadId === t.id && !j.discussionId)
  const active = jobs.find(running)
  const away = data.turns.find(
    (j) => j.threadId !== t.id && j.state === 'RUNNING' && !j.discussionId,
  )
  const awayChat = away && data.threads.find((x) => x.id === away.threadId)
  const focus = ctx.runs.find((r) => r.id === plan)
  const watching = data.watching.includes(t.id)
  const scroll = useRef(null)
  const end = useRef(null)
  const follow = useRef(true)
  useEffect(() => {
    if (
      follow.current &&
      active &&
      active.id === ctx.stream?.id &&
      tab === 'chat' &&
      !target
    )
      end.current?.scrollIntoView({ block: 'end' })
  }, [ctx.stream, active, tab, target])
  const ready = data.runtime.ready && !ctx.offline
  const queue = ctx.runs.filter(
    (r) => r.tid === t.id && (r.state === 'NEEDS_APPROVAL' || running(r)),
  )
  const open = (next) => {
    showRail(false)
    setPlan(null)
    navigate('desk/' + next)
  }
  const inspect = (id) => {
    choose(id)
    open(preview ? 'notebook' : 'notebook/' + id)
  }
  function review(id) {
    const run = ctx.runs.find((r) => r.id === id)
    if (run?.receipt) return inspect(id)
    selectThread(run?.tid || tid)
    setPlan(id)
  }

  const latest = jobs.at(-1)
  const session = jobs.findLast(
    (j) => j.role === 'chat' && j.session && j.state === 'COMPLETE',
  )

  const msgCount = t.messages.length
  useEffect(() => {
    scroll.current?.scrollTo(0, 0)
    showRail(false)
  }, [tab])
  useEffect(() => {
    if (target && document.getElementById('reply-' + target)) {
      document
        .getElementById('reply-' + target)
        .scrollIntoView({ block: 'center' })
      return
    }
    if (
      tab === 'chat' &&
      ((msgCount > 0 && (tid !== 'I1' || msgCount > 4)) || active || plan)
    )
      end.current?.scrollIntoView({ block: 'end' })
  }, [
    tab,
    tid,
    target,
    msgCount,
    active?.state,
    plan,
    terminal,
    data.actionSets?.find((a) => a.threadId === t.id)?.status,
  ])
  useEffect(() => {
    const escape = (e) => {
      if (e.target.closest?.('dialog')) return
      if ((e.ctrlKey || e.metaKey) && e.key === '`') {
        e.preventDefault()
        showTerm((v) => !v)
      }
      if (e.key === 'Escape') {
        showTerm(false)
        showRail(false)
        setPlan(null)
      }
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [])
  const actions = data.actionSets?.find((a) => a.threadId === t.id)
  const requested = useRef('')
  const canSuggest =
    !preview &&
    (results.length > 0 || latest?.report?.citations?.length > 0) &&
    ready &&
    !active &&
    !data.paused
  useEffect(() => {
    if (
      !canSuggest ||
      actions?.status !== 'NEW' ||
      requested.current === actions.digest
    )
      return
    requested.current = actions.digest
    act(() => mutate('prepareActions', { threadId: 'ID!' }, { threadId: t.id }))
  }, [canSuggest, actions?.digest, actions?.status, t.id])
  async function take(index) {
    if (!canSuggest || busy) return
    lock(true)
    await act(
      () =>
        mutate(
          'takeAction',
          { threadId: 'ID!', digest: 'String!', index: 'Int!' },
          { threadId: t.id, digest: actions.digest, index },
          'id',
        ),
      () => open('chat'),
    )
    lock(false)
  }
  const suggestions =
    canSuggest && actions && !['EMPTY', 'FAILED'].includes(actions.status) ? (
      <section className="dk-suggestions" aria-label="Agent suggestions">
        <div className="dk-meta">
          {actions.status === 'READY'
            ? 'Suggested by Indra'
            : 'Indra is preparing suggestions…'}
        </div>
        {actions.questions.map((q, i) => (
          <button disabled={busy} key={q} onClick={() => take(i)}>
            <span>{q}</span>
            <ArrowUpRight />
          </button>
        ))}
      </section>
    ) : null
  function attach(context, chat = tid) {
    selectThread(chat)
    setDrafts((d) => ({
      ...d,
      [chat]: [d[chat], context].filter(Boolean).join(' '),
    }))
    requestAnimationFrame(() =>
      document.querySelector('[aria-label="Message Indra"]')?.focus(),
    )
  }
  const lastReply = t.messages.findLast((m) => m.actor === 'Indra' && m.turn)
  function openControl(name, args = '') {
    switch (name) {
      case 'discover':
        open('notebook/discover')
        break
      case 'profile':
      case 'search':
        show({ kind: name, query: args })
        break
      case 'tasks':
        show({ kind: 'goals' })
        break
      case 'projects':
        projects.current?.showModal()
        break
      case 'sources':
        sources.current?.showModal()
        break
      case 'datasets':
      case 'notebook':
      case 'plugins':
      case 'environment':
        open(name)
        break
      case 'feedback':
        setFeedback({})
        break
      case 'terminal':
        showTerm(true)
        break
      default:
        return false
    }
    return true
  }
  async function ask(request) {
    const q = request.trim()
    if (voice.active || busy) return
    const command = shortcut(q)
    if (command) {
      const { name, args } = command
      if ((!args || name === 'search') && openControl(name, args))
        return type('')
      if (name === 'note' && args)
        return act(
          () =>
            mutate(
              'saveEntry',
              { threadId: 'ID', text: 'String!' },
              { threadId: t.id, text: args },
            ),
          (n) => {
            type('')
            open('notebook/' + n.id)
          },
        )
      if (name === 'note') {
        type('/note ')
        field.current?.focus()
        return
      }
      if (name === 'new' && args)
        return act(
          () => auto(null, args),
          (job) => {
            type('')
            selectThread(job.threadId)
          },
        )
      if (name === 'new') newChat()
      else if (name === 'theme') toggleTheme()
      else if (name === 'goal' || name === 'watch')
        show({
          kind: 'goals',
          offer: { text: args, cadence: name === 'watch' ? 'chats' : 'once' },
        })
      else if (name === 'learn' && lastReply)
        show({ kind: 'learn', id: lastReply.turn, text: lastReply.text })
      else if (name === 'branch' && t.messages.length)
        return act(
          () => branchChat(t.id, t.messages.length - 1),
          (r) => {
            type('')
            selectThread(r.id)
          },
        )
      else if (name === 'archive' && t.id)
        return act(
          () =>
            mutate(
              'archiveChat',
              { threadId: 'ID!', archived: 'Boolean!' },
              { threadId: t.id, archived: true },
            ),
          () => {
            type('')
            newChat()
          },
        )
      else if (name === 'save' && lastReply)
        return act(
          () =>
            mutate(
              'saveEntry',
              { threadId: 'ID!', turnId: 'ID!' },
              { threadId: t.id, turnId: lastReply.turn },
            ),
          () => type(''),
        )
      else if (name === 'track' && lastReply)
        return act(
          () =>
            mutate('trackReply', { turnId: 'ID!' }, { turnId: lastReply.turn }),
          () => type(''),
        )
      else if (name === 'stop' && active)
        return act(
          () => mutate('stopAgent', { id: 'ID!' }, { id: active.id }, 'id'),
          () => type(''),
        )
      else if (!q.startsWith('/')) {
        return act(async () => {
          throw Error('Open a chat with an answer first.')
        })
      } else {
        issue({ command: q.slice(1).trim() || 'help' })
        showTerm(true)
      }
      type('')
      return
    }
    if (!q || busy || active || !ready) return
    const id = q.match(/\bR\d+\b/i)?.[0]?.toUpperCase() || results[0]?.id
    const panel =
      results.some((r) => r.id === id) &&
      /^(?:(?:can|could|would) you |please )?(?:show|build|make|create|plot|graph|draw|display|visuali[sz]e|chart|render|give)\b/i.test(
        q,
      ) &&
      !/\b(orx|climateclaw|eerie|tas_gmean|dkrz|ssp245|datasets?|source|sources|search|find|cite)\b/i.test(
        q,
      ) &&
      /\b(panel|plot|table|chart|visuali[sz]e|graph)\b/i.test(q)
    lock(true)
    await act(
      () =>
        panel
          ? mutate(
              'askPanel',
              { threadId: 'ID!', runId: 'ID!', text: 'String!' },
              { threadId: t.id, runId: id, text: q },
              'id',
            )
          : auto(t.id, q),
      (job) => {
        if (!t.id) selectThread(job.threadId)
        else if (target) selectThread(t.id)
        type('')
        setPlan(null)
      },
    )
    lock(false)
  }
  const toggleWatch = () =>
    act(() =>
      mutate(
        'watchResults',
        { threadId: 'ID!', enabled: 'Boolean!' },
        { threadId: t.id, enabled: !watching },
      ),
    )
  const wait = data.paused
    ? 'Queue paused'
    : active
      ? 'Working'
      : ready
        ? 'OpenCode ready'
        : ctx.offline
          ? 'Reconnecting'
          : 'Setup needed'
  const seeded = t.id === 'I1' && t.messages.length >= 4
  const r1 = results.find((r) => r.id === 'R1'),
    r2 = results.find((r) => r.id === 'R2')
  const log = t.messages.slice(seeded ? 4 : 0)
  return (
    <div
      className={
        'desk' + (rail ? ' dk-open' : '') + (terminal ? ' dk-console' : '')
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
          <button
            className="dk-brand"
            onClick={() => {
              open('chat')
            }}
          >
            <Emblem />
            Indra
          </button>
          <CloseButton
            className="dk-mobile"
            aria-label="Close sidebar"
            onClick={() => showRail(false)}
          />
        </div>
        {!preview && (
          <ProjectSwitch
            current={workspace}
            project={space}
            dialog={projects}
          />
        )}
        {!preview && (
          <div className="dk-shortcuts">
            <button className="dk-new" onClick={newChat}>
              <SquarePen /> New chat
            </button>
            <button
              className="dk-icon"
              aria-label="Search project"
              title="Search project (⌘ K)"
              onClick={() => show({ kind: 'search' })}
            >
              <Search />
            </button>
            <button
              className="dk-icon"
              aria-label="Your profile"
              title="Your profile"
              onClick={() => show({ kind: 'profile' })}
            >
              <CircleUserRound />
              {coach?.draft && <span className="dk-dot" />}
            </button>
          </div>
        )}
        <div className="dk-railbody">
          {!preview && (
            <>
              <button
                className="dk-goals"
                onClick={() => show({ kind: 'goals' })}
              >
                <ListChecks /> Tasks{' '}
                {tasks.length > 0 && <small>{tasks.length} active</small>}
                <ChevronRight />
              </button>
              <History
                ctx={ctx}
                selectThread={selectThread}
                current={tab === 'chat' ? t.id : null}
                history={history}
                running={running}
                newChat={newChat}
              />
            </>
          )}
          {preview && <div className="dk-line dk-caption">Public preview</div>}
          {queue.map((r) => (
            <button
              className="dk-prompt"
              key={r.id}
              data-id={r.id}
              onClick={() => {
                review(r.id)
              }}
            >
              <span className="dk-action">
                <Clock3 />
                {running(r) ? 'Track run' : 'Review plan'}
              </span>
              {r.claim}
              <ChevronRight />
            </button>
          ))}
          {!preview && (
            <div className="dk-sections">
              <button onClick={() => setFeedback({})}>
                <MessageSquarePlus /> Feedback
                <ChevronRight />
              </button>
              <button
                aria-current={tab === 'plugins' ? 'page' : undefined}
                onClick={() => open('plugins')}
              >
                <Puzzle />
                Plugins
                <ChevronRight />
              </button>
              <button
                aria-current={tab === 'environment' ? 'page' : undefined}
                onClick={() => open('environment')}
              >
                <Cpu />
                Environment
                <ChevronRight />
              </button>
            </div>
          )}
          {results.length > 0 && (
            <button
              className="dk-link dk-see-results"
              onClick={() => inspect(results.at(-1).id)}
            >
              <BookOpen />
              Notebook results · {results.length}
            </button>
          )}
        </div>
        <div className="dk-foot">
          {preview ? (
            <a href={repo} target="_blank" rel="noreferrer">
              Run Indra locally <ArrowUpRight />
            </a>
          ) : (
            <>
              {t.id && (results.length || queue.length || watching) ? (
                <button
                  onClick={toggleWatch}
                  aria-pressed={watching}
                  title="Ask OpenCode for a panel after each new run in this chat"
                >
                  {watching ? <Bell /> : <BellOff />}
                  {watching ? 'Watching new runs' : 'Watch new runs'}
                </button>
              ) : (
                <span className="dk-presence">
                  <span />
                  {wait}
                </span>
              )}
              <button
                title={data.paused ? 'Resume queue' : 'Pause queue'}
                aria-label={data.paused ? 'Resume queue' : 'Pause queue'}
                onClick={() =>
                  act(() =>
                    mutate(
                      'pause',
                      { value: 'Boolean!' },
                      { value: !data.paused },
                    ),
                  )
                }
              >
                {data.paused ? <Play /> : <Pause />}
              </button>
            </>
          )}
        </div>
      </aside>
      {!preview && <Projects ctx={ctx} dialog={projects} />}
      <main className="dk-main" data-screen="desk">
        <header className="dk-header">
          <button
            className="dk-icon dk-mobile"
            aria-label="Show sidebar"
            onClick={() => showRail(true)}
          >
            <PanelLeft />
          </button>
          <div className="dk-masthead">
            Indra
            {space && (
              <span>
                {space.name === 'ICON investigation' || space.name === 'General'
                  ? workspace.name
                  : space.name}
              </span>
            )}
          </div>
          <Segments
            navigation
            label="Research views"
            value={tab}
            options={tabs}
            choose={open}
          />
          <div className="dk-tools">
            {!preview && (
              <button
                className="dk-icon dk-mobile dk-new-mobile"
                aria-label="New chat"
                title="New chat"
                onClick={newChat}
              >
                <SquarePen />
              </button>
            )}
            <button
              className="dk-icon"
              aria-label="Toggle terminal"
              title="Commands (⌘ + `)"
              aria-pressed={terminal}
              onClick={() => showTerm(!terminal)}
            >
              <Terminal />
            </button>
            <button
              className="dk-icon"
              aria-label={dark ? 'Paper theme' : 'Night theme'}
              onClick={toggleTheme}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
          </div>
        </header>
        <div
          className="dk-scroll"
          ref={scroll}
          onScroll={(e) => {
            const box = e.currentTarget
            follow.current =
              box.scrollHeight - box.scrollTop - box.clientHeight < 90
          }}
        >
          {tab === 'notebook' ? (
            <ProjectNotebook
              thread={t}
              inspect={inspect}
              selectThread={selectThread}
              ctx={ctx}
              selected={selected}
              choose={choose}
              complete={completed}
              ask={preview ? null : attach}
            />
          ) : ['datasets', 'plugins', 'environment'].includes(tab) ? (
            <SpacePanel
              show={show}
              key={tab}
              ctx={ctx}
              tab={tab}
              actions={suggestions}
            />
          ) : (
            <section className="dk-chat">
              {!t.id && tasks.some((x) => x.status === 'Review plan') && (
                <button
                  className="dk-away"
                  onClick={() => show({ kind: 'goals' })}
                >
                  <ListChecks />
                  Plans need your review <ArrowRight />
                </button>
              )}
              {awayChat && (
                <button
                  className="dk-away"
                  onClick={() => selectThread(awayChat.id)}
                >
                  <Clock3 />
                  <span>
                    {ctx.stream?.id === away.id ? ctx.stream.stage : 'Working'}{' '}
                    · {awayChat.question}
                  </span>
                  <ArrowUpRight />
                </button>
              )}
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
                            'archiveChat',
                            { threadId: 'ID!', archived: 'Boolean!' },
                            { threadId: t.id, archived: false },
                          ),
                        )
                      }
                    >
                      Archived · Restore chat
                    </button>
                  )}
                  {seeded ? (
                    'ICON example · ' + t.question
                  ) : (
                    <details key={t.id}>
                      <summary>
                        <span>{t.question}</span>
                      </summary>
                      <span>
                        Chat {t.id} · {space?.name} · {data.runtime.model}
                      </span>
                      {session && (
                        <div>
                          OpenCode {session.version} · {session.session}
                        </div>
                      )}
                    </details>
                  )}
                </div>
              ) : (
                <div className="dk-welcome">
                  <Emblem />
                  <h1>What would you like to explore?</h1>
                  {!preview && (
                    <div className="dk-starters">
                      <button onClick={() => openControl('discover')}>
                        <FlaskConical />
                        New study
                      </button>
                      <button onClick={() => show({ kind: 'search' })}>
                        <Search />
                        Search project
                      </button>
                      <button onClick={() => show({ kind: 'goals' })}>
                        <ListChecks />
                        {ongoing
                          ? ongoing +
                            ' active ' +
                            (ongoing === 1 ? 'goal' : 'goals')
                          : 'Set a goal'}
                      </button>
                    </div>
                  )}
                  <p>
                    Shared with {workspace?.name || 'your workspace'}. The host
                    and their AI assistant can review chats and feedback.{' '}
                    {data.myProfile?.recall !== false &&
                      'Indra can use related project chats.'}
                    {data.runtime.hosted && (
                      <>
                        {' '}
                        OpenCode sends messages and selected sources to DeepSeek
                        V4.1 Flash.
                      </>
                    )}
                  </p>
                </div>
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
                    Indra <span>· ICON pilot</span>
                  </div>
                  <div className="dk-reply dk-intro">
                    Use the smaller grid for the global mean. Keep the finer
                    grid for hot area. On the first day, averaging hid all 82
                    cells above 300 K.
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
                      <span>64 days</span>
                    </div>
                    {[r1, r2].map((r) => (
                      <button
                        className="dk-comparison"
                        key={r.id}
                        onClick={() => inspect(r.id)}
                      >
                        <span>
                          <b>
                            {r.id === 'R1' ? 'Global mean' : 'Area above 300 K'}
                          </b>
                          <small>
                            Max gap{' '}
                            {r.id === 'R1'
                              ? gap(r)
                              : r.evidence[0].maxAbsDifference.toFixed(2) +
                                ' pp'}
                          </small>
                        </span>
                        <Curve run={r} small />
                        <span
                          className={
                            r.passed === r.total ? 'dk-pass' : 'dk-error'
                          }
                        >
                          {r.passed}/{r.total}
                          <small>within</small>
                        </span>
                        <ChevronRight />
                      </button>
                    ))}
                    <div className="dk-line dk-meta">
                      <span>Zoom 0 vs 3 · One simulation</span>
                      <button className="dk-link" onClick={() => inspect('R2')}>
                        Open notebook <ArrowUpRight />
                      </button>
                    </div>
                  </div>
                </>
              )}
              {log.map((m, i) => {
                const turn = jobs.find((j) => j.id === m.turn),
                  p = turn?.panel,
                  r = results.find(
                    (v) =>
                      v.id === p?.runId &&
                      v.receipt.outputs[0].sha256 === p.output,
                  )
                const anchor = turn?.id || 'm' + (i + (seeded ? 4 : 0))
                return (
                  <React.Fragment key={i}>
                    <div
                      id={'reply-' + anchor}
                      className={
                        m.actor === 'Indra'
                          ? 'dk-reply' +
                            (target === anchor ? ' dk-highlight' : '')
                          : 'dk-user' +
                            (target === anchor ? ' dk-highlight' : '')
                      }
                    >
                      {m.author && <div className="dk-meta">{m.author}</div>}
                      {turn?.automatic && (
                        <div className="dk-meta">New result · Watched run</div>
                      )}
                      {turn?.goalId && (
                        <button
                          className="dk-link"
                          onClick={() => show({ kind: 'goals' })}
                        >
                          <ListChecks />
                          Goal · Step {turn.step}
                        </button>
                      )}
                      {turn?.role === 'chat' ? <Reply text={m.text} /> : m.text}
                      {!preview && turn && (
                        <ReplyContext
                          turn={turn}
                          choose={openControl}
                          selectThread={selectThread}
                        />
                      )}
                      {!preview && turn && m.actor === 'Indra' && (
                        <StudyLink
                          ctx={ctx}
                          s={data.studies?.find((s) => s.turn === turn.id)}
                        />
                      )}
                      {turn?.goalOffer && !preview && (
                        <button
                          className="dk-bookmark dk-offer"
                          onClick={() =>
                            show({ kind: 'goals', offer: turn.goalOffer })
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
                        />
                      )}
                      {!preview && turn?.entries?.length > 0 && (
                        <div className="dk-buttons">
                          {turn.entries.map((id) => (
                            <button
                              className="dk-link"
                              key={id}
                              onClick={() => navigate('desk/notebook/' + id)}
                            >
                              <BookOpen />
                              {id}
                            </button>
                          ))}
                        </div>
                      )}
                      {!preview &&
                        m.actor === 'Indra' &&
                        !(!turn && t.branchOf && i <= t.branchOf.through) && (
                          <div className="dk-reply-actions">
                            <ReplyTools
                              ctx={ctx}
                              thread={t}
                              turn={turn}
                              through={i + (seeded ? 4 : 0)}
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
                                <button
                                  className="dk-link dk-give-feedback"
                                  aria-label={
                                    coach?.draft
                                      ? 'Review skill'
                                      : 'Learn from reply'
                                  }
                                  title={
                                    coach?.draft
                                      ? 'Review skill'
                                      : 'Learn from reply'
                                  }
                                  onClick={() =>
                                    show(
                                      coach?.draft ||
                                        ['RUNNING', 'QUEUED'].includes(
                                          coach?.state,
                                        )
                                        ? { kind: 'profile' }
                                        : {
                                            kind: 'learn',
                                            id: turn.id,
                                            text: m.text,
                                          },
                                    )
                                  }
                                >
                                  <Sparkles />
                                  {coach?.draft
                                    ? 'Review skill'
                                    : coach?.state === 'RUNNING'
                                      ? 'Drafting skill'
                                      : null}
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      {turn?.child && turn.child !== 'REVIEW' && (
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
                )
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
                          'stopAgent',
                          { id: 'ID!' },
                          { id: active.id },
                          'id',
                        ),
                      )
                    }
                  >
                    Stop
                  </button>
                </LiveReply>
              )}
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
              {!focus && suggestions}
              <div ref={end} />
            </section>
          )}
        </div>
        {tab === 'chat' &&
          (preview ? (
            <div className="dk-preview">
              Public preview · Explore the notebook or{' '}
              <a href={repo + '#run-locally'}>
                start a local chat <ArrowUpRight />
              </a>
            </div>
          ) : (
            <div className="dk-compose">
              {!ready && (
                <button className="dk-link" onClick={() => open('environment')}>
                  {ctx.offline
                    ? 'Waiting for the local service'
                    : 'Set up OpenCode · ' +
                      data.runtime.missing.join(', ')}{' '}
                  <ArrowUpRight />
                </button>
              )}
              {voice.notice}
              {!voice.active && (
                <Commands
                  text={text}
                  choose={ask}
                  dismiss={() => {
                    type('')
                    field.current?.focus()
                  }}
                  thread={t.id}
                  reply={lastReply}
                />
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
                    e.preventDefault()
                    ask(text)
                  }}
                >
                  {choosing && !voice.active ? (
                    <CloseButton
                      aria-label="Close commands"
                      onClick={() => {
                        type('')
                        field.current?.focus()
                      }}
                    />
                  ) : (
                    !text &&
                    !voice.active && (
                      <button
                        type="button"
                        className="dk-icon dk-command-button"
                        aria-label="Chat commands"
                        title="Chat commands (/)"
                        onClick={() => {
                          type('/')
                          field.current?.focus()
                        }}
                      >
                        <Plus />
                      </button>
                    )
                  )}
                  <textarea
                    ref={field}
                    rows="1"
                    placeholder="Ask Indra…"
                    aria-description="Type / for commands"
                    title="Type / for commands"
                    aria-label="Message Indra"
                    value={text}
                    maxLength={1200}
                    onChange={(e) => type(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowDown' && choosing) {
                        e.preventDefault()
                        field.current
                          .closest('.dk-compose')
                          .querySelector('.dk-commands button')
                          ?.focus()
                      }
                      if (e.key === 'Escape' && choosing) type('')
                      if (
                        e.key === 'Enter' &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault()
                        ask(text)
                      }
                    }}
                  />
                  {!choosing && voice.button}
                  <button
                    className="dk-send"
                    aria-label="Send"
                    disabled={
                      voice.active ||
                      !text.trim() ||
                      (!shortcut(text) && (!ready || busy || !!active))
                    }
                  >
                    <ArrowUp />
                  </button>
                </form>
              </div>
            </div>
          ))}
        {panel && (
          <Companion
            key={panel.kind}
            ctx={ctx}
            panel={panel}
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
              setFeedback(null)
              showRail(false)
              selectThread(note.threadId + '/' + note.turnId)
              if (target === note.turnId)
                document
                  .getElementById('reply-' + target)
                  ?.scrollIntoView({ block: 'center' })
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
  )
}
