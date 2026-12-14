import { ResearchAgenda } from './ResearchAgenda.jsx'
import { StudyLibrary, Hypotheses } from './StudyLibrary.jsx'
import { StudyWork } from './StudyWork.jsx'
import { useSubmit } from './useSubmit.mjs'
import { useQuery } from './useQuery.mjs'
import { download } from './download.mjs'
import { Idea } from './Inbox.jsx'
import React, { useState } from 'react'
import {
  ArrowUpRight,
  Check,
  Download,
  FlaskConical,
  MessageCircle,
  ThumbsUp,
  ThumbsDown,
} from 'lucide-react'
import { auto, mutate } from '../client.mjs'
import { examples, spatialFollowUp } from '../../service/dsl/language.mjs'
import {
  checkedProgram,
  ProgramEditor,
  ProgramResults,
} from './StudyProgram.jsx'
import plans from '../../service/discovery-plan.json'
import { Segments, ResultFrame } from './Widgets.jsx'
import { SeriesCurve } from './Curve.jsx'
import './discovery.css'

const labels = Object.fromEntries(
  Object.entries(plans)
    .filter(([, plan]) => plan.hypothesis)
    .map(([kind]) => [kind, kind.toUpperCase()]),
)
labels.dsl = 'Program'
const verdict = (supported) =>
  supported === null
    ? 'Inconclusive'
    : supported
      ? 'Test passed'
      : 'Test did not pass'
