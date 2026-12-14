import test from 'node:test'
import assert from 'node:assert/strict'
import { consoleUsage, summarize } from '../service/console.mjs'
const header =
  'day,user_type,user_id,user_name,provider,model,requests,input_tokens,output_tokens,cache_read_tokens,cache_write_5m_tokens,cache_write_1h_tokens,cost_micro_cents,cost_usd'
const data = [
  header,
  '2026-11-25,member,user_1,friend@example.org,opencode,chat,3,20,30,1,0,0,10000001,0.10000001',
  '2026-11-26,member,user_1,friend@example.org,opencode,chat,1,2,3,0,0,0,20000000,0.20',
  '2026-11-26,service_account,svcacct_a,"Lab, One",opencode,chat,1,2,3,0,0,0,0,0.00',
  '2026-11-27,service_account,svcacct_b,friend@example.org,opencode,chat,1,2,3,0,0,0,200000000,2.00',
  '2026-11-28,member,user_4,outside@example.org,opencode,chat,1,7,8,0,0,0,0,0.00',
].join('\r\n')
test('Console totals keep exact USD amounts and match only actual workspace members', () => {
  const totals = summarize(data, ['friend@example.org'])
  assert.equal(totals.costUsd, '2.30000001')
  assert.deepEqual(totals.accounts, [
    {
      name: 'friend@example.org',
      requests: '4',
      input: '22',
      output: '33',
      costUsd: '0.30000001',
    },
    {
      name: 'Other Console usage',
      requests: '3',
      input: '11',
      output: '14',
      costUsd: '2.00',
    },
  ])
  assert.deepEqual(summarize(header, []), { accounts: [], costUsd: '0.00' })
  assert.throws(() => summarize('error', []))
  assert.throws(() => summarize(data.replace('10000001', 'bad'), []))
})
test('Console checks workspace and restricted usage key before export', async () => {
  const config = { org: 'org_test', key: 'fixture' }
  const identity = {
    workspace: { id: 'org_test', name: 'Lab' },
    permissions: 'restricted',
    scopes: ['usage:read'],
  }
  let exports = 0
  const request = async (url, opts) => {
    assert.equal(opts.redirect, 'error')
    assert.equal(opts.headers.authorization, 'Bearer fixture')
    if (url === 'https://opencode.ai/console/api/v2/me')
      return Response.json(identity)
    assert.equal(
      url,
      'https://opencode.ai/console/api/v2/usage/export?range=30d',
    )
    exports++
    return new Response(data)
  }
  await assert.rejects(
    consoleUsage({ ...config, org: 'org_other' }, [], request),
  )
  await assert.rejects(
    consoleUsage(config, [], async () => new Response('', { status: 403 })),
  )
  identity.scopes.push('members:write')
  await assert.rejects(consoleUsage(config, [], request))
  assert.equal(exports, 0)
  identity.scopes.pop()
  const result = await consoleUsage(config, [], request)
  assert.equal(result.workspace, 'Lab')
  assert.equal(result.connected, true)
  assert.equal(exports, 1)
  assert.ok(!JSON.stringify(result).includes('fixture'))
})
