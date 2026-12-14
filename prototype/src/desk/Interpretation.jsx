import React, { useState } from 'react'
import { download } from './download.mjs'

const number = (x) => Number(x.toPrecision(6))

function Reference({ reference, nearest }) {
  const [date, change] = useState(nearest.date)
  const row = reference.rows.find((r) => r.date === date)
  return (
    <div className="dk-box dk-map" data-id={reference.plan}>
      <small>Exploratory reference · before selection</small>
      <h2>How much overlap would occur by chance?</h2>
      <label>
        Inspect a date
        <select value={date} onChange={(e) => change(e.target.value)}>
          {reference.rows.map((r) => (
            <option key={r.date} value={r.date}>
              {r.date} · {r.selected ? 'Selected' : 'Outside selection'}
            </option>
          ))}
        </select>
      </label>
      <p>
        The two maps share <strong>{row.both} hot cells</strong>. If the second
        map’s hot cells were placed uniformly at random, the expected overlap
        would be <strong>{number(row.expectedOverlap)}</strong>.
      </p>
      <div className="dk-overlap">
        {[
          [row.both, 'Observed'],
          [row.expectedOverlap, 'Expected'],
        ].map(([n, label]) => (
          <label key={label}>
            {label}
            <meter
              value={n}
              min={0}
              max={Math.max(1, Math.min(row.k, row.m))}
            />
            <span>{number(n)}</span>
          </label>
        ))}
      </div>
      <details>
        <summary>Check the arithmetic and source</summary>
        <p>
          The first map has {row.k} hot cells. Each has a {row.m} in {row.total}{' '}
          chance of being hot on the randomized map.
        </p>
        <code>
          {reference.equation} = {row.k} × {row.m} / {row.total}
        </code>
        <p>
          Random placement destroys spatial structure. These two maps cannot
          establish forecast skill. This calculation adapts a question from{' '}
          <a
            href="https://doi.org/10.1175/MWR-D-24-0120.1"
            target="_blank"
            rel="noreferrer"
          >
            Antonio and Aitchison (2025)
          </a>{' '}
          and uses cell overlap instead of their fractions skill score.
        </p>
      </details>
    </div>
  )
}
function Compare({ map, open }) {
  const [chosen, set] = useState('')
  const row =
    map.comparisons.find((x) => x.study === chosen) || map.comparisons[0]
  if (!row) return null
  return (
    <div className="dk-box dk-map">
      <h2>What changed?</h2>
      <label>
        Compare one setting at a time
        <select value={row.study} onChange={(e) => set(e.target.value)}>
          {map.comparisons.map((r) => (
            <option key={r.study} value={r.study}>
              {r.study} · {r.change}
            </option>
          ))}
        </select>
      </label>
      <div className="dk-map-counts" data-id={row.output}>
        <div>
          <small>{row.study} selected</small>
          <strong>{row.before}</strong>
        </div>
        <div>
          <small>Left selection</small>
          <strong>{row.exited.length ? '−' + row.exited.length : 0}</strong>
        </div>
        <div>
          <small>Entered</small>
          <strong>{row.entered.length ? '+' + row.entered.length : 0}</strong>
        </div>
        <div>
          <small>{map.study} selected</small>
          <strong>{row.after}</strong>
        </div>
      </div>
      <p>
        {row.shared} dates qualified in both studies. The input records and test
        are identical.
      </p>
      {[
        ['Left selection', row.exited],
        ['Entered selection', row.entered],
      ].map(
        ([text, rows]) =>
          rows.length > 0 && (
            <details key={text}>
              <summary>
                {text} · {rows.length} dates
              </summary>
              <small>
                {map.metric} · {map.unit}
              </small>
              <div className="dk-study-row">
                <span>Date</span>
                <span>{row.study}</span>
                <span>{map.study}</span>
              </div>
              {rows.map((r) => (
                <div key={r.date} data-id={r.date} className="dk-study-row">
                  <span>{r.date}</span>
                  <span>{number(r.before)}</span>
                  <span>{number(r.after)}</span>
                </div>
              ))}
            </details>
          ),
      )}
      <button className="dk-link" type="button" onClick={() => open(row.study)}>
        Inspect {row.study} →
      </button>
    </div>
  )
}

