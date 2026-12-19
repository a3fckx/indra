import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { directory } from '../service/directory.mjs'

const owner = 'host@example.org'
const member = 'member@example.org'
function temp(t) {
  const path = mkdtempSync(join(tmpdir(), 'indra-directory-'))
  t.after(() => rmSync(path, { recursive: true, force: true }))
  return join(path, 'study.json')
}
test('import preserves both original study paths and new project selections across restarts', (t) => {
  const file = temp(t)
  const dir = directory(file, owner, true)
  assert.equal(dir.view(owner).active, 'scientist')
  assert.equal(new Map(dir.paths()).get('pilot'), file)
  assert.equal(new Map(dir.paths()).get('scientist'), file + '.scientist')
  const space = dir.change(owner, { action: 'workspace', name: 'Regional' })
  const project = dir.change(owner, {
    action: 'project',
    workspace: space.id,
    name: 'Heat',
  })
  assert.throws(() =>
    dir.change(owner, { action: 'project', workspace: space.id, name: 'heat' }),
  )
  const next = directory(file, owner, true)
  assert.equal(next.view(owner, project.id).active, project.id)
  assert.equal(new Set(next.paths().map(([, p]) => p)).size, 4)
  assert.throws(() => directory(file, member, true))
})
test('only workspace members can see their projects and only the host can add or remove members', (t) => {
  const file = temp(t)
  const dir = directory(file, owner, true)
  const input = { action: 'add', workspace: 'pilot', name: member }
  assert.equal(dir.view(member), null)
  dir.change(owner, input)
  const project = dir.change(owner, {
    action: 'project',
    workspace: 'pilot',
    name: 'Trend',
  })
  assert.equal(dir.view(member).workspaces.length, 1)
  assert.equal(dir.view(member, 'scientist'), null)
  assert.equal(dir.view(member, project.id).active, project.id)
  assert.throws(() => dir.change(member, { ...input, workspace: 'scientist' }))
  assert.throws(() =>
    dir.change(owner, { ...input, action: 'remove', name: owner }),
  )
  dir.change(owner, { ...input, action: 'remove' })
  assert.equal(directory(file, owner, true).view(member, project.id), null)
})

test('chat authors and retry keys are scoped to the authenticated researcher', async () => {
  const { workspace } = await import('../service/workspace.mjs')
  const db = workspace(undefined, async () => ({text:'Model reply'}))
  const source =
    'mutation { message(id:"I1", text:"Test 298 K", key:"shared") { text } }'
  const before = db.root.threads()[0].messages.length
  for (const user of [owner, owner, member]) {
    const result = await db.query(source, {}, { user })
    await db.pump()
    assert.equal(result.errors, undefined)
  }
  const authors = db.root
    .threads()[0]
    .messages.slice(before)
    .filter((m) => m.actor === 'Researcher')
    .map((m) => m.author)
  assert.deepEqual(authors, [owner, member])
})

test('member invites require host opt-in and stay inside the chosen workspace', (t) => {
  const file = temp(t)
  const dir = directory(file, owner, true)
  const friends = dir.change(owner, { action: 'workspace', name: 'Friends' }).id
  const input = { action: 'add', workspace: friends, name: 'guest@example.org' }
  const toggle = { action: 'invites', workspace: friends, name: 'on' }
  dir.change(owner, { ...input, name: member })
  assert.throws(() => dir.change(member, input))
  assert.throws(() => dir.change(member, toggle))
  dir.change(owner, toggle)
  assert.throws(() => dir.change(member, { ...input, workspace: 'scientist' }))
  assert.throws(() => dir.change(member, { ...input, action: 'project' }))
  assert.throws(() => dir.change(member, { ...input, action: 'remove' }))
  dir.change(member, input)
  const current = directory(file, owner, true)
  const view = current.view(input.name)
  assert.equal(view.workspaces.length, 1)
  assert.equal(view.workspaces[0].invitations.at(-1).by, member)
  assert.equal(current.view(input.name, 'pilot'), null)
  assert.equal(current.view(input.name, 'scientist'), null)
  assert.equal(view.owner, false)
  current.change(owner, { ...toggle, name: 'off' })
  assert.throws(() =>
    current.change(member, { ...input, name: 'third@example.org' }),
  )
  current.change(owner, { ...input, action: 'remove' })
  assert.equal(current.view(input.name), null)
})
test('OpenCode turns retain the signed-in requester and usage across retries', async () => {
  const { workspace } = await import('../service/workspace.mjs')
  const db = workspace(undefined, async () => ({
    text: 'review',
    version: 'fake',
    session: 'fixture',
    usage: { totalTokens: 123 },
  }))
  const source =
    'mutation { askAgent(id:"I1",role:"reviewer",text:"Check the hot area claim",key:"one") {requestedBy} }'
  for (let i = 0; i < 2; i++) {
    const res = await db.query(source, {}, { user: member })
    assert.equal(res.errors, undefined)
    assert.equal(res.data.askAgent.requestedBy, member)
  }
  await db.pump()
  const { data } = await db.query(
    '{turns {requestedBy usage}}',
    {},
    { user: owner },
  )
  assert.equal(data.turns.length, 1)
  assert.equal(data.turns[0].requestedBy, member)
  assert.equal(data.turns[0].usage.totalTokens, 123)
})

