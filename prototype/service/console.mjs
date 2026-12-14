// Only the Mac relay and the operator CLI read these files. The Compose
// containers and the OpenCode agent processes never receive this credential.
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import {
  accounts,
  consoleFolder as folder,
  researcher,
  bindMember,
  pauseMember,
  routeFor,
} from './console-accounts.mjs'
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
function file(id) {
  if (!/^[a-z0-9-]{1,64}$/.test(id || '')) throw Error('Choose a workspace ID')
  return join(folder, id + '.json')
}
const count = (n) => {
  if (!/^\d+$/.test(n)) throw Error('Invalid usage value')
  return BigInt(n)
}
export function summarize(csv, members, bindings = {}) {
  const rows = parse(csv, { bom: true, skip_empty_lines: true })
  const header = rows.shift() || []
  const fields = [
    'user_type',
    'user_id',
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
    const [type, id, email, requests, input, output, cost] = fields.map(
      (k) => row[header.indexOf(k)],
    )
    // Service accounts and unrecognized names cannot be assigned to a person.
    const name =
      type === 'member' &&
      members.includes(email) &&
      (!Object.hasOwn(bindings, email) || bindings[email] === id)
        ? email
        : other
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
export async function consoleUsage(
  { org, key },
  members,
  request = fetch,
  bindings = {},
) {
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
    ...summarize(csv, members, bindings),
  }
}
export function routesFor(space, { org, users } = accounts(space.id)) {
  return {
    org: org || null,
    members: space.members.map((login) => {
      const account = users[researcher(space.id, login)]
      const request = space.consoleRequests?.find((r) => r.login === login)
      return {
        login,
        route: routeFor(account, request?.id),
        requestedAt: request?.at,
        id: account?.id,
      }
    }),
  }
}
export async function report(space) {
  const path = file(space.id)
  const { org, members } = routesFor(space)
  if (!existsSync(path)) return { connected: false, members }
  const credentials = JSON.parse(readFileSync(path, 'utf8'))
  if (org && org !== credentials.org) throw Error('OpenCode workspace mismatch')
  const bindings = Object.fromEntries(
    members.filter((m) => m.id).map((m) => [m.login, m.id]),
  )
  return {
    members,
    ...(await consoleUsage(credentials, space.members, fetch, bindings)),
  }
}
export async function manageConsole([action, id, org, login]) {
  if (action === 'pause') return pauseMember(id, org)
  if (['list', 'link', 'bind', 'members'].includes(action)) {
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
    const space = workspaces.find((s) => s.id === id)
    if (!space) throw Error('Choose an Indra workspace')
    const bindings = accounts(id)
    const linked =
      existsSync(file(id)) && JSON.parse(readFileSync(file(id), 'utf8')).org
    if (action === 'members')
      return routesFor(space, { ...bindings, org: bindings.org || linked })
    const consent = space.consoleRequests?.find((r) => r.login === login)?.id
    if (
      action === 'bind' &&
      (!space.members.includes(login) || !consent || space.sponsor)
    )
      throw Error(
        'The collaborator must request Console membership in Environment first',
      )
    if (
      (linked && linked !== org && action === 'bind') ||
      (bindings.org && bindings.org !== org)
    )
      throw Error('OpenCode workspace mismatch')
    if (!/^org_[a-z0-9]+$/i.test(org || ''))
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
      process.stderr.write(
        action === 'bind'
          ? 'Console Models only key for this member (hidden) '
          : 'Paste the Console Usage Read key (hidden) ',
      )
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
    if (action === 'bind')
      return bindMember({ workspace: id, org, login, key, consent })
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
    'Use console list, members <workspace>, bind <workspace> <org> <email>, pause <workspace> <email>, link <workspace> <org> or unlink <workspace>',
  )
}
