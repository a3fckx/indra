import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowUp,
  ArrowUpRight,
  ArrowRight,
  PanelLeft,
  Sun,
  Moon,
  Terminal,
  X,
  ChevronRight,
  Clock3,
  GitBranch,
  Layers,
  ChartNoAxesCombined,
  Pause,
  Play,
  Bell,
  BellOff,
  Plus,
  FlaskConical,
  Waypoints,
  BookOpenText,
} from 'lucide-react'
import { mutate, allRuns } from '../client.mjs'
import { PlanCard, sorted } from '../controls.jsx'
import { Evidence, Notebook, repo, gap, Curve } from './Evidence.jsx'
import { Commons, TerminalDock } from './Panels.jsx'
import './desk.css'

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
const tabs = ['Chat', 'Notebook', 'Commons']
const running = (j) => ['RUNNING', 'QUEUED'].includes(j.state)
export function Desk({ ctx, dark, toggleTheme }) {
  const { data, preview, navigate, act } = ctx
  const tab = ctx.page.split('/')[1] || 'chat'
  const [rail, showRail] = useState(false),
    [terminal, showTerm] = useState(false),
    [plan, setPlan] = useState(null)
  const [selected, choose] = useState('R2'),
    [text, type] = useState(''),
    [busy, lock] = useState(false)
  const [tid, selectThread] = useState('I1')
  const t = data.threads.find((x) => x.id === tid) ?? data.threads[0]
  const completed = sorted(ctx.runs.filter((x) => x.receipt))
  const results = sorted(allRuns(t).filter((x) => x.receipt))
  const jobs = data.turns.filter((j) => j.threadId === t.id && !j.discussionId)
  const active = jobs.find(running)
  const focus = ctx.runs.find((r) => r.id === plan)
  const watching = data.watching.includes(t.id)
  const scroll = useRef(null)
  const end = useRef(null)
  const ready = data.runtime.ready && !ctx.offline
  const queue = ctx.runs.filter(
    (r) => r.state === 'NEEDS_APPROVAL' || running(r),
  )
  const open = (next) => {
    showRail(false)
    setPlan(null)
    navigate('desk/' + next)
  }
  const inspect = (id) => {
    choose(id)
    open('notebook')
  }
  function review(id) {
    open('chat')
    setPlan(id)
  }
  const { proof, climateClaw } = data.federation
  const latest = jobs.at(-1)
  const failed = completed.find((r) => r.passed < r.total)
  const msgCount = t.messages.length
  useEffect(() => {
    scroll.current?.scrollTo(0, 0)
    showRail(false)
  }, [tab])
  useEffect(() => {
    if (tab === 'chat' && (msgCount > 4 || active || plan))
      end.current?.scrollIntoView({ block: 'end' })
  }, [tab, tid, msgCount, active?.state, plan, terminal])
  useEffect(() => {
    const escape = (e) => {
      if (e.key === 'Escape') {
        showTerm(false)
        showRail(false)
        setPlan(null)
      }
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [])
  async function ask(request) {
    const q = request.trim()
    if (!q || busy || active || !ready) return
    const id = q.match(/\bR\d+\b/i)?.[0]?.toUpperCase() || results[0]?.id
    const panel = /\b(panel|plot|table|chart|visuali[sz]e|graph)\b/i.test(q)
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
          : mutate(
              'askDesk',
              { id: 'ID!', text: 'String!' },
              { id: t.id, text: q },
            ),
      () => {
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
              selectThread('I1')
              open('chat')
            }}
          >
            <Emblem />
            Indra
          </button>
          <button
            className="dk-icon dk-mobile"
            aria-label="Close sidebar"
            onClick={() => showRail(false)}
          >
            <X />
          </button>
          {!preview && (
            <button
              className="dk-icon dk-desktop"
              aria-label="All investigations"
              title="All investigations"
              onClick={() => navigate('threads')}
            >
              <Layers />
            </button>
          )}
        </div>
        <div className="dk-railbody">
          <div className="dk-line dk-caption">
            Now <span>{preview ? 'Public preview' : wait}</span>
          </div>
          {queue.map((r) => (
            <button
              className="dk-prompt"
              key={r.id}
              data-id={r.id}
              onClick={() => {
                selectThread(r.tid)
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
          {failed && (
            <button className="dk-prompt" onClick={() => inspect(failed.id)}>
              <span className="dk-action dk-error">
                <ChartNoAxesCombined />
                Inspect {failed.id}
              </span>
              {failed.total - failed.passed} days outside tolerance
              <ChevronRight />
            </button>
          )}
          <button className="dk-prompt" onClick={() => open('commons')}>
            <span className="dk-action">
              <BookOpenText />
              Reproduce
            </span>
            Check R2 with another lab
            <ChevronRight />
          </button>
          <div className="dk-caption">Investigation</div>
          <section className="dk-railcard">
            <div className="dk-line">
              <b>ICON · d3hp003</b>
              <FlaskConical />
            </div>
            <p>Daily air temperature at 2 m</p>
            {completed
              .filter((r) => r.tid === t.id)
              .slice(0, 4)
              .reverse()
              .map((r) => (
                <button
                  className="dk-run"
                  key={r.id}
                  onClick={() => inspect(r.id)}
                >
                  <span>
                    {r.id} ·{' '}
                    {r.parameters.metric === 'mean'
                      ? 'Global mean'
                      : r.parameters.metric === 'first'
                        ? 'Threshold first'
                        : 'Hot area'}
                  </span>
                  <b className={r.passed === r.total ? '' : 'dk-error'}>
                    {r.passed}/{r.total}
                  </b>
                </button>
              ))}
            {!preview && (
              <button className="dk-link" onClick={() => navigate('tree')}>
                Project tree <GitBranch />
              </button>
            )}
          </section>
          <button className="dk-railcard" onClick={() => open('commons')}>
            <div className="dk-line">
              <b>Reproducibility</b>
              <Waypoints />
            </div>
            <div className="dk-run">
              ORX replay
              <span>{proof ? proof.matched + ' matched' : 'Set up'}</span>
            </div>
            <div className="dk-run">
              ClimateClaw
              <span>{climateClaw ? 'Client checked' : 'Set up'}</span>
            </div>
          </button>
          {data.threads.length > 1 && (
            <label className="dk-caption">
              Chat
              <select
                value={t.id}
                onChange={(e) => {
                  selectThread(e.target.value)
                  open('chat')
                }}
              >
                {data.threads.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.question}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="dk-foot">
          {preview ? (
            <a href={repo} target="_blank" rel="noreferrer">
              Run Indra locally <ArrowUpRight />
            </a>
          ) : (
            <>
              <button
                onClick={toggleWatch}
                aria-pressed={watching}
                title="Ask OpenCode for a panel after each new run in this chat"
              >
                {watching ? <Bell /> : <BellOff />}
                {watching ? 'Watching new runs' : 'Watch new runs'}
              </button>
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
      <main className="dk-main" data-screen="desk">
        <header className="dk-header">
          <button
            className="dk-icon dk-mobile"
            aria-label="Show sidebar"
            onClick={() => showRail(true)}
          >
            <PanelLeft />
          </button>
          <nav>
            {tabs.map((name) => (
              <button
                key={name}
                aria-current={tab === name.toLowerCase() ? 'page' : undefined}
                onClick={() => open(name.toLowerCase())}
              >
                {name}
              </button>
            ))}
          </nav>
          <div className="dk-tools">
            <button
              className="dk-icon"
              aria-label="Toggle terminal"
              title="Terminal"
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
        <div className="dk-scroll" ref={scroll}>
          {tab === 'notebook' ? (
            <Notebook
              key={selected}
              ctx={ctx}
              selected={selected}
              choose={choose}
              complete={completed}
            />
          ) : tab === 'commons' ? (
            <Commons ctx={ctx} inspect={inspect} />
          ) : (
            <section className="dk-chat">
              <div className="dk-thread">{t.question}</div>
              {seeded && r1 && r2 && (
                <>
                  <div className="dk-user">{t.messages[0].text}</div>
                  <div className="dk-speaker">
                    <Emblem />
                    Indra <span>· ICON pilot</span>
                  </div>
                  <div className="dk-reply">
                    Use the smaller grid for the global mean. Keep the finer
                    grid for hot area. On the first day, averaging hid all 82
                    cells above 300 K.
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
                return (
                  <React.Fragment key={i}>
                    <div
                      className={m.actor === 'Indra' ? 'dk-reply' : 'dk-user'}
                    >
                      {turn?.automatic && (
                        <div className="dk-meta">New result · Watched run</div>
                      )}
                      {m.text}
                      {turn?.child && turn.child !== 'REVIEW' && (
                        <button
                          className="dk-link"
                          onClick={() => review(turn.child)}
                        >
                          View {turn.child} <ArrowRight />
                        </button>
                      )}
                    </div>
                    {r && (
                      <div className="dk-box">
                        <Evidence
                          run={r}
                          layout={p.layout}
                          origin={p.origin}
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
                <div className="dk-reply" role="status">
                  {data.paused
                    ? 'Queue paused'
                    : active.state === 'QUEUED'
                      ? 'Queued for OpenCode…'
                      : 'Indra is working…'}{' '}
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
                </div>
              )}
              {focus && (
                <div className="dk-box">
                  <div className="dk-line">
                    <strong>{focus.id} · Local CPU</strong>
                    <button
                      aria-label="Close plan"
                      onClick={() => setPlan(null)}
                    >
                      <X />
                    </button>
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
                    <PlanCard ctx={ctx} r={focus} full />
                  ) : (
                    <p>{focus.state}</p>
                  )}
                </div>
              )}
              {!focus && !active && t.id === 'I1' && (
                <div className="dk-buttons dk-suggest">
                  {queue[0] && (
                    <button
                      onClick={() => {
                        selectThread(queue[0].tid)
                        review(queue[0].id)
                      }}
                    >
                      Review {queue[0].id} <ArrowRight />
                    </button>
                  )}
                  {preview ? (
                    <button onClick={() => open('commons')}>
                      Check reproducibility <ArrowRight />
                    </button>
                  ) : (
                    ready && (
                      <>
                        <button
                          disabled={busy}
                          onClick={() =>
                            ask('Make a table of individual dates for R2')
                          }
                        >
                          Show R2 as a table
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => ask('Plan a follow-up for R2')}
                        >
                          Plan a follow-up
                        </button>
                      </>
                    )
                  )}
                </div>
              )}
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
                <button
                  className="dk-link"
                  onClick={() => navigate('agents/connect')}
                >
                  {ctx.offline
                    ? 'Waiting for the local service'
                    : 'Set up OpenCode · ' +
                      data.runtime.missing.join(', ')}{' '}
                  <ArrowUpRight />
                </button>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  ask(text)
                }}
              >
                <button
                  type="button"
                  className="dk-icon"
                  aria-label="New test"
                  onClick={() => ctx.pop({ kind: 'test', thread: t.id })}
                >
                  <Plus />
                </button>
                <textarea
                  rows="1"
                  placeholder="Ask Indra about this investigation…"
                  aria-label="Message Indra"
                  value={text}
                  maxLength={1200}
                  onChange={(e) => type(e.target.value)}
                  onKeyDown={(e) => {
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
                <button
                  className="dk-send"
                  aria-label="Send"
                  disabled={!ready || !text.trim() || busy || !!active}
                >
                  <ArrowUp />
                </button>
              </form>
            </div>
          ))}
        <TerminalDock
          ctx={ctx}
          shown={terminal}
          close={() => showTerm(false)}
        />
      </main>
    </div>
  )
}
