import React, { useState } from 'react'
import { ArrowUpRight, Download, NotebookPen } from 'lucide-react'
import { mutate } from '../client.mjs'
import { method, unit, runTitle } from '../controls.jsx'
export const repo = 'https://github.com/a3fckx/indra'
export const molab =
  'https://molab.marimo.io/github/a3fckx/indra/blob/main/notebooks/icon.py/wasm'
const number = (n) => Number(n.toFixed(9))
export const gap = (r) => number(r.evidence[0].maxAbsDifference) + ' ' + unit(r)
export function Curve({ run: r, small = false }) {
  const [hover, show] = useState(null)
  const rows = r.rows
  const max = Math.max(...rows.map((x) => x.gap), r.parameters.tolerance * 0.01)
  const groups = rows.reduce((all, row, i) => {
    if (!i || row.record !== rows[i - 1].record + 1) all.push([])
    all.at(-1).push(i)
    return all
  }, [])
  const x = (i) => 5 + (i * 490) / (rows.length - 1)
  const y = (i) => 87 - (77 * rows[i].gap) / max
  const index = hover ?? rows.findIndex((m) => m.gap === max)
  const item = rows[index]
  return (
    <div className={small ? 'dk-mini' : 'dk-curve'}>
      <svg
        viewBox="0 0 500 96"
        preserveAspectRatio="none"
        role="img"
        aria-label={
          'Daily absolute error for ' +
          r.id +
          ' in ' +
          unit(r) +
          '. Maximum ' +
          gap(r)
        }
        onPointerMove={(e) => {
          const b = e.currentTarget.getBoundingClientRect()
          show(
            Math.max(
              0,
              Math.min(
                rows.length - 1,
                Math.round(
                  ((((e.clientX - b.left) * 500) / b.width - 5) / 490) *
                    (rows.length - 1),
                ),
              ),
            ),
          )
        }}
        onPointerLeave={() => show(null)}
      >
        {[12, 50, 87].map((n) => (
          <path
            key={n}
            d={'M5 ' + n + ' H495'}
            stroke="var(--line)"
            strokeDasharray={n === 87 ? '' : '3 5'}
            fill="none"
          />
        ))}
        {groups.map((ids) => {
          const d = ids
            .map((i, k) => (k ? 'L' : 'M') + x(i) + ' ' + y(i))
            .join(' ')
          return (
            <g key={ids[0]}>
              <path
                d={d + ' L' + x(ids.at(-1)) + ' 87 L' + x(ids[0]) + ' 87 Z'}
                fill="currentColor"
                opacity=".11"
              />
              <path
                d={d}
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={small ? 4 : 2.5}
                fill="none"
              />
            </g>
          )
        })}
        {item && !small && (
          <circle
            cx={x(index)}
            cy={y(index)}
            r="4"
            stroke="var(--field)"
            fill="currentColor"
          />
        )}
      </svg>
      {!small && (
        <div className="dk-axis">
          {groups.map((g) => (
            <span key={g[0]}>
              {rows[g[0]].date.slice(5)} – {rows[g.at(-1)].date.slice(5)}
            </span>
          ))}
        </div>
      )}
      {!small && (
        <div className="dk-meta">
          {item
            ? (hover == null ? 'Largest gap · ' : '') +
              item.date +
              ' · ' +
              number(item.gap) +
              ' ' +
              unit(r)
            : 'Largest gap · ' + gap(r)}
        </div>
      )}
    </div>
  )
}
export function Evidence({ run: r, layout = 'CHART', open, origin }) {
  const [kind, set] = useState(layout)
  return (
    <div className="dk-evidence" data-id={r.id}>
      <div className="dk-line">
        <strong>{runTitle(r)}</strong>
        <select
          aria-label={'View for ' + r.id}
          value={kind}
          onChange={(e) => set(e.target.value)}
        >
          <option value="CHART">Chart</option>
          <option value="TABLE">Table</option>
          <option value="SUMMARY">Method</option>
        </select>
      </div>
      <div className="dk-meta">
        {r.id} · {r.passed} of {r.total} days within {r.parameters.tolerance}{' '}
        {unit(r)}
        {origin ? ' · ' + origin : ''}
      </div>
      {kind === 'CHART' ? (
        <>
          <div className="dk-legend">Daily absolute error ({unit(r)})</div>
          <Curve run={r} />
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
    </div>
  )
}
export function Notebook({ ctx, selected, choose, complete }) {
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
        <h1>Lab notebook</h1>
        <a href={molab} target="_blank" rel="noreferrer">
          Open pilot in molab <ArrowUpRight />
        </a>
      </div>
      <div className="dk-box">
        <label className="dk-line">
          Completed run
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
        <Evidence
          key={r.id + (saved?.layout || '')}
          run={r}
          layout={saved?.layout}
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
        <div className="dk-buttons">
          <a
            href={
              preview
                ? repo + '/blob/main/research/icon/daily.csv'
                : '/files/daily.csv'
            }
          >
            <Download /> Pilot CSV
          </a>
          {!preview && (
            <>
              <a href={'/replay/' + r.id + '.py'}>Python replay</a>
              <a target="_blank" rel="noreferrer" href={'/receipts/' + r.id}>
                Receipt
              </a>
              <button onClick={() => ctx.navigate('graph/' + r.id)}>
                Evidence graph <ArrowUpRight />
              </button>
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
        <div className="dk-result" aria-live="polite">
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
              <NotebookPen /> Save local review
            </button>
          </form>
        )}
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
      </div>
    </section>
  )
}