export function Interpretation({
  v,
  open,
  choose,
  Literature,
  Decision,
  ...props
}) {
  const map = v.interpretation
  const [selected, set] = useState(map.measurement)
  const step = map.nodes.find((n) => n.name === selected)
  const { mask, nearest } = map
  const links = map.reviews.filter((e) => e.binding === selected || !e.binding)
  const guides = map.methods.filter((m) => m.nodes.includes(selected))
  return (
    <>
      <div className="dk-box dk-map" data-id={map.digest}>
        <small>
          {map.study} · Verified archive · {map.reviews.length} active
          assessments in this study family
        </small>
        <h2>{map.conclusion}</h2>
        <p>
          Closest to the{' '}
          {map.nodes.find((n) => n.name === map.measurement).role ===
          'Selection'
            ? 'selection'
            : 'test'}{' '}
          boundary on {nearest.date} · {number(nearest.value)} {map.unit}{' '}
          against the rule <strong>{map.metric}</strong>.
        </p>
        {mask && (
          <p>
            Of {mask.total} cells, {mask.left} were hot only on the first map
            and {mask.right} only on the second. That leaves a difference of{' '}
            {mask.gap} cells in total hot area
            {mask.maxAllowed !== null
              ? ' against a maximum of ' + mask.maxAllowed
              : ''}
            . The maps disagree on {mask.changed} individual cells.
          </p>
        )}
        <small>
          These comparisons explain the calculation. A physical cause and
          independent replication remain open.
        </small>
      </div>
      <Compare map={map} open={open} />
      {map.references.map((r) => (
        <Reference key={r.binding} reference={r} nearest={nearest} />
      ))}
      <div className="dk-box dk-map">
        <h2>Trace the calculation</h2>
        <p>Choose a step to see its inputs, equation and related reading.</p>
        <div
          className="dk-map-steps"
          role="group"
          aria-label="Calculation steps"
        >
          {map.nodes.map((n) => (
            <button
              type="button"
              className="in-btn in-btn--sm"
              data-id={n.name}
              key={n.name}
              aria-pressed={n === step}
              onClick={() => set(n.name)}
            >
              {n.name}
            </button>
          ))}
        </div>
        <div className="dk-map-node" aria-live="polite">
          <small>
            {step.role} · {step.type}
          </small>
          <code>{step.expression}</code>
          {step.equation && <p>{step.equation}</p>}
          {step.value !== null && (
            <p>
              {nearest.date} ·{' '}
              {typeof step.value === 'number'
                ? number(step.value)
                : step.value.left +
                  ' left only · ' +
                  step.value.right +
                  ' right only · ' +
                  step.value.both +
                  ' both'}
            </p>
          )}
          {!!step.inputs.length && (
            <div className="dk-buttons">
              <small>Inputs</small>
              {step.inputs.map((input) => (
                <button
                  className="dk-link"
                  key={input}
                  type="button"
                  onClick={() => set(input)}
                >
                  {input}
                </button>
              ))}
            </div>
          )}
        </div>
        {map.conflicts.map((c) => (
          <p key={c} className="dk-map-conflict">
            Mixed assessments for {c}. Check whether the reviews address the
            same claim and settings.
          </p>
        ))}
        {links.map((e) => (
          <div data-id={e.digest} key={e.digest}>
            <small>
              {e.study} · {e.binding || 'Whole study'} · {e.action} · {e.by}
            </small>
            <p>{e.note}</p>
            <a href={e.paper.url} target="_blank" rel="noreferrer">
              {e.paper.id} · {e.locator}
            </a>
            {e.study !== map.study && (
              <button
                type="button"
                className="dk-link"
                onClick={() => open(e.study)}
              >
                {' '}
                Check source settings in {e.study} →
              </button>
            )}
          </div>
        ))}
        {!links.length && (
          <small>No active assessment covers this step yet.</small>
        )}
        {guides.map((m) => {
          const p = v.papers.find((x) => x.id === m.id)
          return (
            <details key={selected + m.id} data-id={m.id}>
              <summary>{m.method} · Inspect the connection</summary>
              <a target="_blank" rel="noreferrer" href={p.url}>
                {p.title}
              </a>
              <p>
                {m.locator} · {m.scope}
              </p>
              <p>
                {m.link} {m.limit}
              </p>
              <p className="dk-reading-question">{m.question}</p>
              <Decision {...props} v={v} paper={p} selected={selected} />
            </details>
          )
        })}
      </div>
      <div className="dk-buttons">
        <button
          className="in-btn"
          type="button"
          onClick={() => choose('library')}
        >
          See the next comparison
        </button>
        <button
          className="dk-link"
          type="button"
          onClick={() =>
            download(
              'indra-interpretation-' + map.study + '.json',
              JSON.stringify(map, null, 2),
              'application/json',
            )
          }
        >
          Download evidence map
        </button>
      </div>
      <Literature {...props} selected={selected} v={v} />
    </>
  )
}
