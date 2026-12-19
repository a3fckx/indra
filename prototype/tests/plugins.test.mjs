import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { workspace } from '../service/workspace.mjs'
import { pluginLibrary, manifest } from '../service/plugins.mjs'

const key = () => crypto.randomUUID()
const ada = { user: 'ada@example.org' }
const bea = { user: 'bea@example.org' }
const owner = { user: 'host@example.org' }
const call = (db, name, args, ctx) =>
  db.root[name]({ ...args, key: key() }, ctx)
const reply = async () => ({ text: '', session: key(), version: 'fixture' })
const draft = {
  name: 'EERIE weekly summary',
  version: '0.2.0',
  description:
    'Summarises monthly EERIE temperatures for a chosen year and member.',
  capabilities: ['EERIE temperature summary'],
  permissions: ['Reads pinned local snapshots'],
}
const approveOwner = (user) => user === owner.user

test('built-in plugins carry descriptions and digests of the files that implement them', () => {
  const lib = pluginLibrary(() => ({}), ada.user)
  assert.deepEqual(
    lib.builtin.map((p) => p.id),
    ['climate-figures', 'program-studies', 'source-review', 'research-tools'],
  )
  for (const p of lib.builtin) {
    assert.equal(p.scope, 'builtin')
    assert.equal(p.status, 'READY')
    assert.match(p.digest, /^[a-f0-9]{64}$/)
    assert.ok(p.description.length > 10)
    assert.ok(p.capabilities.length && p.permissions.length)
  }
  assert.equal(lib.local.length, 0)
  assert.equal(lib.shared.length, 0)
})

test('a manifest needs a name, version, description and capability', () => {
  assert.throws(() => manifest({ ...draft, name: 'ab' }), /name of 3–60/)
  assert.throws(() => manifest({ ...draft, version: 'v1' }), /Version/)
  assert.throws(() => manifest({ ...draft, description: 'short' }), /Describe/)
  assert.throws(
    () => manifest({ ...draft, capabilities: [' '] }),
    /at least one capability/,
  )
  assert.throws(
    () => manifest({ ...draft, name: 'Climate figures' }),
    /built-in plugin/,
  )
  const a = manifest(draft)
  const b = manifest({
    ...draft,
    name: '  EERIE   weekly summary ',
    capabilities: [' EERIE temperature summary '],
  })
  assert.equal(a.id, 'eerie-weekly-summary')
  assert.deepEqual(a, b)
  const c = manifest({ ...draft, version: '0.2.1' })
  assert.notEqual(a.digest, c.digest)
})

test('local plugins are validated, reviewed and visible only to their owner', () => {
  const db = workspace(undefined, reply)
  assert.throws(() => call(db, 'addPlugin', draft, null), /Sign in/)
  const added = call(db, 'addPlugin', draft, ada)
  assert.equal(added.id, 'eerie-weekly-summary')
  assert.equal(added.status, 'NEEDS_REVIEW')
  assert.equal(added.sharedFrom, null)
  assert.match(added.digest, /^[a-f0-9]{64}$/)
  assert.throws(() => call(db, 'addPlugin', draft, ada), /already added/)
  assert.equal(call(db, 'plugins', {}, bea).local.length, 0)
  assert.throws(
    () =>
      call(
        db,
        'reviewPlugin',
        { id: added.id, digest: '0'.repeat(64), enabled: true },
        ada,
      ),
    /changed/,
  )
  const enabled = call(
    db,
    'reviewPlugin',
    { id: added.id, digest: added.digest, enabled: true },
    ada,
  )
  assert.equal(enabled.status, 'ENABLED')
  assert.ok(enabled.enabledAt)
  const list = call(db, 'plugins', {}, ada)
  assert.equal(list.builtin.length, 4)
  assert.equal(list.local.length, 1)
  assert.equal(list.local[0].status, 'ENABLED')
  const disabled = call(
    db,
    'reviewPlugin',
    { id: added.id, digest: added.digest, enabled: false },
    ada,
  )
  assert.equal(disabled.status, 'DISABLED')
  // A changed manifest is a new revision that needs review again.
  const next = call(
    db,
    'addPlugin',
    { ...draft, version: '0.3.0', description: draft.description + ' Longer.' },
    ada,
  )
  assert.equal(next.status, 'NEEDS_REVIEW')
  assert.notEqual(next.digest, added.digest)
  assert.throws(
    () => call(db, 'removePlugin', { id: added.id }, bea),
    /not in your local/,
  )
  assert.equal(call(db, 'removePlugin', { id: added.id }, ada), true)
  assert.equal(call(db, 'plugins', {}, ada).local.length, 0)
})

