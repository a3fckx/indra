import { createServer } from 'node:http'
import { experiment } from './experiment.mjs'
import { registerStudy, runStudy } from './dsl/study.mjs'

// The internal researcher accepts either a fixed ID or a bounded, canonical
// graph of whitelisted operations. Recompile independently before reading data.
async function graph(req) {
  let body = ''
  req.setEncoding('utf8')
  for await (const part of req) {
    body += part
    if (body.length > 2048) throw Error('Study too large')
  }
  const input = JSON.parse(body)
  const spec = registerStudy(input.program)
  if (
    input.program !== spec.program ||
    Object.keys(input).length !== 2 ||
    input.plan !== spec.plan
  )
    throw Error('Invalid registration')
  return runStudy(spec.program, spec.plan)
}
createServer(async (req, res) => {
  const dsl = req.method === 'POST' && req.url === '/dsl'
  if (
    !dsl &&
    (req.method !== 'GET' || !['/eerie', '/icon', '/health'].includes(req.url))
  )
    return res.writeHead(404).end()
  try {
    const body = dsl
      ? await graph(req)
      : req.url === '/health'
        ? { ready: true }
        : experiment(req.url.slice(1))
    res
      .writeHead(200, { 'Content-Type': 'application/json' })
      .end(JSON.stringify(body))
  } catch {
    res.writeHead(dsl ? 400 : 500).end()
  }
}).listen(7800, '0.0.0.0')
