import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { workspace } from '../service/workspace.mjs'
import { evaluate, hash, source, now } from '../service/science.mjs'
import {
  channel,
  skill,
  validateCard,
  preset,
} from '../service/federation-protocol.mjs'
import { route } from '../service/federation.mjs'
const key = () => crypto.randomUUID()
const text = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8')
const card = {
  ...JSON.parse(text('federation/delta/screen.json')),
  skill: skill(text('federation/delta/SKILL.md')),
}
const release = validateCard(card, 'delta')
const ask = async () => ({ text: 'FINER', session: key(), version: 'fixture' })
const execute = (p) => {
  const value = evaluate(preset(p.runId))
  return {
    id: 'delta',
    ...p,
    source,
    at: now(),
    output: hash(value),
    passed: value.passed,
    total: value.total,
    worst: value.maxAbsDifference,
    matched: null,
  }
}
const peer = (exchange) =>
  workspace(undefined, ask, { peerIds: ['delta'], exchange })
const access = (db, enabled) =>
  db.root.peerAccess({ key: key(), id: 'delta', enabled })
test('card uses a fixed operation and an ordered subset of UI components', () => {
  assert.throws(() => validateCard({ ...card, blocks: ['html'] }, 'delta'))
  assert.throws(() => validateCard({ ...card, url: 'example' }, 'delta'))
  assert.throws(() =>
    validateCard({ ...card, skill: { ...card.skill, name: 'other' } }, 'delta'),
  )
  assert.throws(() => preset('R3'))
  assert.notEqual(
    validateCard({ ...card, blocks: ['receipt'] }, 'delta').revision,
    release.revision,
  )
})
test('channel binds organisation, direction, nonce, content and time', () => {
  const a = channel('delta', 'test-only'),
    b = channel('cedar', 'test-only')
  const msg = a.sign('response', { action: 'describe' })
  assert.deepEqual(a.verify('response', msg, msg.nonce), msg.data)
  assert.throws(() => b.verify('response', msg))
  assert.throws(() => a.verify('request', msg))
  assert.throws(() => a.verify('response', msg, key()))
  assert.throws(() => a.verify('response', { ...msg, data: {} }))
  assert.throws(() => a.verify('response', { ...msg, at: 0 }))
})
test('Auto routes a public review without transmitting any messages or notes', async () => {
  const calls = []
  const db = peer(async (id, p) => {
    calls.push(p)
    return p.action === 'describe' ? card : execute(p)
  })
  await db.federate()
  db.root.note({
    subject: 'I1',
    author: 'researcher',
    text: 'canary',
    key: key(),
  })
  const job = db.root.askAuto({
    id: 'I1',
    text: 'Review R1 for canary',
    key: key(),
  })
  assert.equal(job.role, 'reviewer')
  await db.federate()
  assert.deepEqual(calls, [
    { action: 'describe' },
    ...['R2', 'R1'].map((runId) => ({
      action: 'icon.compare',
      revision: release.revision,
      runId,
    })),
  ])
  assert.ok(db.root.federation().jobs.every((j) => j.state === 'VERIFIED'))
  assert.doesNotMatch(
    JSON.stringify(db.root.screen({ route: 'tree' })),
    /canary/,
  )
  assert.throws(() =>
    db.root.requestCheck({
      id: 'delta',
      runId: 'R2',
      revision: 'stale',
      key: key(),
    }),
  )
  assert.throws(() =>
    db.root.requestCheck({
      id: 'delta',
      runId: 'R3',
      revision: release.revision,
      key: key(),
    }),
  )
  assert.equal(
    route('Test 298 K at zoom 2', db.root.federation().router),
    'icon',
  )
})
test('a paused provider cannot complete an outstanding request', async () => {
  let resolve, started
  const inflight = new Promise((ok) => (started = ok))
  const db = peer((_, p) =>
    p.action === 'describe'
      ? card
      : new Promise((ok) => {
          resolve = () => ok(execute(p))
          started()
        }),
  )
  const pending = db.federate()
  await inflight
  access(db, false)
  resolve()
  await pending
  assert.equal(db.root.federation().jobs[0].state, 'CANCELLED')
  assert.throws(() =>
    db.root.requestCheck({
      id: 'delta',
      runId: 'R1',
      revision: release.revision,
      key: key(),
    }),
  )
})
test('a mismatched output cannot become verified evidence', async () => {
  const db = peer((_, p) =>
    p.action === 'describe' ? card : { ...execute(p), output: 'other' },
  )
  await db.federate()
  assert.equal(db.root.federation().jobs[0].state, 'FAILED')
})
test('a planner adds one child per distinct plan and can decompose the next result', async () => {
  const db = workspace(undefined, ask)
  const r = db.root,
    digest = r.screen({ route: 'tree' }).revision
  const decompose = (runId) => r.decompose({ key: key(), runId, digest })
  assert.throws(() => decompose('R3'))
  const first = decompose('R2')
  await db.pump()
  const child = r.turns().find((x) => x.id === first.id).child
  assert.equal(db.run(child).state, 'NEEDS_APPROVAL')
  assert.equal(r.workTree().find((x) => x.id === 'H4').parent, 'H2')
  decompose('R2')
  await db.pump()
  assert.equal(r.turns().at(-1).child, child)
  assert.equal(r.workTree().filter((n) => n.kind === 'run').length, 4)
  const x = db.run(child),
    args = { estimateId: x.estimate.id, planDigest: x.planDigest }
  const decision = r.decide({ ...args, allow: true, key: key() })
  r.submit({ ...args, decisionId: decision.id, key: key() })
  for (let i = 0; i < 4; i++) db.tick()
  assert.equal(db.run(child).state, 'SUCCEEDED')
  decompose(child)
  await db.pump()
  assert.equal(r.workTree().find((x) => x.id === 'H5').parent, 'H4')
  assert.equal(db.run('R5').state, 'NEEDS_APPROVAL')
})
test('pinned resources are revision-scoped references', () => {
  const r = workspace(undefined, ask).root
  const card = r.commons().catalog[0]
  assert.throws(() =>
    r.pinResource({
      key: key(),
      id: card.id,
      revision: 'wrong',
      enabled: true,
    }),
  )
  r.pinResource({
    key: key(),
    id: card.id,
    revision: card.revision,
    enabled: true,
  })
  assert.equal(r.screen({ route: 'hub/' + card.id }).resources[0].pinned, true)
  assert.equal(r.workTree().find((n) => n.id === card.id).kind, 'reference')
})
test('Auto planning links a matching sibling and leaves the approval decision empty', async () => {
  const db = workspace(undefined, async () => ({
    text: 'ORDER',
    version: 'fixture',
    session: key(),
  }))
  const j = db.root.askAuto({
    key: key(),
    id: 'I1',
    text: 'Plan a follow-up for R2',
  })
  await db.pump()
  assert.equal(j.role, 'planner')
  assert.equal(db.root.turns().at(-1).child, 'R3')
  assert.equal(db.run('R3').state, 'NEEDS_APPROVAL')
  assert.ok(!db.run('R3').decision)
  assert.throws(() =>
    db.root.askAuto({ key: key(), id: 'I1', text: 'Decompose R3' }),
  )
})
