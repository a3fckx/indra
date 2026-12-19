import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { browserListener } from '../service/browser.mjs'
import { directory } from '../service/directory.mjs'

function fixture(t, seats = 2, initializeProfile) {
  const dir = mkdtempSync(join(tmpdir(), 'indra-registration-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const owner = 'host@example.org'
  const file = join(dir, 'study.json')
  const registry = directory(file, owner)
  const workspace = registry.change(owner, {
    action: 'workspace',
    name: 'Friends',
  }).id
  const origin = 'https://example.org'
  let sync = 0
  const handler = browserListener({
    registry,
    seats,
    initializeProfile,
    web: {
      origin,
      authenticate: async (req) =>
        req.identity
          ? { login: req.identity, workspace, expires: Date.now() / 1000 + 60 }
          : null,
    },
    asset: (file) => ({ data: file }),
    syncProjects: () => sync++,
    serve(req, res, remote, guest) {
      res.writeHead(200, {})
      res.end({
        path: req.url,
        view: registry.view(guest.login, undefined, guest.workspace),
      })
    },
  })
  async function request(url, identity, body, site = origin) {
    const req = Object.assign(body ? [body] : [], {
      url,
      identity,
      method: body ? 'POST' : 'GET',
      headers: {
        host: 'example.org',
        origin: site,
        'content-type': 'application/x-www-form-urlencoded',
      },
    })
    const result = {}
    await handler(req, {
      writeHead(status, headers) {
        Object.assign(result, { status, headers })
      },
      end(data) {
        result.data = data
      },
    })
    return result
  }
  return { owner, workspace, registry, file, request, count: () => sync }
}
const a = 'first@example.org',
  b = 'second@example.org',
  accept = 'accept=demo'
test('Anonymous visitors see packaged examples and existing project links still require sign-in', async (t) => {
  const { request } = fixture(t)
  assert.equal((await request('/')).data, 'discover-public.html')
  assert.equal((await request('/discover.js')).data, 'discover.js')
  assert.equal(
    (await request('/?project=old')).headers.Location,
    '/app/?project=old',
  )
  assert.equal((await request('/app/')).status, 403)
  assert.equal((await request('/app/signup', null, accept)).status, 403)
  assert.equal((await request('/directory')).status, 404)
  assert.equal((await request('/app/directory')).status, 403)
})
test('Registration requires consent and creates one isolated project for each verified account', async (t) => {
  const { owner, workspace, registry, file, request, count } = fixture(t)
  assert.equal((await request('/app/', a)).data, 'signup.html')
  assert.equal(registry.view(a), null)
  assert.equal(
    (await request('/app/signup', a, accept, 'https://elsewhere.example'))
      .status,
    403,
  )
  assert.equal((await request('/app/signup', a, 'accept=no')).status, 403)
  assert.equal(count(), 0)
  for (const email of [a, a, b])
    assert.equal(
      (await request('/app/signup', email, accept)).headers.Location,
      '/app/',
    )
  assert.equal(count(), 2)
  const active = registry.view(a).active
  assert.equal(registry.view(a, workspace), null)
  assert.equal(registry.view(b, active), null)
  assert.equal(registry.view(a).workspaces.length, 1)
  assert.equal(directory(file, owner).view(a).active, active)
  assert.equal(
    (await request('/app/graphql?project=' + active, a)).data.path,
    '/graphql?project=' + active,
  )
  assert.equal(
    (await request('/app/', 'third@example.org')).data,
    'unavailable.html',
  )
  assert.throws(() =>
    registry.change(a, { action: 'add', workspace: active, name: b }),
  )
  registry.change(owner, { action: 'suspendDemo', workspace, name: a })
  assert.equal((await request('/app/signup', a, accept)).status, 403)
  assert.equal(registry.view(a), null)
})
test('Invitations open their workspace directly and signups can be closed independently', async (t) => {
  const { owner, workspace, registry, request, count } = fixture(t, 0)
  registry.change(owner, { action: 'add', workspace, name: a })
  assert.equal((await request('/app/', a)).data.view.active, workspace)
  assert.equal((await request('/app/signup', b, accept)).status, 403)
  assert.equal(count(), 0)
})

test('registration creates personal starters once for the verified member only', async (t) => {
  const calls = []
  const { request, registry } = fixture(t, 2, (...args) => calls.push(args))
  assert.equal(
    (await request('/app/signup', a, accept + '&focus=other')).status,
    403,
  )
  assert.equal(
    (await request('/app/signup', a, accept + '&focus=icon&focus=map')).status,
    403,
  )
  assert.equal(
    (await request('/app/signup', a, accept + '&user=other')).status,
    403,
  )
  const input = 'focus=icon&purpose=paper&orcid=0000-0002-1825-0097&' + accept
  assert.equal((await request('/app/signup', a, input)).status, 303)
  await request('/app/signup', a, accept)
  assert.deepEqual(calls, [
    [
      a,
      registry.view(a).active,
      { focus: 'icon', purpose: 'paper', orcid: '0000-0002-1825-0097' },
    ],
  ])
})
