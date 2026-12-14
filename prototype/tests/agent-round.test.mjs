import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { workspace } from '../service/workspace.mjs'
import { packet, tasksFor } from '../service/specialists.mjs'
import { compileCount } from '../service/dsl/agent-round.mjs'
import { examples } from '../service/dsl/language.mjs'
import { report } from './study-fixture.mjs'

const roles = ['scientist', 'skeptic']
const draft = (agent, expression) => ({
  agent,
  review: JSON.stringify({
    question: 'Does the selected count follow the local slope?',
    hypothesis: 'The lower threshold response may persist.',
    expression,
  }),
})
const viewer = { user: 'Researcher' }
async function fixture(t, handler, failReview = false) {
  const dir = mkdtempSync(join(tmpdir(), 'indra-round-'))
  const jobs = []
  const open = () =>
    workspace(
      join(dir, 'project'),
      async (job) => {
        jobs.push(job)
        if (job.search.forecasting)
          return { delegation: { children: await handler(job) } }
        if (failReview) throw Error('Review unavailable')
        return {
          text: 'Review of the measured result [1].',
          delegation: {
            children: roles.map((a) =>
              report(a, { priority: 'basic', delta: -1 }),
            ),
          },
        }
      },
      { encode: async (xs) => xs.map(() => new Float32Array(384)) },
    )
  let db = open()
  t.after(() => {
    db.stop()
    rmSync(dir, { recursive: true, force: true })
  })
  const run = (args) =>
    db.root.studyProgram({ ...args, key: crypto.randomUUID() }, viewer)
  const view = () => db.root.studyLibrary({ id: 'S1' })
  const round = (p = view().family.proposal, extra = {}) =>
    run({
      review: true,
      agents: true,
      proposal: p.digest,
      program: p.program,
      parent: 'S1',
      ...extra,
    })
  const pump = async () => {
    await db.pump()
    return db.root.turns().at(-1)
  }
  run({ program: examples.overlap, review: false })
  await pump()
  return {
    jobs,
    view,
    round,
    pump,
    run,
    get db() {
      return db
    },
    restart() {
      db.stop()
      db = open()
    },
  }
}

test('Agent expressions compile to bounded count programs without literals, free variables or arbitrary calls', () => {
  const inputs = [{ selected: 15 }, { selected: 4 }]
  const expr = compileCount(['mean', 'x0', ['min', 'x1', 'x0']], inputs)
  assert.equal(expr.days, 9.5)
  assert.match(expr.program, /mul \(add x0 \(min x1 x0\)\) 0.5/)
  for (const invalid of [
    5,
    'x2',
    'x0\n',
    ['call', 'x1', 'x0'],
    ['sub', 'x1', 'x0'],
    ['add', 'x0', ['add', 'x0', 'x1']],
    ['min', 'x1', ['max', 'x1', ['min', 'x1', ['max', 'x1', 'x0']]]],
  ])
    assert.throws(() => compileCount(invalid, inputs))
})

test('Independent proposals precede the measurement, review and role-specific feedback after restart', async (t) => {
  const f = await fixture(t, () => [
    draft('scientist', ['mean', 'x0', 'x1']),
    draft('skeptic', ['min', 'x0', 'x1']),
  ])
  f.run({ program: examples.overlap.replaceAll('300K', '299K'), review: false })
  await f.pump()
  const p = f.view().family.proposal
  assert.ok(p.prediction.challenge)
  assert.throws(() => f.round(p, { review: false }), /review/)
  assert.throws(() => f.round(p, { proposal: null }), /proposal/)
  const { study } = f.round(p)
  assert.throws(() => f.round(p), /changed/)
  const result = await f.pump()
  assert.equal(result.state, 'COMPLETE', result.error)
  assert.equal(f.jobs.length, 2)
  const [before, after] = f.jobs
  assert.equal(before.role, 'planner')
  assert.equal(before.study, undefined)
  assert.equal(before.model, after.model)
  const packets = (j) =>
    tasksFor(j.search).map((task) => packet(task, j.search))
  for (const q of packets(before)) {
    assert.equal(q.phase, 'forecast')
    assert.deepEqual(q.previous, [])
    assert.equal(q.comparison, undefined)
    assert.deepEqual(
      q.inputs.map((x) => x.selected),
      [3, 6],
    )
  }
  const s = result.study
  const steps = s.log.map((l) => l.step)
  assert.equal(steps[1], 'Agent hypotheses registered')
  assert.equal(steps[3], 'Measurements verified')
  assert.deepEqual(s.forecast.predictions.slice(-2), [4.5, 3])
  if (process.env.INDRA_SHUNYA_ROOT)
    assert.match(s.forecast.revision, /^[a-f0-9]{64}$/)
  assert.equal(s.induction.prediction.challenge.round.proposal, p.digest)
  assert.deepEqual(
    packets(after).map((q) => q.yourPriorHypothesis.days),
    [4.5, 3],
  )
  assert.equal(
    packets(after)[0].comparison.selected,
    s.artifact.metrics.selected,
  )
  assert.equal(f.db.root.study({ id: study }).proposals[0].origin, 'Review')
  f.restart()
  const x = f.view().scores.at(-1)
  assert.equal(x.outcomes.length, 4)
  assert.equal(x.outcomes.at(-1).error, Math.abs(3 - x.actual))
  f.round()
  await f.pump()
  const next = packets(f.jobs[2])
  assert.equal(next[0].pastPerformance.trials, 1)
  assert.deepEqual(next[0].pastPerformance, next[1].pastPerformance)
  assert.deepEqual(
    next.map((q) => q.previous.map((r) => r.predicted)),
    [[4.5], [3]],
  )
  assert.equal(next[0].previous[0].baselineError, x.baselineError)
})

