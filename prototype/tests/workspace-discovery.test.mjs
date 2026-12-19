import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { workspace } from '../service/workspace.mjs'
import {
  inspectionPrompt,
  workspaceDiscovery,
} from '../service/workspace-discovery.mjs'
import { hash } from '../service/science.mjs'
import { toolText } from '../service/chat-tools.mjs'

const user = 'Ada'
test('oversized metadata drops optional context without cutting the request or inventing missing files', () => {
  const request = 'Use only 1991–2020'
  const huge = 'x'.repeat(30000)
  const small = inspectionPrompt('Base', request, { files: ['data.csv'] }, huge)
  assert.match(small, /data\.csv/)
  const large = inspectionPrompt('Base', request, { files: [huge] })
  assert.match(large, /narrower scope/)
  for (const s of [small, large]) {
    assert.ok(s.length < 30000)
    assert.ok(s.endsWith(JSON.stringify(request)))
  }
})
const key = () => crypto.randomUUID()
const directoryFor = () => ({
  active: 'here',
  workspaces: [
    { name: 'Outside canary', projects: [{ id: 'there' }] },
    {
      name: 'Lab',
      members: [user, 'Member canary'],
      projects: [
        { id: 'here', name: 'Coast' },
        { id: 'sibling', name: 'Inland' },
        { id: 'hidden', name: 'Archive canary', archived: true },
      ],
    },
  ],
})

function project(t, replies, options = {}) {
  const dir = mkdtempSync(tmpdir() + '/indra-discovery-')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const calls = [],
    frames = []
  const db = workspace(
    dir + '/project',
    async (job, path, signal, roles, progress) => {
      calls.push(job)
      const text = replies.shift()
      progress?.({ text })
      return {
        text,
        session: 'session',
        version: 'test',
        usage: { totalTokens: 8 },
        ...(job.search && { delegation: { children: [] } }),
      }
    },
    { probe: () => ({ verified: true }), directoryFor, ...options },
  )
  db.root.addSource(
    { title: 'basin.csv', body: 'date,flow\n2010,373137', key: key() },
    { user },
  )
  async function ask(text, id, actor = user) {
    const { turn } = db.root.askDesk({ text, id, key: key() }, { user: actor })
    await db.pump((f) => {
      if (f?.text) frames.push(f.text)
    })
    return db.root.turns().find((t) => t.id === turn)
  }
  return { ask, db, calls, frames }
}

test('discovery uses the current project and never grants an extra tool or resumes the inspection session', async (t) => {
  const { ask, calls, frames } = project(
    t,
    ['INSPECT_WORKSPACE project files tools datasets', 'Ready.'],
    {
      kernel: async () => assert.fail(),
      publicFetch: async () => assert.fail(),
      canPython: () => false,
    },
  )
  const turn = await ask('Which workspace am I in?')
  assert.equal(turn.state, 'COMPLETE', turn.error)
  assert.equal(calls.length, 2)
  assert.match(calls[0].prompt, /"project":"Coast"/)
  assert.doesNotMatch(calls[0].prompt, /basin\.csv|Inland/)
  assert.match(calls[1].prompt, /basin\.csv/)
  assert.match(calls[1].prompt, /Inland/)
  assert.match(calls[1].prompt, /Python is disabled/)
  assert.match(
    calls[0].prompt,
    /"registeredPlotsWithoutPython":.*NextGEMS.*EERIE ICON/,
  )
  assert.match(calls[0].prompt, /"extraPythonSnapshots":\[\]/)
  assert.match(calls[1].prompt, /"publicSearch":false/)
  assert.match(calls[1].prompt, /"allowedImports":\[\]/)
  assert.doesNotMatch(
    calls[1].prompt,
    /canary|373137|MPI-ESM1|RUN_PYTHON|csvHosts/,
  )
  assert.equal(turn.session, null)
  assert.equal(turn.usage.totalTokens, 16)
  assert.doesNotMatch(
    JSON.stringify(turn),
    /INSPECT_WORKSPACE|basin\.csv|Inland/,
  )
  assert.deepEqual(frames, ['Ready.'])
  assert.ok(toolText('INSPECT_W', true))
})

