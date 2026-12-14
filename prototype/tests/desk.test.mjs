import test from 'node:test'
import assert from 'node:assert/strict'
import { workspace } from '../service/workspace.mjs'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
const key = () => crypto.randomUUID()
const panel = { threadId: 'I1', runId: 'R2', text: 'Show a table' }
const ask = (db, fields = {}) =>
  db.root.askPanel({ ...panel, ...fields, key: key() })
const reply = async () => ({
  text: 'DEFAULT',
  session: key(),
  version: 'fixture',
})
test('OpenCode composes only registered panels from local results', async () => {
  let answer = 'TABLE'
  const db = workspace(undefined, async () => ({
    ...(await reply()),
    text: answer,
  }))
  const job = ask(db)
  await db.pump()
  assert.equal(job.panel.origin, 'OpenCode')
  assert.equal(job.panel.output, db.run('R2').receipt.outputs[0].sha256)
  assert.deepEqual(job.panel.blocks, ['verdict', 'rows'])
  answer = '<html>invented number</html>'
  const invalid = ask(db)
  await db.pump()
  assert.equal(invalid.panel.origin, 'Local fallback')
  assert.ok(!JSON.stringify(db.root.threads()).includes('invented number'))
  assert.throws(() => ask(db, { runId: 'R3' }))
  const id = db.root.create({ question: 'Separate study', key: key() }).id
  assert.throws(() => ask(db, { threadId: id }))
})
test('reviewed preferences survive restart, scoped to metric and thread', async () => {
  const dir = mkdtempSync(tmpdir() + '/desk-')
  try {
    const file = dir + '/state'
    let db = workspace(file, reply)
    const review = {
      ...panel,
      layout: 'TABLE',
      key: key(),
      text: 'Private note',
    }
    assert.throws(() => db.root.reviewPanel({ ...review, layout: 'HTML' }))
    db.root.reviewPanel(review)
    db.root.reviewPanel(review)
    db = workspace(file, reply)
    assert.equal(db.root.panelReviews().length, 1)
    const same = ask(db)
    await db.pump()
    assert.ok(!same.prompt.includes('Private note'))
    assert.equal(same.panel.layout, 'TABLE')
    const other = ask(db, { runId: 'R1' })
    await db.pump()
    assert.equal(other.panel.layout, 'CHART')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
test('watch wakes once after approval and respects pause', async () => {
  const db = workspace(undefined, reply)
  const root = db.root
  root.watchResults({ threadId: 'I1', enabled: true, key: key() })
  await db.pump()
  assert.equal(root.turns().length, 0)
  const r = db.run('R3')
  const args = { estimateId: r.estimate.id, planDigest: r.planDigest }
  const d = root.decide({ ...args, allow: true, key: key() })
  root.submit({ ...args, decisionId: d.id, key: key() })
  db.tick()
  db.tick()
  root.pause({ value: true, key: key() })
  await db.pump()
  assert.equal(root.turns().length, 0)
  root.pause({ value: false, key: key() })
  await db.pump()
  await db.pump()
  assert.equal(root.turns().length, 1)
  assert.equal(root.turns()[0].panel.runId, 'R3')
  assert.equal(root.turns()[0].automatic, true)
  root.watchResults({ threadId: 'I1', enabled: false, key: key() })
  assert.deepEqual(root.watching(), [])
})

test('a precise desk request keeps the requested settings and still calls OpenCode', async () => {
  const db = workspace(undefined, reply)
  const question = 'Test hot area above 298 K at zoom 2'
  const x = db.root.askDesk({ id: 'I1', text: question, key: key() })
  assert.equal(db.run('R4').parameters.threshold, 298)
  assert.equal(db.run('R4').parameters.zoom, 2)
  assert.equal(db.run('R4').state, 'NEEDS_APPROVAL')
  await db.pump()
  const job = db.root.turns().find((j) => j.id === x.turn)
  assert.equal(job.state, 'COMPLETE')
  assert.equal(job.role, 'explainer')
  assert.equal(
    db.root.threads()[0].messages.filter((m) => m.text === question).length,
    1,
  )
})
