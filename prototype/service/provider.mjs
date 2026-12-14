import { createServer } from 'node:http'
import { readFileSync, appendFileSync } from 'node:fs'
import {
  channel,
  checked,
  exact,
  grants,
  preset,
  skill,
  validateCard,
} from './federation-protocol.mjs'
import { evaluate, hash, now, source } from './science.mjs'
import { verifyRows } from '../plugins/verify-rows.mjs'
const id = process.env.INSTITUTION
checked(Object.hasOwn(grants, id))
const auth = channel(id)
function describe() {
  const screen = JSON.parse(readFileSync('/org/screen.json', 'utf8'))
  checked(exact(screen, 'id name title blocks'))
  const card = {
    ...screen,
    skill: skill(readFileSync('/org/SKILL.md', 'utf8')),
  }
  const verified = validateCard(card, id)
  return { card, revision: verified.revision }
}
const used = new Map()
function execute(request) {
  for (const [key, at] of used) if (Date.now() - at > 60000) used.delete(key)
  const payload = auth.verify('request', request)
  checked(!used.has(request.nonce), 'Duplicate request')
  used.set(request.nonce, Date.now())
  const { card, revision } = describe()
  if (exact(payload, 'action') && payload.action === 'describe') return card
  checked(
    exact(payload, 'action runId revision') &&
      payload.action === grants[id] &&
      revision === payload.revision,
    'Scope or revision denied',
  )
  const parameters = preset(payload.runId)
  const result = evaluate(parameters)
  const check = id === 'cedar' ? verifyRows(parameters, result) : null
  const receipt = {
    id,
    runId: payload.runId,
    action: payload.action,
    revision,
    at: now(),
    source,
    output: hash(result),
    passed: result.passed,
    total: result.total,
    worst: result.maxAbsDifference,
    matched: check?.matched ?? null,
  }
  appendFileSync('/work/receipts.ndjson', JSON.stringify(receipt) + '\n', {
    mode: 0o600,
  })
  return receipt
}
createServer(async (req, res) => {
  const reply = (status, data) => {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    })
    res.end(JSON.stringify(data))
  }
  if (req.url === '/health' && req.method === 'GET') return reply(200, { id })
  if (req.url !== '/v1' || req.method !== 'POST')
    return reply(404, { error: 'No route' })
  try {
    let body = ''
    for await (const part of req) {
      body += part
      checked(body.length < 2048)
    }
    const request = JSON.parse(body)
    const response = execute(request)
    reply(200, auth.sign('response', response, request.nonce))
  } catch {
    reply(403, { error: 'Request or definition rejected' })
  }
}).listen(7600, '0.0.0.0', () => console.log('Serving local organisation', id))