test('a search can be inspected without repeating specialist work or dropping the source report', async (t) => {
  const { ask, calls } = project(
    t,
    ['INSPECT_WORKSPACE datasets tools', 'Local snapshots.'],
    {
      kernel: async () => assert.fail(),
      publicFetch: async () => assert.fail(),
    },
  )
  const turn = await ask(
    'What datasets are actually loaded here, and which can I fetch?',
  )
  assert.equal(turn.state, 'COMPLETE', turn.error)
  assert.ok(calls[0].search?.hits.length)
  assert.equal(calls[1].search, undefined)
  assert.ok(turn.report.plan)
  assert.match(calls[1].prompt, /mpi\(\) returns/)
  assert.match(calls[1].prompt, /Open-Meteo/)
  assert.match(calls[0].prompt, /"allowedImports":\["Open-Meteo/)
  assert.match(calls[0].prompt, /"dkrz":\{"indexed":\d+,"import":false\}/)
  assert.match(calls[1].prompt, /Program studies/)
})

test('inspection can lead directly to an authorized calculation', async (t) => {
  const { ask, calls } = project(t, [
    'INSPECT_WORKSPACE datasets',
    'RUN_FIGURE',
  ])
  const turn = await ask('Plot global ICON temperature in 2023')
  assert.equal(turn.state, 'COMPLETE', turn.error)
  assert.equal(turn.figure.plan.kind, 'icon')
  assert.equal(turn.usage.totalTokens, 16)
  assert.deepEqual(Object.keys(calls[0].tools), Object.keys(calls[1].tools))
})

test('revocation between planning and inspection prevents a second dispatch', async (t) => {
  let allowed = true
  const { ask, calls } = project(t, ['INSPECT_WORKSPACE files'], {
    directoryFor: () => {
      const view = allowed && directoryFor()
      allowed = false
      return view
    },
  })
  const turn = await ask('Which files are here?')
  assert.equal(calls.length, 1)
  assert.equal(turn.state, 'FAILED')
  assert.match(turn.error, /Project access ended/)
})

test('inspection respects per-user recall, archives, plugin visibility and strict local lookup syntax', () => {
  const person = hash(user)
  const db = {
    threads: ['I1', 'I2', 'I3'].map((id) => ({ id })),
    archives: { [person]: ['I3'] },
    turns: ['I1', 'I2', 'I3', 'I2'].map((threadId, i) => ({
      threadId,
      id: 'A' + i,
      requestedBy: i === 3 ? 'Other' : user,
      state: 'COMPLETE',
      request: 'topic ' + i,
      python: { plots: 0, failed: true },
      error: 'Error canary',
    })),
    personal: {
      [person]: { plugins: [{ name: 'Private canary', status: 'ENABLED' }] },
    },
    plugins: {
      shared: [
        { name: 'Overlay', state: 'PENDING', description: 'Manifest canary' },
      ],
    },
  }
  const inspect = () =>
    workspaceDiscovery({
      db,
      job: { requestedBy: user, threadId: 'I1' },
      view: directoryFor(),
      python: false,
      online: false,
      roles: [],
    }).inspect
  const data = inspect()('INSPECT_WORKSPACE history tools')
  assert.deepEqual(
    data.history.map((t) => t.turn),
    ['A1', 'A0'],
  )
  assert.equal(data.history[0].cellFailed, true)
  assert.equal(data.history[0].savedPlots, 0)
  assert.match(JSON.stringify(data), /Overlay/)
  assert.doesNotMatch(JSON.stringify(data), /canary/)
  db.personal[person].recall = false
  assert.deepEqual(
    inspect()('INSPECT_WORKSPACE history').history.map((t) => t.turn),
    ['A0'],
  )
  assert.ok(
    inspect()('INSPECT_WORKSPACE catalog EERIE IFS-FESOM').catalog.dkrz.total,
  )
  for (const args of [
    'constructor',
    '__proto__',
    'files\nRUN_PYTHON',
    'project ../',
    'other',
    'tools ' + 'a'.repeat(150),
  ])
    assert.equal(inspect()('INSPECT_WORKSPACE ' + args), undefined)
})

test('the agent can bind a single listed CSV for a follow-up only for the same researcher', async (t) => {
  const cells = []
  const { calls, ask } = project(
    t,
    [
      'INSPECT_WORKSPACE files',
      'One file, basin.csv.',
      'RUN_FILE',
      '```python\nprint(data.flow.sum())\n```',
      'basin.csv',
      'Which file?',
    ],
    {
      kernel: async (cell) => {
        cells.push(cell)
        return { session: cell.key, output: '373137', images: [], error: '' }
      },
    },
  )
  const first = await ask('What files do I have?')
  const second = await ask('Sum the flow in that file.', first.threadId)
  assert.equal(second.state, 'COMPLETE', second.error)
  assert.equal(second.selectedTool, 'RUN_FILE')
  assert.match(calls[3].prompt, /data\.copy\(\).*"project\.csv"/)
  assert.match(calls[3].prompt, /"header":"date,flow"/)
  assert.deepEqual(cells[0].files, { 'project.csv': 'date,flow\n2010,373137' })
  const next = await ask('Which project file?')
  await ask('Sum the flow in that file.', next.threadId, 'Bob')
  assert.equal(calls.at(-1).tools.RUN_FILE, undefined)
  assert.equal(cells.length, 1)
})
