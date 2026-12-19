import test from 'node:test'
import assert from 'node:assert/strict'
import { workspace } from '../service/workspace.mjs'
import {
  sessionGrid,
  agentGrid,
  registerGrid,
  calculateGrid,
} from '../service/grid.mjs'
import { examples } from '../service/figure-intent.mjs'
import { figureData, runFigure } from '../service/figures.mjs'
import { sessionMemory } from '../service/recall.mjs'
import { hash } from '../service/science.mjs'

function project(
  executor = async ({ figureProposal }) => ({
    text: figureProposal.plan ? 'RUN_FIGURE' : figureProposal.issue,
  }),
) {
  const db = workspace(undefined, executor)
  return {
    db,
    async ask(text, id, user = 'Ada') {
      const made = db.root.askDesk(
        { text, id, key: crypto.randomUUID() },
        { user },
      )
      await db.pump()
      const turn = db.root.turns().find((t) => t.id === made.turn)
      assert.equal(turn.state, 'COMPLETE', turn.error)
      return turn
    },
  }
}
test('regional follow-ups preserve the field and a single period never creates a baseline', async () => {
  const { ask } = project()
  const first = await ask(
    examples.rain + ' and draft the methods and results section',
  )
  const id = first.threadId
  const india = await ask('create for india', id)
  assert.notEqual(india.figure.output, first.figure.output)
  assert.deepEqual(india.figure.plan.box, [68, 97, 8, 37])
  assert.match(india.figure.limit, /ocean/)
  assert.deepEqual(
    india.figure.means.map((x) => x.toFixed(3)),
    ['3.580', '3.411'],
  )
  assert.equal((await ask('do that', id)).figure.output, india.figure.output)
  assert.ok((await ask('for 1190', id)).figureProposal.issue)
  for (const q of ['1990 to 1995 global', 'from 1990 to 1995', 'for global']) {
    const { figure } = await ask(q, id)
    assert.deepEqual(figure.plan.years, [1990, 1995])
    assert.equal(figureData(figure).length, 6)
    assert.ok(Math.abs(figure.means[0] - 2.739717384342971) < 1e-10)
  }
})
test('an agent can submit a validated program, never a substituted region, path or invented result', async () => {
  const input =
    'Plot a latitude-by-year diagram of precipitation for the box [70,90,10,30] over 1990 to 1995'
  const spec = {
    field: 'prate',
    years: [1990, 1995],
    unit: 'mm/day',
    box: [70, 90, 10, 30],
    view: 'section',
  }
  const program = 'GRID ' + JSON.stringify(spec)
  const { ask } = project(async (j) => {
    assert.match(j.prompt, /GRID/)
    return { text: program, version: 'fixture' }
  })
  const turn = await ask(input)
  assert.equal(turn.figure.plan.view, 'section')
  assert.equal(turn.figure.means[0].toFixed(3), '3.432')
  assert.ok(agentGrid(program, input.replace('1995', '1997')).issue)
  assert.ok(agentGrid(program, input.replace('[70,90,10,30]', 'India')).issue)
  assert.ok(
    agentGrid('GRID ' + JSON.stringify({ ...spec, file: '/tmp/bad' }), input)
      .issue,
  )
  assert.ok(registerGrid({ ...spec, box: [10, 0, -50, 40] }).issue)
  assert.throws(() =>
    calculateGrid({
      ...turn.figure,
      plan: { ...turn.figure.plan, file: 'other' },
    }),
  )
})
test('last plot and session memory belong to the requester and respect archives and recall', async () => {
  const { ask, db } = project()
  const first = await ask('plot data for india 1990 to 2010')
  const other = await ask(
    'Map ERA5 temperature in India 2023',
    undefined,
    'Bob',
  )
  assert.equal(
    (await ask('Show my last plot')).figure.output,
    first.figure.output,
  )
  assert.equal(
    (await ask('Show my last plot', undefined, 'Bob')).figure.output,
    other.figure.output,
  )
  assert.ok(
    (await ask('Show my last plot', undefined, 'Chris')).figureProposal.issue,
  )
  const state = { threads: db.root.threads(), turns: db.root.turns() }
  const job = {
    requestedBy: 'Ada',
    request: 'What was I working on?',
    conversation: true,
  }
  assert.equal(sessionMemory(state, job).length, 2)
  assert.ok(sessionMemory(state, job).every((x) => x.chat !== other.threadId))
  state.archives = { [hash('Ada')]: [first.threadId] }
  assert.equal(sessionMemory(state, job).length, 1)
  state.personal = { [hash('Ada')]: { recall: false } }
  assert.deepEqual(sessionMemory(state, job), [])
})
test('map and latitude-time calculations are replayable with area and temporal checks', async () => {
  for (const [q, n] of [
    ['Map ERA5 temperature for India 2023', 220],
    ['Show a heatmap for India 1990 to 2010', 315],
    ['Map precipitation over India 1961 to 1990 vs 1991 to 2020', 225],
  ]) {
    const { receipt } = await runFigure(sessionGrid(q), undefined, '')
    assert.equal(figureData(receipt).length, n)
    assert.equal(hash(calculateGrid(receipt).inputs), receipt.inputDigest)
  }
  assert.ok(sessionGrid('plot data for india 2026 as a timeline').issue)
  assert.ok(sessionGrid('plot annual rainfall over India 2021').issue)
})

