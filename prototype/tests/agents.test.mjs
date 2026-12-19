import test from 'node:test'
import assert from 'node:assert/strict'
import { workspace } from '../service/workspace.mjs'
import { publicTools } from '../service/public-tools.mjs'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
const key = () => crypto.randomUUID()
const ask = (db, extra = {}) =>
  db.root.askAgent({
    id: 'I1',
    role: 'reviewer',
    text: 'Check the hot area claim',
    key: key(),
    ...extra,
  })
const respond = async (job) => ({
  text: 'Test review',
  session: job.session || key(),
  version: 'fixture',
})
test('an agent receives evidence and selected text, not private or unrelated context', async () => {
  let input
  const db = workspace(undefined, async (job) => {
    input = job
    return respond(job)
  })
  db.root.note({ subject: 'I1', author: 'test', text: 'canary', key: key() })
  db.root.create({ question: 'unrelated canary', key: key() })
  await db.pump()
  const req = key()
  const first = ask(db, { key: req, sourceIndex: 3 })
  assert.equal(first.state, 'QUEUED')
  assert.equal(ask(db, { key: req, sourceIndex: 3 }).id, first.id)
  assert.throws(() => ask(db), /already in progress/)
  await db.pump()
  assert.deepEqual(input.evidence, ['R1', 'R2'])
  assert.match(input.prompt, /0 of 64/)
  assert.match(input.prompt, /82 of 768/)
  assert.doesNotMatch(input.prompt, /canary/)
  assert.equal(db.root.turns().at(-1).state, 'COMPLETE')
  assert.equal(
    db.root.investigation({ id: 'I1' }).messages.at(-1).turn,
    first.id,
  )
  assert.equal(db.run('R3').state, 'NEEDS_APPROVAL')
  const completed = db.root.turns().find((turn) => turn.id === first.id)
  assert.ok(completed.session)
  assert.equal(ask(db).session, completed.session)
  await db.pump()
  assert.equal(ask(db, { fresh: true }).session, null)
  await db.pump()
  assert.equal(ask(db, { role: 'planner' }).session, null)
})
test('a paused queue waits and cancelled turns suppress late answers', async () => {
  let release
  const db = workspace(
    undefined,
    (job) =>
      new Promise((resolve) => {
        release = () => resolve(respond(job))
      }),
  )
  const job = ask(db)
  db.root.pause({ value: true, key: key() })
  await db.pump()
  assert.equal(job.state, 'QUEUED')
  db.root.pause({ value: false, key: key() })
  const pending = db.pump()
  assert.equal(job.state, 'RUNNING')
  db.root.stopAgent({ id: job.id, key: key() })
  release()
  await pending
  assert.equal(job.state, 'CANCELLED')
  assert.ok(
    !db.root
      .investigation({ id: 'I1' })
      .messages.some((m) => m.turn === job.id),
  )
})
test('a restart marks interrupted turns and never repeats an inference', async (t) => {
  const dir = mkdtempSync(tmpdir() + '/indra-turn-')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const db = workspace(dir + '/db', () => new Promise(() => {}))
  ask(db)
  void db.pump()
  let ran = false
  const reopened = workspace(dir + '/db', () => {
    ran = true
  })
  await reopened.pump()
  assert.equal(reopened.root.turns()[0].state, 'INTERRUPTED')
  assert.equal(ran, false)
})
test('artifact revisions keep the source and reject stale writes', async () => {
  const db = workspace(undefined, respond)
  const job = ask(db)
  await db.pump()
  const msg = db.root.investigation({ id: 'I1' }).messages.length - 1
  const d = db.root.makeDraft({
    threadId: 'I1',
    title: 'Review',
    text: 'Draft',
    sourceIndex: msg,
    key: key(),
  })
  assert.equal(d.turn, job.id)
  const base = d.versions.at(-1).digest
  db.root.reviseDraft({ id: d.id, base, text: 'Edited', key: key() })
  assert.throws(
    () =>
      db.root.reviseDraft({ id: d.id, base, text: 'Overwrite', key: key() }),
    /changed/,
  )
  assert.deepEqual(
    db.root.drafts()[0].versions.map((v) => v.text),
    ['Draft', 'Edited'],
  )
  assert.throws(
    () =>
      db.root.makeDraft({
        threadId: 'I1',
        title: 'Invalid',
        text: 'Claim',
        sourceRun: 'R3',
        key: key(),
      }),
    /Missing run/,
  )
})
test('OpenAPI tools expose only the public comparisons and agree with the receipts', async (t) => {
  const server = publicTools()
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const get = (p, opts) =>
    fetch('http://127.0.0.1:' + server.address().port + p, opts)
  const api = await (await get('/openapi.json')).json()
  assert.deepEqual(Object.keys(api.paths), ['/icon/{metric}'])
  assert.equal(
    api.paths['/icon/{metric}'].get.operationId,
    'indra_icon_comparison',
  )
  const db = workspace()
  for (const [id, metric] of [
    ['R1', 'mean'],
    ['R2', 'area'],
  ]) {
    const result = await (await get('/icon/' + metric)).json()
    assert.equal(result.output, db.run(id).receipt.outputs[0].sha256)
  }
  for (const path of ['/graphql', '/results/R2', '/icon/review', '/threads'])
    assert.equal((await get(path)).status, 404)
  assert.equal((await get('/icon/area', { method: 'POST' })).status, 405)
})
test('a hallucinated grid or inverted verdict cannot overwrite the measured review', async () => {
  const db = workspace(undefined, async (job) => ({
    ...(await respond(job)),
    text:
      job.role === 'planner'
        ? 'Change to 32x32'
        : 'R2 passed all 64. No failures.',
  }))
  const review = ask(db)
  await db.pump()
  const thread = db.root.investigation({ id: 'I1' })
  const message = thread.messages.find((m) => m.turn === review.id)
  assert.match(message.text, /R2 .*0 of 64 days passed/)
  assert.doesNotMatch(message.text, /No failures/)
  const proposal = ask(db, { role: 'planner' })
  await db.pump()
  assert.equal(proposal.plan.metric, 'first')
  assert.equal(proposal.plan.zoom, 0)
  assert.match(thread.messages.at(-1).text, /Indra fallback/)
  assert.equal(db.run('R3').state, 'NEEDS_APPROVAL')
})
