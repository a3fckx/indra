import React, { useState } from 'react'
import { mutate, runAgentRound } from '../client.mjs'
import { useQuery } from './useQuery.mjs'
import { useSubmit } from './useSubmit.mjs'
import { Interpretation } from './Interpretation.jsx'
import { download } from './download.mjs'

function Decision({ v, id, ctx, refresh, paper, selected }) {
  const [binding, bind] = useState(selected || '')
  const [busy, submit] = useSubmit(ctx.act)
  const [note, setNote] = useState('')
  const [locator, setLocator] = useState('')
  const [action, setAction] = useState('context')
  const change = v.family.held ? 'resume' : 'hold'
  return (
    <div className="dk-shelf">
      {paper && (
        <>
          <label>
            How does it bear on {id}?
            <select value={action} onChange={(e) => setAction(e.target.value)}>
              <option value="context">Method or context</option>
              <option value="supports">Supports a claim</option>
              <option value="challenges">Challenges a claim</option>
              <option value="exclude">Exclude from retrieval</option>
            </select>
          </label>
          {action !== 'exclude' && (
            <label>
              Which calculation does this assessment address?
              <select value={binding} onChange={(e) => bind(e.target.value)}>
                <option value="">Whole study</option>
                {v.interpretation.nodes.map((n) => (
                  <option key={n.name} value={n.name}>
                    {n.expression}
                  </option>
                ))}
              </select>
            </label>
          )}
          <small>
            {action === 'exclude'
              ? 'This withdraws all active assessments of this paper for this study.'
              : 'A new assessment replaces the previous one for the same paper and step.'}
          </small>
          <label>
            Source location
            <input
              placeholder="Section, page or figure"
              maxLength={160}
              value={locator}
              onChange={(e) => setLocator(e.target.value)}
            />
          </label>
        </>
      )}
      <label>
        {paper ? 'Claim, evidence and limits' : 'Reason for this change'}
        <textarea
          rows={3}
          maxLength={800}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <small>
        Shared with this project under your name.{' '}
        {paper
          ? 'Agents can retrieve active notes. The review history retains excluded entries.'
          : 'This affects future suggestions from this template only.'}
      </small>
      <button
        type="button"
        className="in-btn"
        disabled={
          busy || note.trim().length < 8 || (!!paper && !locator.trim())
        }
        onClick={() =>
          submit(
            () =>
              mutate(
                'reviewResearch',
                {
                  id: 'ID!',
                  version: 'String!',
                  head: 'String!',
                  action: 'String!',
                  note: 'String!',
                  paper: 'String',
                  locator: 'String',
                  binding: 'String',
                },
                {
                  id,
                  version: v.family.id,
                  head: v.head,
                  action: paper ? action : change,
                  note,
                  paper: paper?.digest,
                  locator: paper ? locator : undefined,
                  binding:
                    paper && action !== 'exclude' && binding
                      ? binding
                      : undefined,
                },
              ),
            refresh,
          )
        }
      >
        {paper
          ? 'Save assessment'
          : v.family.held
            ? 'Resume suggestions'
            : 'Pause suggestions'}
      </button>
    </div>
  )
}

function Literature({ v, selected, ...props }) {
  const [attempt, search] = useState(0)
  const { data, error } = useQuery(
    attempt ? 'query($topic:String!){literatureSearch(topic:$topic)}' : null,
    { topic: v.topic },
    { revision: attempt },
  )
  const items = new Map(v.papers.map((p) => [p.id, p]))
  for (const p of data?.literatureSearch || [])
    if (!items.has(p.id)) items.set(p.id, p)
  return (
    <>
      <div>
        <h2>Literature review</h2>
        <p>
          Open the source and check the method, data and limitations before
          recording a claim. Titles are leads only.
        </p>
      </div>
      {Array.from(items.values(), (p) => {
        const guide = v.interpretation.methods.find((m) => m.id === p.id)
        const matches = guide?.nodes.includes(selected)
        const notes = v.interpretation.reviews.filter(
          (e) => e.study === props.id && e.paper.id === p.id,
        )
        const latest = v.entries.findLast((e) => e.paper?.id === p.id)
        return (
          <div key={p.id} className="dk-box" data-id={p.id}>
            <small>
              {p.origin} {p.year} ·{' '}
              {latest?.action === 'exclude'
                ? 'Excluded'
                : notes.length
                  ? 'Assessed'
                  : 'Unreviewed'}{' '}
              {matches && ' · Related to ' + selected}
            </small>
            <a href={p.url} target="_blank" rel="noreferrer">
              {p.title}
            </a>
            {guide ? (
              <>
                <p>
                  <strong>{guide.method}</strong> · {guide.locator} ·{' '}
                  {guide.scope}
                </p>
                <p>
                  {guide.link} {guide.limit}
                </p>
                <p className="dk-reading-question">{guide.question}</p>
              </>
            ) : (
              <small>Metadata only. Check applicability in the source.</small>
            )}
            {notes.map((e) => (
              <p key={e.digest}>
                {e.binding || 'Whole study'} · {e.action} · {e.locator} ·{' '}
                {e.note} · {e.by}
              </p>
            ))}
            <details>
              <summary>{latest ? 'Update assessment' : 'Assess paper'}</summary>
              <Decision {...props} v={v} paper={p} />
            </details>
          </div>
        )
      })}
      <div>
        <small>
          Crossref receives only the public topic “{v.query}” and publication
          filters. Results cover the last two calendar years and this year.
        </small>
      </div>
      <button
        type="button"
        className="in-btn"
        disabled={!!attempt && !data && !error}
        onClick={() => search((n) => n + 1)}
      >
        {attempt && !data && !error ? 'Searching…' : 'Find recent papers'}
      </button>
      {error && <p role="alert">{error}</p>}
      {data && !data.literatureSearch.length && (
        <p>No matching titles returned.</p>
      )}
    </>
  )
}

