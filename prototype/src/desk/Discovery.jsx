import { Idea } from './Inbox.jsx'
import React, { useState, useEffect } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Download,
  FlaskConical,
  MessageCircle,
  ThumbsUp,
  ThumbsDown,
} from 'lucide-react'
import { auto, gql, mutate } from '../client.mjs'
import plans from '../../service/discovery-plan.json'
import { Segments, ResultFrame } from './Widgets.jsx'
import { SeriesCurve } from './Curve.jsx'
import './discovery.css'

const labels = { eerie: 'EERIE', icon: 'ICON' }
const titles = {
  eerie: 'Can one month predict the next?',
  icon: 'Does a finer grid preserve hot area?',
}
const path = 'desk/notebook'
function Back({ ctx, chat }) {
  return (
    <div className="dk-back">
      <button className="dk-link" onClick={() => ctx.navigate(path)}>
        <ArrowLeft /> Project notebook
      </button>
      {chat && (
        <button className="dk-link" onClick={chat}>
          <MessageCircle />
          Source chat
        </button>
      )}
    </div>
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
          {s.id} ·{' '}
          {s.digest
            ? s.supported
              ? 'Test passed'
              : 'Test did not pass'
            : s.state}{' '}
          · {s.task ? 'Review and task' : 'Study record'}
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
      <p>{r.baseline || r.fallback}</p>
      <p>{r.decision}</p>
      {r.flag && <p>{r.flag}</p>}
    </details>
  )
}
export function Discover({ ctx, label, selectThread }) {
  const [kind, set] = useState('eerie'),
    [busy, lock] = useState(false)
  const r = plans[kind]
  async function start() {
    lock(true)
    try {
      await ctx.act(
        () =>
          auto(
            null,
            kind === 'eerie'
              ? 'Discover EERIE temperature anomalies'
              : 'Test ICON hot area',
          ),
        (job) => selectThread(job.threadId),
      )
    } finally {
      lock(false)
    }
  }
  return (
    <section className="dk-doc dk-study">
      <Back ctx={ctx} />
      <div>
        <small>{label}</small>
        <h1>New simulation study</h1>
      </div>
      <Segments label="Simulation" options={labels} value={kind} choose={set} />
      <div className="dk-box">
        <small>
          {kind === 'eerie'
            ? '192 monthly pairs · 120 calibration · 72 test'
            : '64 daily grids · 32 calibration · 32 test'}
        </small>
        <h2>{titles[kind]}</h2>
        <p>{r.hypothesis}</p>
        <Method rules={r} />
        <p>
          Indra will run a retrospective test on a saved simulation, then ask a
          scientist and a reviewer to assess the result. The chat and study are
          shared in this project. You decide which ideas become tasks.
        </p>
        <button
          className="dk-primary"
          onClick={start}
          disabled={busy || !ctx.data.runtime.ready}
        >
          {busy ? 'Starting…' : 'Start study'}
        </button>
        {!ctx.data.runtime.ready && (
          <small>Connect OpenCode to start a study.</small>
        )}
      </div>
    </section>
  )
}
function Results({ a }) {
  const test = a.rows.filter((r) => r.split === 'test')
  const monthly = a.kind === 'eerie'
  const m = a.metrics
  return (
    <>
      <p>{a.finding}</p>
      <ResultFrame title={a.ylabel + ' · ' + a.unit} label="study chart">
        <SeriesCurve
          label={a.ylabel}
          unit={a.unit}
          points={test.map((r) => [r.date, r.value, r.record])}
          caption={monthly ? 'Highest signed gap' : 'Largest error'}
        />
      </ResultFrame>
      <small>
        Test period · {test[0].date} to {test.at(-1).date} ·{' '}
        {monthly
          ? 'Mean absolute error (MAE) in kelvin'
          : 'Area difference in percentage points (pp)'}
      </small>
      {monthly ? (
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
  const [busy, lock] = useState(false)
  async function submit(fn) {
    lock(true)
    try {
      await ctx.act(fn)
    } finally {
      lock(false)
    }
  }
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
function download(record) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' }),
  )
  link.download = 'indra-' + record.study.id + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
export function StudyPage({ ctx, s, label, selectThread }) {
  const [view, set] = useState('results'),
    [record, save] = useState(null),
    [error, fail] = useState('')
  const task = ctx.data.discussions.find((d) => d.id === s.task)
  useEffect(() => {
    let active = true
    gql('query($id:ID!){study(id:$id)}', { id: s.id })
      .then((r) => {
        if (active) save(r.study)
      })
      .catch((e) => {
        if (active) fail(e.message)
      })
    return () => {
      active = false
    }
  }, [s.id, s.state, s.digest, s.ideaDecision?.at, task?.resolved])
  const a = record?.artifact
  return (
    <section className="dk-doc dk-study">
      <Back ctx={ctx} chat={() => selectThread(s.threadId)} />
      <div>
        <small>
          {label} · {s.id} · {s.owner}
        </small>
        <h1>{s.title}</h1>
      </div>
      <small>
        {a
          ? (a.supported ? 'Test passed' : 'Test did not pass') +
            ' · Retrospective simulation'
          : s.state}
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
        options={{ results: 'Results', review: 'Review', log: 'Run log' }}
        value={view}
        choose={set}
      />
      {error && <p role="alert">{error}</p>}
      {!record && !error && <p>Loading study…</p>}
      {view === 'results' &&
        (a ? <Results a={a} /> : <Method rules={s.rules} />)}
      {view === 'review' && a && <Review ctx={ctx} s={s} task={task} />}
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
              <button className="dk-link" onClick={() => download(record)}>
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
