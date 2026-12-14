// A standalone OpenAPI surface. Deliberately does not load the workspace or accept write operations.
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { evaluate, hash, source, version } from './science.mjs'

const parameters = {
  mean: {
    metric: 'mean',
    threshold: 300,
    zoom: 0,
    window: 'both',
    tolerance: 0.001,
  },
  area: {
    metric: 'area',
    threshold: 300,
    zoom: 0,
    window: 'both',
    tolerance: 1,
  },
}
const base = {
  openapi: '3.1.0',
  info: {
    title: 'Indra · public ICON pilot',
    version: '1.0.0',
    description:
      'Read two reproducible diagnostics on public simulated temperature fields.',
  },
  paths: {
    '/icon/{metric}': {
      get: {
        operationId: 'indra_icon_comparison',
        summary: 'Compare global mean or hot area on a coarser ICON grid',
        description:
          'Use mean for global mean temperature in K. Use area for the proportion of the globe above 300 K, in percentage points. Returns the archived test scope and measured error.',
        parameters: [
          {
            name: 'metric',
            in: 'path',
            required: true,
            schema: { type: 'string', enum: ['mean', 'area'] },
          },
        ],
        responses: {
          200: {
            description: 'Recalculated comparison',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    metric: { type: 'string' },
                    passed: { type: 'integer' },
                    total: { type: 'integer' },
                    maxAbsDifference: { type: 'number' },
                    unit: { type: 'string' },
                    verdict: { type: 'string' },
                    scope: { type: 'string' },
                    tolerance: { type: 'number' },
                    citation: { type: 'string' },
                    input: { type: 'string' },
                    method: { type: 'string' },
                    output: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
}
export function publicTools() {
  return createServer((req, res) => {
    const url = 'http://127.0.0.1:' + req.socket.localPort
    function send(data, code = 200) {
      res.writeHead(code, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      })
      res.end(JSON.stringify(data))
    }
    if (req.method !== 'GET') return send({ error: 'Read-only' }, 405)
    const path = new URL(req.url, url).pathname
    if (path === '/openapi.json') return send({ ...base, servers: [{ url }] })
    const metric = path.match(/^\/icon\/(mean|area)$/)?.[1]
    if (!metric)
      return send({ error: 'Use /openapi.json to list public tools.' }, 404)
    const p = parameters[metric]
    const result = evaluate(p)
    const { passed, total, maxAbsDifference, verdict } = result
    send({
      metric,
      unit: metric === 'mean' ? 'K' : 'percentage points',
      passed,
      total,
      maxAbsDifference,
      verdict,
      tolerance: p.tolerance,
      scope:
        'ICON d3hp003 · daily means at 2 m · HEALPix zoom 0 vs 3 · two 32-day windows in 2020. One simulation. No observations.',
      citation:
        'Wieners, Giorgietta and Tibrewal · MPI-M · Digital Earths · CC BY 4.0 · https://doi.org/10.1186/s40645-024-00668-1',
      input: source,
      method: version,
      output: hash(result),
    })
  })
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const port = Number(process.env.INDRA_TOOLS_PORT || 4320)
  publicTools().listen(port, '127.0.0.1', () =>
    console.log(
      'Read-only ICON tools at http://127.0.0.1:' + port + '/openapi.json',
    ),
  )
}
