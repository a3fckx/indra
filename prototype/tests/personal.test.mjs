import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { directory } from '../service/directory.mjs'
import { workspace } from '../service/workspace.mjs'
import { demoLimit, reserveTurn } from '../service/demo.mjs'
import { cloud } from '../service/eerie.mjs'

const host = 'host@example.org',
  friend = 'friend@example.org',
  visitor = 'visitor@example.org'
function store(t) {
  const dir = mkdtempSync(join(tmpdir(), 'indra-personal-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return join(dir, 'local.json')
}
test('A demo invitation gives a fresh example, never access to Friends or other demos', (t) => {
  const path = store(t)
  const reg = directory(path, host)
  const { id: space } = reg.change(host, {
    action: 'workspace',
    name: 'Friends',
  })
  const change = (user, action, name, workspace = space) =>
    reg.change(user, { action, name, workspace })
  change(host, 'add', friend)
  assert.throws(() => change(friend, 'demo', visitor))
  change(host, 'invites', 'on')
  change(friend, 'demo', visitor)
  const own = reg.view(visitor, undefined, space)
  assert.equal(own.workspaces.length, 1)
  assert.deepEqual(own.workspaces[0].members, [visitor])
  assert.equal(own.workspaces[0].projects[0].template, 'icon')
  assert.equal(reg.view(visitor, space, space), null)
  assert.equal(reg.view(friend, own.active, space), null)
  assert.equal(reg.view(host, own.active), null)
  assert.throws(() => change(visitor, 'add', friend, own.active))
  assert.throws(() => change(visitor, 'personal', 'Other', space))
  const { id } = change(visitor, 'personal', 'Aerosol', own.active)
  change(visitor, 'personal', 'Coasts', own.active)
  assert.throws(() => change(visitor, 'personal', 'More', own.active))
  assert.ok(directory(path, host).view(visitor, id, space))
  const personal = change(friend, 'personal', 'Aerosol')
  assert.ok(reg.view(friend, personal.id, space))
  assert.equal(reg.view(visitor, personal.id, space), null)
  assert.equal(reg.view(friend, id, space), null)
  change(host, 'suspendDemo', visitor)
  assert.equal(reg.view(visitor, id, space), null)
  assert.throws(() => change(friend, 'demo', visitor))
  change(host, 'restoreDemo', visitor)
  assert.equal(reg.view(visitor, id, space).active, id)
})
test('Blank projects stay empty until a real chat. Pins belong to the researcher and project.', async (t) => {
  const path = store(t)
  let prompt
  const open = () =>
    workspace(
      path,
      async (job) => {
        prompt = job.prompt
        return {
          text: 'Answer.\n[[resume: Ice / Shelf | Compare ice shelves. | -]]',
          session: crypto.randomUUID(),
        }
      },
      { blank: true, projectId: 'aerosol', probe: () => ({ verified: true }) },
    )
  const db = open()
  t.after(() => db.stop())
  assert.deepEqual(db.root.threads(), [])
  assert.deepEqual(
    db.root.workTree().map((n) => n.id),
    ['aerosol'],
  )
  assert.equal(db.root.federation().peers.length, 0)
  const ctx = { user: friend }
  const id = cloud.loaded[0]
  const pin = (id) =>
    db.root.pinDataset({ id, pinned: true, key: crypto.randomUUID() }, ctx)
  assert.throws(() => pin('unknown'))
  pin(id)
  assert.deepEqual(db.root.myProfile({}, ctx).datasets, [id])
  assert.equal(db.root.myProfile({}, { user: host }).datasets, undefined)
  const ref = db.root.askDesk(
    { home: true, text: 'Compare ice shelves', key: 'a' },
    ctx,
  )
  await db.pump()
  assert.ok(prompt.includes(id))
  assert.notEqual(ref.threadId, 'I1')
  const restored = open()
  t.after(() => restored.stop())
  assert.equal(restored.root.threads().length, 1)
  assert.equal(restored.root.turns()[0].topic, 'Shelf')
  assert.deepEqual(restored.root.myProfile({}, ctx).datasets, [id])
})
test('Demo turns have no daily limit, count across projects and survive restart. Retries are free.', async (t) => {
  const sessions = new Map(),
    path = store(t)
  const open = (id) => {
    const db = workspace(
      path + id,
      async () => ({ text: 'Hello', session: crypto.randomUUID() }),
      {
        blank: true,
        probe: () => ({ verified: true }),
        demo: friend,
        reserveTurn: (user) => reserveTurn(sessions, user),
      },
    )
    sessions.set(id, { db, demo: friend })
    t.after(() => db.stop())
    return db
  }
  const a = open('a'),
    b = open('b'),
    ctx = { user: friend }
  const ask = (db, key) =>
    db.root.askDesk({ home: true, text: 'Hello', key }, ctx)
  for (let i = 0; i < 12; i++) {
    const db = i % 2 ? a : b
    const key = String(i)
    assert.deepEqual(ask(db, key), ask(db, key))
    await db.pump()
  }
  a.stop()
  const again = open('a')
  assert.equal(demoLimit(sessions, friend).limit, null)
  assert.equal(demoLimit(sessions, friend).remaining, null)
  assert.equal(demoLimit(sessions, visitor).remaining, null)
  assert.equal(demoLimit(sessions, friend, '2040-07-12').remaining, null)
  ask(again, 'extra')
  await again.pump()
  assert.equal(again.root.turns().length, 7)
  assert.throws(
    () =>
      b.root.startGoal(
        { key: 'scheduled', text: 'Monitor', cadence: 'daily' },
        ctx,
      ),
    /shared research/,
  )
  assert.throws(
    () =>
      b.root.prepareActions(
        { key: 'auto', threadId: b.root.homeThread() },
        ctx,
      ),
    /shared research/,
  )
})

test('Personal ICON is a clean copy with local decisions and no request limit', async (t) => {
  const sessions = new Map()
  const db = workspace(
    store(t),
    async () => ({ text: 'Ready', session: crypto.randomUUID() }),
    {
      demo: visitor,
      reserveTurn: (user) => reserveTurn(sessions, user),
      probe: () => ({ verified: true }),
      peerIds: [],
    },
  )
  t.after(() => db.stop())
  sessions.set('example', { db, demo: visitor })
  assert.equal(db.root.threads().length, 1)
  assert.equal(db.root.productFeedback().length, 0)
  assert.equal(db.root.turns().length, 0)
  const ctx = { user: visitor },
    r = db.run('R3')
  const plan = { estimateId: r.estimate.id, planDigest: r.planDigest }
  const decision = db.root.decide({ ...plan, allow: true, key: 'd' }, ctx)
  db.root.submit({ ...plan, decisionId: decision.id, key: 's' }, ctx)
  assert.equal(db.run('R3').state, 'QUEUED')
  db.root.askDesk({ id: 'I1', text: 'Explain the results', key: 'm' }, ctx)
  await db.pump()
  assert.equal(demoLimit(sessions, visitor).remaining, null)
  assert.equal(db.root.turns().length, 1)
})
