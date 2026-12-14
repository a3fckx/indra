import React, { useState } from 'react'
import {
  ChevronRight,
  GitBranch,
  CheckCircle2,
  AlertCircle,
  Clock,
  LoaderCircle,
  Circle,
  MinusCircle,
  RotateCcw,
  FlaskConical,
  ArrowUpRight,
} from 'lucide-react'
import { decide, mutate, replay } from './client.mjs'

// Cards hold a single result or decision. Rows open a destination, and sibling buttons act in place.
export function Card({ id, kind = '', children, footer, extra }) {
  return (
    <article className={'work-card ' + kind} data-id={id}>
      <div className="work-body">{children}</div>
      {footer && <footer className="work-actions">{footer}</footer>}
      {extra}
    </article>
  )
}
export function Row({
  id,
  title,
  subtitle,
  icon,
  end,
  command = false,
  onClick,
  selected,
  actions,
  disabled = false,
  titleText,
}) {
  return (
    <div className={'work-line' + (selected ? ' current' : '')} data-id={id}>
      <button
        className="work-row"
        type="button"
        onClick={onClick}
        title={titleText}
        aria-current={selected ? 'true' : undefined}
        disabled={disabled}
      >
        {icon && <span className="row-symbol">{icon}</span>}
        <span className="row-copy">
          <span className="row-name">{title}</span>
          {subtitle && <span className="row-meta">{subtitle}</span>}
        </span>
        {end && (
          <span className={'row-end' + (command ? ' row-command' : '')}>
            {end}
          </span>
        )}
        {!disabled && !command && <ChevronRight className="row-to" />}
      </button>
      {actions && <div className="row-tools">{actions}</div>}
    </div>
  )
}
export const names = {
  mean: 'Global mean temperature',
  first: 'Hot area · threshold first',
  area: 'Hot area · average first',
}
export const windows = {
  both: 'Both windows',
  winter: '2 Jan – 2 Feb',
  summer: '20 Jul – 20 Aug',
}
export const unit = (r) => (r.parameters.metric === 'mean' ? 'K' : 'pp')
export const runTitle = (r) => names[r.parameters.metric]
// A plan approved later can finish after newer plans. A reused receipt predates its new entry.
const eventTime = (r) =>
  r.reusedFrom ? r.created : r.receipt?.timing?.ended || r.created
export const sorted = (rs) =>
  rs
    .slice()
    .sort(
      (a, b) =>
        eventTime(b).localeCompare(eventTime(a)) ||
        Number(b.id.slice(1)) - Number(a.id.slice(1)),
    )
