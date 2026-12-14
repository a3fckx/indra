import { registerStudy } from './dsl/study.mjs'
import { examples } from './dsl/language.mjs'
import { readProof } from './orx-receipt.mjs'
// An isolated OpenCode MCP server for two bounded, reproducible computations.
// No project paths, commands, model input or arbitrary URLs are accepted.
import { serveTools } from './mcp-stdio.mjs'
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
function readOnly(name, description, run, properties = {}) {
  return {
    name,
    description,
    run,
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      properties,
      required: Object.keys(properties),
      additionalProperties: false,
    },
  }
}
const definitions = [
  {
    ...readOnly(
      'study_check',
      'Type-check an Indra climate study without execution. Pass an empty program for example programs, then adapt one and check again. A plan is a proposal only.',
      ({ program }) => (program.trim() ? registerStudy(program) : { examples }),
      { program: { type: 'string', maxLength: 1100 } },
    ),
    failure: (e) => e.message,
  },
  readOnly(
    'datasets',
    'Search the indexed DKRZ cloud by dataset ID, model, experiment, grid or frequency.',
    async ({ question }) => (await import('./eerie.mjs')).datasets(question),
    { question: { type: 'string', maxLength: 300 } },
  ),
  readOnly(
    'orx_check',
    'Recompute the pinned ICON R2 comparison for checking an OpenResearch receipt.',
    checkOrx,
  ),
  readOnly(
    'eerie_compare',
    'Align EERIE monthly global temperatures and recompute member 3 minus member 2.',
    () => {
      const { points, ...summary } = compareEerie()
      return summary
    },
  ),
]
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  await serveTools('indra', definitions)
