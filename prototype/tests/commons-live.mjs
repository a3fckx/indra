// Run only with the disposable test service from tests/pilot.py.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
process.env.PORT = '4337'
const { snapshot, screen, mutate } = await import('../src/client.mjs')
const before = await snapshot()
const tree = await screen('tree')
assert.deepEqual(before.workTree, tree.nodes)
const mcp = (planning, request) => {
  const input =
    [
      { method: 'initialize' },
      { method: 'tools/list' },
      { method: 'tools/call', params: request },
    ]
      .map((v, id) => JSON.stringify({ jsonrpc: '2.0', ...v, id: id + 1 }))
      .join('\n') + '\n'
  const output = execFileSync(process.execPath, ['service/mcp.mjs'], {
    input,
    encoding: 'utf8',
    env: { ...process.env, INDRA_MCP_PLAN: planning ? '1' : '0' },
  })
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l))
  assert.equal(output[1].result.tools.length, planning ? 2 : 1)
  return output[2]
}
const call = {
  name: 'indra.decompose',
  arguments: { runId: 'R2', digest: tree.revision, requestId: randomUUID() },
}
assert.equal(mcp(false, call).error.code, -32602)
assert.equal(mcp(true, { ...call, name: 'approve' }).error.code, -32602)
assert.deepEqual(
  JSON.parse(
    mcp(false, { name: 'indra.screen', arguments: { route: 'tree' } }).result
      .content[0].text,
  ),
  tree,
)
const first = mcp(true, call)
console.log('MCP request', first.result.content[0].text)
const job = JSON.parse(first.result.content[0].text)
assert.deepEqual(mcp(true, call), first)
for (let repeat = 0; repeat < 150; repeat++) {
  const s = await snapshot()
  const j = s.turns.find((j) => j.id === job.id)
  if (j.state === 'FAILED') throw Error(j.error)
  if (j.child) {
    const child = s.workTree.find((n) => n.id === j.child)
    assert.equal(j.role, 'planner')
    assert.equal(j.sourceRun, 'R2')
    assert.equal(j.state, 'COMPLETE')
    assert.equal(s.workTree.find((n) => n.id === child.parent).parent, 'H2')
    assert.equal(child.state, 'NEEDS_APPROVAL')
    assert.equal(s.turns.length, before.turns.length + 1)
    console.log('OpenCode ACP planned one child', child)
    break
  }
  assert.ok(repeat < 149)
  await delay(800)
}
const resource = before.commons.catalog.find((c) => c.id === 'chirts')
const pin = (enabled) =>
  mutate(
    'pinResource',
    { id: 'ID!', revision: 'String!', enabled: 'Boolean!' },
    { id: resource.id, revision: resource.revision, enabled },
  )
await pin(true)
assert.ok(
  (await screen('tree')).nodes.some(
    (n) => n.id === 'chirts' && n.state === 'PINNED',
  ),
)
assert.equal((await screen('hub/chirts')).resources[0].pinned, true)
await pin(false)
assert.equal((await screen('hub/chirts')).resources[0].pinned, false)
console.log('Hub pin, MCP read and planning scopes verified')
