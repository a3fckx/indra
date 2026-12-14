import { scoped } from './scope.mjs'
import { messageText } from './stream.jsx'
import { sorted } from './controls.jsx'
import React, { useState, useEffect } from 'react'
import {
  ArrowUpRight,
  Braces,
  CheckCircle2,
  Circle,
  CircleDot,
  FileText,
  GitBranch,
  Lightbulb,
  ListChecks,
  MessageCircle,
  Plus,
  X,
} from 'lucide-react'
import './workspace.css'

// Every entry opens an existing screen or the existing approval-first form.
// Avoid passing the GraphQL snapshot, note bodies or drafts to agent clients.
export function WorkspaceAccess({ ctx, pages, busy, desk = false }) {
  const { data, page, navigate, pop, t, runs } = ctx
  const current = page.startsWith('thread/') ? t.id : undefined
  const ask = (args = {}) =>
    pop({
      kind: 'assistant',
      thread: args.threadId || current,
      draft: args.question,
    })
  useEffect(() => {
    const routes = [
      'desk/chat',
      'desk/notebook',
      'desk/datasets',
      'desk/plugins',
      'desk/environment',
      ...Object.keys(pages),
      ...['notes', 'artifacts', 'code', 'bundles'].map((id) => 'library/' + id),
      ...['ask', 'agents', 'findings', 'skills', 'directory', 'models'].map(
        (id) => 'project/' + id,
      ),
      ...data.threads.flatMap((item) =>
        ['', '/tree', '/notebook', '/files', '/cli', '/evidence'].map(
          (view) => 'thread/' + item.id + view,
        ),
      ),
      ...runs.map((r) => 'thread/' + r.tid + '/evidence/' + r.id),
      ...data.profiles.map((p) => 'hub/' + p.id),
      ...[0, 1, 2].map((id) => 'article/' + id),
    ]
    const agents = ['auto']
    const api = Object.freeze({
      describe: () => ({
        version: 1,
        routes: [...routes],
        agents: [...agents],
        actions: {
          open: ['route'],
          ask: ['question', 'threadId?'],
          test: ['threadId'],
          note: [],
        },
        policy:
          'Opens views or drafts for the user. No send, save or approval action.',
      }),
      read: () => ({
        page,
        project: data.scope.active,
        workspaces: data.scope.workspaces.map(({ id, name, projects }) => ({
          id,
          name,
          projects: projects.map((p) => ({ ...p })),
        })),
        paused: data.paused,
        modelReady: data.runtime.ready,
        runs: runs.map(({ id, tid, state, passed, total }) => ({
          id,
          threadId: tid,
          state,
          passed,
          total,
        })),
      }),
      request(action, params = {}) {
        if (busy || document.querySelector('dialog[open]'))
          throw Error('Finish the current dialog first.')
        const { threadId, question, agent, route } = params
        if (
          threadId !== undefined &&
          !data.threads.some((x) => x.id === threadId)
        )
          throw Error('Unknown thread')
        if (action === 'open' && routes.includes(route)) {
          navigate(route)
          return 'opening'
        }
        if (
          action === 'ask' &&
          typeof question === 'string' &&
          question.trim() &&
          question.length <= (threadId || current ? 1200 : 320) &&
          agents.includes(agent ?? 'auto')
        )
          ask(params)
        else if (action === 'test' && threadId)
          pop({ kind: 'test', thread: threadId })
        else if (action === 'note')
          pop({ kind: 'personal', settings: { title: '', text: '' } })
        else throw Error('Unknown action or invalid parameters')
        return 'waiting for user'
      },
    })
    const shortcut = (e) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === 'j' &&
        !busy &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault()
        ask()
      }
    }
    window.indra = api
    window.addEventListener('keydown', shortcut)
    return () => {
      if (window.indra === api) delete window.indra
      window.removeEventListener('keydown', shortcut)
    }
  })
  if (desk) return null
  return (
    <button
      type="button"
      title="Ask Indra · ⌘ J"
      aria-label="Ask Indra"
      className="link site-ask"
      onClick={() => ask()}
    >
      <MessageCircle />
      <span>Ask Indra</span>
    </button>
  )
}

