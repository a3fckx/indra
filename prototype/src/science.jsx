import { scoped } from './scope.mjs'
import React, { useState } from 'react'
import {
  ArrowUpRight,
  Database,
  FlaskConical,
  GitBranch,
  FileCheck2,
  Check,
  Network,
  FileText,
  Download,
  LineChart,
} from 'lucide-react'
import {
  Card,
  RunStatus,
  Branch,
  Replay,
  runTitle,
  unit,
  recent,
  windows,
  sorted,
} from './controls.jsx'
import { Fork } from './commons.jsx'
export const fmt = (x, m = false) => Number(x.toFixed(m ? 9 : 2)).toString()
export const units = unit
export const number = (x, r) => fmt(x, units(r) === 'K')
export const verdict = (r) =>
  r.passed === r.total ? 'Within tolerance' : 'Outside tolerance'
const windowDate = (x) =>
  new Date(x.date + 'T12:00:00Z').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
export function Seg({ items, selected, set }) {
  return (
    <div className="iv-seg">
      {items.map((label) => (
        <button
          key={label}
          type="button"
          onClick={() => set(label)}
          aria-pressed={selected === label}
          className={selected === label ? 'on' : ''}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
export function Series({
  r,
  small = false,
  onDay,
  embedded = false,
  inspections,
}) {
  const [view, change] = useState(
    () => inspections.current.get(r.id)?.view ?? 'Daily values',
  )
  const delta = view === 'Error'
  const [cursor, move] = useState(
    () => inspections.current.get(r.id)?.cursor ?? 0,
  )
  const rows = r.rows
  React.useEffect(() => {
    inspections.current.set(r.id, { view, cursor })
    onDay?.(cursor)
  }, [cursor, view, inspections, r.id, onDay])
  const index = Math.min(cursor, rows.length - 1),
    selected = rows[index]
  const split = rows.length === 64
  const values = delta
    ? [0, r.parameters.tolerance, ...rows.map((x) => x.gap)]
    : rows.flatMap((x) => [x.measured, x.reference])
  const low = delta ? 0 : Math.min(...values),
    high = Math.max(...values)
  const range = high - low || 1
  const min = delta ? 0 : Math.max(0, low - range * 0.06),
    max =
      units(r) === 'pp'
        ? Math.min(100, high + range * 0.08)
        : high + range * 0.08
  const x = (i) =>
    58 +
    (i / (rows.length - 1)) * (split ? 484 : 514) +
    (split && i >= 32 ? 30 : 0)
  function inspectPoint(e) {
    const box = e.currentTarget.getBoundingClientRect()
    const point = ((e.clientX - box.left) * 595) / box.width
    move(
      rows.reduce(
        (best, _, i) =>
          Math.abs(x(i) - point) < Math.abs(x(best) - point) ? i : best,
        0,
      ),
    )
  }
  const bottom = small ? 112 : 178
  const y = (v) => bottom - ((bottom - 18) * (v - min)) / (max - min)
  const lines = delta
    ? [['gap', '--heat', 'Absolute gap']]
    : [
        ['reference', '--glacier', 'Zoom 3'],
        ['measured', '--fern', 'Zoom ' + r.parameters.zoom],
      ]
  const groups = split
    ? [
        [0, 32],
        [32, 64],
      ]
    : [[0, rows.length]]
  const overlap =
    !delta &&
    rows.every((row) => Math.abs(y(row.reference) - y(row.measured)) < 1)
  const unit = delta ? units(r) : units(r) === 'pp' ? '%' : 'K'
  const axis = (value) =>
    Math.abs(value) < 0.01 && value !== 0 ? value.toExponential(1) : fmt(value)
  return (
    <section
      className={'series ' + (small ? 'mini' : '')}
      data-id={'chart-' + r.id}
    >
      <div className="between chart-header">
        {embedded ? (
          <span className="key-line chart-legend">
            {lines.map(([field, color, label]) => (
              <span key={field}>
                <i style={{ background: 'var(' + color + ')' }} />
                {label} · {unit}
              </span>
            ))}
            {delta && (
              <span>
                Dashed · tolerance {r.parameters.tolerance} {unit}
              </span>
            )}
          </span>
        ) : (
          <b>
            {runTitle(r)} · {r.id}
          </b>
        )}
        {overlap && <span className="minor">Lines overlap at this scale</span>}
        <Seg items={['Daily values', 'Error']} selected={view} set={change} />
      </div>
      {!embedded && (
        <div className="key-line">
          {lines.map(([field, color, label]) => (
            <span key={field}>
              <i style={{ background: 'var(' + color + ')' }} />
              {label} · {unit}
            </span>
          ))}
          {delta && (
            <span>
              Dashed · tolerance {r.parameters.tolerance} {unit}
            </span>
          )}
        </div>
      )}
      <svg
        className="plot"
        viewBox={'0 0 595 ' + (bottom + 32)}
        role="img"
        aria-label={
          r.id +
          ' daily ' +
          view +
          ', ' +
          r.total +
          ' ICON records. ' +
          r.passed +
          ' within tolerance.'
        }
        onPointerMove={inspectPoint}
        onPointerDown={inspectPoint}
      >
        {[0, 0.5, 1].map((f) => {
          const v = min + (max - min) * f
          return (
            <g key={f}>
              <text x="49" textAnchor="end" y={y(v) + 4}>
                {axis(v)}
              </text>
              <path d={'M58 ' + y(v) + 'H572'} stroke="var(--line)" />
            </g>
          )
        })}
        {groups.map(([a, b]) => (
          <g key={a}>
            {lines.map(([field, color]) => (
              <polyline
                key={field}
                points={rows
                  .slice(a, b)
                  .map((row, k) => x(a + k) + ',' + y(row[field]))
                  .join(' ')}
                stroke={'var(' + color + ')'}
                strokeWidth="2.3"
                strokeLinejoin="round"
                fill="none"
              />
            ))}
            {delta && (
              <line
                x1={x(a)}
                x2={x(b - 1)}
                y1={y(r.parameters.tolerance)}
                y2={y(r.parameters.tolerance)}
                stroke="var(--ink-muted)"
                strokeDasharray="5 4"
              />
            )}
            <text x={(x(a) + x(b - 1)) / 2} y={bottom + 24} textAnchor="middle">
              {windowDate(rows[a])} – {windowDate(rows[b - 1])}
            </text>
          </g>
        ))}
        <path
          d={'M' + x(index) + ' 16V' + bottom}
          stroke="var(--ink-faint)"
          strokeDasharray="3 3"
        />
        {lines.map(([field, color]) => (
          <circle
            key={field}
            cx={x(index)}
            cy={y(selected[field])}
            r="4.5"
            fill={'var(' + color + ')'}
            stroke="var(--field)"
          />
        ))}
      </svg>
      <div className="probe">
        <b>
          {windowDate(selected)} {selected.date.slice(0, 4)}
        </b>
        <span>
          Δ {number(selected.gap, r)} {units(r)}
        </span>
        <span className={selected.pass ? 's-done' : 's-bad'}>
          {selected.pass ? 'Within' : 'Outside'} {r.parameters.tolerance}{' '}
          {units(r)}
        </span>
      </div>
      {!small && (
        <>
          <input
            aria-label="Inspect day"
            aria-valuetext={selected.date}
            type="range"
            min={0}
            max={rows.length - 1}
            value={index}
            onChange={(e) => move(Number(e.target.value))}
          />
          <div className="minor">
            Zoom 3 · {fmt(selected.reference, true)}{' '}
            {units(r) === 'K' ? 'K' : '%'} · Zoom {r.parameters.zoom} ·{' '}
            {fmt(selected.measured, true)} {units(r) === 'K' ? 'K' : '%'}
          </div>
        </>
      )}
    </section>
  )
}
export function Provenance({ ctx, r }) {
  const { data, navigate, openRun } = ctx
  const network = data.federation
  const matches = network.peers.flatMap((p) => {
    const j = network.jobs.find(
      (j) => j.runId === r.id && j.org === p.id && j.state === 'VERIFIED',
    )
    return j ? [j] : []
  })
  const t = data.threads.find((t) => t.id === r.tid)
  const h = t.hypotheses.find((h) => h.id === r.h)
  const children = t.hypotheses.filter((x) => x.parentId === h.id)
  const drafts = data.drafts.filter((d) => d.sourceRun === r.id)
  return (
    <section className="chain" data-id={'lineage-' + r.id}>
      <h3>Evidence graph</h3>
      <p className="minor">Follow each step back to its source.</p>
      <div className="spine">
        <button onClick={() => navigate('hub/local.indra.icon')}>
          <Database />
          <span>
            ICON d3hp003 · simulation<small>Source · 2 m temperature</small>
          </span>
        </button>
        <button onClick={() => navigate('thread/' + r.tid + '/tree')}>
          <GitBranch />
          <span>
            {r.h} · {h.claim}
            <small>Hypothesis · {h.mode.toLowerCase()}</small>
          </span>
        </button>
        <button onClick={() => openRun(r)}>
          <FlaskConical />
          <span>
            {r.id} · {verdict(r)}
            <small>
              Run · {r.passed} / {r.total} within {r.parameters.tolerance}{' '}
              {units(r)}
            </small>
          </span>
        </button>
        <div className="branches">
          {matches.map((j) => (
            <button
              key={j.id}
              data-id={j.id}
              onClick={() => navigate('network/' + j.org)}
            >
              <Check />
              <span>
                {j.org === 'delta' ? 'Delta · comparison' : 'Cedar · replay'}
                <small>Verified · {j.result.total} days</small>
              </span>
            </button>
          ))}
          {r.id === 'R2' && network.proof && (
            <a
              href="#graph/R2"
              onClick={(e) => {
                e.preventDefault()
                document
                  .getElementById('proof-' + r.id)
                  ?.setAttribute('open', '')
                document
                  .getElementById('proof-' + r.id)
                  ?.scrollIntoView({ block: 'center' })
              }}
            >
              <FileCheck2 />
              <span>
                Independent check · {network.proof.matched} days matched
                <small>Commit {network.proof.commit.slice(0, 8)}</small>
              </span>
            </a>
          )}
          {drafts.map((d) => (
            <button
              key={d.id}
              onClick={() => ctx.pop({ kind: 'artifact', settings: d })}
            >
              <FileText />
              {d.title} · v{d.versions.length}
            </button>
          ))}
          {children.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                const run = ctx.runs.findLast((q) => q.h === c.id)
                run ? openRun(run) : navigate('thread/' + r.tid + '/tree')
              }}
            >
              <GitBranch />
              <span>
                {c.id} · {c.claim}
                <small>Next hypothesis</small>
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
export function Receipt({ ctx, r, job }) {
  const proof = ctx.data.federation.proof
  return (
    <details className="paper-proof" id={'proof-' + r.id}>
      <summary>Inspect receipts and provenance</summary>
      <p>
        ICON d3hp003 · {r.total} simulated days. The comparison uses two
        resolutions of one simulation.
      </p>
      {r.id === 'R2' && proof && (
        <div className="in-trace">
          <b>Local verification · {proof.matched} daily records matched</b>
          <span>Run {proof.run}</span>
          <span>Commit {proof.commit}</span>
          <span>Script SHA-256 {proof.script}</span>
        </div>
      )}
      {job?.result && (
        <div className="in-trace">
          <b>
            {job.org} · {job.action}
          </b>
          Revision {job.revision}
          <span>Output {job.result.output}</span>
        </div>
      )}
      <div className="in-trace">
        Local plan {r.planDigest}
        <span>Output {r.receipt.outputs[0].sha256}</span>
      </div>
      <div className="row">
        <a href={scoped('/receipts/' + r.id)} download>
          <Download /> Receipt JSON
        </a>
        <a href={scoped('/replay/' + r.id + '.py')} download>
          Python replay
        </a>
      </div>
    </details>
  )
}
export function Outcome({ r, job }) {
  return (
    <div className="readout">
      <span className={'iv-st ' + (r.passed === r.total ? 's-done' : 's-bad')}>
        <i />
        {verdict(r)}
      </span>
      <h2>
        {r.passed} of {r.total} days within {r.parameters.tolerance} {units(r)}
      </h2>
      <p>
        Largest difference · {number(r.evidence[0].maxAbsDifference, r)}{' '}
        {units(r)}.{' '}
        {job?.result?.matched != null
          ? 'Python reproduced all ' + job.result.matched + ' daily records.'
          : ''}
      </p>
    </div>
  )
}
export function ResultCard({ r, ctx, mode = 'summary', children }) {
  const [day, setDay] = useState(0)
  const summary = mode === 'summary',
    graph = mode === 'graph'
  const p = r.parameters
  function discuss() {
    const row = r.rows[day] || r.rows[0]
    ctx.pop({
      kind: 'assistant',
      thread: r.tid,
      draft:
        'Review ' +
        r.id +
        '. On ' +
        row.date +
        ' the gap was ' +
        number(row.gap, r) +
        ' ' +
        units(r) +
        '. Does this run meet the tolerance of ' +
        p.tolerance +
        ' ' +
        units(r) +
        '?',
    })
  }
  return (
    <Card
      id={r.id}
      kind={'result-card ' + mode + (mode === 'evidence' ? ' report' : '')}
      footer={
        <>
          {graph ? (
            <button type="button" className="ix-primary" onClick={discuss}>
              Discuss in chat
            </button>
          ) : (
            <button
              className="ix-ghost"
              onClick={() => ctx.navigate('graph/' + r.id)}
            >
              <LineChart />
              Explore graph
            </button>
          )}
          <Branch ctx={ctx} r={r} />
          {summary ? (
            <button
              type="button"
              className="work-link"
              onClick={() => ctx.openRun(r)}
            >
              Evidence <ArrowUpRight />
            </button>
          ) : graph ? (
            <>
              <Fork ctx={ctx} id={r.id} />
              <button
                type="button"
                className="work-link"
                onClick={() => ctx.openRun(r)}
              >
                Evidence <ArrowUpRight />
              </button>
            </>
          ) : (
            <Replay ctx={ctx} r={r} />
          )}
        </>
      }
      extra={children}
    >
      <div className="work-caption">
        <RunStatus r={r} />
        <span>
          {r.h} · {r.id}
        </span>
      </div>
      <h3 className="work-title">
        {runTitle(r)}
        {p.metric !== 'mean' ? ' · ' + p.threshold + ' K' : ''}
      </h3>
      <div className="work-sub metric">
        <b>
          {r.passed} / {r.total}
        </b>{' '}
        days within {p.tolerance} {units(r)} <span>·</span> Largest gap{' '}
        {number(r.evidence[0].maxAbsDifference, r)} {units(r)}
      </div>
      {p.metric === 'first' && (
        <div className="work-sub">
          Counting hot cells first tests the order of operations. It cannot
          establish weather accuracy.
        </div>
      )}
      <Series
        key={r.id}
        r={r}
        small={summary}
        embedded
        inspections={ctx.inspections}
        onDay={setDay}
      />
    </Card>
  )
}
export function Graph({ ctx, id }) {
  const { runs, navigate } = ctx
  const r = runs.find((r) => r.receipt && r.id === id) || recent(runs)
  return (
    <div className="science-page graph-view" data-id={'graph-' + r.id}>
      <div className="between">
        <div>
          <h1 className="iv-h1">Research graph</h1>
          <p className="iv-lede">
            {ctx.data.threads.find((t) => t.id === r.tid)?.question}
          </p>
        </div>
        <select
          aria-label="Graph run"
          value={r.id}
          onChange={(e) => navigate('graph/' + e.target.value)}
        >
          {sorted(runs)
            .filter((x) => x.receipt)
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.id} ·{' '}
                {x.parameters.metric === 'mean'
                  ? 'Mean temperature'
                  : runTitle(x)}{' '}
                · {windows[x.parameters.window]}
              </option>
            ))}
        </select>
      </div>
      <div className="graph-layout">
        <div className="graph-primary">
          <ResultCard ctx={ctx} r={r} mode="graph" key={r.id} />
          <Receipt ctx={ctx} r={r} />
        </div>
        <Provenance ctx={ctx} r={r} />
      </div>
    </div>
  )
}
export function ChartLink({ r, ctx }) {
  return (
    <button
      className="chart-link"
      onClick={() => ctx.navigate('graph/' + r.id)}
    >
      <LineChart />
      <span>
        <b>{runTitle(r)}</b>
        <span className="minor">
          {r.id} · {r.passed} of {r.total} days within tolerance
        </span>
      </span>
      <span className="chart-open">Explore graph</span>
      <ArrowUpRight />
    </button>
  )
}
export function Checks({ ctx, ids }) {
  const { federation } = ctx.data
  return (
    <div className="check-links">
      {federation.jobs
        .filter((j) => ids?.includes(j.id))
        .map((j) => (
          <button
            type="button"
            key={j.id}
            className="iv-task"
            onClick={() => ctx.navigate('network/' + j.org)}
          >
            <Network />
            {j.org} · {j.runId} · {j.state.toLowerCase()}
          </button>
        ))}
    </div>
  )
}
