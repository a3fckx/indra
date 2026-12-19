import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { unzipSync, strFromU8 } from 'fflate'
import { workspace } from '../service/workspace.mjs'
import { hash } from '../service/science.mjs'
import {
  workflowDownload,
  workflowSource,
} from '../service/project-workflow.mjs'

async function setup(t, replay = {}, decision = 'PREPARE_WORKFLOW') {
  const dir = mkdtempSync(tmpdir() + '/indra-workflow-')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const cells = []
  const actor = { user: 'Ada' }
  const kernel = async (input) => {
    cells.push(input)
    return {
      session: input.key,
      output: '4\n',
      images: [],
      error: '',
      image: 'fixture',
      ...(input.disposable ? replay : {}),
    }
  }
  const db = workspace(
    dir + '/state.json',
    async (job) => {
      assert.match(job.prompt, /PREPARE_WORKFLOW/)
      return { text: decision, version: 'fixture' }
    },
    { kernel },
  )
  const source = db.root.runPython(
    { key: crypto.randomUUID(), code: 'print(2 + 2)' },
    actor,
  )
  await db.pump()
  const original = db.root.turns().find((j) => j.id === source.turn)
  assert.ok(original.python?.digest)
  const ask = async () => {
    const next = db.root.askDesk(
      {
        id: original.threadId,
        key: crypto.randomUUID(),
        text: 'Create a reproducible workflow from this and share it with the project.',
      },
      actor,
    )
    await db.pump()
    return db.root.turns().find((j) => j.id === next.turn)
  }
  return { db, path: dir + '/state.json', cells, original, ask }
}

test('agent packages a fresh matched replay with checksums and without conversation state', async (t) => {
  const { db, path, cells, original, ask } = await setup(t)
  const turn = await ask()
  assert.equal(turn.state, 'COMPLETE', turn.error)
  const w = turn.workflow
  assert.equal(w.artifact, original.python.digest)
  assert.equal(cells.length, 2)
  assert.equal(cells[1].reset, true)
  assert.equal(cells[1].disposable, true)
  assert.notEqual(cells[0].key, cells[1].key)
  assert.equal(cells[0].code, cells[1].code)
  const zip = workflowDownload(db, path, turn.id, w.digest)
  assert.equal(hash(zip), w.digest)
  const files = unzipSync(zip)
  const manifest = JSON.parse(strFromU8(files['workflow.json']))
  assert.equal(manifest.version, 'indra.workflow/1')
  assert.equal(manifest.source, original.id)
  assert.equal(strFromU8(files['analysis.py']), cells[0].code)
  assert.equal(JSON.parse(strFromU8(files['run.json'])).output, '4\n')
  for (const [name, body] of Object.entries(files)) {
    if (name !== 'workflow.json')
      assert.equal(manifest.checksums[name], hash(Buffer.from(body)))
  }
  assert.ok(!zip.includes(Buffer.from(cells[0].key)))
  assert.ok(!zip.includes(Buffer.from(turn.request)))
  assert.throws(() => workflowDownload(db, path, turn.id, '0'.repeat(64)))
  assert.throws(() => workflowDownload(db, path, original.id, w.digest))
  const parts = () =>
    readdirSync(path + '.python').filter((n) => n.endsWith('.part'))
  const before = parts()
  assert.equal((await ask()).workflow.digest, w.digest)
  assert.deepEqual(parts(), before)
  const restarted = workspace(path)
  assert.equal(
    hash(workflowDownload(restarted, path, turn.id, w.digest)),
    w.digest,
  )
  writeFileSync(path + '.python/' + w.manifest + '.part', 'changed')
  assert.throws(
    () => workflowDownload(restarted, path, turn.id, w.digest),
    /changed/,
  )
  const other = await setup(t)
  assert.throws(() => workflowDownload(other.db, other.path, turn.id, w.digest))
})

test('unmatched output, a missing dependency or a declined action leaves no workflow', async (t) => {
  for (const replay of [
    { output: '5\n' },
    { images: ['YWJj'] },
    { error: 'no variable' },
  ]) {
    const { ask, cells } = await setup(t, replay)
    const turn = await ask()
    assert.equal(turn.state, 'COMPLETE', turn.error)
    assert.equal(turn.workflow, undefined)
    assert.equal(cells.length, 2)
  }
  const { ask, cells } = await setup(t, {}, 'Which run should I share?')
  assert.equal((await ask()).workflow, undefined)
  assert.equal(cells.length, 1)
})

test('workflow selection is limited to one completed result in the same chat by the same researcher', () => {
  const turn = {
    id: 'A1',
    threadId: 'I1',
    state: 'COMPLETE',
    requestedBy: 'Ada',
    python: { digest: 'first' },
  }
  const later = {
    ...turn,
    id: 'A2',
    python: undefined,
    figure: { render: { digest: 'later' } },
  }
  const get = (q, last = later) => workflowSource([turn, last], 'I1', 'Ada', q)
  assert.equal(get('share it').digest, 'later')
  assert.equal(get('share a1').digest, 'first')
  assert.equal(get('share A1 and A2'), undefined)
  assert.equal(get('share A3'), undefined)
  for (const change of [
    { state: 'FAILED' },
    { requestedBy: 'Grace' },
    { threadId: 'I2' },
    { python: { failed: true, digest: 'x' } },
  ])
    assert.equal(get('share A2', { ...later, ...change }), undefined)
})