test('browser membership stays within the designated workspace even for a multi-workspace member', (t) => {
  const registry = directory(temp(t), owner, true)
  const { id } = registry.change(owner, {
    action: 'workspace',
    name: 'Friends',
  })
  for (const workspace of ['pilot', id])
    registry.change(owner, { action: 'add', workspace, name: member })
  assert.equal(registry.view(member).workspaces.length, 2)
  const view = registry.view(member, undefined, id)
  assert.deepEqual(
    view.workspaces.map((x) => x.id),
    [id],
  )
  assert.equal(view.active, id)
  assert.equal(registry.view(member, 'pilot', id), null)
  registry.change(owner, { action: 'remove', workspace: id, name: member })
  assert.equal(registry.view(member, undefined, id), null)
})

test('Workspace membership matches only the invited email, even within one organization', (t) => {
  const registry = directory(temp(t), owner, true)
  const { id } = registry.change(owner, {
    action: 'workspace',
    name: 'Friends',
  })
  const invited = 'sam@lab.example.org'
  registry.change(owner, { action: 'add', workspace: id, name: invited })
  assert.equal(registry.view(invited, undefined, id).owner, false)
  assert.equal(registry.view('colleague@lab.example.org', undefined, id), null)
  assert.equal(registry.view('sam@gmail.com', undefined, id), null)
  registry.change(owner, { action: 'remove', workspace: id, name: invited })
  assert.equal(registry.view(invited, undefined, id), null)
})

test('Console opt-in belongs to a collaborator, is private, and expires on withdrawal or removal', (t) => {
  const file = temp(t)
  const dir = directory(file, owner)
  const other = 'other@example.org'
  const change = (user, action, name, workspace = 'pilot') =>
    dir.change(user, { action, name, workspace })
  const opt = (user, name = 'request', workspace) =>
    change(user, 'console', name, workspace)
  assert.throws(() => opt(member))
  change(owner, 'add', member)
  change(owner, 'add', other)
  assert.throws(() => opt(owner))
  assert.throws(() => opt(other, member))
  assert.equal(dir.consentFor('pilot', member), undefined)
  opt(member)
  const id = dir.consentFor('pilot', member)
  assert.ok(id)
  opt(member)
  const restored = directory(file, owner)
  assert.equal(restored.consentFor('pilot', member), id)
  assert.equal(restored.view(owner).workspaces[0].consoleRequests.length, 1)
  assert.equal(restored.view(member).workspaces[0].consoleRequested, true)
  assert.equal(restored.view(other).workspaces[0].consoleRequested, false)
  assert.equal(restored.view(other).workspaces[0].consoleRequests, undefined)
  opt(other, 'withdraw')
  assert.equal(dir.consentFor('pilot', member), id)
  opt(member, 'withdraw')
  assert.equal(dir.consentFor('pilot', member), undefined)
  opt(member)
  assert.notEqual(dir.consentFor('pilot', member), id)
  change(owner, 'remove', member)
  change(owner, 'add', member)
  assert.equal(dir.consentFor('pilot', member), undefined)
  assert.deepEqual(dir.view(owner).workspaces[0].consoleRequests, [])
})
test('A personal demo cannot opt into Console or inherit the Friends opt-in', (t) => {
  const dir = directory(temp(t), owner)
  dir.change(owner, { action: 'demo', name: member, workspace: 'pilot' })
  const demo = dir.view(member).workspaces[0]
  const opt = (workspace) =>
    dir.change(member, { action: 'console', name: 'request', workspace })
  assert.throws(() => opt(demo.id))
  assert.throws(() => opt('pilot'))
  dir.change(owner, { action: 'add', name: member, workspace: 'pilot' })
  opt('pilot')
  assert.ok(dir.consentFor('pilot', member))
  assert.equal(dir.consentFor(demo.id, member), undefined)
  assert.throws(() => opt(demo.id))
})
