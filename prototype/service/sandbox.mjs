import { createServer } from 'node:http'
import { experiment } from './experiment.mjs'

// Internal Docker network only. The researcher receives a protocol ID, never
// project state, accounts, questions, credentials or user-supplied code.
createServer((req, res) => {
  if (req.method !== 'GET' || !['/eerie', '/icon', '/health'].includes(req.url))
    return res.writeHead(404).end()
  try {
    const body =
      req.url === '/health' ? { ready: true } : experiment(req.url.slice(1))
    res
      .writeHead(200, { 'Content-Type': 'application/json' })
      .end(JSON.stringify(body))
  } catch {
    res.writeHead(500).end()
  }
}).listen(7800, '0.0.0.0')
