import React from 'react'
import { compile, examples, typeName } from '../../service/dsl/language.mjs'
import { download } from './download.mjs'
import { Segments } from './Widgets.jsx'

const titles = { overlap: 'Hot area', mean: 'Global mean', members: 'Members' }
export function checkedProgram(source) {
  try {
    return compile(source)
  } catch (error) {
    return { error: error.message }
  }
}
export function ProgramEditor({ source, setSource, plan, children }) {
  return (
    <>
      <Segments
        label="Study example"
        options={titles}
        value={Object.keys(examples).find((k) => examples[k] === source)}
        choose={(key) => setSource(examples[key])}
      />
      <label htmlFor="study-program">Study program</label>
      <textarea
        className="dk-program"
        id="study-program"
        spellCheck={false}
        value={source}
        rows={Math.min(14, Math.max(6, source.split('\n').length))}
        maxLength={1100}
        onChange={(e) => setSource(e.target.value)}
      />
      <div aria-live="polite">
        {plan.error ? (
          <p role="alert">{plan.error}</p>
        ) : (
          <small className="dk-tolerance">
            Checked · {plan.dataset.toUpperCase()} · {plan.nodes.length}{' '}
            operations · {plan.unit}
          </small>
        )}
      </div>
      {children}
      <details>
        <summary>Language guide</summary>
        <p>
          Give each step a name. Use icon for daily zoom 3 fields, icon.z0 for
          archived zoom 0 fields, or eerie.r2 and eerie.r3 for monthly series.
        </p>
        <p>
          Use mean to coarsen a field, above to make a mask and expand to put a
          mask on a finer grid. Compare aligned masks with compare. Use area_gap
          for the net gap in pp or disagreement for the share of cells that
          differ in %.
        </p>
        <p>
          Use global for a field mean, area for a mask share and abs_gap for the
          absolute difference between two series. End with test and an optional
          where filter. Use K, % or pp.
        </p>
      </details>
      {!plan.error && (
        <details>
          <summary>Compiled steps</summary>
          {plan.nodes.map((n) => (
            <p key={n.name}>
              {n.name} · {typeName(n)}
            </p>
          ))}
        </details>
      )}
    </>
  )
}

export function ProgramResults({ a, edit }) {
  const selected = a.rows.filter((r) => r.selected)
  return (
    <>
      <h2>Selected records</h2>
      <small>
        {selected.length} of {a.rows.length} records · Expand a record to
        inspect the calculation.
      </small>
      <div className="dk-program-rows">
        {selected.map((r) => (
          <details key={r.date} data-id={r.date}>
            <summary>
              {r.date} · {Number(r.value.toPrecision(7))} {a.unit} ·{' '}
              {r.pass ? 'Pass' : 'Fail'}
            </summary>
            {a.nodes
              .filter((n) => Object.hasOwn(r.trace, n.name))
              .map((n) => {
                const x = r.trace[n.name]
                return (
                  <p key={n.name}>
                    {n.name} ·{' '}
                    {n.type === 'Comparison'
                      ? x.left +
                        ' left only, ' +
                        x.right +
                        ' right only, ' +
                        x.both +
                        ' in both, ' +
                        x.total +
                        ' cells total'
                      : Number(x.toPrecision(8)) + ' ' + n.unit}
                  </p>
                )
              })}
          </details>
        ))}
      </div>
      <h2>Registered program</h2>
      <code>{a.program}</code>
      <div className="dk-buttons">
        <button
          type="button"
          className="dk-link"
          onClick={() => edit(a.program)}
        >
          Edit a copy
        </button>
        <button
          type="button"
          className="dk-link"
          onClick={() => download('study.indra', a.program)}
        >
          Download program
        </button>
      </div>
    </>
  )
}
