import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { workspace } from '../service/workspace.mjs'

test('space feedback preserves the authenticated author and exact reply separately from prompts', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'indra-notes-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'state')
  const member = { user: 'guest@example.org' }
  const owner = { user: 'owner@example.org' }
  const execute = async () => ({ text: 'Test answer', session: randomUUID() })
  let db = workspace(path, execute)
  const post = (message, ctx) =>
    db.query(
      'mutation($text:String!,$turn:ID,$key:ID!){shareFeedback(text:$text,turnId:$turn,key:$key){id author at text turnId threadId}}',
      message,
      ctx,
    )
  const { turn, threadId } = db.root.askDesk(
    { text: 'What is a station?', key: randomUUID() },
    member,
  )
  await db.pump()
  const submission = {
    turn,
    key: randomUUID(),
    text: 'Please make the chart larger.',
  }
  const first = await post(submission, member)
  assert.equal(first.data.shareFeedback.author, member.user)
  assert.equal(first.data.shareFeedback.threadId, threadId)
  assert.equal(first.data.shareFeedback.turnId, turn)
  assert.deepEqual(await post(submission, member), first)
  assert.ok(
    (await post({ ...submission, key: randomUUID(), turn: 'A999' }, member))
      .errors,
  )
  assert.ok(
    (await post({ ...submission, key: randomUUID(), text: '   ' }, member))
      .errors,
  )
  assert.ok(
    (await post({ ...submission, key: randomUUID() }, undefined)).errors,
  )
  assert.equal(db.root.turns().length, 1)
  db.stop()
  db = workspace(path, execute)
  const read = await db.query(
    '{productFeedback{id author at text turnId threadId}}',
    {},
    owner,
  )
  assert.deepEqual(read.data.productFeedback, [first.data.shareFeedback])
  const general = await post(
    { text: 'Mobile navigation feels good', key: randomUUID() },
    member,
  )
  assert.equal(general.data.shareFeedback.turnId, null)
  const next = db.root.askDesk(
    { id: threadId, text: 'Can you clarify?', key: randomUUID() },
    member,
  )
  assert.ok(
    !db.root
      .turns()
      .find((x) => x.id === next.turn)
      .prompt.includes('chart larger'),
  )
  const other = workspace(undefined, execute)
  assert.deepEqual(other.root.productFeedback(), [])
  other.stop()
  db.stop()
})
