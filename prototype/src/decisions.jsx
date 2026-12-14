import React, { useState } from 'react'
import { ListChecks, Check, Clock, Play, Lightbulb } from 'lucide-react'
import { PlanCard, RunRow, Row, sorted } from './controls.jsx'
import { invoke, decompose, mutate } from './client.mjs'
import './decisions.css'

export function Decision({ r, ctx, methods }) {
  const { data, act } = ctx
  const { estimate: e, parameters: p } = r
  const feedback = data.feedback.findLast(
    (x) => x.runId === r.id && x.planDigest === r.planDigest,
  )
  const label = p.metric === 'mean' ? 'K' : 'pp'
  const when = r.replays
    ? 'Repeat ' + r.replays + ' on the same inputs.'
    : r.id === 'R3'
      ? 'R2 missed tolerance on all 64 days. This plan counts hot cells before averaging.'
      : methods[p.metric] + ' at zoom ' + p.zoom + ' against zoom 3.'
  const detail = [
    ['What changed', when],
    [
      'If you approve',
      'Queue ' +
        r.id +
        ' on this Mac. The estimate is ' +
        e.maxCoreSeconds +
        ' core-second, ' +
        e.maxChargeMinor / 100 +
        ' ' +
        e.currency +
        ' and ' +
        e.maxEgressBytes +
        ' bytes transferred.',
    ],
    [
      'If you wait',
      'The plan stays here. You can renew the estimate after it expires.',
    ],
    [
      'Would change it',
      'Change the ' +
        p.tolerance +
        ' ' +
        label +
        ' tolerance, grid or time window to prepare a new plan.',
    ],
  ]
  const feedbackAction = (same) =>
    act(() =>
      mutate(
        'decisionFeedback',
        { runId: 'ID!', planDigest: 'String!', same: 'Boolean!' },
        { runId: r.id, planDigest: r.planDigest, same },
      ),
    )
  return (
    <div className="decision">
      <details>
        <summary>Plan details and history</summary>
        <div className="decision-line">
          <b>Who approves</b>
          <span>You · Indra pilot · Local worker</span>
        </div>
        <div className="decision-line">
          <b>Expires</b>
          <span>{new Date(e.expiresAt).toLocaleString()}</span>
        </div>
        {detail.map(([title, body]) => (
          <div key={title} className="decision-line">
            <b>{title}</b>
            <span>{body}</span>
          </div>
        ))}

        <div className="in-trace">
          {data.activity
            .filter((ev) => ev.subjectId === r.id || ev.subjectId === r.h)
            .map((ev) => (
              <div key={ev.id}>
                {ev.kind} · {ev.summary}
              </div>
            ))}
          <span>{r.planDigest}</span>
        </div>
      </details>
      <div className="between">
        <span>Would you decide the same with the full trace?</span>
        <div className="row" role="group" aria-label="Decision feedback">
          {[true, false].map((same) => (
            <button
              key={String(same)}
              type="button"
              className="in-btn in-btn--sm"
              aria-pressed={feedback?.same === same}
              onClick={() => feedbackAction(same)}
            >
              {feedback?.same === same && <Check />}
              {same ? 'Yes' : 'No'}
            </button>
          ))}
        </div>
      </div>
      {feedback && (
        <span role="status" className="minor">
          Feedback saved. Approval is separate.
        </span>
      )}
    </div>
  )
}

