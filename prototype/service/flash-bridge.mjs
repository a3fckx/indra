import { executeCell, closeKernels } from './kernel-host.mjs'
import { accounts, routeFor, resolveAccount } from './console-accounts.mjs'
import { localVectors } from './encoder.mjs'
// The Mac's OpenCode process owns provider login. The app only gets an
// Indra-specific bridge key. No user-supplied paths, models or tools.
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { compile, load } from './bundle.mjs'
import { runAgent } from './opencode.mjs'
import { flash, route } from './inference.mjs'
import { hash } from './science.mjs'

const base = join(homedir(), '.local/share/indra/flash')
const key = readFileSync(join(base, 'bridge.key'), 'utf8').trim()
if (!/^[a-f0-9]{64}$/.test(key) || !route.hosted || process.env.INDRA_DOCKER)
  throw Error('Check Indra Flash configuration')
const roles = compile(load()).roles
const allowed = new Set([...roles.map((r) => r.id), 'chat', 'actions'])
const active = new Set()
const server = createServer(async (req, res) => {
  const streaming = req.headers.accept === 'application/x-ndjson'
  const frame = (value) => {
    if (res.destroyed || res.writableEnded) return
    if (!res.headersSent)
      res.writeHead(200, {
        'content-type': 'application/x-ndjson',
        'cache-control': 'no-store',
      })
    res.write(JSON.stringify(value) + '\n')
  }
  const reply = (status, data) => {
    if (streaming && (res.headersSent || status === 200)) {
      frame(status === 200 ? { result: data } : data)
      return res.end()
    }
    if (res.destroyed) return
    res.writeHead(status, {
      'content-type': 'application/json',
      'cache-control': 'no-store',
    })
    res.end(JSON.stringify(data))
  }
  if (
    req.headers.authorization !== 'Bearer ' + key ||
    req.headers.origin ||
    req.method !== 'POST' ||
    !['/turn', '/embed', '/account', '/python'].includes(req.url)
  )
    return reply(403, {})
  if (req.url === '/python') {
    const abort = new AbortController()
    res.on('close', () => abort.abort())
    try {
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body += chunk
        if (body.length > 2600000) return reply(413, {})
      }
      return reply(200, await executeCell(JSON.parse(body), abort.signal))
    } catch (e) {
      return reply(503, {
        error: /^Python (stopped|is busy|reached|cancelled)/.test(e.message)
          ? e.message
          : 'Python is unavailable. Check the kernel image.',
      })
    }
  }
  if (req.url === '/account') {
    try {
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body += chunk
        if (body.length > 512) return reply(413, {})
      }
      const { workspace, actor, consent } = JSON.parse(body)
      if (!/^[a-f0-9]{64}$/.test(actor)) return reply(400, {})
      return reply(200, {
        route: routeFor(accounts(workspace).users[actor], consent),
      })
    } catch {
      return reply(503, {})
    }
  }
  if (req.url === '/embed') {
    try {
      const abort = new AbortController()
      res.on('close', () => abort.abort())
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body += chunk
        if (body.length > 300000) return reply(413, {})
      }
      return reply(200, {
        data: await localVectors(JSON.parse(body).texts, abort.signal),
      })
    } catch {
      return reply(503, {})
    }
  }
  let job, project, identity
  try {
    let body = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      body += chunk
      if (body.length > 1500000) return reply(413, {})
    }
    ;({ job, project, identity } = JSON.parse(body))
    if (
      !/^[a-f0-9]{64}$/.test(project) ||
      typeof project !== 'string' ||
      !allowed.has(job.role) ||
      job.model !== flash ||
      !!job.conversation !== (job.role === 'chat') ||
      typeof job.prompt !== 'string' ||
      job.prompt.length > 30000 ||
      !/^I\d+$/.test(job.threadId) ||
      job.search?.hits?.some(
        (h) => h.check && !['eerie_compare', 'orx_check'].includes(h.check),
      )
    )
      return reply(400, {})
  } catch {
    return reply(400, {})
  }
  if (active.has(project)) return reply(409, {})
  active.add(project)
  const abort = new AbortController()
  res.on('close', () => abort.abort())
  try {
    const account = resolveAccount(identity)
    const projectDir = join(base, 'projects', project)
    const dir = account ? join(projectDir, account.scope) : projectDir
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    // A session must have been created here for this exact chat and role.
    const receipt = (id) => join(dir, hash([id, job.threadId, job.role]))
    // First turn after linking starts fresh instead of loading the host session.
    if (account && job.session && !existsSync(receipt(job.session)))
      job.session = null
    if (
      job.session &&
      (!/^ses_[a-zA-Z0-9]+$/.test(job.session) ||
        !existsSync(receipt(job.session)))
    )
      return reply(400, { error: 'Unknown Indra session' })
    const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(115000)])
    const result = await runAgent(
      job,
      join(dir, 'study'),
      signal,
      roles,
      streaming ? (progress) => frame({ progress }) : undefined,
      account?.key,
    )
    if (result.session)
      writeFileSync(receipt(result.session), '', { mode: 0o600 })
    reply(200, result)
  } catch (err) {
    const reason = err.message.startsWith('OpenCode')
      ? err.message
      : 'Indra could not complete the Flash turn.'
    reply(502, { error: reason })
  } finally {
    active.delete(project)
  }
})
process.once('SIGTERM', () => {
  closeKernels()
  server.close()
  setTimeout(() => process.exit(0), 1500).unref()
})
server.listen(4336, '127.0.0.1')