const goalKey = scoped('indra.personalGoals.v1')
function personalGoals() {
  try {
    return JSON.parse(localStorage.getItem(goalKey) || '[]')
  } catch {
    return []
  }
}
function Goals() {
  const [goals, update] = useState(personalGoals),
    [adding, show] = useState(false)
  const [error, warn] = useState(false)
  function commit(items) {
    update(items)
    try {
      localStorage.setItem(goalKey, JSON.stringify(items))
      warn(false)
    } catch {
      warn(true)
    }
  }
  return (
    <>
      <div className="between">
        <small>My goals</small>
        <button
          className="link"
          onClick={() => show(!adding)}
          aria-label={adding ? 'Close goal editor' : 'Add a goal'}
        >
          {adding ? <X /> : <Plus />}
        </button>
      </div>
      {adding && (
        <form
          className="my-goal"
          onSubmit={(e) => {
            e.preventDefault()
            const text = e.currentTarget.elements.goal.value.trim()
            if (!text) return
            commit([{ id: crypto.randomUUID(), text, done: false }, ...goals])
            show(false)
          }}
        >
          <input
            autoFocus
            placeholder="What do you want to achieve?"
            aria-label="Goal description"
            required
            maxLength={180}
            name="goal"
          />
          <div className="between">
            <span className="minor">This browser only</span>
            <button className="link">Save goal</button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert">
          Browser storage unavailable. Changes last until you leave Today.
        </p>
      )}
      {!goals.length && !adding && (
        <button className="minor" onClick={() => show(true)}>
          Add a personal goal…
        </button>
      )}
      {goals.map((g) => (
        <div className="goal-line" key={g.id}>
          <button
            aria-pressed={g.done}
            onClick={() =>
              commit(
                goals.map((x) => (x.id === g.id ? { ...x, done: !x.done } : x)),
              )
            }
          >
            {g.done ? <CheckCircle2 /> : <Circle />}
            <span>{g.text}</span>
          </button>
          <button
            aria-label={'Remove goal ' + g.text}
            className="remove-goal"
            onClick={() => commit(goals.filter((x) => x.id !== g.id))}
          >
            <X />
          </button>
        </div>
      ))}
    </>
  )
}
function Tasks({ ctx, parts, close }) {
  const { runs, data, pending, navigate, openRun, pop } = ctx
  const { Tabs, IconBtn } = parts
  const [tab, set] = useState('all')
  const complete = sorted(runs.filter((r) => r.state === 'SUCCEEDED'))
  const working = runs.filter((r) => ['QUEUED', 'RUNNING'].includes(r.state))
  const jobs = data.turns.filter((j) =>
    ['QUEUED', 'RUNNING', 'FAILED'].includes(j.state),
  )
  const last = complete[0]
  const item = (r, caption, Icon) => (
    <button key={r.id} className="work-item" onClick={() => openRun(r)}>
      <Icon />
      <span>
        {r.claim}
        <span className="minor">
          {r.id} · {caption}
        </span>
      </span>
    </button>
  )
  return (
    <div className="task-content">
      <div className="between">
        <button
          type="button"
          className="link"
          onClick={() => navigate('tasks')}
        >
          All tasks <ArrowUpRight />
        </button>
        <IconBtn title="Close tasks" icon={X} onClick={close} />
      </div>
      <Tabs
        items={{ all: 'All', review: 'Review', ideas: 'Suggested' }}
        set={set}
        value={tab}
      />
      {tab === 'all' && (
        <>
          <Goals />
          {data.discussions
            .filter((d) => d.task && !d.resolved)
            .map((d) => (
              <button
                className="work-item"
                key={d.id}
                onClick={() =>
                  navigate('thread/' + d.threadId + '/thread/' + d.id)
                }
              >
                <MessageCircle />
                <span>
                  {d.id} · {d.anchor}
                  <span className="minor">{d.text.slice(0, 100)}</span>
                </span>
              </button>
            ))}
          <hr />
          {data.threads
            .filter((t) => t.hypotheses.length)
            .slice(0, 3)
            .map((t) => {
              const tests = t.hypotheses.flatMap((h) => h.tests)
              const done = tests.filter((test) =>
                test.runs.some((r) => r.state === 'SUCCEEDED'),
              ).length
              return (
                <button
                  key={t.id}
                  className="work-goal"
                  onClick={() => navigate('thread/' + t.id + '/tree')}
                >
                  <b>{t.question}</b>
                  <progress
                    value={done}
                    max={tests.length}
                    aria-label="Tests with results"
                  />
                  <span className="minor">
                    {done} of {tests.length} tests with results
                  </span>
                </button>
              )
            })}
          {(working.length > 0 || jobs.length > 0) && <small>Activity</small>}
          {working.map((r) =>
            item(r, data.paused ? 'Paused' : r.state.toLowerCase(), CircleDot),
          )}
          {jobs.map((j) => (
            <button
              className="work-item"
              key={j.id}
              onClick={() =>
                navigate(
                  'thread/' +
                    j.threadId +
                    (j.discussionId ? '/thread/' + j.discussionId : ''),
                )
              }
            >
              <CircleDot />
              {j.role} · {j.state.toLowerCase()}
            </button>
          ))}
        </>
      )}
      {tab !== 'ideas' && (
        <>
          <small>Needs review · {pending.length}</small>
          {pending.map((r) => item(r, 'Review plan', CircleDot))}
          {!pending.length && <p>No plans waiting for approval.</p>}
          {data.drafts.length > 0 && (
            <>
              <small>Project artifacts</small>
              {data.drafts.slice(0, 3).map((d) => (
                <button
                  className="work-item"
                  key={d.id}
                  onClick={() => pop({ kind: 'artifact', settings: d })}
                >
                  <FileText />
                  <span>
                    {d.title}
                    <span className="minor">Revision {d.versions.length}</span>
                  </span>
                </button>
              ))}
            </>
          )}
        </>
      )}
      {tab !== 'review' && (
        <>
          <small>Suggested</small>
          {last && (
            <button
              className="work-item"
              onClick={() =>
                pop({
                  kind: 'test',
                  thread: last.tid,
                  parentId: last.h,
                  settings: last.parameters,
                })
              }
            >
              <GitBranch />
              <span>
                Change one assumption
                <span className="minor">Branch from {last.id}</span>
              </span>
            </button>
          )}
          <button
            className="work-item"
            onClick={() => navigate('project/agents')}
          >
            <Lightbulb />
            Find a research agent
          </button>
        </>
      )}
      {tab === 'all' && complete.length > 0 && (
        <>
          <small>Completed · {complete.length}</small>
          {complete
            .slice(0, 4)
            .map((r) =>
              item(
                r,
                r.passed + ' / ' + r.total + ' days within tolerance',
                CheckCircle2,
              ),
            )}
        </>
      )}
      <button className="link" onClick={() => navigate('compute')}>
        Open compute <ArrowUpRight />
      </button>
    </div>
  )
}

