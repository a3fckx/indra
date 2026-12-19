import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { workspace } from '../service/workspace.mjs'
import { figureData } from '../service/figures.mjs'
import { unavailableInput, offeredSelection } from '../service/figure-agent.mjs'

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
      /RUN_(FIGURE|DATASET|SEARCH|STUDY|PYTHON)|PROPOSE_RUN|GRID\s*\{/,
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

test('the original ERA5 question reaches the agent with audit evidence, then consent runs the original periods', async () => {
  const { ask, calls } = project((job) =>
    job.tools?.RUN_FIGURE ? 'RUN_FIGURE' : offer,
  )
  const first = await ask(question)
  assert.equal(first.reply, offer)
  assert.equal(first.figure, undefined)
  assert.equal(first.figureRequest.plan, undefined)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].request, question)
  assert.match(calls[0].prompt, /Earlier import audit/)
  assert.match(calls[0].prompt, /207.*8640/)
  assert.match(calls[0].prompt, /Copernicus/)
  assert.equal(calls[0].measureOnly, undefined)
  const next = await ask('yes', first.threadId)
  assert.equal(calls.length, 2)
  assert.equal(next.selectedTool, 'RUN_FIGURE')
  assert.deepEqual(next.figure.plan.years, [1961, 1990, 1991, 2020])
  assert.equal(next.figure.plan.field, 'prate')
  assert.equal(next.figure.plan.view, 'profile')
  assert.equal(figureData(next.figure).length, 94)
  assert.match(
    next.figure.title +
      next.figure.methods +
      JSON.stringify(next.figure.provenance),
    /NCEP/,
  )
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

test('an explicit source change can recover the periods from a legacy blocked chat', async () => {
  const { db, ask } = project((job) =>
    job.tools?.RUN_FIGURE ? 'RUN_FIGURE' : offer,
  )
  const first = await ask(question)
  const prior = db.root.turns().at(-1)
  delete prior.figureProposal
  prior.figureRequest = { issue: 'Old validation message' }
  const accepted = await ask('use NCEP', first.threadId)
  assert.deepEqual(accepted.figure.plan.years, [1961, 1990, 1991, 2020])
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
  const proposal = unavailableInput(question)
  for (const text of [
    offer.replace('1991', '1995'),
    offer.replace('NCEP/NCAR', 'ERA5'),
    offer.replace('instead', 'or a map'),
    'No output.',
  ]) {
    assert.equal(offeredSelection(proposal, text), undefined)
  }
  for (const q of [
    question.replace('1961', '1959'),
    question + ' for Europe',
    question + ' in summer',
  ]) {
    assert.equal(unavailableInput(q).alternative, undefined)
  }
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
