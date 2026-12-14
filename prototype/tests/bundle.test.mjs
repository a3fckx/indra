import test from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdtempSync,
  rmSync,
  cpSync,
  readFileSync,
  writeFileSync,
  unlinkSync,
  appendFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { workspace } from '../service/workspace.mjs'
const key = () => crypto.randomUUID()
function fixture(t) {
  const dir = mkdtempSync(tmpdir() + '/indra-bundle-')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const name of ['agents', 'components'])
    cpSync(new URL('../' + name, import.meta.url), dir + '/' + name, {
      recursive: true,
    })
  const reviewer = dir + '/agents/indra-reviewer.md'
  const manifest = dir + '/components/icon.json'
  const jobs = []
  const options = { dir, probe: () => ({ verified: true, version: 'test' }) }
  const open = () =>
    workspace(
      dir + '/data.json',
      async (job, path, signal, roles) => {
        jobs.push({ job, roles })
        return { text: 'AREA', version: 'test', session: job.session || key() }
      },
      options,
    )
  const db = open()
  const current = () => db.root.bundle()
  const manage = (action, digest = current().digest) =>
    db.root.manageBundle({ action, digest, key: key() })
  const invoke = (args = {}) =>
    db.root.invokeComponent({
      id: 'review',
      threadId: 'I1',
      runId: 'R2',
      digest: current().digest,
      key: key(),
      ...args,
    })
  return {
    db,
    open,
    reviewer,
    manifest,
    jobs,
    options,
    current,
    manage,
    invoke,
  }
}
test('pinned turns survive activation, stale clients fail, restore pauses updates', async (t) => {
  const { db, reviewer, jobs, current, manage, invoke, open } = fixture(t)
  const original = current().digest
  const first = invoke()
  appendFileSync(reviewer, '\nPrefer concise answers.\n')
  assert.equal(db.scan(), true)
  const next = current().candidate
  assert.equal(next.changes.length, 1)
  assert.equal(current().digest, original)
  assert.throws(() => manage('activate', original), /Candidate changed/)
  manage('activate', next.digest)
  assert.throws(() => invoke({ digest: original }), /Bundle changed/)
  await db.pump()
  assert.equal(db.root.turns()[0].state, 'COMPLETE')
  assert.equal(
    jobs[0].roles.find((r) => r.id === 'reviewer').revision,
    first.revision,
  )
  assert.deepEqual(jobs[0].job.evidence, ['R2'])
  assert.notEqual(invoke().revision, first.revision)
  await db.pump()
  assert.match(
    jobs[1].roles.find((r) => r.id === 'reviewer').source,
    /Prefer concise/,
  )
  manage('enable')
  appendFileSync(reviewer, '\nKeep units.\n')
  db.scan()
  assert.notEqual(current().digest, next.digest)
  assert.equal(current().candidate, null)
  manage('restore', original)
  assert.equal(current().automatic, false)
  assert.equal(open().root.bundle().digest, original)
  assert.equal(db.run('R3').state, 'NEEDS_APPROVAL')
})
test('invalid grants, missing files, mismatched evidence and failed connections preserve the verified copy', (t) => {
  const { db, reviewer, manifest, current, manage, options, open } = fixture(t)
  const active = current().digest
  const src = readFileSync(reviewer, 'utf8')
  const file = readFileSync(manifest, 'utf8')
  manage('enable')
  writeFileSync(reviewer, src.replace('effect: deny', 'effect: allow'))
  db.scan()
  assert.match(current().error, /deny-all/)
  assert.equal(open().root.bundle().digest, active)
  writeFileSync(reviewer, src)
  db.scan()
  unlinkSync(reviewer)
  db.scan()
  assert.match(current().error, /Missing/)
  writeFileSync(reviewer, src)
  db.scan()
  assert.equal(current().error, null)
  writeFileSync(manifest, file.replace('"reviewer"', '"planner"'))
  db.scan()
  assert.match(current().error, /unauthorized/)
  writeFileSync(manifest, file)
  db.scan()
  const receipt = db.run('R2').receipt.outputs[0]
  const prev = receipt.sha256
  receipt.sha256 = 'damaged'
  appendFileSync(reviewer, '\nCheck units.\n')
  db.scan()
  assert.match(current().error, /mismatch in R2/)
  assert.equal(current().digest, active)
  receipt.sha256 = prev
  manage('manual')
  options.probe = () => ({ verified: false })
  const newDb = open()
  assert.match(newDb.root.bundle().error, /handshake/)
  assert.equal(newDb.root.bundle().digest, active)
})
test('anchored commentary stays with its source and is explicitly promoted', async (t) => {
  const { db, jobs, invoke } = fixture(t)
  const screen = () => db.root.screen({ threadId: 'I1' })
  const before = screen()
  const d = db.root.discuss({
    threadId: 'I1',
    runId: 'R2',
    text: 'Canary comment',
    anchor: 'Window 1',
    key: key(),
  })
  assert.throws(
    () => invoke({ runId: 'R1', discussionId: d.id }),
    /different source/,
  )
  assert.throws(() => invoke({ runId: 'R3' }), /valid run/)
  invoke({ discussionId: d.id })
  await db.pump()
  assert.match(jobs[0].job.prompt, /Window 1/)
  assert.match(jobs[0].job.prompt, /Canary comment/)
  assert.deepEqual(screen(), before)
  assert.equal(db.root.discussions()[0].replies.length, 1)
  assert.doesNotMatch(JSON.stringify(screen()), /Canary/)
  db.root.respond({
    id: d.id,
    action: 'reply',
    text: 'Explicitly shared',
    alsoMain: true,
    key: key(),
  })
  assert.equal(screen().messages, before.messages + 1)
  assert.equal(
    db.root.investigation({ id: 'I1' }).messages.at(-1).text,
    'From C1 · Explicitly shared',
  )
})
test('summary feedback is independent from approval and each screen returns a limited view', (t) => {
  const { db } = fixture(t)
  const { root } = db
  const r = db.run('R3')
  const digest = r.planDigest
  const snapshot = () => root.screen({ route: 'tasks' })
  const answer = (planDigest) =>
    root.decisionFeedback({ runId: 'R3', planDigest, same: true, key: key() })
  assert.throws(() => answer('old'), /current plan/)
  answer(digest)
  assert.equal(root.feedback()[0].same, true)
  assert.deepEqual(snapshot().needsApproval, ['R3'])
  assert.equal(db.run('R3').decision, undefined)
  assert.equal(root.screen({ route: 'thread/I1/evidence/R2' }).focus, 'R2')
  assert.throws(
    () => root.screen({ route: 'thread/I1/evidence/R9' }),
    /Unknown/,
  )
  assert.equal(root.screen({ route: 'library/bundles' }).actions.length, 4)
  assert.equal(
    root.screen({ route: 'library/notes' }).personalNotes,
    'Browser only',
  )
  assert.throws(() => root.screen({ route: 'other' }), /Unknown/)
  assert.throws(() => root.screen({ route: 'tasks', threadId: 'I1' }), /Choose/)
})

test('A runtime revision recompiles the approved role and keeps pending edits staged', (t) => {
  const { db, open, options, reviewer, current } = fixture(t)
  const approved = current().digest
  db.stop()
  const file = options.dir + '/data.json'
  const state = JSON.parse(readFileSync(file))
  const old = '0'.repeat(64)
  state.registry.versions.find((v) => v.digest === approved).digest = old
  state.registry.active = old
  writeFileSync(file, JSON.stringify(state))
  appendFileSync(reviewer, '\nA pending change.\n')
  const restarted = open()
  t.after(() => restarted.stop())
  const bundle = restarted.root.bundle()
  assert.equal(bundle.digest, approved)
  assert.ok(bundle.versions.some((v) => v.digest === old))
  assert.match(bundle.candidate.changes[0].after, /pending change/)
})