export function DailyWorkspace({ ctx, parts, children }) {
  const { data, navigate } = ctx
  const { Composer, Modal } = parts
  const [expanded, expand] = useState(true),
    [drawer, show] = useState(false)
  const [threadId, select] = useState('')
  const [compact, setCompact] = useState(
    () => matchMedia('(max-width: 1100px)').matches,
  )
  useEffect(() => {
    const query = matchMedia('(max-width: 1100px)')
    const sync = () => {
      setCompact(query.matches)
      show(false)
    }
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [])
  const thread = data.threads.find((t) => t.id === threadId)
  const latest = (thread ? [thread] : data.threads)
    .flatMap((t) => {
      const index = t.messages.findLastIndex((m) => m.actor === 'Indra')
      return index < 0 ? [] : [{ t, m: t.messages[index], index }]
    })
    .sort((a, b) => b.m.at.localeCompare(a.m.at))
    .slice(0, 3)
  return (
    <div className={'daily-work' + (expanded ? ' with-tasks' : '')}>
      <div className="daily-main">
        <div className="daily-switch">
          <button className="link" onClick={() => navigate('library/code')}>
            <Braces />
            Agent code
          </button>
          <button
            className="link"
            aria-label="Open tasks"
            onClick={() => (compact ? show(true) : expand(true))}
          >
            <ListChecks />
            Tasks
          </button>
        </div>
        {children}
        {latest.length > 0 && (
          <div className="daily-updates">
            <small>From your conversations</small>
            {latest.map(({ t, index }) => (
              <button
                key={t.id + '-' + index}
                onClick={() => navigate('thread/' + t.id + '/thread/' + index)}
              >
                <b>{t.question}</b>
                <span>{messageText(data, t, index)}</span>
              </button>
            ))}
          </div>
        )}
        <div className="always-compose">
          <label>
            Send to{' '}
            <select
              value={threadId}
              aria-label="Conversation"
              onChange={(e) => select(e.target.value)}
            >
              <option value="">New thread</option>
              {data.threads.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.question}
                </option>
              ))}
            </select>
          </label>
          <Composer key={threadId} thread={thread} />
        </div>
      </div>
      {expanded && !compact && (
        <div
          className="daily-tasks"
          role="complementary"
          aria-label="Research tasks"
        >
          <Tasks ctx={ctx} parts={parts} close={() => expand(false)} />
        </div>
      )}
      {drawer && compact && (
        <Modal title="Research tasks" close={() => show(false)}>
          <Tasks
            ctx={{
              ...ctx,
              pop: (options) => {
                show(false)
                ctx.pop(options)
              },
            }}
            parts={parts}
            close={() => show(false)}
          />
        </Modal>
      )}
    </div>
  )
}
