// End-to-end local client test. Uses fresh study data and a separate runtime profile.
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
const sock = createServer().listen(0, '127.0.0.1')
await once(sock, 'listening')
const port = String(sock.address().port)
sock.close()
await once(sock, 'close')
const dir = mkdtempSync(tmpdir() + '/indra-interop-')
const env = { ...process.env, INDRA_STORE: dir + '/study.json', PORT: port }
const server = spawn(process.execPath, ['service/server.mjs'], {
  env,
  stdio: ['ignore', 'pipe', 'inherit'],
})
const cli = (...args) =>
  JSON.parse(
    execFileSync(process.execPath, ['indra.mjs', ...args], {
      env,
      encoding: 'utf8',
    }),
  )
try {
  const [output] = await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(() => {
      throw Error('Unable to start local test')
    }),
  ])
  assert.match(output.toString(), /Indra listening/)
  const screen = cli('screen', 'I1')
  const connection = cli('connect')
  assert.equal(connection.revision, screen.revision)
  assert.equal(connection.tool, 'indra.screen')
  assert.equal(connection.config.mcp.servers.indra.environment.PORT, port)
  const request =
    [
      {
        method: 'initialize',
        params: {
          protocolVersion: '2025-06-18',
          capabilities: {},
          clientInfo: { name: 'indra-test', version: '1' },
        },
      },
      { method: 'tools/list' },
      {
        method: 'tools/call',
        params: { name: 'indra.screen', arguments: { threadId: 'I1' } },
      },
      {
        method: 'tools/call',
        params: {
          name: 'indra.screen',
          arguments: { threadId: 'I1', extra: 'reject' },
        },
      },
    ]
      .map((m, id) => JSON.stringify({ jsonrpc: '2.0', id, ...m }))
      .join('\n') + '\n'
  const responses = execFileSync(process.execPath, ['service/mcp.mjs'], {
    env,
    input: request,
    encoding: 'utf8',
  })
    .trim()
    .split('\n')
    .map((s) => JSON.parse(s))
  assert.equal(responses[1].result.tools.length, 1)
  assert.deepEqual(JSON.parse(responses[2].result.content[0].text), screen)
  assert.equal(responses[3].error.code, -32602)
  assert.deepEqual(cli('q', '{screen(threadId:"I1")}').screen, screen)
  console.log(
    'Same CLI, GraphQL and MCP screen',
    screen.address,
    screen.revision,
  )
  for (const id of ['review', 'follow-up']) {
    const job = cli('component', 'run', id, 'I1', 'R2')
    assert.equal(job.bundleDigest, screen.revision)
    let result
    for (let attempt = 0; attempt < 130; attempt++) {
      await wait(1000)
      result = cli('agent', 'status', job.id)
      if (!['QUEUED', 'RUNNING'].includes(result.state)) break
    }
    assert.equal(result.state, 'COMPLETE', result.error)
    assert.equal(result.link.verified, true)
    assert.deepEqual(result.evidence, ['R2'])
    if (id === 'review') assert.match(result.text, /0 of 64 days passed/)
    else assert.ok(result.plan?.metric)
    console.log(job.id, id, result.role, result.link, result.text)
  }
  const taskScreen = cli('screen', 'tasks')
  assert.deepEqual(taskScreen.needsApproval, ['R3'])
  const routeRequest =
    request
      .split('\n')
      .slice(0, 3)
      .map((line) => line.replace('"threadId":"I1"', '"route":"tasks"'))
      .join('\n') + '\n'
  const routeResult = execFileSync(process.execPath, ['service/mcp.mjs'], {
    env,
    input: routeRequest,
    encoding: 'utf8',
  })
    .trim()
    .split('\n')
    .map(JSON.parse)
  assert.deepEqual(
    JSON.parse(routeResult[2].result.content[0].text),
    taskScreen,
  )
  assert.deepEqual(cli('screen', 'I1').runs, screen.runs)
  console.log('No computation submitted')
} finally {
  if (server.exitCode === null && server.signalCode === null) {
    server.kill()
    await once(server, 'exit')
  }
  rmSync(dir, { recursive: true, force: true })
}