test('An abstention and malformed submission stop the round without measuring or learning', async (t) => {
  const f = await fixture(t, () => [
    draft('scientist', 'x4'),
    { agent: 'skeptic', review: 'null' },
  ])
  const before = f.view().family.proposal
  f.round(before)
  const job = await f.pump()
  assert.equal(job.state, 'FAILED')
  assert.match(job.error, /No measurement/)
  assert.equal(job.study.artifact, undefined)
  assert.equal(f.view().scores.length, 0)
  assert.equal(f.view().family.proposal.digest, before.digest)
})

test('A hold while agents are drafting stops the local measurement', async (t) => {
  const f = await fixture(t, () => {
    const v = f.view()
    f.db.root.reviewResearch(
      {
        id: 'S1',
        version: v.family.id,
        head: v.head,
        action: 'hold',
        note: 'Check the archive first',
        key: crypto.randomUUID(),
      },
      viewer,
    )
    return [draft('scientist', 'x0')]
  })
  f.round()
  const job = await f.pump()
  assert.equal(job.state, 'FAILED')
  assert.match(job.error, /paused/)
  assert.equal(job.study.artifact, undefined)
  assert.equal(f.view().family.proposal, undefined)
})

test('A partial forecast round preserves the validated score when hosted review fails', async (t) => {
  const f = await fixture(
    t,
    () => [draft('scientist', 'x0'), draft('skeptic', 'x3')],
    true,
  )
  f.round()
  const job = await f.pump()
  assert.equal(job.state, 'COMPLETE', job.error)
  assert.equal(job.study.assessment.reason, 'incomplete')
  const { challenge, outcomes } = f.view().scores.at(-1)
  assert.equal(outcomes.length, 1)
  assert.equal(challenge.round.reports[1].status, 'invalid')
  assert.match(challenge.round.reports[1].reason, /unsupported/)
  assert.equal(
    job.study.log.at(-1).step,
    'Measurement saved without agent review',
  )
  job.study.forecastRequest.forecasting.inputs[0].selected = 28
  assert.throws(() => f.view(), /Invalid agent round receipt/)
})

test('Forecasters get scoped literature links and limits without free-form review text', async (t) => {
  const f = await fixture(t, () => [draft('scientist', 'x0')])
  const v = f.view()
  f.db.root.reviewResearch(
    {
      id: 'S1',
      version: v.family.id,
      head: v.head,
      action: 'challenges',
      paper: v.papers[0].digest,
      locator: 'Abstract',
      binding: 'gap',
      note: 'Check method transfer privately.',
      key: crypto.randomUUID(),
    },
    viewer,
  )
  f.round()
  const result = await f.pump()
  assert.equal(result.state, 'COMPLETE', result.error)
  const search = f.jobs[0].search
  for (const task of tasksFor(search)) {
    const q = packet(task, search)
    assert.equal(q.reading.links[0].binding, 'gap')
    assert.equal(q.reading.links[0].assessment, 'challenges')
    assert.match(q.reading.guides[0].limit, /observations/)
    assert.ok(!JSON.stringify(q).includes('privately'))
  }
})

test('Review changes while forecasters are working stop stale measurement', async (t) => {
  const f = await fixture(t, () => {
    const v = f.view()
    f.db.root.reviewResearch(
      {
        id: 'S1',
        version: v.family.id,
        head: v.head,
        action: 'challenges',
        paper: v.papers[0].digest,
        locator: 'Abstract',
        binding: 'gap',
        note: 'Check another scale before transfer.',
        key: crypto.randomUUID(),
      },
      viewer,
    )
    return [draft('scientist', 'x0')]
  })
  f.round()
  const result = await f.pump()
  assert.equal(result.state, 'FAILED')
  assert.match(result.error, /Literature review changed/)
  assert.equal(result.study.artifact, undefined)
})
