import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { profileEnv, researchServer } from '../service/opencode-profile.mjs'
import { connectClient } from '../service/connect.mjs'

test('Verification profiles keep their own data and only the planner offers writes', async () => {
  const home = '/tmp/indra-profile'
  const isolated = profileEnv(home)
  const hosted = profileEnv(home, { hosted: true })
  assert.equal(isolated.XDG_DATA_HOME, home + '/data')
  assert.notEqual(hosted.XDG_DATA_HOME, isolated.XDG_DATA_HOME)
  assert.deepEqual(
    { ...hosted, XDG_DATA_HOME: isolated.XDG_DATA_HOME },
    isolated,
  )
  const read = (await connectClient('config')).mcp.servers
  const plan = (await connectClient('plan')).mcp.servers
  assert.deepEqual(
    read.research,
    researchServer(process.env.INDRA_DOCKER === '1'),
  )
  assert.equal(read.indra.environment.INDRA_MCP_PLAN, undefined)
  assert.equal(plan.indra.environment.INDRA_MCP_PLAN, '1')
})

function exchange(server, calls, planning = false) {
  const requests = [
    { method: 'tools/list' },
    { method: 'initialize' },
    { method: 'tools/list' },
    ...calls.map(([name, args]) => ({
      method: 'tools/call',
      params: { name, arguments: args },
    })),
  ]
  const input =
    requests
      .map((req, id) => JSON.stringify({ jsonrpc: '2.0', id, ...req }))
      .join('\n') + '\n'
  const replies = execFileSync(
    process.execPath,
    ['service/' + server + '.mjs'],
    {
      input,
      encoding: 'utf8',
      env: { ...process.env, INDRA_MCP_PLAN: planning ? '1' : '0' },
    },
  )
    .trim()
    .split('\n')
    .map(JSON.parse)
  assert.equal(replies[0].error.code, -32002)
  assert.deepEqual(
    replies.map((r) => r.id),
    requests.map((_, id) => id),
  )
  return replies.slice(2)
}
test('Research MCP validates calls against published schemas and still runs a valid check', () => {
  const [list, long, extra, valid] = exchange('research-tools', [
    ['datasets', { question: 'a'.repeat(301) }],
    ['eerie_compare', { extra: true }],
    ['eerie_compare', {}],
  ])
  assert.ok(list.result.tools.every((t) => t.annotations.readOnlyHint))
  assert.equal(long.error.code, -32602)
  assert.equal(extra.error.code, -32602)
  assert.ok(
    Number.isFinite(JSON.parse(valid.result.content[0].text).differenceK),
  )
})
test('Planning stays opt-in and the two screen selectors remain exclusive', () => {
  const calls = [
    ['indra.screen', { threadId: 'I1', route: 'tasks' }],
    [
      'indra.decompose',
      { runId: 'R2', digest: 'a'.repeat(64), requestId: 'invalid' },
    ],
  ]
  for (const planning of [false, true]) {
    const [list, both, invalid] = exchange('mcp', calls, planning)
    assert.deepEqual(
      list.result.tools.map((t) => t.name),
      planning ? ['indra.screen', 'indra.decompose'] : ['indra.screen'],
    )
    assert.equal(both.error.code, -32602)
    assert.equal(invalid.error.code, -32602)
  }
})

test('Research agents can check a proposed study without running it', () => {
  const [, guide, checked, invalid] = exchange('research-tools', [
    ['study_check', { program: '' }],
    ['study_check', { program: 'a = eerie.r3\ntest a > 290K' }],
    ['study_check', { program: 'a = eerie.r3\ntest a > 1pp' }],
  ])
  assert.match(
    JSON.parse(guide.result.content[0].text).examples.overlap,
    /disagreement/,
  )
  const spec = JSON.parse(checked.result.content[0].text)
  assert.equal(spec.kind, 'dsl')
  assert.equal(spec.plan.length, 64)
  assert.equal(spec.rows, undefined)
  assert.equal(invalid.result.isError, true)
  assert.match(invalid.result.content[0].text, /followed by K/)
})

test('Standalone MCP resolves real catalogue and figure requests in sequence', () => {
  const [, catalogue, line, unsupported] = exchange('research-tools', [
    ['datasets', { question: 'ERRIE IFS-FESOM' }],
    [
      'climate_figure',
      { question: 'Plot zonal mean precipitation for 1961–1990 and 1991–2020' },
    ],
    ['climate_figure', { question: 'Plot ICON temperature map 2023' }],
  ])
  const content = (r) => JSON.parse(r.result.content[0].text)
  assert.equal(content(catalogue).items[0].loaded, false)
  assert.equal(content(line).rows.length, 94)
  if (process.env.INDRA_SHUNYA_ROOT)
    assert.equal(content(line).kernel.matches, 94)
  assert.match(content(unsupported).clarification, /monthly global means/)
})
