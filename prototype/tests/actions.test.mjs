import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { workspace } from '../service/workspace.mjs'
import { parseQuestions } from '../service/actions.mjs'

const threadId = 'I1'
const args = () => ({ threadId, key: randomUUID() })
const result = {
  version: 'fixture',
  session: 'session',
  link: { verified: true },
}
test('only valid agent questions for the current space can become source reviews', async () => {
  const text = 'How many days passed for R1?'
  const db = workspace(undefined, async (job) =>
    job.role === 'actions'
      ? { ...result, text }
      : { text: 'Agent response', delegation: { children: [] } },
  )
  assert.deepEqual(db.root.actionSets()[0].questions, [])
  db.root.prepareActions(args())
  db.root.prepareActions(args())
  await db.pump()
  const [set] = db.root.actionSets()
  assert.deepEqual(set.questions, [text])
  assert.equal(set.session, result.session)
  assert.throws(() =>
    db.root.takeAction({ ...args(), digest: set.digest, index: 4 }),
  )
  db.root.takeAction({ ...args(), digest: set.digest, index: 0 })
  const job = db.root.turns().at(-1)
  assert.equal(job.request, text)
  assert.ok(job.search)
  await db.pump()
  assert.throws(() =>
    db.root.takeAction({ ...args(), digest: set.digest, index: 0 }),
  )
  assert.deepEqual(db.root.actionSets()[0].questions, [])
})
test('no template appears when the model abstains or fails verification', async () => {
  for (const response of [
    { ...result, text: 'Nothing to add.' },
    { text: 'What was R1?', link: { verified: false } },
  ]) {
    const db = workspace(undefined, async () => response)
    db.root.prepareActions(args())
    await db.pump()
    assert.deepEqual(db.root.actionSets()[0].questions, [])
    assert.equal(db.root.turns().length, 0)
  }
})
test('reject commands, invalid references, internal tools and duplicates', () => {
  const text = [
    '/run R1',
    'What is R99?',
    'Could ORX verify R1?',
    'Approve R1?',
    'R1: What passed?',
    'R1: What passed?',
  ].join('\n')
  assert.deepEqual(
    parseQuestions(text, { results: [{ id: 'R1' }], documents: [] }),
    ['R1: What passed?'],
  )
})
