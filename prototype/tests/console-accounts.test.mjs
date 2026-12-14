import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, rmSync, statSync } from 'node:fs'
import {
  bindMember,
  pauseMember,
  verifyAccount,
  accountPath,
  researcher,
  resolveAccount,
} from '../service/console-accounts.mjs'
import { profileEnv } from '../service/opencode-profile.mjs'
import { workspace } from '../service/workspace.mjs'
import { summarize } from '../service/console.mjs'

const login = 'friend@example.org',
  org = 'org_A',
  lab = 'climate'
const valid = {
  workspace: { id: org },
  permissions: 'restricted',
  scopes: ['models:read', 'models:request'],
  credential: { kind: 'personal_key', user: { id: 'user_1', email: login } },
}
const identity = (user, workspace = lab) => ({
  workspace,
  actor: researcher(workspace, user),
})
const mock = async (url, opts) => {
  assert.equal(url, 'https://opencode.ai/console/api/v2/me')
  assert.equal(opts.redirect, 'error')
  return Response.json(valid)
}

test('Console member must match the workspace, person and restricted model scopes', async () => {
  for (const change of [
    { workspace: { id: 'org_B' } },
    { permissions: 'all' },
    { scopes: ['usage:read'] },
    { scopes: ['models:request', 'members:read'] },
    { credential: { kind: 'service_key' } },
    {
      credential: {
        kind: 'personal_key',
        user: { id: 'user_1', email: 'other@example.org' },
      },
    },
  ])
    await assert.rejects(
      verifyAccount(org, login, 'fixture', async () =>
        Response.json({ ...valid, ...change }),
      ),
    )
})

test('A linked account stays isolated, rotates without changing its scope and fails closed when paused', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'indra-accounts-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const consent = crypto.randomUUID()
  await assert.rejects(
    bindMember({ workspace: lab, org, login, key: 'fixture' }, folder, mock),
    /opt-in/,
  )
  const bind = (key) =>
    bindMember({ workspace: lab, org, login, key, consent }, folder, mock)
  const result = await bind('fixture-one')
  assert.ok(!JSON.stringify(result).includes('fixture-one'))
  assert.equal(statSync(accountPath(lab, folder)).mode & 0o777, 0o600)
  const route = () => resolveAccount({ ...identity(login), consent }, folder)
  assert.throws(() => resolveAccount(identity(login), folder), /paused/)
  assert.throws(
    () =>
      resolveAccount(
        { ...identity(login), consent: crypto.randomUUID() },
        folder,
      ),
    /paused/,
  )
  const account = route()
  assert.equal(account.key, 'fixture-one')
  assert.equal(resolveAccount(identity('second@example.org'), folder), null)
  assert.equal(resolveAccount(identity(login, 'other'), folder), null)
  await bind('fixture-two')
  assert.equal(route().scope, account.scope)
  assert.equal(route().key, 'fixture-two')
  const env = profileEnv(folder, { hosted: true, consoleKey: route().key })
  assert.equal(env.XDG_DATA_HOME, join(folder, 'data'))
  assert.equal(env.OPENCODE_API_KEY, 'fixture-two')
  assert.equal(
    profileEnv(folder, { hosted: false, consoleKey: 'fixture' })
      .OPENCODE_API_KEY,
    undefined,
  )
  pauseMember(lab, login, folder)
  assert.throws(route, /paused/)
})

test('Console exports never attribute another member ID to a linked address', () => {
  const csv =
    'user_type,user_id,user_name,requests,input_tokens,output_tokens,cost_micro_cents\nmember,user_2,friend@example.org,1,1,1,1'
  assert.equal(
    summarize(csv, [login], { [login]: 'user_1' }).accounts[0].name,
    'Other Console usage',
  )
  assert.equal(
    summarize(csv, [login], { [login]: 'user_2' }).accounts[0].name,
    login,
  )
})

test('Server selects researcher for chat, suggestion, and scheduled work inside the shared workspace', async (t) => {
  const jobs = []
  const request = crypto.randomUUID()
  const db = workspace(
    undefined,
    async (job) => {
      jobs.push(job)
      return {
        text: 'Reply',
        version: 'test',
        link: { verified: true },
        session: crypto.randomUUID(),
      }
    },
    {
      workspaceId: lab,
      consentFor: (id, user) =>
        id === lab && user === login ? request : undefined,
      probe: () => ({ verified: true }),
    },
  )
  t.after(() => db.stop())
  const first = { user: login },
    second = { user: 'second@example.org' }
  const ref = db.root.askDesk({ home: true, text: 'Hello', key: 'h' }, first)
  await db.pump()
  db.root.askDesk({ home: true, text: 'Start over', key: 'h' }, second)
  await db.pump()
  assert.deepEqual(jobs[0].identity, {
    ...identity(first.user),
    consent: request,
  })
  assert.deepEqual(jobs[1].identity, identity(second.user))
  assert.equal(jobs[1].session, null)
  db.root.prepareActions({ threadId: ref.threadId, key: 's' }, first)
  await db.pump()
  assert.equal(jobs[2].role, 'actions')
  assert.deepEqual(jobs[2].identity, {
    ...identity(first.user),
    consent: request,
  })
  db.root.startGoal(
    { text: 'Review new work', cadence: 'once', key: 'g' },
    second,
  )
  await db.pump()
  assert.deepEqual(jobs[3].identity, identity(second.user))
  assert.ok(!JSON.stringify(db.root.turns()).includes(jobs[0].identity.actor))
})

test('Host view limits routing to current members and keeps credentials on the Mac', async () => {
  const { routesFor } = await import('../service/console.mjs')
  const consent = crypto.randomUUID()
  const bindings = {
    org,
    users: {
      [researcher(lab, login)]: { consent, key: 'do-not-send', id: 'user_1' },
      [researcher(lab, 'former')]: { key: 'do-not-send', id: 'user_2' },
      [researcher(lab, 'paused')]: { id: 'user_3' },
    },
  }
  const result = routesFor(
    {
      id: lab,
      members: ['owner', login, 'paused'],
      consoleRequests: [{ login, id: consent }],
    },
    bindings,
  )
  assert.deepEqual(
    result.members.map((m) => m.route),
    ['host', 'member', 'paused'],
  )
  assert.doesNotMatch(JSON.stringify(result), /do-not-send|user_2/)
})
