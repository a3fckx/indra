// Mac only. The worker receives a workspace and an opaque researcher ID.
// Only Console can attest the account behind a model credential.
import { homedir } from 'node:os'
import { join } from 'node:path'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { hash } from './science.mjs'

export const researcher = (workspace, user) => hash([workspace, user])
export const consoleFolder = join(homedir(), '.local/share/indra/console')

export function accountPath(workspace, folder = consoleFolder) {
  if (!/^[a-z0-9-]{1,64}$/.test(workspace || ''))
    throw Error('OpenCode workspace required')
  return join(folder, workspace + '.accounts.json')
}

export function accounts(workspace, folder) {
  try {
    const data = JSON.parse(
      readFileSync(accountPath(workspace, folder), 'utf8'),
    )
    if (!data.org || !data.users || typeof data.users !== 'object')
      throw Error()
    return data
  } catch (err) {
    if (err.code === 'ENOENT') return { users: {} }
    throw Error('OpenCode account configuration unavailable')
  }
}

export async function verifyAccount(org, login, key, request = fetch) {
  const response = await request('https://opencode.ai/console/api/v2/me', {
    headers: { authorization: 'Bearer ' + key },
    redirect: 'error',
    signal: AbortSignal.timeout(7000),
  })
  if (!response.ok) throw Error('OpenCode could not verify the account')
  const me = await response.json()
  if (me.workspace?.id !== org) throw Error('OpenCode workspace mismatch')
  const member = personalMember(me)
  if (member.email?.toLowerCase() === login.toLowerCase()) return member.id
  throw Error('OpenCode member must match the Indra sign-in address')
}

export function personalMember(me) {
  if (
    me.permissions !== 'restricted' ||
    !Array.isArray(me.scopes) ||
    !me.scopes.includes('models:request') ||
    me.scopes.some((s) => !['models:request', 'models:read'].includes(s))
  )
    throw Error('OpenCode requires a Models only key')
  const c = me.credential
  if (c?.kind === 'personal_key' && /^user_[a-z0-9]+$/i.test(c.user?.id))
    return c.user
  throw Error('Use a personal OpenCode Console key with Models only access.')
}

export async function bindMember(
  { workspace, org, login, key, consent },
  folder = consoleFolder,
  request = fetch,
) {
  if (!consent) throw Error('OpenCode membership requires an active opt-in')
  const id = await verifyAccount(org, login, key, request)
  const data = accounts(workspace, folder)
  if (data.org && data.org !== org) throw Error('OpenCode workspace mismatch')
  const actor = researcher(workspace, login)
  if (Object.entries(data.users).some(([a, b]) => a !== actor && b.id === id))
    throw Error('OpenCode member already in use')
  if (data.users[actor] && data.users[actor].id !== id)
    throw Error('OpenCode member changed')
  data.org = org
  data.users[actor] = { id, key, consent }
  saveAccounts(workspace, data, folder)
  return { workspace, org, login, id }
}

export function pauseMember(workspace, login, folder = consoleFolder) {
  const data = accounts(workspace, folder)
  const entry = data.users[researcher(workspace, login)]
  if (!entry) throw Error('No linked member')
  delete entry.key
  saveAccounts(workspace, data, folder)
  return { workspace, login, paused: true }
}

function saveAccounts(workspace, data, folder) {
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  const path = accountPath(workspace, folder)
  const tmp = path + '.' + randomUUID()
  writeFileSync(tmp, JSON.stringify(data), { flag: 'wx', mode: 0o600 })
  renameSync(tmp, path)
}

export function routeFor(binding, consent) {
  if (!binding) return 'host'
  return binding.key && binding.id && consent && binding.consent === consent
    ? 'member'
    : 'paused'
}

export function resolveAccount(identity, folder) {
  if (!identity) return null
  const { workspace, actor } = identity
  if (!/^[a-f0-9]{64}$/.test(actor)) throw Error('OpenCode researcher required')
  const { users, org } = accounts(workspace, folder)
  if (!Object.hasOwn(users, actor)) return null
  const binding = users[actor]
  if (routeFor(binding, identity.consent) !== 'member')
    throw Error('OpenCode account paused. Ask the host to reconnect it.')
  return { key: binding.key, scope: hash([org, binding.id]) }
}
