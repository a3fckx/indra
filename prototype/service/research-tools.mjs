import { readProof } from './orx-receipt.mjs'
// An isolated OpenCode MCP server for two bounded, reproducible computations.
// No project paths, commands, model input or arbitrary URLs are accepted.
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'
import { evaluate, hash, read } from './science.mjs'

export function compareEerie(snapshot = JSON.parse(read('dkrz.json'))) {
  const { series, plan, result } = snapshot
  const columns = series.map(({ id, rows }, i) => {
    if (
      id !== plan.ids[i] ||
      rows.some(
        ([date, v], j) =>
          !Number.isFinite(v) ||
          !/^\d{4}-\d\d-/.test(date) ||
          (j && rows[j - 1][0].slice(0, 7) >= date.slice(0, 7)),
      )
    )
      throw Error('Unexpected coordinates')
    return new Map(rows.map(([date, value]) => [date.slice(0, 7), value]))
  })
  const [a, b] = columns
  const points = [...a]
    .filter(([date]) => b.has(date))
    .map(([date, v]) => [date, b.get(date) - v])
  const differenceK = points.reduce((sum, [, v]) => sum + v, 0) / points.length
  if (
    points.length < plan.minimumMonths ||
    points.length !== result.shared ||
    differenceK !== result.differenceK
  )
    throw Error('EERIE result differs from the imported run')
  return {
    id: 'eerie_compare',
    plan: snapshot.planHash,
    source: hash(series),
    months: points.length,
    from: points[0][0],
    to: points.at(-1)[0],
    differenceK,
    within: Math.abs(differenceK) <= plan.toleranceK,
    points,
  }
}

export function checkOrx() {
  const parameters = {
    metric: 'area',
    threshold: 300,
    zoom: 0,
    window: 'both',
    tolerance: 1,
  }
  const result = evaluate(parameters)
  const proof = readProof(result)
  if (!proof) throw Error('No matching ORX replay receipt')
  return {
    id: 'orx_check',
    replay: proof.run,
    commit: proof.commit,
    output: hash(result),
    matched: result.total,
    passed: result.passed,
    worst: proof.worst,
  }
}
const definitions = [
  [
    'datasets',
    'Search the indexed DKRZ cloud by dataset ID, model, experiment, grid or frequency.',
    async ({ question }) => (await import('./eerie.mjs')).datasets(question),
  ],
  [
    'orx_check',
    'Recompute the pinned ICON R2 comparison for checking an OpenResearch receipt.',
    checkOrx,
  ],
  [
    'eerie_compare',
    'Align EERIE monthly global temperatures and recompute member 3 minus member 2.',
    () => {
      const { points, ...summary } = compareEerie()
      return summary
    },
  ],
]
async function serve() {
  let ready = false
  for await (const line of createInterface({ input: process.stdin })) {
    let id = null
    try {
      const msg = JSON.parse(line)
      if (msg.id == null) continue
      id = msg.id
      const result = (value) =>
        console.log(JSON.stringify({ jsonrpc: '2.0', id, result: value }))
      if (msg.method === 'initialize') {
        ready = true
        result({
          protocolVersion: '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: { name: 'indra', version: '1.0.0' },
        })
      } else if (msg.method === 'ping') result({})
      else if (!ready) throw Error()
      else if (msg.method === 'tools/list')
        result({
          tools: definitions.map(([name, description]) => ({
            name,
            description,
            inputSchema: {
              type: 'object',
              properties:
                name === 'datasets'
                  ? { question: { type: 'string', maxLength: 300 } }
                  : {},
              required: name === 'datasets' ? ['question'] : [],
              additionalProperties: false,
            },
            annotations: { readOnlyHint: true },
          })),
        })
      else if (msg.method === 'tools/call') {
        const tool = definitions.find(([name]) => name === msg.params.name)
        const args = msg.params.arguments ?? {}
        if (
          !tool ||
          (tool[0] === 'datasets'
            ? Object.keys(args).length !== 1 ||
              typeof args.question !== 'string' ||
              args.question.length > 300
            : Object.keys(args).length !== 0)
        )
          throw Error()
        result({
          content: [
            { type: 'text', text: JSON.stringify(await tool[2](args)) },
          ],
        })
      } else throw Error()
    } catch {
      console.log(
        JSON.stringify({
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: 'Research check unavailable' },
        }),
      )
    }
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  await serve()
