import { harness } from './harness.mjs'
import { networkInterfaces } from 'node:os'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { resolve, extname } from 'node:path'
import { readFileSync } from 'node:fs'
import { portable } from './portable.mjs'
import { workspace } from './workspace.mjs'
import { read } from './science.mjs'

const dir = fileURLToPath(new URL('../', import.meta.url))
const dist = resolve(process.env.INDRA_UI_DIR || dir + 'dist')
const db = workspace(process.env.INDRA_STORE || dir + '.indra/state.json')
const port = Number(process.env.PORT || 4317)
const files = {
  'daily.csv': '../../research/icon/daily.csv',
  'inputs.json': '../../research/icon/inputs.json',
  'protocol.md': '../../research/icon/README.md',
  'science.mjs': 'science.mjs',
  'check.py': '../../research/icon/check.py',
  'capability-profile.schema.json':
    '../../schema/capability-profile.schema.json',
  'evidence.schema.json': '../../schema/evidence.schema.json',
  'icon.f32': 'icon.f32',
}
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.csv': 'text/csv',
  '.f32': 'application/octet-stream',
}
const clients = new Set()
function inform() {
  for (const client of clients) client.write('data: refresh\n\n')
}
const replay = harness(inform, db.root.paused)
setInterval(() => {
  const before = db.root.activity().at(-1)?.cursor
  if (db.scan()) inform()
  db.tick()
  void db.pump(inform)
  void db.federate(inform)
  if (before !== db.root.activity().at(-1)?.cursor) inform()
}, 1000)
const serve = async (req, res) => {
  const send = (data, status = 200, type = 'application/json') => {
    res.writeHead(status, {
      'Content-Type': type + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy':
        "default-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; frame-src https://huggingface.co/datasets/tdiggelm/climate_fever/embed/ https://major-tom-climate-globe.static.hf.space; base-uri 'none'; form-action 'self'",
      'Cross-Origin-Resource-Policy': 'same-origin',
    })
    res.end(Buffer.isBuffer(data) ? data : JSON.stringify(data))
  }
  const host = req.headers.host
  if (
    !['127.0.0.1:' + port, 'localhost:' + port].includes(host) ||
    (req.headers.origin && req.headers.origin !== 'http://' + host)
  )
    return send('Local requests only', 403)
  try {
    const { pathname } = new URL(req.url, 'http://' + host)
    if (pathname === '/orx/replay') {
      if (req.method === 'GET') return send(replay.status())
      if (
        req.method !== 'POST' ||
        req.headers.origin !== 'http://' + host ||
        req.headers['x-indra-action'] !== 'approve-local-r2'
      )
        return send('Use the local approval control', 403)
      return send(replay.start(), 202)
    }
    if (pathname === '/graphql' && req.method === 'POST') {
      if (!req.headers['content-type']?.startsWith('application/json'))
        return send('Expected JSON', 415)
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body += chunk
        if (body.length > 64000) return send('Too large', 413)
      }
      const { query, variables } = JSON.parse(body)
      const result = await db.query(query, variables)
      if (/\bmutation\b/.test(query)) inform()
      return send(result)
    }
    if (req.method !== 'GET') return send('Invalid method', 405)
    if (pathname === '/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
      })
      clients.add(res)
      res.write(': connected\n\n')
      res.on('close', () => clients.delete(res))
      return
    }
    const [, area, id] = pathname.split('/')
    if (area === 'files' && Object.hasOwn(files, id))
      return send(read(files[id]), 200, types[extname(id)] || 'text/plain')
    if (area === 'replay' && /^R[0-9]+\.py$/.test(id)) {
      const run = db.run(id.slice(0, -3))
      if (!run.receipt) return send('No results', 404)
      const file = portable(run)
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="Indra-' + id + '"',
      )
      return send(file, 200, 'text/plain')
    }
    if (area === 'results' || area === 'receipts') {
      const { receipt, passed, total, maxAbsDifference, verdict, rows } =
        db.run(id)
      if (!receipt) return send('No results', 404)
      return send(
        area === 'receipts'
          ? receipt
          : { passed, total, maxAbsDifference, verdict, rows },
      )
    }
    const path = resolve(
      dist,
      pathname === '/' ? 'index.html' : pathname.slice(1),
    )
    if (!path.startsWith(dist + '/')) return send('Invalid path', 400)
    send(readFileSync(path), 200, types[extname(path)] || 'text/plain')
  } catch (e) {
    send(
      { error: e.code === 'ENOENT' ? 'File not found' : e.message },
      e.code === 'ENOENT' ? 404 : 400,
    )
  }
}
// Peers and the inference service share no listening interface with GraphQL.
if (process.env.INDRA_DOCKER === '1') {
  const edge = networkInterfaces().indra0?.find((a) => a.family === 'IPv4')
  if (!edge) throw Error('Missing dedicated workspace interface')
  createServer(serve).listen(port, edge.address)
}
createServer(serve).listen(port, '127.0.0.1', () =>
  console.log('Indra listening at http://127.0.0.1:' + port),
)

for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    db.stop()
    process.exit(0)
  })