function QueueRow({ item, ctx }) {
  const { id, title, meta, action, status, tone, run } = item
  if (run)
    return run.receipt ? (
      <RunRow r={run} ctx={ctx} />
    ) : (
      <PlanCard r={run} ctx={ctx} />
    )
  return (
    <Row
      id={id}
      title={title}
      subtitle={meta}
      icon={<i className={'state-dot ' + tone} />}
      onClick={action}
      end={status}
      command={item.command}
      disabled={item.disabled}
    />
  )
}
export function TaskPage({ ctx, Head }) {
  const { data, pending, runs, navigate, act } = ctx
  const [filter, set] = useState('All'),
    [busy, lock] = useState(false)
  const chat = (id) => data.threads.find((t) => t.id === id)
  const thread = (id, d) => navigate('thread/' + id + (d ? '/thread/' + d : ''))
  const rows = (items) => sorted(items).map((run) => ({ id: run.id, run }))
  const problems = ['FAILED', 'INTERRUPTED']
  const jobs = data.turns
    .slice()
    .reverse()
    .map((j) => ({
      id: j.id,
      title: j.component
        ? (data.bundle.bindings.find((b) => b.id === j.component)?.label ||
            j.role) +
          ' · ' +
          chat(j.threadId).question
        : chat(j.threadId).question,
      meta: j.id + ' · ' + j.role + ' · OpenCode',
      action: () => thread(j.threadId, j.discussionId),
      status: problems.includes(j.state)
        ? 'Check turn'
        : j.state === 'COMPLETE'
          ? 'Draft ready'
          : j.state.toLowerCase(),
      tone: problems.includes(j.state)
        ? 'failed'
        : j.state === 'COMPLETE'
          ? 'done'
          : 'working',
      state: j.state,
    }))
  const comments = data.discussions
    .filter((d) => d.task && !d.resolved)
    .map((d) => ({
      id: d.id,
      title: d.text,
      meta: d.id + ' · ' + d.anchor,
      status: 'Open task',
      tone: 'attention',
      at: d.at,
      action: () => thread(d.threadId, d.id),
    }))
  const failed = sorted(runs).find((r) => r.receipt && r.passed < r.total)
  const suggestions = failed
    ? data.bundle.bindings
        .filter((a) => a.input === 'run')
        .map((a) => ({
          id: a.id,
          command: true,
          title: a.label + ' for ' + failed.id,
          meta:
            a.role +
            ' · ' +
            failed.passed +
            ' of ' +
            failed.total +
            ' days within tolerance',
          status: !data.runtime.ready
            ? 'Offline'
            : data.paused
              ? 'Paused'
              : 'Start ' + a.role,
          tone: 'idea',
          disabled:
            busy ||
            !data.runtime.ready ||
            data.paused ||
            data.turns.some(
              (j) =>
                j.threadId === failed.tid &&
                ['RUNNING', 'QUEUED'].includes(j.state),
            ),
          action: async () => {
            lock(true)
            await act(
              () =>
                a.id === 'follow-up'
                  ? decompose(failed.id, data.bundle.digest)
                  : invoke(data.bundle, a.id, failed.tid, { runId: failed.id }),
              () => thread(failed.tid),
            )
            lock(false)
          },
        }))
    : []
  const groups = [
    [
      'Needs you',
      ListChecks,
      [
        ...rows(pending),
        ...comments,
        ...jobs.filter((j) => problems.includes(j.state)),
      ],
    ],
    [
      'Running',
      Play,
      [
        ...rows(runs.filter((r) => ['RUNNING', 'QUEUED'].includes(r.state))),
        ...jobs.filter((j) => ['RUNNING', 'QUEUED'].includes(j.state)),
      ],
    ],
    ['Suggested', Lightbulb, suggestions],
    [
      'Scheduled',
      Clock,
      [
        {
          id: 'icon-watch',
          title: 'Check for changes to local agent files',
          meta:
            'ICON evaluation · ' +
            (data.bundle.automatic
              ? 'Verified updates apply automatically'
              : 'Review before activation'),
          status: data.bundle.error ? 'Check files' : 'Every second',
          tone: data.bundle.error ? 'failed' : 'done',
          action: () => navigate('library/bundles'),
        },
      ],
    ],
    [
      'Completed',
      Check,
      [
        ...jobs.filter((j) => j.state === 'COMPLETE'),
        ...rows(runs.filter((r) => r.state === 'SUCCEEDED').reverse()),
      ],
    ],
  ]
  const submit = async (e) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    if (busy || !f.get('task').trim()) return
    lock(true)
    await act(
      () =>
        mutate(
          'askAgent',
          { id: 'ID', role: 'ID!', text: 'String!' },
          {
            id: f.get('thread') || null,
            role: f.get('role'),
            text: f.get('task').trim(),
          },
          'id threadId',
        ),
      (job) => thread(job.threadId),
    )
    lock(false)
  }
  return (
    <div className="tasks-screen">
      <Head tag="Indra pilot" title="Tasks">
        Review decisions and assign work to an agent.
      </Head>
      <form className="task-entry composer" onSubmit={submit}>
        <input
          aria-label="Task description"
          type="text"
          name="task"
          required
          maxLength={320}
          placeholder="What should Indra work on?"
        />
        <div className="between">
          <div className="row">
            <select name="role" aria-label="Task agent" defaultValue="planner">
              {data.runtime.roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.id[0].toUpperCase() + r.id.slice(1)}
                </option>
              ))}
            </select>
            <select name="thread" aria-label="Task thread">
              <option value="">New thread</option>
              {data.threads.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id} · {t.question}
                </option>
              ))}
            </select>
          </div>
          <button
            className={
              pending.length && ['All', 'Needs you'].includes(filter)
                ? 'ix-ghost'
                : 'in-btn in-btn--primary'
            }
            disabled={busy || !data.runtime.ready}
          >
            Add task
          </button>
        </div>
        {!data.runtime.ready && (
          <p>Missing {data.runtime.missing.join(', ')}</p>
        )}
      </form>
      {data.paused && <p>Queue paused. Tasks will wait until you resume it.</p>}
      <div className="iv-seg filters-work">
        {[
          'All',
          'Needs you',
          'Running',
          'Suggested',
          'Scheduled',
          'Completed',
        ].map((f) => (
          <button
            type="button"
            key={f}
            className={filter === f ? 'on' : ''}
            aria-pressed={filter === f}
            onClick={() => set(f)}
          >
            {f}
          </button>
        ))}
      </div>
      {groups.map(
        ([title, Icon, items]) =>
          (filter === 'All' ? items.length > 0 : title === filter) && (
            <section className="list-group" key={title}>
              <h3>
                <Icon /> {title}{' '}
                <span className="in-muted">{items.length}</span>
              </h3>
              {items.map((item) => (
                <QueueRow key={item.id} item={item} ctx={ctx} />
              ))}
              {!items.length && <p>Nothing here right now.</p>}
            </section>
          ),
      )}
    </div>
  )
}
