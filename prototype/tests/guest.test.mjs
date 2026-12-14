import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPair, SignJWT, exportJWK, createLocalJWKSet } from 'jose'
import { browserAccess } from '../service/guest.mjs'

const env = {
  INDRA_WEB_HOST: 'research.example.org',
  INDRA_ACCESS_TEAM: 'team.cloudflareaccess.com',
  INDRA_ACCESS_AUD: 'a'.repeat(64),
  INDRA_WEB_WORKSPACE: crypto.randomUUID(),
  INDRA_OWNER: 'host@example.org',
}
test('the hosted listener requires complete configuration', () => {
  assert.equal(browserAccess({}), null)
  assert.throws(() => browserAccess({ ...env, INDRA_ACCESS_AUD: '' }))
})
test('browser access binds a verified email to the configured workspace', async () => {
  const pair = await generateKeyPair('RS256')
  const publicKey = await exportJWK(pair.publicKey)
  const gate = browserAccess(env, (url) => {
    assert.equal(
      url.href,
      'https://team.cloudflareaccess.com/cdn-cgi/access/certs',
    )
    return createLocalJWKSet({ keys: [publicKey] })
  })
  const expires = Math.floor(Date.now() / 1000) + 120
  const issue = (claims = {}) =>
    new SignJWT({
      email: 'Member@example.org',
      exp: expires,
      sub: 'test',
      iss: 'https://team.cloudflareaccess.com',
      aud: [env.INDRA_ACCESS_AUD],
      ...claims,
    })
      .setProtectedHeader({ alg: 'RS256' })
      .sign(pair.privateKey)
  const req = async (claims, headers = {}) =>
    gate.authenticate({
      method: 'POST',
      headers: {
        host: env.INDRA_WEB_HOST,
        origin: gate.origin,
        'cf-access-jwt-assertion': await issue(claims),
        ...headers,
      },
    })
  assert.deepEqual(await req({}), {
    login: 'member@example.org',
    expires,
    workspace: env.INDRA_WEB_WORKSPACE,
  })
  for (const claims of [
    { email: env.INDRA_OWNER },
    { exp: 0 },
    { aud: ['different'] },
    { iss: 'different' },
    { email: '' },
  ])
    assert.equal(await req(claims), null)
  assert.equal(await req({}, { origin: undefined }), null)
  assert.equal(
    await gate.authenticate({
      method: 'GET',
      headers: { host: env.INDRA_WEB_HOST },
    }),
    null,
  )
})
