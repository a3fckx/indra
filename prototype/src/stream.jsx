import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  Check,
  Clock,
  PanelRight,
  GitBranch,
  ChevronRight,
} from 'lucide-react'
import { allRuns } from './client.mjs'
import { Checks, ResultCard } from './science.jsx'
import { PlanCard, RunRow, recent, sorted } from './controls.jsx'

const stamp = (at) =>
  new Date(at).toLocaleString('en-US', {
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })

// Component prompts are stored for reproducibility. In the feed, show the action the researcher chose.
export function messageText(data, t, i) {
  const m = t.messages[i]
  if (m.actor === 'Indra') {
    // A planner draft describes the initial state. Once linked, the run owns the live state.
    const plan = m.turn && data.turns.find((j) => j.id === m.turn && j.plan)
    return plan?.child && plan.child !== 'REVIEW'
      ? m.text.replace(/ No calculation has started\.$/, '')
      : m.text
  }
  const next = t.messages[i + 1]
  const turn = next
    ? data.turns.find((j) => j.id === next.turn)
    : data.turns.findLast(
        (j) =>
          j.threadId === t.id &&
          !j.discussionId &&
          ['QUEUED', 'RUNNING'].includes(j.state),
      )
  const binding = data.bundle.bindings.find((b) => b.id === turn?.component)
  if (binding && m.text.startsWith(binding.prompt))
    return binding.label + (turn.sourceRun ? ' · ' + turn.sourceRun : '')
  return m.text
}
function Results({ ctx, t }) {
  const list = sorted(allRuns(t).filter((r) => r.receipt))
  const { data, navigate } = ctx
  const { peers, jobs, proof } = data.federation
  const checks = peers.flatMap((p) => {
    const job = jobs.find(
      (j) =>
        j.org === p.id &&
        j.state === 'VERIFIED' &&
        j.revision === p.card?.revision &&
        list.some((r) => r.id === j.runId),
    )
    return job
      ? [
          {
            id: job.id,
            title: p.card.name,
            runId: job.runId,
            route: 'network/' + p.id,
          },
        ]
      : []
  })
  if (proof && list.some((r) => r.id === 'R2'))
    checks.push({
      id: 'orx',
      title: 'ORX replay',
      runId: 'R2',
      route: 'graph/R2',
    })
  return (
    <>
      <div className="result-list">
        <div className="rail-title">
          Results <span>{list.length}</span>
        </div>
        {list.map((r) => (
          <RunRow
            key={r.id}
            dense
            ctx={ctx}
            r={r}
            select={() => navigate('graph/' + r.id)}
          />
        ))}
        {!list.length && <p className="minor">Completed tests appear here.</p>}
      </div>
      <div className="rail-title">
        Verification{' '}
        <button className="work-link" onClick={() => navigate('network')}>
          Manage access
        </button>
      </div>
      <div className="verified-list">
        {checks.map((c) => (
          <button
            className="check-item"
            key={c.id}
            data-id={c.id}
            onClick={() => navigate(c.route)}
          >
            <Check />
            <span>{c.title}</span>
            <span className="minor">{c.runId}</span>
            <ChevronRight />
          </button>
        ))}
        {!checks.length && (
          <span className="minor">No checks recorded for this chat.</span>
        )}
      </div>
    </>
  )
}
export function Everything({ ctx, parts }) {
  const { data, navigate, needs, pop } = ctx
  const { TurnStatus, Composer } = parts
  const [show, toggle] = useState(() => innerWidth > 1080)
  const [target, select] = useState(ctx.activeChat.id)
  const t = data.threads.find((c) => c.id === target) || data.threads[0]
  const runs = sorted(allRuns(t))
  const focus = recent(runs)
  const active = runs.filter((r) =>
    ['NEEDS_APPROVAL', 'RUNNING', 'QUEUED'].includes(r.state),
  )
  const firstPlan = active.find((a) => a.state === 'NEEDS_APPROVAL')
  const job = data.turns.findLast((j) => j.threadId === t.id)
  const end = useRef()
  const updates = data.threads
    .flatMap((chat) =>
      chat.messages
        .map((m, i) => ({ m, i, chat }))
        .filter(({ i }) => !(chat.id === 'I1' && i < 3)),
    )
    .sort((a, b) => a.m.at.localeCompare(b.m.at))
    .slice(-24)
  // Keep the result in the conversation that produced it. The pilot begins with one joint explanation for R1 and R2.
  const resultAt =
    focus &&
    updates.findLast(
      ({ m, chat, i }) =>
        chat.id === t.id &&
        m.actor === 'Indra' &&
        !m.turn &&
        (m.text.startsWith(focus.id + ' · ') ||
          (chat.id === 'I1' && focus.id === 'R2' && i === 3)),
    )
  const last = updates.at(-1)
  const pinned = useRef(true)
  useEffect(() => {
    const el = end.current
    if (el && pinned.current) el.scrollTop = el.scrollHeight
  }, [last?.m.at, job?.state, t.id, focus?.id, active.length])
  return (
    <div className={'everything' + (show ? ' with-side' : '')}>
      <div className="life">
        <div
          className="news"
          ref={end}
          onScroll={(e) => {
            const el = e.currentTarget
            pinned.current =
              el.scrollHeight - el.scrollTop - el.clientHeight < 100
          }}
        >
          <div className="iv-stream">
            {updates.map(({ m, chat, i }, idx) => {
              const prev = updates[idx - 1]
              const turn = data.turns.find((j) => j.id === m.turn)
              const showResult = updates[idx] === resultAt
              const summary = showResult && m.text.startsWith(focus.id + ' · ')
              const mine = m.actor !== 'Indra'
              const start =
                !prev ||
                chat.id !== prev.chat.id ||
                new Date(m.at) - new Date(prev.m.at) > 900000
              return (
                <React.Fragment key={chat.id + '-' + i}>
                  {start && (
                    <div className="stream-stamp">
                      <button
                        className="work-link"
                        onClick={() => navigate('thread/' + chat.id)}
                      >
                        {chat.question}
                        <ArrowUpRight />
                      </button>
                      <span>{stamp(m.at)}</span>
                    </div>
                  )}
                  {!summary && (
                    <div
                      className={'iv-bub' + (mine ? ' me' : '')}
                      data-id={chat.id + '-' + i}
                    >
                      {turn && (
                        <span className="agent-caption">
                          {turn.role} · Draft
                        </span>
                      )}
                      {chat.id === 'I1' && i === 3
                        ? 'The smaller grid preserved the global mean but hid hot cells on all 64 days.'
                        : messageText(data, chat, i)}
                      {turn?.peerJobs?.length > 0 && (
                        <Checks ctx={ctx} ids={turn.peerJobs} />
                      )}
                      {turn?.plan && !turn.child && (
                        <div>
                          <button
                            className="work-link"
                            onClick={() =>
                              pop({
                                kind: 'test',
                                thread: chat.id,
                                parentId: ctx.runs.find(
                                  (x) => x.id === turn.sourceRun,
                                )?.h,
                                settings: turn.plan,
                              })
                            }
                          >
                            Review proposed test <ArrowUpRight />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                  {showResult && (
                    <ResultCard key={focus.id} ctx={ctx} r={focus} />
                  )}
                </React.Fragment>
              )
            })}
            {focus && !resultAt && (
              <button
                className="work-link"
                onClick={() => navigate('graph/' + focus.id)}
              >
                Latest result · {focus.id} <ArrowUpRight />
              </button>
            )}
            {active.map((r) => (
              <PlanCard primary={r === firstPlan} ctx={ctx} r={r} key={r.id} />
            ))}
            <TurnStatus job={job} />
          </div>
        </div>
        <div className="iv-dock">
          <div className="inner">
            <div className="between stream-controls">
              {needs ? (
                <button className="work-link" onClick={() => navigate('tasks')}>
                  <Clock />
                  Needs you · {needs}
                </button>
              ) : (
                <button
                  className="work-link"
                  onClick={() => navigate('thread/' + t.id)}
                >
                  Open chat <ArrowUpRight />
                </button>
              )}
              <button
                className="work-link"
                onClick={() => toggle(!show)}
                aria-expanded={show}
              >
                <PanelRight />
                {show ? 'Hide details' : 'Show details'}
              </button>
            </div>
            <Composer
              key={t.id}
              thread={t}
              stay
              contextControl={
                data.threads.length > 1 && (
                  <select
                    aria-label="Send to chat"
                    value={t.id}
                    className="stream-target"
                    onChange={(e) => {
                      pinned.current = true
                      ctx.feedTarget.current = e.target.value
                      select(e.target.value)
                    }}
                  >
                    {data.threads.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.question}
                      </option>
                    ))}
                  </select>
                )
              }
            />
          </div>
        </div>
      </div>
      {show && (
        <div className="iv-side stream-side">
          <div className="hdr">
            <b>Investigation</b>
            <button
              className="iv-ib"
              title="Close details"
              aria-label="Close details"
              onClick={() => toggle(false)}
            >
              <PanelRight />
            </button>
          </div>
          <div className="scroll">
            <button
              className="rail-question"
              onClick={() => navigate('thread/' + t.id)}
            >
              {t.question} <ArrowUpRight />
            </button>
            <Results ctx={ctx} t={t} />
            <button
              className="work-link"
              onClick={() => navigate('thread/' + t.id + '/tree')}
            >
              <GitBranch />
              View hypotheses
            </button>
            <details>
              <summary>How Auto works</summary>
              <p>
                Auto uses a local agent. Only public R1 and R2 checks are
                available to the pilot labs. New tests need your approval.
              </p>
              <button className="work-link" onClick={() => navigate('agents')}>
                Agents and skills <ArrowUpRight />
              </button>
            </details>
          </div>
        </div>
      )}
    </div>
  )
}
export function ChatPanel({ ctx, parts }) {
  const [tab, set] = useState('Evidence')
  const { t, data, navigate, pop } = ctx
  const artifacts = data.drafts.filter((d) => d.threadId === t.id)
  const Console = parts.Console
  return (
    <div className="chat-side">
      <div className="iv-tabs">
        {['Evidence', 'Artifacts', 'Terminal', 'People'].map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={tab === k}
            className={tab === k ? 'on' : ''}
            onClick={() => set(k)}
          >
            {k}
          </button>
        ))}
      </div>
      {tab === 'Evidence' ? (
        <Results ctx={ctx} t={t} />
      ) : tab === 'Artifacts' ? (
        <>
          <p>
            Save an agent response with Artifact. Personal notes stay in your
            browser.
          </p>
          {artifacts.map((d) => (
            <button
              className="iv-ref"
              key={d.id}
              onClick={() => pop({ kind: 'artifact', settings: d })}
            >
              {d.title}
            </button>
          ))}
          <button
            className="ix-ghost"
            onClick={() => navigate('thread/' + t.id + '/notebook')}
          >
            Open notebook
          </button>
        </>
      ) : tab === 'Terminal' ? (
        <>
          <p>Read-only Indra CLI. Try “screen network”.</p>
          <Console />
        </>
      ) : (
        <>
          <b>Shubham · local researcher</b>
          <p>
            This pilot runs on one computer. Peer labs receive public benchmark
            requests only.
          </p>
          <button className="ix-ghost" onClick={() => navigate('network')}>
            Organisation access
          </button>
        </>
      )}
    </div>
  )
}
