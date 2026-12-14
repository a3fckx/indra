import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { homedir, tmpdir } from 'node:os'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { spawn, spawnSync } from 'node:child_process'
import { isDeepStrictEqual } from 'node:util'
import { screen } from '../src/client.mjs'

// Emit a project-local config fragment, or check it in a throwaway external client.
// This profile does not grant MCP tools to Indra's three research roles.
export async function connectClient(mode) {
  const config = {
    mcp: {
      servers: {
        research: {
          type: 'local',
          command: [
            process.execPath,
            fileURLToPath(new URL('./research-tools.mjs', import.meta.url)),
          ],
          environment: {
            INDRA_DOCKER: process.env.INDRA_DOCKER === '1' ? '1' : '',
          },
        },
        indra: {
          type: 'local',
          command: [
            process.execPath,
            fileURLToPath(new URL('./mcp.mjs', import.meta.url)),
          ],
          environment: {
            PORT: process.env.PORT || '4317',
            ...(mode === 'plan' ? { INDRA_MCP_PLAN: '1' } : {}),
          },
        },
      },
    },
  }
  if (mode === 'config' || mode === 'plan') return config
  if (mode) throw Error('Use connect or connect config')
  const live = await screen('I1')
  const home = mkdtempSync(join(tmpdir(), 'indra-client-'))
  let client
  try {
    const cwd = join(home, 'project')
    mkdirSync(cwd)
    const env = {
      HOME: home,
      PATH: '/opt/homebrew/bin:/usr/bin:/bin',
      XDG_DATA_HOME: join(home, 'data'),
      XDG_CONFIG_HOME: join(home, 'config'),
      XDG_CACHE_HOME: join(home, 'cache'),
      XDG_STATE_HOME: join(home, 'state'),
      OPENCODE_CONFIG_DIR: join(home, 'config', 'opencode'),
    }
    mkdirSync(env.OPENCODE_CONFIG_DIR, { recursive: true })
    writeFileSync(
      join(env.OPENCODE_CONFIG_DIR, 'opencode.json'),
      JSON.stringify(config),
      { mode: 0o600 },
    )
    const open =
      process.env.INDRA_OPENCODE ||
      join(homedir(), '.local/share/opencode-clean/bin/opencode')
    // A standalone list may exit before asynchronous MCP discovery completes.
    // Keep a private loopback service alive until OpenCode reports a connection.
    const profile = {
      ...env,
      OPENCODE_USERNAME: 'indra',
      OPENCODE_PASSWORD: randomBytes(24).toString('hex'),
    }
    let base,
      failed = false
    client = spawn(open, ['serve', '--hostname', '127.0.0.1', '--port', '0'], {
      cwd,
      env: profile,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let buffer = ''
    const parse = (chunk) => {
      buffer = (buffer + String(chunk)).slice(-2048)
      base ??= buffer.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
    }
    client.on('error', () => {
      failed = true
    })
    client.stdout.on('data', parse)
    client.stderr.on('data', parse)
    const deadline = Date.now() + 12000
    let connected = false
    while (Date.now() < deadline) {
      if (failed || client.exitCode !== null)
        throw Error('OpenCode could not start')
      if (base) {
        const response = spawnSync(
          open,
          ['api', 'GET', '/api/mcp', '--server', base],
          { cwd, env: profile, timeout: 3000, encoding: 'utf8' },
        )
        if (
          response.status === 0 &&
          JSON.parse(response.stdout).data?.some(
            (entry) =>
              entry.name === 'indra' && entry.status?.status === 'connected',
          )
        ) {
          connected = true
          break
        }
      }
      await wait(180)
    }
    if (!connected)
      throw Error(
        'OpenCode could not connect to indra.screen before the deadline.',
      )
    const server = config.mcp.servers.indra
    const input =
      [
        {
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2025-06-18',
            capabilities: {},
            clientInfo: { name: 'indra', version: '1.0' },
          },
        },
        { method: 'notifications/initialized' },
        {
          id: 2,
          method: 'tools/call',
          params: { name: 'indra.screen', arguments: { threadId: 'I1' } },
        },
      ]
        .map((x) => JSON.stringify({ jsonrpc: '2.0', ...x }))
        .join('\n') + '\n'
    const read = spawnSync(server.command[0], server.command.slice(1), {
      cwd,
      env: { ...env, ...server.environment },
      encoding: 'utf8',
      timeout: 8000,
      input,
    })
    if (read.status !== 0) throw Error('Could not call indra.screen')
    const value = JSON.parse(read.stdout.trim().split('\n').at(-1))
    if (!isDeepStrictEqual(JSON.parse(value.result.content[0].text), live))
      throw Error('Screen changed during verification. Run connect again.')
    return {
      opencode: 'Connected in temporary profile',
      tool: 'indra.screen',
      readOnly: true,
      address: live.address,
      revision: live.revision,
      config,
    }
  } finally {
    if (client?.pid && client.exitCode === null && client.signalCode === null) {
      const stopped = once(client, 'exit')
      const timer = setTimeout(() => client.kill('SIGKILL'), 2500)
      client.kill()
      try {
        await stopped
      } finally {
        clearTimeout(timer)
      }
    }
    rmSync(home, { recursive: true, force: true })
  }
}
