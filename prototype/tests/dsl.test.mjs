import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { examples, compile, spatialFollowUp } from '../service/dsl/language.mjs'
import { registerStudy, runStudy } from '../service/dsl/study.mjs'
import { studyCommand } from '../service/dsl/cli.mjs'
import { compute, protocolFor } from '../service/discovery.mjs'
import { experiment } from '../service/experiment.mjs'
import { replayWorkflow } from '../service/workflow.mjs'
import { workspace } from '../service/workspace.mjs'
import { report } from './study-fixture.mjs'
import { shortcut } from '../src/desk/intent.mjs'

const run = (program) => runStudy(program, registerStudy(program).plan)
const totals = examples.overlap.split('changed =')[0] + 'test gap <= 1pp'

test('The compiler rejects invalid data flow, units, support and executable text before measurement', () => {
  for (const [program, message] of [
    ['x = icon\nx = icon', /Duplicate/],
    ['x = global y', /Unknown binding/],
    ['x = fetch https://example.org', /Unknown operation/],
    ['x = icon\ny = eerie.r3', /Cannot mix/],
    [examples.overlap.replace('300K', '300pp'), /followed by K/],
    [examples.overlap.replace('1pp', '1%'), /followed by pp/],
    [examples.overlap.replace('1%', '1K'), /followed by %/],
    [examples.overlap.replace('mapped fine', 'blocks fine'), /Align grids/],
    [examples.overlap.replace('mean tas z2', 'mean tas z3'), /coarser/],
    [examples.overlap.replace('expand blocks z3', 'expand blocks z1'), /finer/],
    [examples.overlap.replace('above tas', 'above blocks'), /Field/],
    [examples.overlap.replace('300K', 'NaNK'), /number/],
    [examples.overlap.replace('300K', '1e300K'), /number/],
    [examples.overlap + '\na = icon', /last/],
    ['a = icon\n' + examples.overlap, /Unused/],
    ['x = icon\ntest x < 0K', /Series/],
    [
      'x = icon\n' +
        Array.from({ length: 24 }, (_, i) => 'x' + i + ' = icon').join('\n'),
      /24 operations/,
    ],
    ['x'.repeat(1101), /1100/],
  ])
    assert.throws(() => compile(program), message)
})

test('Normalized programs retain identities across aliases, whitespace and comments, and pin all decision criteria', async () => {
  const a = registerStudy(examples.overlap)
  const b = registerStudy(
    '# observation\r\n' +
      examples.overlap.replaceAll('tas', 'temp').replace('300K', '300.00K'),
  )
  assert.deepEqual(a, b)
  assert.deepEqual(registerStudy(a.program), a)
  const different = examples.overlap.replace('1pp', '0pp')
  assert.notEqual(registerStudy(different).plan, a.plan)
  assert.throws(() => runStudy(different, a.plan), /changed/)
  await assert.rejects(
    compute({ ...a, program: different }, new AbortController().signal),
    /changed/,
  )
  assert.deepEqual(
    await compute(a, new AbortController().signal),
    run(examples.overlap),
  )
  const workflow = studyCommand(['workflow', 'overlap', a.plan])
  assert.deepEqual(replayWorkflow(workflow)[0], run(examples.overlap))
  assert.throws(() => replayWorkflow(workflow.replace('1pp', '2pp')), /plan/)
  assert.throws(() => studyCommand(['run', 'overlap', 'stale']), /changed/)
})