export const recent = (rs) => sorted(rs).find((r) => r.receipt)
export function method(r) {
  const p = r.parameters
  return [
    p.metric === 'mean'
      ? 'Mean temperature'
      : p.metric === 'first'
        ? 'Count above ' + p.threshold + ' K first'
        : 'Average before counting above ' + p.threshold + ' K',
    'zoom ' + p.zoom + ' vs 3',
    windows[p.window],
  ].join(' · ')
}
export function stateOf(r) {
  if (r?.receipt)
    return r.passed === r.total
      ? ['Within tolerance', 'good', CheckCircle2]
      : ['Outside tolerance', 'bad', AlertCircle]
  return (
    {
      NEEDS_APPROVAL: ['Needs approval', 'waiting', Clock],
      QUEUED: ['Queued', 'working', Clock],
      RUNNING: ['Running', 'working', LoaderCircle],
      CANCELLED: ['Cancelled', 'idle', MinusCircle],
      FAILED: ['Failed', 'bad', AlertCircle],
    }[r?.state] || ['Draft', 'idle', Circle]
  )
}
export function RunStatus({ r, short = false }) {
  const [text, tone, Icon] = stateOf(r)
  return (
    <span className={'work-state ' + tone}>
      <Icon />
      {short && r.receipt ? r.passed + ' / ' + r.total : text}
    </span>
  )
}
export function RunRow({ r, ctx, select, selected = false, dense = false }) {
  const [text, tone, Icon] = stateOf(r)
  const p = r.parameters
  return (
    <Row
      id={r.id}
      selected={selected}
      title={dense ? runTitle(r) : r.claim}
      titleText={r.id + ' · ' + r.claim + ' · ' + text}
      subtitle={
        dense
          ? r.id + ' · ' + windows[p.window] + ' · z' + p.zoom
          : r.id + ' · ' + method(r)
      }
      icon={<Icon className={'state-icon ' + tone} />}
      end={
        r.receipt ? (
          <span className={'work-state ' + tone}>
            {dense
              ? r.passed + ' / ' + r.total
              : r.passed + ' / ' + r.total + ' within tolerance'}
          </span>
        ) : (
          text
        )
      }
      onClick={() => (select ? select(r) : ctx.openRun(r))}
    />
  )
}
export function Branch({ ctx, r }) {
  return (
    <button
      type="button"
      className="ix-ghost"
      title="Change the parameters yourself"
      onClick={() =>
        ctx.pop({
          kind: 'test',
          thread: r.tid,
          parentId: r.h,
          settings: r.parameters,
        })
      }
    >
      <GitBranch />
      Branch test
    </button>
  )
}
export function Replay({ ctx, r }) {
  const [busy, lock] = useState(false)
  return (
    <button
      className="ix-ghost"
      type="button"
      disabled={busy}
      onClick={async () => {
        lock(true)
        await ctx.act(
          () => replay(r.id),
          (res) => ctx.openRun({ ...res, tid: r.tid }),
        )
        lock(false)
      }}
    >
      <RotateCcw />
      {busy ? 'Preparing…' : 'Plan replay'}
    </button>
  )
}
export function PlanCard({
  r,
  ctx,
  full = false,
  primary = full || ctx.pending[0]?.id === r.id,
  children,
}) {
  const [busy, lock] = useState(false)
  const { data, act, pop, openRun } = ctx
  const { parameters: p, estimate: e } = r
  const waiting = r.state === 'NEEDS_APPROVAL'
  const expired = Date.now() >= Date.parse(e.expiresAt)
  const cancel = () =>
    mutate('cancel', { runId: 'ID!' }, { runId: r.id }, 'id state')
  const perform = async (fn, next) => {
    if (busy) return
    lock(true)
    await act(fn, next)
    lock(false)
  }
  const submit = () =>
    expired
      ? perform(
          () => replay(r.id),
          (res) => openRun({ ...res, tid: r.tid }),
        )
      : perform(() => decide(r, true))
  const marker = r.replays ? 'Replay ' + r.replays : r.h + ' · ' + r.id
  return (
    <Card
      id={r.id}
      kind={'plan-card' + (full ? ' report' : '')}
      footer={
        waiting ? (
          <>
            <button
              type="button"
              className={primary ? 'ix-primary' : 'ix-ghost'}
              disabled={busy}
              onClick={submit}
            >
              {expired
                ? 'Renew expired plan'
                : r.decision
                  ? 'Submit approved plan'
                  : data.paused
                    ? 'Approve & queue'
                    : 'Approve & run'}
            </button>
            <button
              type="button"
              className="ix-ghost"
              disabled={busy}
              title="Create a new plan with different settings"
              onClick={() =>
                pop({ kind: 'test', thread: r.tid, parentId: r.h, settings: p })
              }
            >
              Edit plan
            </button>
            <button
              type="button"
              className="quiet-decline"
              disabled={busy}
              onClick={() => perform(expired ? cancel : () => decide(r, false))}
            >
              Decline
            </button>
          </>
        ) : (
          <button
            className="ix-ghost"
            disabled={busy}
            onClick={() => perform(cancel)}
          >
            Cancel run
          </button>
        )
      }
    >
      <div className="work-caption">
        <RunStatus r={r} />
        <span>{marker}</span>
      </div>
      <h3 className="work-title">{r.claim}</h3>
      <div className="work-sub">
        {method(r)} · tolerance {p.tolerance} {unit(r)}
      </div>
      {full && (
        <div className="plan-explainer">
          <b>Review the local plan</b>
          <p>
            Compare {12 * 4 ** p.zoom} cells with 768 reference cells in ICON
            d3hp003.{' '}
            {p.metric === 'first'
              ? 'Counting before averaging uses the same fine inputs on both sides. This checks the order of operations.'
              : ''}
          </p>
        </div>
      )}
      <div className="plan-cost">
        <span>
          <FlaskConical />
          Local CPU
        </span>
        <span>
          {e.maxCoreSeconds} core-second{e.maxCoreSeconds === 1 ? '' : 's'}
        </span>
        <span>
          {e.maxChargeMinor / 100} {e.currency}
        </span>
        <span>
          {e.maxEgressBytes === 0
            ? 'No data transfer'
            : e.maxEgressBytes + ' B out'}
        </span>
        {!full && (
          <button className="work-link" onClick={() => openRun(r)}>
            {waiting ? 'Review plan' : 'Inspect run'}
            <ArrowUpRight />
          </button>
        )}
      </div>
      {data.paused && (
        <p className="minor">
          The queue is paused.{' '}
          <button
            className="work-link"
            onClick={() => pop({ kind: 'settings' })}
          >
            Queue controls
          </button>
        </p>
      )}
      {children}
    </Card>
  )
}
