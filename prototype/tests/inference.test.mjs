import test from 'node:test'
import assert from 'node:assert/strict'
import { inference, local, route, flash } from '../service/inference.mjs'
import { workspace } from '../service/workspace.mjs'
import { randomUUID } from 'node:crypto'

test('Flash is the default and alternative models require an explicit supported choice', () => {
  assert.equal(inference().model, 'opencode/deepseek-v4.1-flash')
  assert.equal(inference().hosted, true)
  assert.equal(inference(local).hosted, false)
  assert.throws(() => inference('other'), /Unsupported INDRA_MODEL/)
})

test('chat, source review and action agents use the server model and keep earlier chats readable', async () => {
  const jobs = []
  const db = workspace(undefined, async (job) => {
    jobs.push(job)
    return {
      session: randomUUID(),
      version: 'fixture',
      link: { verified: true },
      text: 'A sample reply',
      delegation: { children: [] },
    }
  })
  const run = async (text, id) => {
    const { threadId } = db.root.askDesk({ text, id, key: randomUUID() })
    await db.pump()
    return threadId
  }
  const id = await run('My station is Juniper')
  const previous = db.root.turns().at(-1)
  previous.model = route.hosted ? local : flash
  await run('What was my station called?', id)
  assert.equal(jobs[1].session, null)
  assert.match(jobs[1].prompt, /Juniper/)
  const current = db.root.turns().at(-1)
  await run('Search for ICON sources', id)
  assert.equal(jobs[2].session, current.session)
  assert.ok(jobs[2].search.hits.length)
  db.root.prepareActions({ threadId: id, key: randomUUID() })
  await db.pump()
  assert.equal(jobs[3].role, 'actions')
  assert.ok(jobs.every((job) => job.model === route.model))
  assert.equal(JSON.parse(db.root.runtime().settings).model, route.model)
  db.stop()
})
