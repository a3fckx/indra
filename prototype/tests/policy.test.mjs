import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { workspace } from '../service/workspace.mjs'
import { examples } from '../service/dsl/language.mjs'
import { forecastPolicy, policy } from '../service/dsl/policy.mjs'
import { scanLog } from '../service/dsl/log-signals.mjs'
import { hash } from '../service/science.mjs'
import { researchAgenda } from '../service/dsl/agenda.mjs'

test('signed delight uses the pre-update probability and a normalized categorical gradient', () => {
  for (const r of [1, -1, 0]) {
    const model = policy(['a', 'b'])
    model.observe('a', r)
    const { last, probabilities } = model.snapshot()
    assert.equal(last.prior, 0.5)
    assert.equal(last.gate, 1 / (1 + 2 ** -r))
    assert.ok(
      Math.abs(probabilities.a - 1 / (1 + Math.exp(-0.5 * r * last.gate))) <
        1e-12,
    )
    assert.throws(() => model.observe('new', r))
    assert.throws(() => model.observe('a', NaN))
  }
})
test('frozen sequence diagnostic beats both shorter contexts on AABB', (t) => {
  const plan = {
    pattern: 'AABB',
    train: 16,
    test: 8,
    orders: [0, 1, 2],
    tie: 'A',
    version: 'indra.policy/1',
  }
  const results = plan.orders.map((order) => {
    const model = policy(['A', 'B'], order)
    const train = plan.pattern.repeat(plan.train)
    for (const action of train) model.observe(action, 1)
    const before = model.snapshot(),
      past = [...train]
    let hits = 0
    for (const action of plan.pattern.repeat(plan.test)) {
      const p = model.predict(past)
      if ((p.A >= p.B ? 'A' : 'B') === action) hits++
      past.push(action)
    }
    assert.deepEqual(model.snapshot(), before)
    return hits
  })
  t.diagnostic(JSON.stringify({ plan: hash(plan), hits: results, total: 32 }))
  assert.ok(results[2] > Math.max(results[0], results[1]))
})
test('each prediction precedes its own outcome, with equal weighting as a further reference', () => {
  const row = { study: 'S1', selected: 18, baseline: 0, actual: 18 }
  const trial = forecastPolicy([row, { ...row, study: 'S2', actual: 0 }])
  assert.equal(trial.trials[0].predicted, 9)
  assert.ok(trial.trials[1].predicted > 9)
  assert.equal(
    trial.trials[1].weight,
    forecastPolicy([row]).probabilities.estimate,
  )
  assert.equal(trial.mae.equal, 9)
  assert.deepEqual(trial.trials[0], forecastPolicy([row]).trials[0])
  assert.equal(forecastPolicy([]).mae, null)
})

test('personal choices and log markers survive restart, remain scoped and are reversible', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'indra-agenda-')),
    path = join(dir, 'state')
  const open = () =>
    workspace(path, async () => {
      throw Error('No model needed')
    })
  let db = open()
  t.after(() => {
    db.stop()
    rmSync(dir, { recursive: true, force: true })
  })
  const a = { user: 'Ada' },
    b = { user: 'Grace' }
  const read = (ctx = a) => db.root.researchAgenda({}, ctx)
  const write = (name, values = {}, ctx = a) =>
    db.root[name]({ ...values, key: crypto.randomUUID() }, ctx)
  write('studyProgram', { program: examples.overlap, review: false })
  await db.pump()
  const before = read(),
    library = db.root.studyLibrary({ id: 'S1' })
  assert.equal(before.items[0].action, 'scale')
  write('setResearchFocus', { focus: 'literature' })
  assert.equal(read().items[0].action, 'literature')
  const id = read().items[0].id
  write('rateResearch', { id, useful: false })
  const voted = read()
  write('rateResearch', { id, useful: false })
  assert.deepEqual(read(), voted)
  assert.throws(() => write('rateResearch', { id: 'stale', useful: true }))
  write('rateResearch', { id, useful: null })
  assert.equal(read().choices, 1)
  const digest = 'a'.repeat(64)
  const hits = scanLog(
    'private text\nNaN at step 4\r\nNaN\nRestart from snapshot',
  )
  assert.deepEqual(hits, [
    { kind: 'invalid', line: 2, count: 2 },
    { kind: 'restart', line: 4, count: 1 },
  ])
  assert.throws(() =>
    write('researchLog', {
      digest,
      hits: [{ kind: 'unknown', line: 2, count: 3 }],
    }),
  )
  write('researchLog', {
    digest,
    hits: hits.map((x) => ({ ...x, raw: 'private text' })),
  })
  write('researchLog', { digest, hits })
  assert.equal(read().logs.length, 1)
  assert.ok(!readFileSync(path, 'utf8').includes('private text'))
  write('rateResearch', {
    id: read().items.find((x) => !x.tab).id,
    useful: true,
  })
  const saved = read()
  db.stop()
  db = open()
  assert.deepEqual(read(), saved)
  assert.deepEqual(read(b), before)
  assert.deepEqual(db.root.studyLibrary({ id: 'S1' }), library)
  write('researchLog', { digest })
  assert.equal(read().choices, 1)
  write('resetResearch')
  assert.deepEqual(read(), before)
  assert.equal(read({}).enabled, false)
  assert.throws(() => write('setResearchFocus', { focus: 'scale' }, {}))
})
test('disabled recall and archived chats suppress prior events and diagnostics', () => {
  const ctx = { user: 'A' },
    id = hash(ctx.user)
  const db = {
    turns: [
      {
        state: 'FAILED',
        threadId: 'T1',
        study: { id: 'S1', log: [{ step: 'Measure' }] },
      },
    ],
  }
  const { view, mutations } = researchAgenda(() => db)
  const first = view({}, ctx).items[0]
  mutations.rateResearch({ id: first.id, useful: true }, ctx)
  db.archives = { [id]: ['T1'] }
  assert.equal(view({}, ctx).items.length, 0)
  assert.equal(view({}, ctx).choices, 0)
  db.personal = { [id]: { recall: false } }
  assert.deepEqual(view({}, ctx), { enabled: false })
  assert.throws(() => mutations.setResearchFocus({ focus: 'scale' }, ctx))
})
