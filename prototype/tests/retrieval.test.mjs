import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { workspace } from '../service/workspace.mjs'
import { rank, documents, preferences, tokens } from '../service/retrieval.mjs'

const key = () => ({ key: randomUUID() })
const fixture = () =>
  workspace(undefined, async (job) => ({
    text: 'Source synthesis',
    delegation: {
      parent: 'fixture',
      children: [{ agent: job.search.hits[0].agent, selected: 1 }],
    },
  }))
test('project sources are scoped, cited from a snapshot and rated only after completion', async () => {
  const db = fixture()
  const input = {
    title: 'Rain gauges',
    body: 'Hydrometer readings at Faraday.\n\nCobalt stations measured 17 mm.',
  }
  const sourceId = db.root.addSource({ ...input, ...key() })
  assert.equal(db.root.addSource({ ...input, ...key() }), sourceId)
  assert.deepEqual(
    fixture().root.searchSources({ question: 'cobalt' }).hits,
    [],
  )
  assert.deepEqual(
    db.root.searchSources({ question: 'mean temperature', sourceId }).hits,
    [],
  )
  const ask = async (text) => {
    const { id } = db.root.askSources({
      text,
      threadId: 'I1',
      sourceId,
      ...key(),
    })
    await db.pump()
    const job = db.root.turns().find((j) => j.id === id)
    assert.equal(job.state, 'COMPLETE')
    assert.equal(job.plan, undefined)
    assert.equal(
      job.report.citations[0].quote,
      'Cobalt stations measured 17 mm.',
    )
    assert.equal(job.report.citations[0].id, sourceId + ':2')
    assert.match(job.report.text, /17 mm\. \[1\]/)
    return { turn: id, digest: job.report.citations[0].digest }
  }
  const rate = (vote, useful) =>
    db.root.rateSource({ ...vote, useful, ...key() })
  const first = await ask('What did cobalt stations measure?')
  assert.throws(() => rate({ ...first, digest: 'wrong' }, true))
  assert.deepEqual(rate(first, true), [])
  assert.deepEqual(rate(await ask('Measure cobalt stations'), true), [])
  const second = await ask('Cobalt rainfall')
  assert.equal(rate(second, true).find((r) => r.word === 'cobalt').positive, 2)
  assert.ok(
    db.root.searchSources({ question: 'Cobalt gauges' }).hits[0].adjusted,
  )
  assert.deepEqual(rate(second, null), [])
  assert.deepEqual(db.root.sourceLibrary().rules, [])
})
test('a held-out query breaks a tie after two examples and reverses on negative votes', () => {
  const docs = [
    {
      id: 'a',
      agent: 'commons',
      title: 'Gauge',
      quote: 'Calibration reference.',
    },
    { id: 'b', agent: 'librarian', title: 'Gauge', quote: 'Calibration log.' },
  ]
  const heldOut = 'Gauge calibration status'
  const votes = ['calibration guide', 'calibration setup'].map((q) => ({
    terms: tokens(q),
    agent: 'librarian',
    useful: true,
  }))
  assert.equal(rank(docs, heldOut)[0].id, 'a')
  assert.equal(rank(docs, heldOut, votes)[0].id, 'b')
  assert.equal(
    rank(
      docs,
      heldOut,
      votes.map((v) => ({ ...v, useful: false })),
    )[0].id,
    'a',
  )
  assert.deepEqual(
    rank(
      docs.filter((d) => d.agent === 'commons'),
      'calibration',
      votes,
    ).map((d) => d.id),
    ['a'],
  )
  assert.deepEqual(
    preferences([...votes, ...votes.map((v) => ({ ...v, useful: false }))]).map(
      (r) => r.negative,
    ),
    [2],
  )
  assert.deepEqual(rank(docs, 'tornado', votes), [])
})
test('absent proof, notes and unreviewed procedures cannot become sources', () => {
  const docs = documents(
    {
      skills: [{ autoLoad: false, trigger: 'confidential' }],
      notes: ['confidential'],
    },
    [],
    {},
  )
  for (const q of ['ORX replay', 'ClimateClaw', 'confidential'])
    assert.deepEqual(rank(docs, q), [])
})
test('empty searches give the chat agent no measurements and never submit a climate test', async () => {
  const db = workspace(undefined, async (job) => {
    assert.ok(job.conversation)
    assert.deepEqual(job.search.hits, [])
    return { text: 'No matching run in this space.' }
  })
  const before = db.root.threads()[0].hypotheses.length
  db.root.askDesk({
    id: 'I1',
    text: 'Search for run R987 grid temperature',
    ...key(),
  })
  await db.pump()
  const job = db.root.turns().at(-1)
  assert.equal(job.state, 'COMPLETE')
  assert.deepEqual(job.report.citations, [])
  assert.equal(db.root.threads()[0].hypotheses.length, before)
})
test('ISO dates retrieve exact daily measurements and reject out-of-window dates', async () => {
  const db = fixture()
  const r = db.root.run({ id: 'R2' })
  const row = r.rows[4]
  db.root.askDesk({
    id: 'I1',
    text: 'What was the gap on ' + row.date + ' for R2?',
    ...key(),
  })
  await db.pump()
  const hit = db.root.turns().at(-1).report.citations[0]
  assert.equal(hit.id, 'R2:' + row.date)
  assert.equal(hit.output, r.receipt.outputs[0].sha256)
  assert.ok(hit.quote.includes(String(row.gap)))
  assert.deepEqual(
    db.root.searchSources({ question: 'R2 temperature on 2097-10-20' }).hits,
    [],
  )
})
