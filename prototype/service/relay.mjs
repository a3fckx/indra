import { report } from './console.mjs'
// Mac login service. Forward only Indra requests to the loopback Docker port.
// All project state, inference, peer checks and background work live in Compose.
import { createServer, request } from 'node:http'
import { harness } from './harness.mjs'
import { tailnetAccess } from './tailnet.mjs'

const access = tailnetAccess(process.env)
const owner = process.env.INDRA_TAILNET_LOGIN
const port = Number(process.env.PORT || 4317)
const upstream = 'http://127.0.0.1:4327'
const replay = harness(
  () => {},
  () => false,
)
if (!access) throw Error('Configure Tailscale Serve before starting the relay')

function relay(remote) {
  return createServer(async (req, res) => {
    function send(code, value) {
      res.writeHead(code, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      })
      res.end(JSON.stringify(value))
    }
    const host = req.headers.host
    const origin = (remote ? 'https://' : 'http://') + host
    if (
      remote
        ? !access.authenticated(req)
        : !['127.0.0.1:' + port, 'localhost:' + port].includes(host) ||
          (req.headers.origin !== undefined && req.headers.origin !== origin)
    )
      return send(403, 'Private workspace')
    const login = remote ? req.headers['tailscale-user-login'] : owner
    if (!['GET', 'POST'].includes(req.method) || !req.url.startsWith('/'))
      return send(405, 'Invalid request')
    try {
      const url = new URL(upstream + req.url)
      const path = '/__relay' + url.pathname + url.search
      const headers = { 'x-indra-login': login }
      if (req.headers.origin) headers.origin = upstream
      if (req.headers['content-type'])
        headers['content-type'] = req.headers['content-type']
      if (url.pathname === '/console/usage') {
        if (login !== owner || req.method !== 'GET')
          return send(403, 'Host access required')
        const r = await fetch(upstream + '/__relay/directory' + url.search, {
          headers: { 'x-indra-login': login },
          redirect: 'error',
          signal: AbortSignal.timeout(4000),
        })
        if (!r.ok) return send(403, 'Choose an authorized space')
        const scope = await r.json()
        const space = scope.workspaces.find((w) =>
          w.projects.some((p) => p.id === scope.active),
        )
        if (!space || !scope.owner) return send(403, 'Host access required')
        try {
          return send(200, await report(space))
        } catch {
          return send(502, {
            error:
              'Could not verify Console usage. Check the workspace and Usage Read key on the Mac.',
          })
        }
      }
      if (url.pathname === '/orx/replay' && login === owner) {
        if (req.method === 'GET') return send(200, replay.status())
        if (
          req.headers.origin !== origin ||
          req.headers['x-indra-action'] !== 'approve-local-r2'
        )
          return send(403, 'Use the approval control')
        const check = await fetch(upstream + '/__relay/graphql' + url.search, {
          method: 'POST',
          headers: {
            'x-indra-login': login,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ query: '{paused}' }),
          signal: AbortSignal.timeout(4000),
        })
        if ((await check.json()).data?.paused !== false)
          return send(409, { error: 'Queue paused or unavailable' })
        return send(202, replay.start())
      }
      const proxy = request(
        {
          hostname: '127.0.0.1',
          port: 4327,
          method: req.method,
          path,
          headers,
        },
        (response) => {
          res.writeHead(response.statusCode, response.headers)
          response.on('error', () => res.destroy())
          response.pipe(res)
        },
      )
      proxy.on('error', () => {
        if (res.headersSent) res.destroy()
        else if (!res.destroyed)
          send(503, { error: 'Indra is waiting for Docker' })
      })
      res.on('close', () => proxy.destroy())
      req.pipe(proxy)
    } catch (error) {
      send(503, { error: error.message })
    }
  })
}
relay(false).listen(port, '127.0.0.1')
relay(true).listen(access.port, '127.0.0.1')