export function Hypotheses({ prediction, actual, revision }) {
  const c = prediction?.challenge
  if (!c) return null
  return (
    <>
      <small>
        {actual == null ? 'Next question' : 'Registered question'} · Qualifying
        days
      </small>
      <h2>{c.question}</h2>
      {c.models.map((m) => {
        const error = Math.abs(actual - m.days)
        return (
          <div className="dk-study-row dk-forecast" key={m.label}>
            <span>{m.label}</span>
            <span>
              {m.days} {m.days === 1 ? 'day' : 'days'}
            </span>
            <span>
              {actual == null
                ? '± ' + c.tolerance
                : error <= c.tolerance
                  ? 'Within tolerance'
                  : 'Rejected'}
            </span>
          </div>
        )
      })}
      <p>
        {actual == null
          ? 'Reject each prediction if it misses by more than ' +
            c.tolerance +
            ' days. Last study baseline · ' +
            prediction.baseline +
            ' days.'
          : 'Measured ' +
            actual +
            ' qualifying days. Baseline · ' +
            prediction.baseline +
            ' days. Tolerance · ±' +
            c.tolerance +
            ' days.'}
      </p>
      {c.round && (
        <div className="dk-work">
          <small>Independent submissions · {c.round.model}</small>
          {c.round.reports.map((report) => {
            const m = c.models.find((x) => x.agent === report.agent)
            if (!m)
              return (
                <p key={report.agent}>
                  {report.agent === 'scientist' ? 'Scientist' : 'Skeptic'} ·{' '}
                  {report.status === 'invalid'
                    ? 'No valid forecast'
                    : report.status}{' '}
                  {report.reason}
                </p>
              )
            const error = Math.abs(actual - m.days)
            const difference = Math.abs(actual - prediction.baseline) - error
            return (
              <details key={m.agent} data-id={c.round.plan + '-' + m.agent}>
                <summary>
                  {m.label} · {m.question}
                </summary>
                <p>{m.hypothesis}</p>
                <code>{m.program}</code>
                {actual != null && (
                  <p>
                    Absolute error · {error} days.{' '}
                    {difference === 0
                      ? 'Tied the baseline.'
                      : Math.abs(difference) +
                        ' days ' +
                        (difference > 0
                          ? 'closer than'
                          : 'further from the result than') +
                        ' the baseline.'}
                  </p>
                )}
              </details>
            )
          })}
        </div>
      )}
      <details>
        <summary>Shunya programs and evidence</summary>
        <p>
          {c.inputs
            .map(
              ({ study, selected }, i) =>
                'x' + i + ' = ' + selected + ' (' + study + ')',
            )
            .join(' · ')}
        </p>
        {c.models.map((m) => (
          <p key={m.label}>
            {m.label}
            <br />
            <code>{m.program}</code>
          </p>
        ))}
        <small>
          {revision
            ? 'Kernel verified · ' + revision.slice(0, 10) + ' · '
            : actual != null
              ? 'Local arithmetic only · '
              : ''}
          Same simulation window. This checks how the filter selects days.
          Independent replication is pending.
        </small>
      </details>
    </>
  )
}