const path = 'desk/notebook'
export function SourceChat({ onClick }) {
  return (
    <button className="dk-link dk-source-chat" onClick={onClick}>
      <MessageCircle />
      Source chat
    </button>
  )
}
export function StudyLink({ ctx, s }) {
  if (!s) return null
  return (
    <button
      className="dk-bookmark dk-study-link"
      onClick={() => ctx.navigate(path + '/' + s.id)}
    >
      <FlaskConical />
      <span>
        <strong>{s.title}</strong>
        <small>
          {s.id} · {s.digest ? verdict(s.supported) : s.state} ·{' '}
          {s.task ? 'Review and task' : 'Study record'}
        </small>
      </span>
      <ArrowUpRight />
    </button>
  )
}
export function StudyList({ ctx }) {
  return (
    <div className="dk-studies">
      <button
        className="dk-link"
        onClick={() => ctx.navigate(path + '/discover')}
      >
        <FlaskConical />
        New simulation study
      </button>
      <ResearchAgenda ctx={ctx} />
      {ctx.data.studies.map((s) => (
        <StudyLink key={s.id} ctx={ctx} s={s} />
      ))}
    </div>
  )
}
function Method({ rules: r }) {
  return (
    <details>
      <summary>Test criteria</summary>
      <p>{r.observable}</p>
      {(r.baseline || r.fallback) && <p>{r.baseline || r.fallback}</p>}
      <p>{r.decision}</p>
      {r.flag && <p>{r.flag}</p>}
    </details>
  )
}
export function Discover({
  ctx,
  label,
  selectThread,
  draft,
  close,
  parent,
  proposal,
}) {
  const initial = draft ? 'dsl' : ctx.page.split('/')[3]
  const [kind, set] = useState(
    Object.hasOwn(labels, initial) ? initial : Object.keys(labels)[0],
  )
  const [busy, submit] = useSubmit(ctx.act)
  const [source, setSource] = useState(draft || examples.overlap)
  const dsl = kind === 'dsl'
  const plan = dsl ? checkedProgram(source) : null
  const r = dsl ? plan.rules : plans[kind]
  function start(local = false) {
    return submit(
      () =>
        dsl
          ? mutate(
              'studyProgram',
              {
                program: 'String!',
                review: 'Boolean!',
                parent: 'ID',
                proposal: 'String',
              },
              {
                program: plan.program,
                review: !local,
                parent,
                proposal:
                  proposal?.program === plan.program
                    ? proposal?.digest
                    : undefined,
              },
            )
          : auto(null, '/discover ' + kind),
      (job) =>
        local
          ? ctx.navigate(path + '/' + job.study)
          : selectThread(job.threadId),
    )
  }
  return (
    <section className="dk-doc dk-study">
      <div>
        <small>{label}</small>
        <h1>New simulation study</h1>
        {close && (
          <button type="button" className="dk-link" onClick={close}>
            Back to original study
          </button>
        )}
      </div>
      <Segments label="Simulation" options={labels} value={kind} choose={set} />
      <div className="dk-box">
        {!dsl && r && (
          <>
            <h2>{r.hypothesis}</h2>
            <Method rules={r} />
          </>
        )}
        {dsl ? (
          <ProgramEditor {...{ source, setSource, plan }}>
            {r && <p>{r.hypothesis}</p>}
            {proposal?.program && proposal.program === plan.program && (
              <Hypotheses prediction={proposal.prediction} />
            )}
            {proposal && proposal.program !== plan.program && (
              <p>
                Edited programs run as manual studies and are excluded from the
                prediction score.
              </p>
            )}
            <div className="dk-buttons">
              <button
                type="button"
                className="dk-primary"
                disabled={busy || !r}
                onClick={() => start(true)}
              >
                Run locally
              </button>
              <button
                type="button"
                className="dk-link"
                disabled={busy || !r || !ctx.data.runtime.ready}
                onClick={() => start()}
              >
                Run with agent review
              </button>
            </div>
            <small>
              Local runs use saved data and stay in this project.{' '}
              {ctx.data.runtime.ready
                ? 'Agent review sends the study to the configured model.'
                : 'Connect OpenCode for agent review.'}
            </small>
            {r && <Method rules={r} />}
          </ProgramEditor>
        ) : (
          <>
            <p>
              Indra will run a retrospective test on a saved simulation, then
              ask a scientist and a reviewer to assess the result. The chat and
              study stay in this project. You decide which ideas become tasks.
            </p>
            <button
              className="dk-primary"
              onClick={() => start()}
              disabled={busy || !ctx.data.runtime.ready}
            >
              {busy ? 'Starting…' : 'Start study'}
            </button>
            {!ctx.data.runtime.ready && (
              <small>Connect OpenCode to start a study.</small>
            )}
          </>
        )}
      </div>
    </section>
  )
}
function Results({ a, edit }) {
  const dsl = a.kind === 'dsl'
  const next = spatialFollowUp(a)
  const test = a.rows.filter((r) => r.split === 'test' && r.selected !== false)
  const monthly = a.kind === 'eerie'
  const m = a.metrics
  return (
    <>
      <p>{a.finding}</p>
      {test.length > 0 && (
        <>
          <ResultFrame title={a.ylabel + ' · ' + a.unit} label="study chart">
            <SeriesCurve
              label={a.ylabel}
              unit={a.unit}
              points={test.map((r) => [r.date, r.value, r.record])}
              caption={
                dsl
                  ? 'Maximum'
                  : monthly
                    ? 'Highest signed gap'
                    : 'Largest error'
              }
            />
          </ResultFrame>
          <small>
            Test period · {test[0].date} to {test.at(-1).date} ·{' '}
            {dsl
              ? 'Selected records'
              : monthly
                ? 'Mean absolute error (MAE) in kelvin'
                : 'Area difference in percentage points (pp)'}
          </small>
        </>
      )}
      {dsl ? (
        <ProgramResults a={a} edit={edit} />
      ) : monthly ? (
        <>
          <h2>Flagged months</h2>
          {test
            .filter((r) => r.flag)
            .map((r) => (
              <div className="dk-study-row" key={r.date}>
                <strong>{r.date}</strong>
                <span>{r.value.toFixed(5)} K</span>
                <span>z {r.z.toFixed(2)}</span>
              </div>
            ))}
          <details>
            <summary>Forecast errors by block</summary>
            <div className="dk-study-row">
              <small>Start</small>
              <small>Previous month</small>
              <small>Median</small>
            </div>
            {m.blocks.map((b) => (
              <div className="dk-study-row" key={b.start}>
                <span>{b.start}</span>
                <span>{b.mae.toFixed(5)}</span>
                <span>{b.baseline.toFixed(5)}</span>
              </div>
            ))}
          </details>
        </>
      ) : (
        <>
          <h2>Grid selection</h2>
          {m.candidates.map((c) => (
            <div className="dk-study-row" key={c.zoom}>
              <strong>Zoom {c.zoom}</strong>
              <span>{c.passed} / 32 days</span>
              <span>{c.mae.toFixed(4)} pp</span>
            </div>
          ))}
          <small>
            Calibration days within tolerance and mean absolute error
          </small>
        </>
      )}
      <p>{a.caveat}</p>
      {next && (
        <div className="dk-box">
          <h2>Do the same cells agree?</h2>
          <p>
            Equal totals can hide differences in location. Compare the masks on
            days that meet the area tolerance.
          </p>
          <button type="button" className="dk-link" onClick={() => edit(next)}>
            Inspect proposed study
          </button>
        </div>
      )}
      <div className="dk-box">
        <strong>Registered hypothesis</strong>
        <p>{a.hypothesis}</p>
        <Method rules={a.rules} />
      </div>
      <h2>Sources</h2>
      {a.citations.map((c) => (
        <a key={c.url} href={c.url} rel="noreferrer" target="_blank">
          {c.title} ↗
        </a>
      ))}
    </>
  )
}
function Review({ ctx, s, task }) {
  const [busy, submit] = useSubmit(ctx.act)
  return (
    <>
      {s.assessment?.reason === 'incomplete' ? (
        <p>Specialist review is incomplete. The measurements are saved.</p>
      ) : (
        !s.reviews?.length && (
          <p>
            {s.assessment
              ? 'Neither specialist proposed a follow-up.'
              : 'There is no completed specialist review for this study.'}
          </p>
        )
      )}
      {s.reviews
        ?.filter((r) => r.agent === 'scientist')
        .map((r) => (
          <React.Fragment key={r.agent}>
            {s.ideaDecision || s.replayOf ? (
              <div className="dk-box">
                <small>Untested hypothesis</small>
                {r.evidence && <small>{r.evidence}</small>}
                <p>{r.review}</p>
                {s.ideaDecision && <Idea s={s} />}
              </div>
            ) : (
              <Idea s={s} save={submit} busy={busy} />
            )}
          </React.Fragment>
        ))}
      {s.reviews
        ?.filter((r) => r.agent !== 'scientist')
        .map((r) => (
          <div key={r.agent} className="dk-box">
            <small>Reviewer · Proposed control</small>
            {r.evidence && r.evidence !== s.assessment?.observation && (
              <small>{r.evidence}</small>
            )}
            <p>{r.review}</p>
          </div>
        ))}
      {task && (
        <button
          className="dk-link"
          disabled={busy}
          onClick={() =>
            submit(() =>
              mutate(
                'respond',
                { id: 'ID!', action: 'String!' },
                { id: task.id, action: 'resolve' },
              ),
            )
          }
        >
          <Check />
          {task.resolved ? 'Reopen' : 'Complete'} task {task.id}
        </button>
      )}
      <strong>Use this study in my searches</strong>
      <div className="dk-buttons">
        {[
          [true, ThumbsUp, 'More often'],
          [false, ThumbsDown, 'Less often'],
        ].map(([value, Icon, text]) => (
          <button
            className="dk-link"
            key={text}
            disabled={busy}
            aria-pressed={s.rating === value}
            onClick={() =>
              submit(() =>
                mutate(
                  'rateStudy',
                  { id: 'ID!', useful: 'Boolean' },
                  { id: s.id, useful: s.rating === value ? null : value },
                ),
              )
            }
          >
            {s.rating === value ? <Check /> : <Icon />}
            {text}
          </button>
        ))}
      </div>
      <small>
        Only your ranking in this project changes. Select again to reset.
      </small>
      {s.map?.related?.length > 0 && (
        <>
          <h2>Related project evidence</h2>
          {s.map.related.map((h) =>
            h.studyId || h.runId || /^N\d+$/.test(h.id) ? (
              <button
                className="dk-link"
                key={h.digest}
                onClick={() =>
                  ctx.navigate(path + '/' + (h.studyId || h.runId || h.id))
                }
              >
                {h.title}
              </button>
            ) : h.url ? (
              <a key={h.digest} href={h.url} target="_blank" rel="noreferrer">
                {h.title} ↗
              </a>
            ) : (
              <p key={h.digest}>{h.title}</p>
            ),
          )}
        </>
      )}
    </>
  )
}
export function StudyPage({ ctx, s, label, selectThread }) {
  const initial = ctx.page.split('/')[3]
  const [view, set] = useState(
    ['review', 'log', 'library', 'interpret'].includes(initial)
      ? initial
      : 'results',
  )
  const [draft, edit] = useState(null)
  const task = ctx.data.discussions.find((d) => d.id === s.task)
  const { data, error } = useQuery(
    'query($id:ID!){study(id:$id)}',
    { id: s.id },
    {
      revision: [
        s.state,
        s.digest,
        s.ideaDecision?.at,
        task?.resolved,
        ctx.data.studies.length,
      ],
    },
  )
  const record = data?.study
  const a = record?.artifact
  if (draft)
    return (
      <Discover
        {...{ ctx, label, selectThread }}
        draft={draft.program || draft}
        proposal={draft.program ? draft : undefined}
        parent={s.kind === 'dsl' ? s.id : undefined}
        close={() => edit(null)}
      />
    )
  return (
    <section className="dk-doc dk-study">
      <div className="dk-line dk-study-meta">
        <small>
          {label} · {s.id} · {s.owner}
        </small>
        <SourceChat onClick={() => selectThread(s.threadId)} />
      </div>
      <h1>{s.title}</h1>
      <small>
        {a ? verdict(a.supported) + ' · Retrospective simulation' : s.state}
      </small>
      {s.replayOf && (
        <button
          className="dk-link"
          onClick={() => ctx.navigate(path + '/' + s.replayOf)}
        >
          Same measurements as {s.replayOf} · View original
        </button>
      )}
      <Segments
        label="Study view"
        options={{
          results: 'Results',
          ...(record?.work ? { work: 'Work' } : {}),
          ...(a?.kind === 'dsl' && s.state === 'COMPLETE'
            ? { interpret: 'Interpret', library: 'Library' }
            : {}),
          review: 'Review',
          log: 'Run log',
        }}
        value={view}
        choose={set}
      />
      {error && <p role="alert">{error}</p>}
      {s.agentRound && ['QUEUED', 'RUNNING'].includes(s.state) && (
        <p role="status">
          {s.state === 'QUEUED'
            ? 'Agent round queued'
            : a
              ? 'Comparing predictions with the archive and reviewing the result…'
              : s.forecast
                ? 'Testing registered forecasts…'
                : 'Scientist and skeptic are proposing forecasts…'}
        </p>
      )}
      {s.agentRound && ['FAILED', 'INTERRUPTED'].includes(s.state) && (
        <p role="alert">
          {ctx.data.turns.find((t) => t.id === s.turn)?.error ||
            'Agent round incomplete.'}
        </p>
      )}
      {!record && !error && <p>Loading study…</p>}
      {(view === 'library' || view === 'interpret') && a && (
        <StudyLibrary
          mode={view}
          choose={set}
          key={s.id}
          ctx={ctx}
          id={s.id}
          edit={edit}
          open={(id) => ctx.navigate(path + '/' + id)}
        />
      )}
      {view === 'work' && record?.work && (
        <StudyWork
          record={record}
          edit={edit}
          open={(id) => ctx.navigate(path + '/' + id)}
        />
      )}
      {view === 'results' && a?.kind === 'dsl' && s.state === 'COMPLETE' && (
        <>
          {s.induction?.prediction?.challenge && (
            <div className="dk-box" data-id={s.induction.digest}>
              <Hypotheses
                prediction={s.induction.prediction}
                actual={a.metrics.selected}
                revision={s.forecast?.revision}
              />
            </div>
          )}
          <button
            type="button"
            className="dk-link"
            onClick={() => set('interpret')}
          >
            Explain this result with equations and papers
          </button>
          <button
            className="dk-link"
            type="button"
            onClick={() => set('library')}
          >
            Explore follow-up questions and evidence
          </button>
        </>
      )}
      {view === 'results' &&
        (a ? <Results a={a} edit={edit} /> : <Method rules={s.rules} />)}
      {view === 'review' &&
        a &&
        (s.measureOnly ? (
          <>
            <p>This local run has no agent review.</p>
            <button
              type="button"
              className="dk-link"
              onClick={() => edit(a.program)}
            >
              Open program for review
            </button>
          </>
        ) : (
          <Review ctx={ctx} s={s} task={task} />
        ))}
      {view === 'review' && !a && <p>Review starts after measurement.</p>}
      {view === 'log' && (
        <>
          {s.log.map((l) => (
            <div key={l.step}>
              <strong>{l.step}</strong>
              <p>{new Date(l.at).toLocaleString()}</p>
              <small>{l.digest}</small>
            </div>
          ))}
          {s.map && (
            <p>
              {s.map.model
                ? s.map.model +
                  ' · ' +
                  s.map.embedded +
                  ' of ' +
                  s.map.count +
                  ' passages embedded'
                : 'Keyword matching'}
            </p>
          )}
          {a && (
            <>
              <h2>Inputs and code</h2>
              {[
                ...a.inputs,
                { file: 'Protocol', sha256: a.protocolHash },
                { file: 'Analysis', sha256: a.codeHash },
              ].map((i) => (
                <div key={i.file}>
                  <strong>{i.file}</strong>
                  <p>
                    <small>{i.sha256}</small>
                  </p>
                </div>
              ))}
              <button
                className="dk-link"
                onClick={() =>
                  download(
                    'indra-' + record.study.id + '.json',
                    JSON.stringify(record, null, 2),
                    'application/json',
                  )
                }
              >
                <Download />
                Download study with all {a.rows.length} rows
              </button>
            </>
          )}
        </>
      )}
    </section>
  )
}
