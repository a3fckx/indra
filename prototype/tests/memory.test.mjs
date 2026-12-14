import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { workspace } from '../service/workspace.mjs'
import { setup, setupFiles } from '../service/setup.mjs'
import { example, replayWorkflow } from '../service/workflow.mjs'
import { report } from './study-fixture.mjs'

const call = (db, name, args = {}, user = 'Ada') =>
  db.root[name]({ ...args, key: crypto.randomUUID() }, { user })
const encode = async (texts) => texts.map(() => new Float32Array(384))

test('Home retains original answers, links compressed topics and honors recall and archives', async (t) => {
  const prompts = []
  const run = async (job) => {
    prompts.push(job.prompt)
    return {
      text:
        'Full answer.' +
        (job.request === 'First'
          ? '\n[[resume: Winds / Jet | Stratoblips need a longer baseline. | -]]'
          : ''),
      session: crypto.randomUUID(),
    }
  }
  const db = workspace(undefined, run, { encode })
  const other = workspace(undefined, run, { encode })
  t.after(() => {
    db.stop()
    other.stop()
  })
  const ask = async (text) => {
    const ref = call(db, 'askDesk', { home: true, text })
    await db.pump()
    return ref
  }
  const first = await ask('First')
  assert.deepEqual(call(db, 'homeCards'), [])
  const [entry] = call(db, 'timeline')
  assert.equal(entry.theme, 'Winds')
  assert.equal(entry.kind, 'Summary')
  assert.equal(
    db.root
      .threads()
      .find((th) => th.id === first.threadId)
      .messages.at(-1).text,
    'Full answer.',
  )
  const search = async () =>
    (await call(db, 'researchMap', { question: 'Stratoblips' })).hits
  assert.ok((await search()).some((hit) => hit.id === 'memory:' + first.turn))
  for (const text of ['Two', 'Three', 'Four', 'Five']) await ask(text)
  const last = await ask('Revisit stratoblips')
  assert.equal(last.threadId, first.threadId)
  assert.match(prompts.at(-1), /Stratoblips need a longer baseline/)
  assert.ok(
    call(db, 'timeline')
      .find((e) => e.id === last.turn)
      .parents.includes(first.turn),
  )
  assert.equal(
    call(db, 'timeline').find((e) => e.id === last.turn).kind,
    'Excerpt',
  )
  const ids = [first.turn]
  assert.match(call(db, 'exportNotes', { ids }), /Winds \/ Jet/)
  assert.deepEqual(call(other, 'timeline'), [])
  assert.throws(() => call(other, 'exportNotes', { ids }))
  call(db, 'archiveChat', { threadId: first.threadId, archived: true })
  assert.deepEqual(call(db, 'timeline'), [])
  assert.throws(() => call(db, 'exportNotes', { ids }))
  assert.deepEqual(await search(), [])
  assert.equal(call(db, 'timeline', {}, 'Ben').length, 6)
  call(db, 'archiveChat', { threadId: first.threadId, archived: false })
  call(db, 'setPreferences', {
    depth: 'Auto',
    skill: '',
    version: 0,
    recall: false,
  })
  assert.deepEqual(call(db, 'timeline'), [])
  assert.throws(() => call(db, 'exportNotes', { ids }))
  assert.deepEqual(await search(), [])
})

test('Study exports pin results and accept only a registered workflow', async (t) => {
  const db = workspace(
    undefined,
    async () => ({
      text: 'Observed [1].',
      session: crypto.randomUUID(),
      delegation: { children: [report('scientist'), report('skeptic')] },
    }),
    { encode },
  )
  t.after(() => db.stop())
  const ref = call(db, 'askDesk', { text: '/discover eerie' })
  await db.pump()
  const [entry] = call(db, 'timeline')
  assert.equal(entry.kind, 'Measurement')
  const md = call(db, 'exportNotes', { ids: [ref.turn] })
  assert.equal(replayWorkflow(md)[0].digest, entry.study.digest)
  assert.throws(
    () => replayWorkflow(md.replace(entry.study.plan, 'changed')),
    /plan/,
  )
  assert.throws(
    () => replayWorkflow(md.replace(entry.study.digest, 'changed')),
    /mismatch/,
  )
  assert.throws(
    () => replayWorkflow(md.replace('"kind":', '"shell":"other", "kind":')),
    /fields/,
  )
  assert.throws(() => replayWorkflow(md + example()), /one Indra/)
  assert.deepEqual(
    replayWorkflow(example()).map((r) => r.kind),
    ['eerie', 'icon'],
  )
})

test('ACP setup creates editable files once with the local research MCP', (t) => {
  const dir = mkdtempSync(tmpdir() + '/indra-client-')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = dir + '/local'
  const { client } = setup(path)
  const read = (name) => readFileSync(path + '/' + name, 'utf8')
  assert.deepEqual(JSON.parse(read('client.json')), client)
  assert.equal(
    client.agent_servers.Indra.env.OPENCODE_CONFIG_DIR,
    path + '/profile',
  )
  assert.deepEqual(client.agent_servers.Indra.args, ['acp'])
  assert.equal(
    read('profile/agents/indra.md'),
    setupFiles().find((f) => f.file === 'agents/standalone/indra.md').source,
  )
  assert.equal(
    JSON.parse(read('profile/opencode.json')).mcp.servers.indra.type,
    'local',
  )
  assert.equal(read('workflow.md'), example())
  assert.throws(() => setup(path), /EEXIST/)
})

test('Settling a topic retires only that suggestion and preserves its history', async (t) => {
  const db = workspace(
    undefined,
    async ({ request }) => ({
      text:
        'Answer.\n[[resume: ' +
        (request === 'East' ? 'Pacific' : 'Atlantic') +
        ' / Drift | Test changes. | ' +
        (request === 'Done' ? '-' : 'What should we check?') +
        ']]',
      session: crypto.randomUUID(),
    }),
    { encode },
  )
  t.after(() => db.stop())
  for (const text of ['West', 'East', 'Done']) {
    call(db, 'askDesk', { text, home: true })
    await db.pump()
  }
  const [first, second, last] = db.root.turns()
  assert.deepEqual(
    call(db, 'homeCards').map((e) => e.turn),
    [second.id],
  )
  assert.deepEqual(call(db, 'timeline').find((e) => e.id === last.id).parents, [
    first.id,
  ])
})
