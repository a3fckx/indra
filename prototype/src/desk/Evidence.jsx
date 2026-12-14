import { Segments, ResultFrame } from './Widgets.jsx'
import { SeriesCurve } from './Curve.jsx'
import { scoped } from '../scope.mjs'
import React, { useState } from 'react'
import {
  ChevronDown,
  ArrowUpRight,
  Download,
  NotebookPen,
  FileCode2,
  FileCheck2,
} from 'lucide-react'
import { mutate } from '../client.mjs'
import { method, unit, runTitle } from '../controls.jsx'
export const repo = 'https://github.com/a3fckx/indra'
export const molab =
  'https://molab.marimo.io/github/a3fckx/indra/blob/main/notebooks/icon.py/wasm'
const number = (n) => Number(n.toFixed(9))
export const gap = (r) => number(r.evidence[0].maxAbsDifference) + ' ' + unit(r)
export function Curve({ run: r, small = false, ask }) {
  return (
    <SeriesCurve
      small={small}
      points={r.rows.map((row) => [row.date, row.gap, row.record])}
      label={
        'Daily absolute error for ' +
        r.id +
        ' in ' +
        unit(r) +
        '. Maximum ' +
        gap(r)
      }
      unit={unit(r)}
      ask={ask ? (date) => ask(r.id + ' · ' + date) : undefined}
    />
  )
}
export function Evidence({ run: r, layout = 'CHART', open, origin, ask }) {
  const [kind, set] = useState(layout)
  return (
    <div className="dk-evidence" data-id={r.id}>
      <ResultFrame title={runTitle(r)} label={r.id}>
        <div className="dk-meta">
          {r.id} · {r.passed} of {r.total} days within {r.parameters.tolerance}{' '}
          {unit(r)}
          {origin ? ' · ' + origin : ''}
        </div>
        <Segments
          label={'View for ' + r.id}
          value={kind}
          choose={set}
          options={{ CHART: 'Chart', TABLE: 'Table', SUMMARY: 'Method' }}
        />
        {kind === 'CHART' ? (
          <>
            <div className="dk-legend">Daily absolute error ({unit(r)})</div>
            <Curve run={r} ask={ask} />
          </>
        ) : kind === 'TABLE' ? (
          <div className="dk-table" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Zoom {r.parameters.zoom}</th>
                  <th>Zoom 3</th>
                  <th>Gap ({unit(r)})</th>
                </tr>
              </thead>
              <tbody>
                {r.rows.map((row) => (
                  <tr key={row.record}>
                    <td>{row.date}</td>
                    <td>{number(row.measured)}</td>
                    <td>{number(row.reference)}</td>
                    <td>{number(row.gap)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>
            {method(r)}. Each date must pass. Only the selected simulation and
            dates were tested. Largest difference {gap(r)}.
          </p>
        )}
        {open && (
          <button className="dk-link" onClick={open}>
            Inspect in notebook <ArrowUpRight />
          </button>
        )}
      </ResultFrame>
    </div>
  )
}
export function Notebook({ ctx, selected, choose, complete, ask }) {
  const { data, act, preview } = ctx
  const r = complete.find((v) => v.id === selected) ?? complete[0]
  const [text, setText] = useState(''),
    [view, setView] = useState('CHART'),
    [busy, lock] = useState(false)
  const reviews = data.panelReviews.filter((x) => x.runId === r.id)
  const saved = data.panelReviews.findLast(
    (x) => x.threadId === r.tid && x.metric === r.parameters.metric,
  )
  React.useEffect(() => {
    setText('')
    setView(saved?.layout || 'CHART')
  }, [r.id, saved?.layout])
  const [limit, setLimit] = useState('')
  const tolerance = limit === '' ? r.parameters.tolerance : Number(limit)
  const matched = r.rows.filter((v) => v.gap <= tolerance).length
  const submit = async (e) => {
    e.preventDefault()
    lock(true)
    await act(
      () =>
        mutate(
          'reviewPanel',
          { threadId: 'ID!', runId: 'ID!', layout: 'String!', text: 'String!' },
          { threadId: r.tid, runId: r.id, layout: view, text },
        ),
      () => setText(''),
    )
    lock(false)
  }
  return (
    <section className="dk-doc">
      <div className="dk-line">
        <h1>{preview ? 'Lab notebook' : 'Run ' + r.id}</h1>
        {complete.length > 1 && (
          <label className="dk-switch-run">
            Switch run <ChevronDown aria-hidden="true" />
            <select
              aria-label="Completed run"
              value={r.id}
              onChange={(e) => {
                setLimit('')
                choose(e.target.value)
              }}
            >
              {complete.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.id} · {runTitle(v)}
                </option>
              ))}
            </select>
          </label>
        )}
        {preview && (
          <a href={molab} target="_blank" rel="noreferrer">
            Open pilot in molab <ArrowUpRight />
          </a>
        )}
      </div>
      <div className="dk-box">
        <Evidence
          key={r.id + (saved?.layout || '')}
          run={r}
          layout={saved?.layout}
          ask={ask}
        />
        <details>
          <summary>Inspect method and provenance</summary>
          <p>
            {method(r)}. MPI-M ICON d3hp003. Two grids from one simulation,
            without observational validation.
          </p>
          <code>
            Plan {r.planDigest}
            <br />
            Output {r.receipt.outputs[0].sha256}
          </code>
        </details>
        <div className="dk-buttons dk-resources">
          <a
            href={
              preview
                ? repo + '/blob/main/research/icon/daily.csv'
                : scoped('/files/daily.csv')
            }
          >
            <Download /> Pilot CSV
          </a>
          {!preview && (
            <>
              <a href={scoped('/replay/' + r.id + '.py')}>Python replay</a>
              <a
                target="_blank"
                rel="noreferrer"
                href={scoped('/receipts/' + r.id)}
              >
                <FileCheck2 aria-hidden="true" /> Receipt
              </a>
            </>
          )}
        </div>
      </div>
      <div className="dk-box">
        <h2>What if we change the tolerance?</h2>
        <p>
          Explore the recorded differences without changing the original
          decision.
        </p>
        <label className="dk-line">
          Tolerance ({unit(r)})
          <input
            aria-label="Exploratory tolerance"
            type="number"
            min="0"
            step="any"
            value={limit}
            placeholder={String(r.parameters.tolerance)}
            onChange={(e) => setLimit(e.target.value)}
          />
        </label>
        <div className="dk-tolerance" aria-live="polite">
          {tolerance >= 0 && Number.isFinite(tolerance)
            ? matched + ' of ' + r.total + ' days within tolerance'
            : 'Enter a nonnegative tolerance'}
        </div>
      </div>
      <div className="dk-box">
        <h2>Scientific review</h2>
        {reviews.map((x, i) => (
          <p key={i}>
            {x.text}
            <br />
            <small>
              {x.layout.toLowerCase()} · {x.at.slice(0, 10)}
            </small>
          </p>
        ))}
        {!preview && (
          <form onSubmit={submit}>
            <textarea
              aria-label="Review note"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Which assumption would you change before the next run?"
              required
              maxLength={1800}
            />
            <label className="dk-line">
              Preferred view for this metric
              <select value={view} onChange={(e) => setView(e.target.value)}>
                <option value="CHART">Chart</option>
                <option value="TABLE">Table</option>
                <option value="SUMMARY">Method</option>
              </select>
            </label>
            <button className="dk-primary" disabled={!text.trim() || busy}>
              <NotebookPen /> Save review
            </button>
          </form>
        )}
        {preview && (
          <>
            <p>
              Share a public finding with the maintainers. Omit private data and
              access details.
            </p>
            <a
              target="_blank"
              rel="noreferrer"
              href={
                repo +
                '/issues/new?template=scientific-review.md&title=' +
                encodeURIComponent('[Review] ' + r.id + ' · ' + runTitle(r))
              }
            >
              Start a GitHub review <ArrowUpRight />
            </a>
          </>
        )}
      </div>
    </section>
  )
}