test('an open-ended India series, a map, and a confirmed end year use agent-selected grids', async () => {
  for (const answer of ['yes to latest one', 'yes']) {
    const { ask, db } = project()
    const first = await ask('plot for 1990 to now india')
    const id = first.threadId
    assert.equal(figureData(first.figure).length, 31)
    assert.deepEqual(first.figure.plan.years, [1990, 2020])
    const map = await ask('heat map', id)
    assert.equal(map.figure.plan.view, 'map')
    assert.equal(figureData(map.figure).length, 225)
    const offer = await ask('1990 to now means 22026', id)
    assert.match(offer.figureProposal.issue, /change from 1990 to 2020/)
    assert.ok(!offer.figure)
    const changed = await ask(answer, id)
    assert.deepEqual(changed.figure.plan.years, [1990, 1990, 2020, 2020])
    assert.deepEqual(changed.figure.plan.box, [68, 97, 8, 37])
    assert.equal(changed.figure.plan.view, 'map')
    assert.equal(figureData(changed.figure).length, 225)
    assert.deepEqual(
      changed.figure.means.map((x) => x.toFixed(3)),
      ['3.654', '3.639'],
    )
    const messages = db.root.threads().find((t) => t.id === id).messages
    assert.match(messages[1].text, /latest year.*2020/)
    assert.ok(!messages.some((m) => m.text.includes('GRID {')))
  }
})
test('a late end year needs confirmation and an unrelated chat cannot execute planner output', async () => {
  const { ask, db } = project(async ({ figureProposal, prompt }) => ({
    text: prompt.includes('Tool declined')
      ? 'Which selection do you mean?'
      : figureProposal?.issue ||
        'GRID {"field":"prate","view":"map","years":[1990,1990,2020,2020],"box":[68,97,8,37],"unit":"mm/day"}',
  }))
  const offer = await ask(
    'Map precipitation change over India from 1990 to 2026',
  )
  assert.match(offer.figureProposal.issue, /2020/)
  for (const turn of [
    await ask('yes'),
    await ask('yes', offer.threadId, 'Bob'),
  ]) {
    assert.ok(!turn.figure)
    const response = db.root
      .threads()
      .find((t) => t.id === turn.threadId)
      .messages.find((m) => m.turn === turn.id)
    assert.doesNotMatch(response.text, /GRID/)
  }
  assert.equal((await ask('yes', offer.threadId)).figure, undefined)
})

test('a stored planner reply can only recover the verified region and latest available endpoint', async () => {
  const { retryMap, gridDirective } = await import('../service/grid-intent.mjs')
  const prior = sessionGrid('plot for India 1990').plan
  const selection = {
    field: 'prate',
    view: 'map',
    years: [1990, 1990, 2020, 2020],
    box: [68, 97, 8, 37],
    unit: 'mm/day',
  }
  const text = 'GRID ' + JSON.stringify(selection)
  assert.ok(gridDirective(text))
  assert.equal(retryMap(text), undefined)
  assert.equal(retryMap(text.replace('2020', '2026'), prior), undefined)
  assert.equal(retryMap(text.replace('68', '69'), prior), undefined)
  assert.equal(retryMap('GRID {bad}', prior), undefined)
  const retry = sessionGrid(retryMap(text, prior))
  assert.equal(retry.digest, registerGrid(selection).digest)
  assert.equal(sessionGrid('heatmap', prior).plan.view, 'map')
  assert.equal(
    sessionGrid('Map precipitation change for India from 1990 to now').digest,
    retry.digest,
  )
  const { ask } = project()
  const first = await ask('plot for India 2023')
  assert.equal((await ask('yes', first.threadId)).figure.plan.field, 'tas')
})
