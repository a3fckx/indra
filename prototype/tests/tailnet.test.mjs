import test from 'node:test'
import assert from 'node:assert/strict'
import { tailnetAccess } from '../service/tailnet.mjs'

const host = 'mini.example.ts.net:8443'
const env = {
  INDRA_TAILNET_HOST: host,
  INDRA_TAILNET_LOGIN: 'researcher@example.org',
  INDRA_TAILNET_PORT: '4318',
}
const headers = {
  host,
  'x-forwarded-proto': 'https',
  'tailscale-user-login': env.INDRA_TAILNET_LOGIN,
}

test('private hosting requires explicit native configuration', () => {
  assert.equal(tailnetAccess({}), null)
  assert.throws(() => tailnetAccess({ ...env, INDRA_TAILNET_LOGIN: '' }))
  assert.throws(() => tailnetAccess({ ...env, INDRA_DOCKER: '1' }))
  assert.throws(() => tailnetAccess({ ...env, INDRA_TAILNET_PORT: '0' }))
})

test('Serve requires the designated account and same-origin browser writes', () => {
  const { allows } = tailnetAccess(env)
  const check = (method, extra) =>
    allows({ method, headers: { ...headers, ...extra } })
  assert.equal(check('GET'), true)
  assert.equal(check('POST', { origin: 'https://' + host }), true)
  assert.equal(check('POST'), false)
  assert.equal(check('GET', { host: 'localhost:4318' }), false)
  assert.equal(check('GET', { 'x-forwarded-proto': 'http' }), false)
  for (const method of ['GET', 'POST']) {
    assert.equal(check(method, { origin: 'https://example.org' }), false)
    for (const login of [undefined, 'another@example.org'])
      assert.equal(
        check(method, {
          origin: 'https://' + host,
          'tailscale-user-login': login,
        }),
        false,
      )
  }
})
