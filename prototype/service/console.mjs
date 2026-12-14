// Only the Mac relay and the operator CLI read these files. The Compose
// containers and the OpenCode agent processes never receive this credential.
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { parse } from 'csv-parse/sync'

const base = 'https://opencode.ai/console/api/v2'
const folder = join(homedir(), '.local/share/indra/console')
function file(id) {
  if (!/^[a-z0-9-]{1,64}$/.test(id || '')) throw Error('Choose a workspace ID')
  return join(folder, id + '.json')
}
const count = (n) => {
  if (!/^\d+$/.test(n)) throw Error('Invalid usage value')
  return BigInt(n)
}
export function summarize(csv, members) {
  const rows = parse(csv, { bom: true, skip_empty_lines: true })
  const header = rows.shift() || []
  const fields = [
    'user_type',
    'user_name',
    'requests',
    'input_tokens',
    'output_tokens',
    'cost_micro_cents',
  ]
  if (!fields.every((k) => header.includes(k)))
    throw Error('Unexpected Console export')
  const accounts = new Map()
  const other = 'Other Console usage'
  for (const row of rows) {
    const [type, email, requests, input, output, cost] = fields.map(
      (k) => row[header.indexOf(k)],
    )
    // Service accounts and unrecognized names cannot be assigned to a person.
    const name = type === 'member' && members.includes(email) ? email : other
    const line = accounts.get(name) ?? {
      name,
      requests: 0n,
      input: 0n,
      output: 0n,
      cost: 0n,
    }
    line.requests += count(requests)
    line.input += count(input)
    line.output += count(output)
    line.cost += count(cost)
    accounts.set(name, line)
  }
  const usd = (n) => {
    const fraction = (n % 100000000n)
      .toString()
      .padStart(8, '0')
      .replace(/0+$/, '')
      .padEnd(2, '0')
    return String(n / 100000000n) + '.' + fraction
  }
  const totals = [...accounts.values()]
  return {
    costUsd: usd(totals.reduce((sum, row) => sum + row.cost, 0n)),
    accounts: totals.map((a) => ({
      name: a.name,
      requests: String(a.requests),
      input: String(a.input),
      output: String(a.output),
      costUsd: usd(a.cost),
    })),
  }
}
export async function consoleUsage({ org, key }, members, request = fetch) {
  async function read(path) {
    const res = await request(base + path, {
      redirect: 'error',
      headers: { authorization: 'Bearer ' + key },
      signal: AbortSignal.timeout(10000),
    })
    if (!res.ok) throw Error('Console request failed (' + res.status + ')')
    return res
  }
  const me = await (await read('/me')).json()
  if (!org || me.workspace?.id !== org)
    throw Error('Console workspace mismatch')
  if (
    me.permissions !== 'restricted' ||
    me.scopes?.length !== 1 ||
    me.scopes[0] !== 'usage:read'
  )
    throw Error('Use a custom key with only Usage Read access')
  const csv = await (await read('/usage/export?range=30d')).text()
  return {
    connected: true,
    workspace: me.workspace.name,
    org,
    ...summarize(csv, members),
  }
}
export async function report(space) {
  const path = file(space.id)
  if (!existsSync(path)) return { connected: false }
  const credentials = JSON.parse(readFileSync(path, 'utf8'))
  return consoleUsage(credentials, space.members)
}
export async function manageConsole([action, id, org]) {
  if (action === 'list' || action === 'link') {
    const directory = await fetch('http://127.0.0.1:4317/directory', {
      redirect: 'error',
    })
    if (!directory.ok) throw Error('Start the private Indra relay first')
    const { workspaces } = await directory.json()
    if (action === 'list')
      return workspaces.map(({ id, name }) => ({
        id,
        name,
        linked: existsSync(file(id)),
      }))
    if (
      !workspaces.some((s) => s.id === id) ||
      !/^org_[a-z0-9]+$/i.test(org || '')
    )
      throw Error('Specify an Indra workspace ID and Console org ID')
    let input = ''
    if (process.stdin.isTTY) {
      const tty = createInterface({
        input: process.stdin,
        terminal: true,
        historySize: 0,
        output: new Writable({
          write(chunk, encoding, done) {
            done()
          },
        }),
      })
      process.stderr.write('Paste the Console Usage Read key (hidden) ')
      try {
        input = await tty.question('')
      } finally {
        tty.close()
        process.stderr.write('\n')
      }
    } else {
      for await (const chunk of process.stdin) {
        input += chunk
        if (input.length > 2048) throw Error('Invalid key')
      }
    }
    const key = input.trim()
    if (!key || /\s/.test(key)) throw Error('Missing or invalid key')
    const live = await consoleUsage({ org, key }, [])
    mkdirSync(folder, { recursive: true, mode: 0o700 })
    const path = file(id)
    writeFileSync(path + '.tmp', JSON.stringify({ org, key }), { mode: 0o600 })
    renameSync(path + '.tmp', path)
    return { workspace: live.workspace, org, linked: true }
  }
  if (action === 'unlink') {
    rmSync(file(id))
    return { linked: false }
  }
  throw Error(
    'Use console list, console link <workspace> <org> or console unlink <workspace>',
  )
}