test('workspace members share enabled plugins and an owner approves them', () => {
  const db = workspace(undefined, reply, { canApprovePlugin: approveOwner })
  const p = call(db, 'addPlugin', draft, ada)
  // Not enabled yet: sharing is refused.
  assert.throws(
    () => call(db, 'sharePlugin', { id: p.id, digest: p.digest }, ada),
    /Enable the plugin/,
  )
  call(
    db,
    'reviewPlugin',
    { id: p.id, digest: p.digest, enabled: true },
    ada,
  )
  const pending = call(
    db,
    'sharePlugin',
    { id: p.id, digest: p.digest },
    ada,
  )
  assert.equal(pending.status, 'PENDING')
  assert.equal(pending.sharedBy, ada.user)
  assert.equal(pending.canApprove, false)
  assert.equal(call(db, 'plugins', {}, owner).shared[0].canApprove, true)
  assert.throws(
    () =>
      call(
        db,
        'reviewSharedPlugin',
        { id: p.id, digest: p.digest, approve: true },
        ada,
      ),
    /workspace owner/,
  )
  assert.throws(
    () => call(db, 'installSharedPlugin', { id: p.id, digest: p.digest }, bea),
    /waiting for approval/,
  )
  const approved = call(
    db,
    'reviewSharedPlugin',
    { id: p.id, digest: p.digest, approve: true },
    owner,
  )
  assert.equal(approved.status, 'SHARED')
  assert.equal(approved.approvedBy, owner.user)
  const installed = call(
    db,
    'installSharedPlugin',
    { id: p.id, digest: p.digest },
    bea,
  )
  assert.equal(installed.status, 'ENABLED')
  assert.equal(installed.sharedFrom, ada.user)
  // Installing the same version again is idempotent.
  const again = call(
    db,
    'installSharedPlugin',
    { id: p.id, digest: p.digest },
    bea,
  )
  assert.equal(again.digest, installed.digest)
  assert.equal(call(db, 'plugins', {}, bea).local.length, 1)
  // A member cannot re-share another member's plugin as their own.
  assert.throws(
    () => call(db, 'sharePlugin', { id: p.id, digest: p.digest }, bea),
    /shared by another member/,
  )
  assert.throws(
    () => call(db, 'unsharePlugin', { id: p.id, digest: p.digest }, bea),
    /sharer or a workspace owner/,
  )
  // A workspace owner sharing their own plugin does not wait for approval.
  const q = call(db, 'addPlugin', { ...draft, name: 'Monsoon note' }, owner)
  call(db, 'reviewPlugin', { id: q.id, digest: q.digest, enabled: true }, owner)
  const direct = call(db, 'sharePlugin', { id: q.id, digest: q.digest }, owner)
  assert.equal(direct.status, 'SHARED')
  assert.equal(direct.approvedBy, owner.user)
  assert.equal(call(db, 'plugins', {}, bea).shared.length, 2)
  // A rejected share is removed.
  const r = call(db, 'addPlugin', { ...draft, name: 'Draft idea' }, ada)
  call(db, 'reviewPlugin', { id: r.id, digest: r.digest, enabled: true }, ada)
  call(db, 'sharePlugin', { id: r.id, digest: r.digest }, ada)
  const rejected = call(
    db,
    'reviewSharedPlugin',
    { id: r.id, digest: r.digest, approve: false },
    owner,
  )
  assert.equal(rejected.state, 'REJECTED')
  assert.equal(
    call(db, 'plugins', {}, owner).shared.some((x) => x.id === r.id),
    false,
  )
  // The sharer or an owner can remove a shared plugin.
  assert.equal(
    call(db, 'unsharePlugin', { id: p.id, digest: p.digest }, ada),
    true,
  )
  assert.equal(
    call(db, 'plugins', {}, bea).shared.some((x) => x.id === p.id),
    false,
  )
})

test('local and shared plugin records survive a restart', () => {
  const dir = mkdtempSync(join(tmpdir(), 'indra-plugins-'))
  try {
    const file = join(dir, 'state.json')
    const options = { canApprovePlugin: approveOwner }
    let db = workspace(file, reply, options)
    const p = call(db, 'addPlugin', draft, ada)
    call(db, 'reviewPlugin', { id: p.id, digest: p.digest, enabled: true }, ada)
    call(db, 'sharePlugin', { id: p.id, digest: p.digest }, ada)
    call(
      db,
      'reviewSharedPlugin',
      { id: p.id, digest: p.digest, approve: true },
      owner,
    )
    db = workspace(file, reply, options)
    const lib = call(db, 'plugins', {}, ada)
    assert.equal(lib.local.length, 1)
    assert.equal(lib.local[0].status, 'ENABLED')
    assert.equal(lib.shared.length, 1)
    assert.equal(lib.shared[0].status, 'SHARED')
    assert.equal(lib.shared[0].sharedBy, ada.user)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
