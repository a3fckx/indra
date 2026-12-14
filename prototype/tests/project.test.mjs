import test from 'node:test'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { mkdtempSync, rmSync } from 'node:fs'
import { directory } from '../service/directory.mjs'
import { workspace } from '../service/workspace.mjs'

const act = (db, name, args, user = 'A') =>
  db.root[name]({ ...args, key: crypto.randomUUID() }, { user })
const reply = async (job) => ({
  text: 'Ocean heat exchange at station Juniper',
  session: job.session || crypto.randomUUID(),
})
const read = (db, name, user = 'A') => db.root[name]({}, { user })
function store(t) {
  const dir = mkdtempSync(tmpdir() + '/indra-test-project-')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir + '/state.json'
}
test('branching preserves provenance and prior text through a reply, with independent session and archives', async (t) => {
  const path = store(t)
  const db = workspace(path, reply)
  const { threadId } = act(db, 'askDesk', { text: 'Remember Juniper' })
  await db.pump()
  act(db, 'askDesk', { id: threadId, text: 'later question' })
  await db.pump()
  const child = act(db, 'branchChat', { threadId, through: 1 }, 'B')
  assert.equal(child.messages.length, 2)
  assert.equal(child.messages[0].author, 'A')
  assert(!child.messages[1].turn)
  assert.deepEqual(child.hypotheses, [])
  act(db, 'askDesk', { id: child.id, text: 'What station?' }, 'B')
  const j = db.root.turns().at(-1)
  assert(!j.session)
  assert.match(j.prompt, /Juniper/)
  assert(!j.prompt.includes('later question'))
  await db.pump()
  assert.notEqual(j.session, db.root.turns()[0].session)
  act(db, 'archiveChat', { threadId: child.id, archived: true }, 'B')
  db.stop()
  const fresh = workspace(path, reply)
  assert.deepEqual(read(fresh, 'archivedChats', 'B'), [child.id])
  assert.deepEqual(read(fresh, 'archivedChats'), [])
  act(fresh, 'archiveChat', { threadId: child.id, archived: false }, 'B')
  assert.deepEqual(read(fresh, 'archivedChats', 'B'), [])
  assert.throws(() => act(fresh, 'branchChat', { threadId, through: 99 }))
})
test('notebook entries link to replies, are searchable, can be combined and stay in one project', async () => {
  const db = workspace(undefined, reply)
  const { threadId, turn } = act(db, 'askDesk', { text: 'Question' })
  await db.pump()
  const ref = { threadId, turnId: turn }
  act(db, 'saveEntry', ref)
  act(db, 'saveEntry', ref, 'B')
  act(db, 'saveEntry', { text: 'Consider stratification.' })
  assert.equal(read(db, 'journal').length, 2)
  assert.equal(
    db.root.searchSources({ question: 'Juniper heat exchange' }).hits[0].id,
    'N1:1',
  )
  act(db, 'discussEntries', { ids: ['N1', 'N2'] })
  assert.match(db.root.turns().at(-1).prompt, /Juniper.*stratification/)
  assert.throws(() => act(db, 'saveEntry', { ...ref, threadId: 'I1' }))
  const other = workspace(undefined, reply)
  assert.deepEqual(read(other, 'journal'), [])
  assert.throws(() => act(other, 'discussEntries', { ids: ['N1'] }))
})
test('change watches coalesce work, survive restart and ignore their own agent updates', async (t) => {
  const path = store(t)
  let time = 0
  const load = () => workspace(path, reply, { clock: () => time })
  let db = load()
  const g = act(db, 'startGoal', {
    text: 'Compare temperature trends',
    cadence: 'changes',
  })
  await db.pump()
  time += 3600000
  await db.pump()
  assert.equal(db.root.turns().length, 1)
  act(db, 'saveEntry', { text: 'Cooler temperatures' })
  act(db, 'addSource', { title: 'Temperature data', body: 'Cool days' })
  db.stop()
  db = load()
  await db.pump()
  assert.equal(db.root.turns().length, 2)
  assert.match(
    db.root.turns()[1].prompt,
    /Cooler temperatures.*Temperature data/,
  )
  act(db, 'saveEntry', { text: 'Third note' })
  time += 3599999
  await db.pump()
  assert.equal(db.root.turns().length, 2)
  time++
  await db.pump()
  assert.equal(db.root.turns().length, 3)
  act(db, 'manageGoal', { id: g.id, action: 'pause' })
  act(db, 'saveEntry', { text: 'New note' })
  time += 3600000
  await db.pump()
  assert.equal(db.root.turns().length, 3)
})
test('archived project preferences are personal and cannot change membership', (t) => {
  const path = store(t)
  const dir = directory(path, 'A')
  const user = 'b@example.org'
  dir.change('A', { workspace: 'pilot', action: 'add', name: user })
  dir.change(user, { workspace: 'pilot', action: 'archive', name: 'pilot' })
  assert.equal(
    directory(path, 'A').view(user).workspaces[0].projects[0].archived,
    true,
  )
  assert.equal(dir.view('A').workspaces[0].projects[0].archived, false)
  assert.throws(() =>
    dir.change('C', { workspace: 'pilot', action: 'archive', name: 'pilot' }),
  )
  dir.change(user, { workspace: 'pilot', action: 'restore', name: 'pilot' })
  assert.equal(dir.view(user).workspaces[0].projects[0].archived, false)
})
test('a tracked reply links back to the exact message and reuses one discussion', async () => {
  const db = workspace(undefined, reply)
  const { turn, threadId } = act(db, 'askDesk', { text: 'Where is Juniper?' })
  await db.pump()
  const task = act(db, 'trackReply', { turnId: turn })
  assert.equal(task.threadId, threadId)
  assert.equal(task.sourceIndex, 1)
  assert.equal(task.task, true)
  act(db, 'respond', { id: task.id, action: 'resolve' })
  assert.equal(task.resolved, true)
  act(db, 'trackReply', { turnId: turn })
  assert.equal(task.resolved, false)
  assert.equal(db.root.discussions().length, 1)
  assert.throws(() => act(db, 'trackReply', { turnId: 'absent' }))
})
