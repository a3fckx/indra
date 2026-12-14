// Smoke-test the actual OpenCode profile loader and repair on disposable files.
import assert from 'node:assert/strict'
import {
  cpSync,
  mkdtempSync,
  rmSync,
  readFileSync,
  writeFileSync,
  appendFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { workspace } from '../service/workspace.mjs'
const dir = mkdtempSync(tmpdir() + '/indra-recovery-')
const dbPath = dir + '/study.json'
const key = () => crypto.randomUUID()
try {
  for (const folder of ['components', 'agents'])
    cpSync(new URL('../' + folder, import.meta.url), dir + '/' + folder, {
      recursive: true,
    })
  const reopen = () => workspace(dbPath, undefined, { dir })
  let db = reopen()
  const bundle = () => db.root.bundle()
  const update = (action, digest = bundle().digest) =>
    db.root.manageBundle({ action, digest, key: key() })
  const invoke = () =>
    db.root.invokeComponent({
      id: 'review',
      threadId: 'I1',
      runId: 'R2',
      digest: bundle().digest,
      key: key(),
    })
  const base = bundle().digest
  const source = dir + '/agents/indra-reviewer.md'
  const original = readFileSync(source, 'utf8')
  const pending = invoke()
  appendFileSync(source, '\nKeep every run ID intact.\n')
  db.scan()
  const review = bundle().candidate
  assert.ok(review.connection.verified)
  assert.equal(bundle().digest, base)
  update('activate', review.digest)
  await db.pump()
  assert.equal(pending.state, 'COMPLETE', pending.error)
  const staged = dbPath + '.runtime/config/opencode/agents/indra-reviewer.md'
  assert.equal(readFileSync(staged, 'utf8'), original)
  update('enable')
  appendFileSync(source, '\nUse the same temperature units.\n')
  db.scan()
  const next = bundle().digest
  assert.notEqual(next, review.digest)
  const good = readFileSync(source, 'utf8')
  writeFileSync(source, good.replace('effect: deny', 'effect: allow'))
  db.scan()
  assert.match(bundle().error, /deny-all/)
  db = reopen()
  assert.equal(bundle().digest, next)
  const plugin = dbPath + '.runtime/config/opencode/plugins/indra-link.js'
  writeFileSync(plugin, 'damaged')
  const job = invoke()
  await db.pump()
  assert.equal(job.state, 'COMPLETE', job.error)
  assert.ok(job.link.verified)
  assert.ok(job.link.repaired.includes('plugins/indra-link.js'))
  assert.equal(readFileSync(staged, 'utf8'), good)
  update('restore', base)
  assert.equal(bundle().digest, base)
  assert.equal(bundle().automatic, false)
  assert.equal(db.run('R3').state, 'NEEDS_APPROVAL')
  console.log(
    'Verified pinned turn, manual and automatic upgrades, invalid file on restart, profile repair and restore',
    job.link,
  )
} finally {
  rmSync(dir, { recursive: true, force: true })
}
