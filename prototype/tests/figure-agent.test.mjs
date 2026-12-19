import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { workspace } from '../service/workspace.mjs'
import { offeredSelection } from '../service/figure-agent.mjs'
import { loadTable, tableCatalog } from '../service/tables.mjs'
import { chooseTool } from '../service/chat-tools.mjs'
import { hash } from '../service/science.mjs'
import { pathToFileURL } from 'node:url'

const question =
  'Plot zonal mean precipitation for 1961–1990 and 1991–2020 using ERA5'
const offer =
  'Our local import does not cover that field. Should I plot zonal precipitation for 1961–1990 and 1991–2020 with NCEP/NCAR instead?'
function project(model, options = {}, path) {
  const calls = []
  const db = workspace(
    path,
    async (job, path, signal, roles, progress) => {
      calls.push(job)
      const text = model(job, calls.length)
      progress?.({ text })
      return { text, version: 'fixture', session: 'planner' }
    },
    options,
  )
  async function ask(text, id, user = 'Ada') {
    const ref = db.root.askDesk(
      { text, id, key: crypto.randomUUID() },
      { user },
    )
    const frames = []
    await db.pump((f) => {
      if (f?.text) frames.push(f.text)
    })
    const turn = db.root.turns().find((t) => t.id === ref.turn)
    const message = db.root
      .threads()
      .find((t) => t.id === ref.threadId)
      .messages.at(-1)
    assert.equal(turn.state, 'COMPLETE', turn.error)
    assert.doesNotMatch(
      [...frames, message.text].join(' '),
      /RUN_(TABLE|FIGURE|DATASET|SEARCH|STUDY|PYTHON)|PROPOSE_RUN|GRID\s*\{/,
    )
    return { ...turn, reply: message.text }
  }
  return { calls, ask, db }
}

function fixturePath(t) {
  const dir = mkdtempSync(tmpdir() + '/indra-figure-agent-')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir + '/workspace'
}

test('the agent selects the ERA5 table and writes its own cell on the original turn', async (t) => {
  const cells = []
  const { ask, calls } = project(
    (job) =>
      job.pythonPlan
        ? '```python\nprint(data.shape)\n```'
        : 'RUN_TABLE era5-tp',
    {
      kernel: async (cell) => {
        cells.push(cell)
        return {
          output: 'table loaded',
          images: [],
          error: '',
          session: cell.key,
          image: 'test',
        }
      },
    },
    fixturePath(t),
  )
  const turn = await ask(question)
  assert.equal(turn.selectedTool, 'RUN_TABLE')
  assert.equal(cells.length, 1)
  assert.match(calls[0].prompt, /ERA5 total precipitation/)
  assert.doesNotMatch(calls[0].prompt, /Earlier import audit|excludedImport/)
  assert.match(calls.at(-1).prompt, /equal-area HEALPix/)
  assert.doesNotMatch(calls.at(-1).prompt, /rain\(\) returns/)
  const { dataset, body } = loadTable(turn.table)
  assert.equal(cells[0].files['dataset.csv'], body)
  assert.ok(Number.isFinite(Date.parse(dataset.fetchedAt)))
  assert.equal(dataset.rows, 3072)
  assert.equal(dataset.columns.length, 62)
  assert.deepEqual(
    dataset.columns.slice(2),
    Array.from({ length: 60 }, (_, i) => String(1961 + i)),
  )
  assert.equal(dataset.checks.daily, 21915 * 12)
  assert.equal(dataset.checks.monthly, 720 * 12)
  assert.ok(
    dataset.checks.dailyMax <= 0.05 && dataset.checks.monthlyMax <= 0.05,
  )
  assert.equal(turn.python.dataset, dataset.sha256)
})

test('a new table needs only reviewed metadata and bytes, and selection is pinned', (t) => {
  const dir = fixturePath(t).replace(/workspace$/, '')
  const body = 'sample,mass\nA,1.5\nB,3.0\n'
  writeFileSync(dir + 'samples.csv', body)
  writeFileSync(
    dir + 'samples.json',
    JSON.stringify({
      label: 'Samples',
      note: 'Mass per sample',
      unit: 'g',
      rows: 2,
      sha256: hash(Buffer.from(body)),
      url: 'https://example.org/samples',
    }),
  )
  const catalog = tableCatalog(pathToFileURL(dir))
  const job = { tools: { RUN_TABLE: catalog.availableTables() } }
  const { input } = chooseTool(job, 'RUN_TABLE samples')
  assert.equal(catalog.loadTable(input).body, body)
  assert.ok(chooseTool(job, 'RUN_TABLE ../samples').issue)
  assert.ok(chooseTool(job, 'RUN_TABLE era5-tp').issue)
  assert.throws(() => catalog.loadTable({ ...input, digest: 'changed' }))
  writeFileSync(dir + 'samples.csv', body + 'C,4\n')
  assert.throws(() => tableCatalog(pathToFileURL(dir)), /checksum/)
})

test('agent can decline a proposed preset or call it, and another unsupported request gets an original answer', async () => {
  const { ask, calls } = project((job, n) =>
    n === 2 ? 'RUN_FIGURE' : 'Which comparison do you mean?',
  )
  const q = 'Plot global ICON temperature in 2023'
  assert.equal((await ask(q)).figure, undefined)
  assert.equal((await ask(q)).figure.plan.kind, 'icon')
  const other = await ask('Plot ICON temperature in 2014')
  assert.equal(other.reply, 'Which comparison do you mean?')
  assert.equal(calls.length, 3)
  assert.ok(calls.every((j) => !j.measureOnly))
})

test('a rejected tool call gets one correction without substituting a grid or executing Python', async (t) => {
  let executions = 0
  const { ask, calls } = project(
    (job, n) =>
      n === 1
        ? 'GRID {"field":"prate","view":"profile","years":[1961,1990,1991,2020],"box":[-180,180,-90,90],"unit":"mm/day"}'
        : offer,
    {
      kernel: async () => {
        executions++
        throw Error('No Python allowed')
      },
    },
    fixturePath(t),
  )
  const first = await ask(question + ' with Python')
  assert.equal(first.figure, undefined)
  assert.equal(first.pythonPlan, undefined)
  assert.equal(first.reply, offer)
  assert.equal(calls.length, 2)
  assert.equal(executions, 0)
  assert.match(calls[1].prompt, /Tool declined/)
})

test('the agent decides whether to use the registered Python tool', async (t) => {
  const cells = []
  const { ask } = project(
    (job, n) => {
      assert.ok(job.pythonProposal)
      return n === 1 ? 'Which member?' : 'RUN_FIGURE'
    },
    {
      kernel: async (cell) => {
        cells.push(cell)
        return {
          output: 'fixture',
          images: [],
          session: cell.key,
          image: 'test',
          error: '',
        }
      },
    },
    fixturePath(t),
  )
  const q = 'Plot IFS-FESOM2-SR monthly global temperature in 2023'
  const clarification = await ask(q)
  assert.equal(clarification.reply, 'Which member?')
  assert.equal(clarification.python, undefined)
  assert.equal(cells.length, 0)
  const ran = await ask(q)
  assert.ok(ran.python.digest)
  assert.equal(cells.length, 1)
  assert.match(cells[0].code, /from climate_data import ifs/)
})

test('a self-contained plot after a Python cell is independent of example wording', async (t) => {
  const { ask } = project(
    () => 'RUN_FIGURE',
    {
      kernel: async (cell) => ({
        output: '',
        images: ['fixture'],
        error: '',
        image: 'test',
        session: cell.key,
      }),
    },
    fixturePath(t),
  )
  const first = await ask(
    'Plot IFS-FESOM2-SR monthly global temperature in 2023',
  )
  assert.ok(first.python.digest)
  const next = await ask(
    'Chart global ICON temperature in 2021',
    first.threadId,
  )
  assert.equal(next.figure.plan.kind, 'icon')
  assert.deepEqual(next.figure.plan.years, [2021])
})

test('tables require Python access and permission to compute', async (t) => {
  const offline = project(() => 'No calculation.')
  await offline.ask(question)
  assert.equal(offline.calls[0].tools.RUN_TABLE, undefined)
  const chat = project(
    () => 'No calculation.',
    { kernel: async () => assert.fail() },
    fixturePath(t),
  )
  await chat.ask('Do not run code. ' + question)
  assert.equal(chat.calls[0].tools.RUN_TABLE, undefined)
})

test('dataset gaps reach the agent without retries, executing code or sending a rejected URL', async (t) => {
  let downloads = 0
  const { ask, calls } = project(
    (job) => {
      if (
        job.tools?.RUN_PYTHON &&
        !job.pythonPlan &&
        !job.prompt.includes('Dataset validation stopped')
      )
        return 'RUN_PYTHON'
      assert.match(job.prompt, /Dataset validation stopped/)
      return 'I need a complete table before comparing those years.'
    },
    {
      kernel: async () => {
        throw Error('unexpected cell')
      },
      publicFetch: async () => {
        downloads++
        return new Response('invalid')
      },
    },
    fixturePath(t),
  )
  await ask('Plot annual rainfall from Open-Meteo for 1990 to 2020')
  assert.equal(downloads, 0)
  await assert.rejects(
    ask('Import https://example.invalid/private.csv?x=1'),
    /direct public CSV/,
  )
  assert.equal(calls.length, 1)
  await ask(
    'Plot weather from https://raw.githubusercontent.com/example/main/weather.csv',
  )
  assert.equal(downloads, 1)
  assert.equal(calls.length, 3)
})

test('only a matching verified render in this chat can skip the disposable worker', async (t) => {
  let renders = 0
  const { ask } = project(
    () => 'RUN_FIGURE',
    {
      kernel: async (cell) => {
        renders++
        return {
          output: '',
          images: ['fixture'],
          error: '',
          image: 'test',
          session: cell.key,
        }
      },
    },
    fixturePath(t),
  )
  const q = 'Plot global ICON temperature in 2023'
  const first = await ask(q)
  const repeat = await ask(q, first.threadId)
  assert.equal(repeat.figure.render.reusedFrom, first.id)
  assert.equal(renders, 1)
  await ask(q, first.threadId, 'Bob')
  await ask(q.replace('2023', '2022'), first.threadId)
  assert.equal(renders, 3)
})

test('consent is scoped to the same researcher and immediate turn, with no dates mined from untrusted prose', async () => {
  const { ask } = project((job, n) => (n === 1 ? offer : 'No calculation.'))
  const first = await ask(question)
  assert.equal((await ask('yes', first.threadId, 'Bob')).figure, undefined)
  assert.equal((await ask('yes', first.threadId)).figure, undefined)
  assert.equal((await ask('yes')).figure, undefined)
  const proposal = {
    alternative: {
      field: 'prate',
      view: 'profile',
      box: [-180, 180, -90, 90],
      years: [1961, 1990, 1991, 2020],
      unit: 'mm/day',
    },
  }
  for (const text of [
    offer.replace('1991', '1995'),
    offer.replace('NCEP/NCAR', 'ERA5'),
    offer.replace('instead', 'or a map'),
    'No output.',
  ])
    assert.equal(offeredSelection(proposal, text), undefined)
})

test('the agent can compute a question with no plot keyword and revise it in the same session', async (t) => {
  const cells = []
  const { ask, calls } = project(
    (job) => (job.pythonPlan ? '```python\nprint(42)\n```' : 'RUN_PYTHON'),
    {
      kernel: async (cell) => {
        cells.push(cell)
        return {
          output: '42',
          images: [],
          error: '',
          session: cell.key,
          image: 'test',
        }
      },
    },
    fixturePath(t),
  )
  const first = await ask(
    'How variable was annual rainfall across India between 1980 and 1990?',
  )
  const revised = await ask(
    'Only the first five years, please.',
    first.threadId,
  )
  assert.equal(first.selectedTool, 'RUN_PYTHON')
  assert.equal(revised.selectedTool, 'RUN_PYTHON')
  assert.equal(cells.length, 2)
  assert.equal(cells[0].key, cells[1].key)
  assert.match(calls.at(-1).prompt, /1980 and 1990/)
  assert.equal(revised.reply, '42')
})

test('a direct answer can decline any proposed operation before it has side effects', async (t) => {
  let operations = 0
  const refused = async () => {
    operations++
    throw Error('unexpected execution')
  }
  const { ask, db, calls } = project(
    () => 'Which measurement do you mean?',
    { kernel: refused, publicFetch: refused },
    fixturePath(t),
  )
  for (const [q, command] of [
    [
      'Import https://raw.githubusercontent.com/example/main/weather.csv',
      'RUN_DATASET',
    ],
    ['Plot the NOAA Oceanic Niño Index from 1990 to 2020', 'RUN_DATASET'],
    ['Find datasets on rainfall', 'RUN_SEARCH'],
    ['Investigate ICON anomalies', 'RUN_STUDY'],
    ['Test hot area above 298 K at zoom 2', 'PROPOSE_RUN'],
  ]) {
    const job = await ask(q)
    assert.ok(calls.at(-1).tools[command], q)
    assert.equal(job.selectedTool, undefined)
    assert.equal(job.study, undefined)
    assert.equal(job.python, undefined)
    assert.equal(job.figure, undefined)
    assert.equal(job.reply, 'Which measurement do you mean?')
  }
  assert.equal(operations, 0)
  assert.throws(() => db.run('R4'))
})

test('invalid tool calls cannot add network access, change inputs, or override a refusal to execute', async (t) => {
  let calls = 0
  const forbidden = async () => {
    calls++
    throw Error('unexpected operation')
  }
  const { ask } = project(
    (job) => {
      if (job.prompt.includes('Tool declined'))
        return 'I need an approved source.'
      return job.request.includes('without') ? 'RUN_PYTHON' : 'RUN_DATASET'
    },
    { kernel: forbidden, publicFetch: forbidden },
    fixturePath(t),
  )
  for (const q of [
    'Explain the calculation without running Python',
    'Tell me about a weather station',
  ]) {
    assert.equal((await ask(q)).reply, 'I need an approved source.')
  }
  assert.equal(calls, 0)
})