export function StudyLibrary({ ctx, id, edit, open, mode, choose }) {
  const [busy, submit] = useSubmit(ctx.act)
  const [revision, set] = useState(0)
  const [q, filter] = useState('')
  const { data, error } = useQuery(
    'query($id:ID!){studyLibrary(id:$id)}',
    { id },
    { revision: [revision, ctx.data.studies.map((s) => s.state)] },
  )
  const v = data?.studyLibrary
  if (!v) return <p role="status">{error || 'Checking study receipts…'}</p>
  const { family: f, validation: check } = v
  const { proposal: p } = f
  const learned = v.forecastPolicy
  const props = { ctx, id, v, refresh: () => set((n) => n + 1) }
  if (mode === 'interpret')
    return (
      <Interpretation
        {...props}
        open={open}
        choose={choose}
        Literature={Literature}
        Decision={Decision}
      />
    )
  const matches = v.catalog.filter((c) =>
    [c.label, c.test, ...c.studies]
      .join(' ')
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  )
  return (
    <>
      <button
        type="button"
        className="dk-link"
        onClick={() => choose('interpret')}
      >
        Trace the result to equations and papers →
      </button>
      {p && (
        <div className="dk-box" data-id={p.digest}>
          {p.prediction?.challenge ? (
            <Hypotheses prediction={p.prediction} />
          ) : (
            <strong>Next comparison</strong>
          )}
          <p>{p.reason}</p>
          {p.prediction?.policy && (
            <details>
              <summary>
                Policy forecast · {p.prediction.policy.days.toFixed(2)} days
              </summary>
              <p>
                The program combines the registered estimate (
                {p.prediction.selected}) with the last count (
                {p.prediction.baseline}). Its weights are frozen before the
                archive is read.
              </p>
              <code>{p.prediction.policy.program}</code>
            </details>
          )}
          {!p.prediction?.challenge && p.prediction && (
            <p>
              Predicted selection · {p.prediction.selected} days. Last study ·{' '}
              {p.prediction.baseline} days.
            </p>
          )}
          <small>
            {Object.entries(p.args)
              .map(([name, value]) => name + ' ' + value)
              .join(' · ')}
          </small>
          <div className="dk-buttons">
            {p.prediction && (
              <button
                type="button"
                className="in-btn in-btn--primary dk-primary"
                disabled={busy || !ctx.data.runtime.ready}
                onClick={() =>
                  submit(
                    () => runAgentRound(id, p),
                    (job) => open(job.study),
                  )
                }
              >
                {busy ? 'Starting…' : 'Run agent round'}
              </button>
            )}
            <button
              type="button"
              className="in-btn in-btn--tinted"
              disabled={busy}
              onClick={() => edit(p)}
            >
              Inspect generated program
            </button>
          </div>
          {p.prediction && (
            <small>
              {ctx.data.runtime.ready
                ? 'The scientist and skeptic propose forecasts, test one saved archive setting and review their scores. The study, earlier counts, method guides and review labels go to ' +
                  ctx.data.runtime.model +
                  '. Model charges may apply.'
                : 'Connect the agent to run this with review. You can still inspect and run the program locally.'}
            </small>
          )}
        </div>
      )}
      <div>
        <small>
          {v.typeCount} derived types · {v.catalog.length} study templates
        </small>
        <h2>
          {f.members.length} {f.members.length === 1 ? 'study' : 'studies'} with
          this test
        </h2>
        <code>{f.test}</code>
        <p>
          {f.parameters.length
            ? 'Indra inferred which settings can vary while keeping this test fixed.'
            : 'Indra needs another version with different settings to infer a parameter.'}
        </p>
        {f.parameters.map((x) => (
          <p key={x.positions[0]}>
            {x.bindings.join(' + ')} ·{' '}
            {x.observed
              .map((n) => (x.kind === 'K' ? n + ' K' : 'z' + n))
              .join(', ')}
          </p>
        ))}
      </div>
      {f.turningPoints.map((t) => (
        <div
          key={t.grid}
          className="dk-box"
          data-id={'reversal-' + f.id + '-' + t.grid}
        >
          <strong>Counterexample · z{t.grid}</strong>
          <p>{t.summary}</p>
          <small>
            Same simulation window · This describes the filter. The physical
            cause remains open.
          </small>
        </div>
      ))}
      {f.held && <p>Suggestions paused · {v.policy.note}</p>}
      {learned?.mae && (
        <details className="dk-box">
          <summary>How well did the policy predict selected days?</summary>
          <p>
            For each prediction, Indra weighted the registered estimate and the
            last count using earlier errors. Lower mean absolute error is
            better.
          </p>
          <p>
            Policy {learned.mae.mixture.toFixed(2)} days · Equal mix{' '}
            {learned.mae.equal.toFixed(2)} · Estimate{' '}
            {learned.mae.estimate.toFixed(2)} · Last count{' '}
            {learned.mae.baseline.toFixed(2)}
          </p>
          <p>
            Next comparison ·{' '}
            {(learned.probabilities.estimate * 100).toFixed(1)}% estimate,{' '}
            {(learned.probabilities.baseline * 100).toFixed(1)}% last count.
            Agents see this history. The registered tests stay fixed.
          </p>
          {learned.trials.map((t) => (
            <p key={t.study}>
              {t.study} · {t.predicted.toFixed(2)} predicted · {t.actual}{' '}
              observed
            </p>
          ))}
          <small>Retrospective replay · Plan {learned.plan.slice(0, 12)}</small>
          {learned.forward.count > 0 && (
            <p>
              Frozen before measurement · {learned.forward.count}{' '}
              {learned.forward.count === 1 ? 'comparison' : 'comparisons'} ·
              Policy {learned.forward.mae.mixture.toFixed(2)} days · Equal mix{' '}
              {learned.forward.mae.equal.toFixed(2)} · Estimate{' '}
              {learned.forward.mae.estimate.toFixed(2)} · Last count{' '}
              {learned.forward.mae.baseline.toFixed(2)}
            </p>
          )}
        </details>
      )}
      {[...v.scores].reverse().map((x) => (
        <div key={x.study} className="dk-box" data-id={x.study}>
          <strong>{x.study} · Prediction check</strong>
          {x.policy && (
            <p>
              Frozen policy · {x.policy.days.toFixed(2)} days predicted ·{' '}
              {x.actual} observed ·{' '}
              {Math.abs(x.policy.days - x.actual).toFixed(2)} days of error
            </p>
          )}
          {x.challenge ? (
            <Hypotheses prediction={x} actual={x.actual} revision={x.kernel} />
          ) : (
            <p>
              Selected {x.actual} days. Indra predicted {x.selected} and missed
              by {x.error}. The last study baseline missed by {x.baselineError}.
            </p>
          )}
          <small>
            {x.method || 'Transferred contrast'} · Same archive · Exploratory
            comparison
          </small>
        </div>
      ))}
      <div className="dk-work">
        <details>
          <summary>Template history and types</summary>
          {f.versions.map((x, i) => (
            <p key={x.id}>
              <button
                type="button"
                className="dk-link"
                onClick={() => open(x.study)}
              >
                {x.study}
              </button>{' '}
              · {x.id.slice(0, 8)} · {x.arity} parameters ·{' '}
              {f.members[i].selected} selected
            </p>
          ))}
          {f.types.map((t) => (
            <p key={t.id}>
              <code>
                {t.id.slice(0, 8)} = {t.op}(
                {t.inputs.map((i) => i.slice(0, 8)).join(', ')}) → {t.output}
              </code>
            </p>
          ))}
        </details>
        <details>
          <summary>Browse project library</summary>
          <input
            type="search"
            value={q}
            aria-label="Filter templates"
            placeholder="Study, operation or test"
            onChange={(e) => filter(e.target.value)}
          />
          {matches.map((x) => (
            <div key={x.key} data-id={x.key}>
              <p>
                {x.label} · {x.test}
              </p>
              <div className="dk-buttons">
                {x.studies.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="dk-link"
                    onClick={() => open(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {!matches.length && <p>No matching studies.</p>}
          {!!v.excluded.length && (
            <p>Replay unavailable · {v.excluded.join(', ')}</p>
          )}
        </details>
        <details>
          <summary>Manage suggestions and review history</summary>
          {v.entries.map((e) => (
            <p key={e.digest}>
              {e.at.slice(0, 10)} · {e.by} · {e.action} · {e.paper?.title}{' '}
              {e.note}
            </p>
          ))}
          <Decision {...props} />
        </details>
      </div>
      <div>
        <h2>Scientific checks</h2>
        <small>Local replay matched · Independent replication pending</small>
        <p>{check.scope}</p>
      </div>
      {check.proofs.map((x) => (
        <div className="dk-box" key={x.node}>
          <strong>Cancellation · {x.records} records checked</strong>
          <code>{x.identity}</code>
          <p>{x.derivation}</p>
          <p>
            Largest cancellation · {x.peak.hidden} of {x.peak.total} cells on{' '}
            {x.peak.date}.
          </p>
          <small>{x.scope}</small>
        </div>
      ))}
      <details>
        <summary>Equations and physical limits</summary>
        {check.definitions.map((s) => (
          <p key={s}>{s}</p>
        ))}
        <a href={check.boundary.url} target="_blank" rel="noreferrer">
          {check.boundary.title}
        </a>
        <p>
          <code>{check.boundary.equation}</code>
        </p>
        <p>{check.boundary.limit}</p>
      </details>
      <p>{check.boundary.next}</p>
      <Literature {...props} />
      <button
        type="button"
        className="dk-link"
        onClick={() =>
          download(
            'indra-library-' + id + '.json',
            JSON.stringify(v, null, 2),
            'application/json',
          )
        }
      >
        Download library record
      </button>
    </>
  )
}
