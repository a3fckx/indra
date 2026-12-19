import { pythonBundle } from './climate/bundle.mjs'
import { workflowDownload } from './project-workflow.mjs'
import { calculateGrid } from './grid.mjs'
import { researchProfiles } from './research-profile.mjs'
import { publicRuns } from './public-runs.mjs'
import { browserListener } from './browser.mjs'
import { modelAccounts } from './model-account.mjs'
import { demoLimit, reserveTurn } from './demo.mjs'
import { browserAccess } from './guest.mjs'
import { workspaceGallery } from './discover-view.mjs'
import { directory } from './directory.mjs'
import { harness } from './harness.mjs'
import { networkInterfaces } from 'node:os'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { resolve, extname } from 'node:path'
import { readFileSync } from 'node:fs'
import { portable } from './portable.mjs'
import { hostedCell } from './python.mjs'
import { workspace } from './workspace.mjs'
import { read, hash } from './science.mjs'
import { tailnetAccess } from './tailnet.mjs'

const dir = fileURLToPath(new URL('../', import.meta.url))
const dist = resolve(process.env.INDRA_UI_DIR || dir + 'dist')
const store = process.env.INDRA_STORE || dir + '.indra/state.json'
const owner = process.env.INDRA_OWNER || 'Local researcher'
const registry = directory(store, owner, process.env.INDRA_IMPORT === '1')
const web = browserAccess(process.env)
const sessions = new Map()
const publicCatalogue = publicRuns()
function syncProjects() {
  for (const [id, path, options] of registry.paths()) {
    if (sessions.has(id)) continue
    const models = modelAccounts(path + '.models.json')
    const db = workspace(path, undefined, {
      models,
      ...options,
      projectId: id,
      publicFetch: process.env.INDRA_PUBLIC_SEARCH === '1' ? fetch : null,
      kernel:
        process.env.INDRA_KERNEL === '1'
          ? process.env.INDRA_DOCKER === '1'
            ? hostedCell
            : async (...args) =>
                (await import('./kernel-host.mjs')).executeCell(...args)
          : null,
      canPython: (login) => {
        const view = registry.view(login, id)
        const personal = view?.workspaces.find((w) =>
          w.projects.some((p) => p.id === id),
        )
        return (
          !!personal &&
          (!personal.sponsor ||
            view.workspaces.some((w) => w.id === personal.sponsor))
        )
      },
      workspaceId: options.demo ? undefined : options.workspaceId,
      consentFor: registry.consentFor,
      reserveTurn: (login) => reserveTurn(sessions, login),
      canRun: (user) => !!registry.view(user, id),
      directoryFor: (user) => registry.view(user, id),
      canApprovePlugin: (user) => {
        const space = registry
          .view(user, id)
          ?.workspaces.find((w) => w.projects.some((p) => p.id === id))
        return !!space && space.members[0] === user
      },
    })
    const clients = new Map()
    let current = null
    function inform(update) {
      if (update?.stage) current = update
      if (
        current &&
        !db.root
          .turns()
          .some((t) => t.id === current.id && t.state === 'RUNNING')
      )
        current = null
      const payload =
        update?.stage && current
          ? 'event: turn\ndata: ' + JSON.stringify(current) + '\n\n'
          : 'data: refresh\n\n'

      for (const [client, user] of clients) {
        if (!registry.view(user, id))
          client.end('event: revoked\ndata: closed\n\n')
        else client.write(payload)
      }
    }
    sessions.set(id, {
      path,
      profiles: researchProfiles(path + '.researchers.json'),
      demo: options.demo,
      models,
      db,
      clients,
      stream: () => current,
      inform,
      replay: harness(inform, db.root.paused),
    })
  }
}
syncProjects()
const port = Number(process.env.PORT || 4317)
const tailnet = tailnetAccess(process.env)
const files = {
  'dkrz.json': 'dkrz.json',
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
  '.webmanifest': 'application/manifest+json',
  '.csv': 'text/csv',
  '.f32': 'application/octet-stream',
}
setInterval(() => {
  for (const { db, inform } of sessions.values()) {
    const before = db.root.activity().at(-1)?.cursor
    if (db.scan()) inform()
    db.tick()
    void db.pump(inform)
    void db.federate(inform)
    if (before !== db.root.activity().at(-1)?.cursor) inform()
  }
}, 1000)
const serve = async (req, res, remote = false, guest = null) => {
  const send = (data, status = 200, type = 'application/json') => {
    res.writeHead(status, {
      'Content-Type': type + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy':
        "default-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'self'; frame-src 'self' https://huggingface.co/datasets/tdiggelm/climate_fever/embed/ https://major-tom-climate-globe.static.hf.space; base-uri 'none'; form-action 'self'",
      'Cross-Origin-Resource-Policy': 'same-origin',
    })
    res.end(Buffer.isBuffer(data) ? data : JSON.stringify(data))
  }
  const host = req.headers.host
  const origin = (remote || guest ? 'https://' : 'http://') + host
  if (!guest && remote) {
    if (!tailnet?.allows(req)) return send('Private workspace', 403)
  } else if (
    !guest &&
    (!['127.0.0.1:' + port, 'localhost:' + port].includes(host) ||
      (req.headers.origin && req.headers.origin !== origin))
  )
    return send('Local requests only', 403)
  try {
    const url = new URL(req.url, 'http://' + host)
    // The Mac relay constructs this prefix and identity. Its upstream port
    // is published on host loopback only, just like the native CLI.
    const relayed = url.pathname.startsWith('/__relay/')
    if (relayed && (guest || !process.env.INDRA_OWNER))
      return send('Relay disabled', 403)
    const user = guest
      ? guest.login
      : relayed
        ? req.headers['x-indra-login']
        : owner
    const pathname = relayed
      ? url.pathname.slice('/__relay'.length)
      : url.pathname
    const selected =
      url.searchParams.get('project') ??
      (!relayed && !guest ? 'pilot' : undefined)
    const context = registry.view(user, selected, guest?.workspace)
    if (!context && guest && ['/', '/discover.html'].includes(pathname)) {
      const available =
        selected && registry.view(user, undefined, guest.workspace)
      return send(
        readFileSync(
          resolve(dist, available ? 'choose-project.html' : 'invite.html'),
        ),
        403,
        'text/html',
      )
    }
    if (!context) return send('No access to this project', 403)
    context.home =
      relayed || guest ? context.workspaces[0].projects[0].id : 'pilot'
    if (
      (guest || (relayed && user !== owner)) &&
      pathname === '/' &&
      !selected
    ) {
      res.writeHead(302, {
        Location: (guest ? '/app/' : '/') + '?project=' + context.active,
        'Cache-Control': 'no-store',
      })
      return res.end()
    }
    const { db, replay, clients, inform, demo } = sessions.get(context.active)
    if (demo) context.demo = demoLimit(sessions, user)
    const { profiles } = sessions.get(context.active)
    if (
      req.method === 'GET' &&
      /^\/public-(?:projects|runs)(?:\/[a-zA-Z0-9_.-]{1,96})?$/.test(pathname)
    ) {
      try {
        return send(
          await publicCatalogue(
            pathname.split('/')[2],
            pathname.startsWith('/public-projects'),
          ),
        )
      } catch {
        return send(
          { error: 'Public GEMS metadata unavailable. Try again later.' },
          503,
        )
      }
    }
    if (
      req.method === 'GET' &&
      /^\/workflow\/A\d+\/[a-f0-9]{64}$/.test(pathname)
    ) {
      const [, , id, digest] = pathname.split('/')
      try {
        const zip = workflowDownload(
          db,
          sessions.get(context.active).path,
          id,
          digest,
        )
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="indra-workflow-' + id + '.zip"',
        )
        return send(zip, 200, 'application/zip')
      } catch {
        return send('Workflow unavailable for this project or version', 404)
      }
    }
    if (req.method === 'GET' && /^\/python-bundle\/A\d+$/.test(pathname)) {
      const id = pathname.split('/')[2]
      try {
        const zip = pythonBundle(db.root.pythonArtifact({ id }))
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="indra-' + id + '.zip"',
        )
        return send(Buffer.from(zip), 200, 'application/zip')
      } catch {
        return send(
          'Python inputs unavailable for this project or version',
          404,
        )
      }
    }
    if (req.method === 'GET' && /^\/grid-input\/[a-f0-9]{64}$/.test(pathname)) {
      const output = pathname.split('/')[2]
      const receipt = db.root
        .turns()
        .find(
          (j) =>
            j.state === 'COMPLETE' &&
            j.figure?.plan.kind === 'grid' &&
            j.figure.output === output,
        )?.figure
      if (!receipt) return send('Figure unavailable in this project', 404)
      try {
        const result = calculateGrid(receipt)
        if (
          result.fields.output !== output ||
          result.fields.inputDigest !== receipt.inputDigest
        )
          throw Error()
        return send(result.inputs, 200, 'application/octet-stream')
      } catch {
        return send('Grid input verification failed', 409)
      }
    }
    if (pathname === '/research-profile') {
      if (req.method === 'GET') return send(profiles.status(user))
      if (
        req.method !== 'POST' ||
        req.headers.origin !== origin ||
        !req.headers['content-type']?.startsWith('application/json')
      )
        return send({ error: 'Use your research profile in Indra.' }, 403)
      let body = ''
      for await (const chunk of req) {
        body += chunk
        if (body.length > 1024)
          return send({ error: 'Request too large.' }, 413)
      }
      let input
      try {
        input = JSON.parse(body)
      } catch {
        return send({ error: 'Invalid profile request.' }, 400)
      }
      const allowed = () =>
        (!guest || guest.expires > Date.now() / 1000) &&
        !!registry.view(user, context.active, guest?.workspace)
      try {
        const result = await profiles.update(user, input, allowed)
        if (!allowed()) return send({ error: 'Project access ended.' }, 403)
        return send(result)
      } catch (error) {
        return send(
          {
            error: error.code
              ? 'Could not update this profile.'
              : error.message,
          },
          400,
        )
      }
    }
    if (pathname === '/model-account') {
      const { models } = sessions.get(context.active)
      if (req.method === 'GET') return send(models.status(user))
      if (
        req.method !== 'POST' ||
        req.headers.origin !== origin ||
        !req.headers['content-type']?.startsWith('application/json')
      )
        return send({ error: 'Use model settings in Indra.' }, 403)
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body += chunk
        if (body.length > 2048)
          return send({ error: 'Request too large.' }, 413)
      }
      let input
      try {
        input = JSON.parse(body)
      } catch {
        return send({ error: 'Invalid model settings.' }, 400)
      }
      if (!input || typeof input !== 'object')
        return send({ error: 'Invalid model settings.' }, 400)
      if (input.action === 'signout') {
        for (const session of sessions.values()) {
          session.models.forget(user)
          session.profiles.forget(user)
        }
        return send({ ok: true })
      }
      try {
        const result = await models.update(
          user,
          input,
          () => !!registry.view(user, context.active, guest?.workspace),
        )
        if (input.action !== 'check') inform()
        return send(result)
      } catch (error) {
        return send({ error: error.message }, 400)
      }
    }
    if (pathname === '/directory' && req.method === 'GET') {
      context.seed = profiles.seed(
        user,
        db.root.myProfile({}, { user }),
        db.root.turns(),
        db.root.archivedChats({}, { user }),
      )
      if (guest) context.browserSession = true
      context.shareOrigin = guest
        ? web.origin + '/app'
        : process.env.INDRA_SHARE_ORIGIN
      if (web)
        context.workspaces = context.workspaces.map((s) =>
          s.id === web.workspace || s.sponsor === web.workspace
            ? { ...s, browserOrigin: web.origin + '/app' }
            : s,
        )
      return send(context)
    }
    if (pathname === '/console/account' && req.method === 'GET') {
      if (demo || user === owner)
        return send('Choose a shared workspace as a collaborator', 403)
      if (process.env.INDRA_DOCKER !== '1') return send({ route: 'host' })
      const workspace = context.workspaces.find((w) =>
        w.projects.some((p) => p.id === context.active),
      ).id
      const result = await fetch('http://host.docker.internal:4336/account', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(4000),
        headers: {
          authorization:
            'Bearer ' + readFileSync('/run/secrets/flash', 'utf8').trim(),
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          workspace,
          actor: hash([workspace, user]),
          consent: registry.consentFor(workspace, user),
        }),
      })
      if (!result.ok) return send('Account status unavailable', 503)
      const { route } = await result.json()
      return send({ route })
    }
    if (pathname === '/console/usage') return send({ connected: false })
    if (pathname === '/orx/replay') {
      if (user !== owner) return send('Host access required', 403)
      if (req.method === 'GET') return send(replay.status())
      if (
        req.method !== 'POST' ||
        req.headers.origin !== origin ||
        req.headers['x-indra-action'] !== 'approve-local-r2'
      )
        return send('Use the local approval control', 403)
      return send(replay.start(), 202)
    }
    if (
      ['/graphql', '/directory'].includes(pathname) &&
      req.method === 'POST'
    ) {
      if (!req.headers['content-type']?.startsWith('application/json'))
        return send('Expected JSON', 415)
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body += chunk
        if (body.length > 64000) return send('Too large', 413)
      }
      if (pathname === '/directory') {
        if (req.headers.origin !== origin)
          return send('Use the workspace controls', 403)
        const input = JSON.parse(body)
        const target = context.workspaces.find((w) => w.id === input.workspace)
        if (
          input.action === 'console' &&
          (!target?.projects.some((p) => p.id === context.active) || demo)
        )
          return send('Choose the shared workspace', 403)
        if (
          guest &&
          (!target ||
            ![
              'add',
              'demo',
              'personal',
              'archive',
              'restore',
              'console',
            ].includes(input.action))
        )
          return send('Choose an available project action', 403)
        if (
          ['demo', 'personal', 'suspendDemo', 'restoreDemo'].includes(
            input.action,
          ) &&
          (!web || (target?.sponsor || target?.id) !== web.workspace)
        )
          return send('Choose the browser workspace', 403)
        if (
          web &&
          input.workspace === web.workspace &&
          ['demo', 'add'].includes(input.action)
        ) {
          if (
            typeof input.name !== 'string' ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.name.trim())
          )
            return send('Enter a sign-in email address', 400)
          input.name = input.name.trim().toLowerCase()
        }
        const result = registry.change(user, input)
        syncProjects()
        for (const [id, session] of sessions) {
          session.models.revokeMissing((login) => !!registry.view(login, id))
          session.profiles.revokeMissing((login) => !!registry.view(login, id))
          session.inform()
        }
        return send(result)
      }
      if (!registry.view(user, context.active))
        return send('Access revoked', 403)
      const { query, variables } = JSON.parse(body)
      const result = await db.query(query, variables, { user })
      if (/\bmutation\b/.test(query)) {
        inform()
        // Let a foreground chart start without waiting for the next clock tick.
        // The same workspace pump enforces queue order, pause and concurrency.
        const next = db.root.turns().find((t) => t.state === 'QUEUED')
        if (next?.conversation && !next.goalId)
          setImmediate(() => {
            void db.pump(inform).catch((e) => console.error('Chat queue', e))
          })
      }
      return send(result)
    }
    if (req.method !== 'GET') return send('Invalid method', 405)
    if (pathname === '/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
      })
      clients.set(res, user)
      res.write(': connected\n\n')
      const current = sessions.get(context.active).stream()
      if (current)
        res.write('event: turn\ndata: ' + JSON.stringify(current) + '\n\n')
      const expiry =
        guest &&
        setTimeout(
          () => res.end(),
          Math.min(2147483647, guest.expires * 1000 - Date.now()),
        )
      res.on('close', () => {
        clearTimeout(expiry)
        clients.delete(res)
      })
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
    if (pathname === '/discover.html')
      return send(
        Buffer.from(workspaceGallery(readFileSync(path, 'utf8'), context)),
        200,
        'text/html',
      )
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
  if (web)
    createServer(
      browserListener({
        web,
        registry,
        syncProjects,
        initializeProfile: (user, project, choices) =>
          sessions.get(project).profiles.initialize(user, choices),
        serve,
        seats: Number(process.env.INDRA_PUBLIC_DEMOS || 0),
        asset(file) {
          return {
            data: readFileSync(resolve(dist, file)),
            type: types[extname(file)] || 'text/plain',
          }
        },
      }),
    ).listen(4328, edge.address)
}
createServer(serve).listen(port, '127.0.0.1', () =>
  console.log('Indra listening at http://127.0.0.1:' + port),
)
if (tailnet)
  createServer((req, res) => serve(req, res, true)).listen(
    tailnet.port,
    '127.0.0.1',
  )

for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    for (const { db } of sessions.values()) db.stop()
    process.exit(0)
  })