test('An area test produces an inspectable spatial follow-up. All 32 records retain their denominators', () => {
  const original = experiment('icon')
  const a = run(totals)
  assert.equal(a.metrics.passes, 6)
  assert.equal(a.supported, false)
  const b = run(spatialFollowUp(a))
  assert.equal(b.digest, run(spatialFollowUp(original)).digest)
  assert.equal(spatialFollowUp(b), undefined)
  assert.deepEqual(b.metrics, {
    records: 32,
    selected: 6,
    passes: 6,
    peakDate: '2020-07-26',
  })
  assert.equal(b.supported, true)
  const rows = b.rows.filter((r) => r.selected)
  assert.deepEqual(
    rows.map((r) => [r.date, r.trace.cells.left, r.trace.cells.right]),
    [
      ['2020-07-23', 21, 26],
      ['2020-07-24', 21, 22],
      ['2020-07-25', 23, 24],
      ['2020-07-26', 26, 26],
      ['2020-07-27', 21, 25],
      ['2020-07-30', 21, 21],
    ],
  )
  assert.equal(rows[3].value, (100 * 52) / 768)
  assert.equal(rows[3].trace.gap, 0)
  assert.equal(rows[3].trace.cells.both, 102)
  for (const [i, r] of b.rows.entries()) {
    const old = original.rows[i + 32]
    assert.equal(r.date, old.date)
    assert.ok(Math.abs(r.trace.gap - old.value) < 1e-10)
    assert.equal(r.pass, r.selected ? true : null)
  }
  const none = run(examples.overlap.replace('<= 1pp', '< 0pp'))
  assert.equal(none.supported, null)
  assert.equal(none.metrics.selected, 0)
  assert.match(none.finding, /inconclusive/)
})

test('Monthly paired members, archived grid means, and threshold areas agree with fixed protocols', () => {
  const members = run(examples.members)
  const reference = experiment('eerie').rows.slice(120)
  assert.deepEqual(
    members.rows.map((r) => r.value),
    reference.map((r) => Math.abs(r.value)),
  )
  assert.equal(members.metrics.passes, 70)
  assert.equal(members.supported, false)
  const mean = run(examples.mean)
  assert.equal(mean.supported, true)
  assert.ok(
    Math.abs(Math.max(...mean.rows.map((r) => r.value)) - 0.000007212) < 1e-9,
  )
  const area = run('x = icon\nmask = above x 300K\ny = area mask\ntest y > 0%')
  for (const [i, row] of experiment('icon').rows.slice(32).entries())
    assert.ok(Math.abs(area.rows[i].value - row.reference) < 1e-10)
})

test('Local execution, graph export, restart, project search and agent review use the same registered study', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'indra-dsl-'))
  const path = join(dir, 'state.json')
  const requests = []
  const open = () =>
    workspace(
      path,
      async (job) => {
        requests.push(job)
        return {
          text: 'Review [1].',
          version: 'fixture',
          session: crypto.randomUUID(),
          delegation: { children: [report('scientist'), report('skeptic')] },
        }
      },
      { encode: async (texts) => texts.map(() => new Float32Array(384)) },
    )
  let db = open()
  t.after(() => {
    db.stop()
    rmSync(dir, { recursive: true, force: true })
  })
  const call = (name, args = {}) =>
    db.root[name]({ ...args, key: crypto.randomUUID() }, { user: 'test' })
  assert.throws(() =>
    call('studyProgram', { program: 'not valid', review: false }),
  )
  assert.equal(call('studies').length, 0)
  const job = call('studyProgram', { program: examples.overlap, review: false })
  const queued = call('studies')[0]
  assert.equal(queued.plan, registerStudy(examples.overlap).plan)
  assert.equal(queued.digest, undefined)
  await db.pump()
  assert.equal(requests.length, 0)
  const entry = call('study', { id: job.study })
  assert.equal(entry.study.state, 'COMPLETE')
  assert.equal(entry.model, 'Indra DSL')
  assert.equal(entry.study.assessment, undefined)
  assert.equal(entry.artifact.metrics.selected, 6)
  assert.equal(
    replayWorkflow(call('exportNotes', { ids: [job.turn] }))[0].digest,
    entry.artifact.digest,
  )
  db.stop()
  db = open()
  const evidence = await call('researchMap', {
    question: job.study + ' 2020-07-26',
  })
  assert.ok(
    evidence.hits.some(
      (h) => h.quote.includes('2020-07-26') && h.quote.includes('"left":26'),
    ),
  )
  assert.equal(shortcut('/discover overlap'), null)
  assert.equal(protocolFor('What is spatial disagreement?'), null)
  call('askDesk', { text: '/discover overlap' })
  await db.pump()
  const reviewed = call('studies')[0]
  assert.equal(reviewed.state, 'COMPLETE')
  assert.equal(reviewed.replayOf, job.study)
  assert.equal(reviewed.digest, entry.artifact.digest)
  assert.equal(requests.length, 1)
  assert.equal(reviewed.reviews.length, 2)
  assert.match(requests[0].search.hits[1].quote, /disagreement cells/)
})
