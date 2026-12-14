import { report } from './study-fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { workspace } from '../service/workspace.mjs'
import { hash } from '../service/science.mjs'
import {
  experiment,
  register,
  paired,
  forecast,
  grid,
} from '../service/experiment.mjs'
import { protocolFor, compute, studyPlan } from '../service/discovery.mjs'
import { tasksFor } from '../service/specialists.mjs'
import { shortcut } from '../src/desk/intent.mjs'

const user = { user: 'A' },
  other = { user: 'B' }
const call = (db, name, args = {}, who = user) =>
  db.root[name]({ ...args, key: crypto.randomUUID() }, who)
const encode = async (texts) => texts.map(() => new Float32Array(384))
const run = async (job) => ({
  text: 'Test result [1].',
  version: 'test',
  session: crypto.randomUUID(),
  delegation: {
    children: job.search?.study ? [report('scientist'), report('skeptic')] : [],
  },
})
test('Protocols register before measurement and reject changed plans', async () => {
  for (const kind of ['eerie', 'icon']) {
    const spec = register(kind)
    const { digest, ...output } = experiment(kind)
    assert.equal(spec.plan, output.plan)
    assert.equal(hash(output), digest)
    assert.equal(digest, experiment(kind).digest)
    assert.equal(output.supported, false)
    assert.ok(output.citations.every((c) => c.url.startsWith('https://')))
    await assert.rejects(
      compute({ ...spec, plan: 'different' }, new AbortController().signal),
      /changed/,
    )
  }
  assert.throws(() => register('unknown'))
  assert.throws(() => grid(Buffer.alloc(1), []))
})
test('EERIE holds its calibration fixed and predicts using the preceding month only', () => {
  const { rows, metrics } = experiment('eerie')
  assert.equal(rows.length, 192)
  assert.equal(rows.filter((r) => r.split === 'test').length, 72)
  assert.deepEqual(
    rows
      .slice(120)
      .filter((r) => r.flag)
      .map((r) => r.date),
    ['2025-04', '2028-02'],
  )
  assert.equal(metrics.wins, 3)
  assert.ok(Math.abs(metrics.skill - 0.0209) < 0.00001)
  const pairs = rows.map((r) => [r.date, r.r2, r.r3])
  pairs[150][2] += 8
  const changed = forecast(pairs)
  assert.equal(changed.metrics.center, metrics.center)
  assert.equal(changed.metrics.spread, metrics.spread)
  assert.deepEqual(changed.rows.slice(0, 150), rows.slice(0, 150))
  assert.deepEqual(changed.rows.slice(152), rows.slice(152))
  assert.throws(() => forecast(pairs.slice(0, 120)))
  for (const dates of [
    ['2002-05', '2002-05'],
    ['2002-01', '2002-03'],
    ['2002-13'],
  ]) {
    const series = { rows: dates.map((date) => [date, 1]) }
    assert.throws(() => paired([series, series]))
  }
})
test('ICON chooses from calibration, exposes the failed fallback and the threshold-first control', () => {
  const { rows, metrics: m } = experiment('icon')
  assert.equal(m.qualified, false)
  assert.equal(m.selected, 2)
  assert.equal(m.passes, 6)
  assert.equal(m.control, 0)
  assert.equal(rows.slice(32).filter((r) => r.value <= 1).length, 6)
  assert.ok(m.mae < m.baseline)
  assert.ok(rows.every((r) => r.value === Math.abs(r.values[2] - r.reference)))
})
test('Study interpretation keeps unrelated windows and calibration counts out of the test evidence', () => {
  const a = experiment('icon')
  const plan = studyPlan(
    { request: '/discover icon', study: { id: 'S1' } },
    a,
    {
      model: 'test',
      hits: [
        {
          id: 'prior',
          agent: 'evidence',
          literal: 1,
          quote: 'Different window',
        },
      ],
    },
  )
  assert.deepEqual(
    plan.hits.map((h) => h.id),
    ['S1', 'S1:test'],
  )
  assert.ok(plan.hits[0].quote.includes(a.finding))
  assert.ok(plan.observations.includes('6 of 32 later days passed.'))
  assert.ok(!plan.hits[1].quote.includes(JSON.stringify(a.metrics.candidates)))
})
test('Chat routing keeps ordinary questions and unsupported variables in conversation', () => {
  assert.equal(shortcut('/discover').name, 'discover')
  assert.equal(shortcut('/discover icon'), null)
  for (const q of [
    'Hello',
    'What are EERIE anomalies?',
    'Find EERIE precipitation anomalies',
    'Review EERIE papers',
    'Test ICON daily extremes',
  ])
    assert.equal(protocolFor(q), null)
  assert.equal(protocolFor('Test ICON hot area'), 'icon')
  assert.equal(protocolFor('Discover EERIE temperature anomalies'), 'eerie')
})
test('Registration, citations, shared notebook, follow-up task and private ranking survive restart', async (t) => {
  const dir = mkdtempSync(tmpdir() + '/indra-study-')
  const path = dir + '/test.json'
  let db = workspace(path, run, { encode })
  t.after(() => {
    db.stop()
    rmSync(dir, { force: true, recursive: true })
  })
  call(db, 'askDesk', { text: '/discover eerie' })
  const queued = call(db, 'studies')[0]
  assert.equal(queued.plan, register('eerie').plan)
  assert.equal(queued.digest, undefined)
  await db.pump()
  const s = call(db, 'studies')[0]
  assert.equal(s.state, 'COMPLETE', db.root.turns().at(-1).error)
  const before = call(db, 'study', { id: s.id })
  assert.equal(before.task, undefined)
  assert.equal(s.assessment.requestReview, true)
  const decision = call(db, 'reviewIdea', {
    id: s.id,
    digest: s.ideaDigest,
    pursue: true,
  })
  const tracked = call(db, 'study', { id: s.id }).task
  assert.equal(tracked.task, true)
  assert.equal(tracked.turnId, s.turn)
  assert.match(tracked.text, /another member/)
  assert.equal(before.interpretation, 'Test result [1].')
  assert.equal(before.references[0].output, s.digest)
  assert.equal(before.study.log.length, 4)
  assert.deepEqual(
    tasksFor({ study: s.id, hits: before.references }).map((t) => t.agent),
    ['scientist', 'skeptic'],
  )
  call(db, 'rateStudy', { id: s.id, useful: true })
  call(db, 'respond', { id: decision.task, action: 'resolve' })
  db.stop()
  db = workspace(path, run, { encode })
  assert.equal(call(db, 'study', { id: s.id }).task.resolved, true)
  assert.equal(call(db, 'studies')[0].rating, true)
  assert.equal(call(db, 'studies', {}, other)[0].rating, undefined)
  assert.equal(
    (await call(db, 'researchMap', { question: s.id })).hits[0].id,
    s.id,
  )
  const question = s.id + ' 2028-02'
  const match = async (who) =>
    (await call(db, 'researchMap', { question }, who)).hits[0]
  assert.equal((await match(user)).weight, 1.12)
  assert.equal((await match(other)).weight, 1)
  call(db, 'rateStudy', { id: s.id, useful: null })
  assert.equal((await match(user)).weight, 1)
  call(db, 'askDesk', { text: question })
  await db.pump()
  const cited = db.root.turns().at(-1).report.citations[0]
  assert.equal(cited.studyId, s.id)
  assert.ok(cited.id.includes(':rows:'))
  assert.match(cited.quote, /2028-02/)
  assert.equal(cited.weight, undefined)
  call(db, 'askDesk', { text: '/discover eerie' })
  await db.pump()
  const replay = call(db, 'studies')[0]
  assert.equal(replay.replayOf, s.id)
  assert.equal(replay.assessment.requestReview, false)
  assert.equal(replay.ideaDigest, undefined)
  assert.throws(() =>
    call(db, 'reviewIdea', {
      id: replay.id,
      digest: s.ideaDigest,
      pursue: true,
    }),
  )
  assert.equal(
    call(db, 'study', { id: s.id }).artifact.digest,
    before.artifact.digest,
  )
})
test('Project membership precedes retrieval, with per-user archives, recall and lexical fallback', async (t) => {
  const db = workspace(undefined, run, { encode }),
    otherDb = workspace(undefined, run, {
      encode: async () => {
        throw Error('offline')
      },
    })
  t.after(() => {
    db.stop()
    otherDb.stop()
  })
  const question = 'stratocumulusblip'
  const { threadId } = call(db, 'askDesk', { text: question })
  await db.pump()
  const hits = async (project, who) =>
    (await call(project, 'researchMap', { question }, who)).hits
  assert.equal((await hits(db, user))[0].thread, threadId)
  assert.deepEqual(await hits(otherDb, user), [])
  assert.throws(() => call(otherDb, 'study', { id: 'S1' }))
  call(db, 'archiveChat', { threadId, archived: true })
  assert.deepEqual(await hits(db, user), [])
  assert.equal((await hits(db, other))[0].thread, threadId)
  call(
    db,
    'setPreferences',
    { depth: 'Auto', version: 0, skill: '', recall: false },
    other,
  )
  assert.deepEqual(await hits(db, other), [])
  const fallback = await call(otherDb, 'researchMap', { question: 'HEALPix' })
  assert.equal(fallback.model, null)
  assert.ok(fallback.hits.length > 0)
})
