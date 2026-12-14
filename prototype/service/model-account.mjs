// A personal Console connection belongs to one signed-in project member.
// Provider credentials stay in Console. Only the model choice survives restart.
import { randomUUID } from 'node:crypto'
import {
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { hash } from './science.mjs'
import { route } from './inference.mjs'
import { profile } from './opencode-profile.mjs'
import { personalMember } from './console-accounts.mjs'

// Console supplies the protocol for each model, including workspace connections.
// Never take a package, endpoint, model definition or user from the browser.
const modules = new Set(
  [
    'openai-compatible',
    'openai/responses',
    'openai/chat',
    'openai',
    'anthropic',
    'google',
    'google/generative-ai',
  ].map((s) => '@opencode/ai/providers/' + s),
)
export function catalog(providers) {
  const result = new Map()
  for (const [provider, p] of Object.entries(providers || {})) {
    if (
      !/^(?:opencode(?:-go)?|console-[a-z0-9-]+)$/.test(provider) ||
      p?.id !== provider
    )
      continue
    for (const [id, m] of Object.entries(p.models || {})) {
      if (
        m?.type !== 'chat' ||
        /qwen/i.test([provider, id, m.name].join(' ')) ||
        id !== m.id ||
        !/^\w[\w.:/-]{0,159}$/.test(id) ||
        (m.modalities?.output && !m.modalities.output.includes('text'))
      )
        continue
      const api = Object.values(m.api || {}).find(
        (a) =>
          modules.has(a?.sdk?.opencodeai) &&
          /^https:\/\/opencode\.ai\/inference\/[a-z0-9_/-]+$/i.test(a.base_url),
      )
      if (!api) continue
      const model = provider + '/' + id
      const name = typeof m.name === 'string' ? m.name.slice(0, 100) : id
      const label = provider + ' · ' + name
      result.set(model, {
        model,
        label,
        provider,
        id,
        baseURL: api.base_url,
        sdk: api.sdk.opencodeai,
      })
    }
  }
  return result
}
async function available(key, request) {
  if (typeof key !== 'string' || !/^oc_sk_[a-zA-Z0-9_-]{8,500}$/.test(key))
    throw Error('Enter a personal OpenCode Console API key.')
  async function get(path) {
    let response
    try {
      response = await request('https://opencode.ai/console/api/' + path, {
        headers: { authorization: 'Bearer ' + key },
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      })
      if (response.ok) return await response.json()
    } catch {}
    if ([401, 403].includes(response?.status))
      throw Error('OpenCode rejected the key. Check its access and expiration.')
    throw Error('Could not reach OpenCode Console. Try again.')
  }
  const me = await get('v2/me')
  personalMember(me)
  const models = catalog(await get('v1/models'))
  if (!models.size)
    throw Error(
      'No compatible chat models are enabled in this Console workspace.',
    )
  return models
}
const list = (models) =>
  [...models.values()].map(({ model, label }) => ({ model, label }))

export function modelAccounts(file, request = fetch) {
  const active = new Map(),
    checking = new Map()
  let saved =
    file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  function preference(user) {
    if (!user) return
    const ref = hash(user),
      setting = saved[ref]
    if (setting)
      return {
        ...setting,
        hosted: true,
        connected: active.get(ref)?.revision === setting.revision,
      }
  }
  function status(user) {
    const choice = preference(user)
    const current = active.get(hash(user))
    return {
      choice,
      models: current ? list(current.models) : [],
      defaultLabel: route.label,
      revision: choice?.revision || 'default',
    }
  }
  function forget(user) {
    const ref = hash(user)
    checking.delete(ref)
    active.get(ref)?.cancel.abort()
    active.delete(ref)
  }
  async function update(
    user,
    { action, key, model, revision },
    allowed = () => true,
  ) {
    if (!user || !allowed()) throw Error('Project access ended.')
    const ref = hash(user)
    let connection = active.get(ref)
    if (action === 'check' || action === 'connect') {
      const task = Symbol()
      checking.set(ref, task)
      try {
        const models = await available(key, request)
        if (!allowed() || checking.get(ref) !== task)
          throw Error('Connection changed. Reopen the model picker.')
        if (action === 'check') return { models: list(models) }
        connection = { key, models }
      } finally {
        if (checking.get(ref) === task) checking.delete(ref)
      }
    } else if (!['select', 'disconnect'].includes(action))
      throw Error('Unknown model action.')
    if (status(user).revision !== revision)
      throw Error('Model choice changed. Reopen model settings.')
    const next = { ...saved }
    if (action === 'disconnect') delete next[ref]
    else {
      const selected = connection?.models.get(model)
      if (!selected) throw Error('Choose an available Console model.')
      next[ref] = { model, label: selected.label, revision: randomUUID() }
    }
    if (file) {
      try {
        mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
        writeFileSync(file + '.tmp', JSON.stringify(next), { mode: 0o600 })
        renameSync(file + '.tmp', file)
      } catch {
        throw Error('Could not save model settings.')
      }
    }
    saved = next
    forget(user)
    if (next[ref])
      active.set(ref, {
        user,
        key: connection.key,
        models: connection.models,
        revision: next[ref].revision,
        cancel: new AbortController(),
      })
    return status(user)
  }
  async function run(job, signal, execute) {
    const entry = active.get(hash(job.requestedBy))
    const choice = preference(job.requestedBy)
    if (
      !choice?.connected ||
      choice.revision !== job.modelRevision ||
      choice.model !== job.model
    )
      throw Error(
        'Console model changed or disconnected. Reconnect and resend.',
      )
    const m = entry.models.get(job.model)
    const home = mkdtempSync(join(tmpdir(), 'indra-console-'))
    const config = () => ({
      // Use a private provider ID so built-in provider defaults (including
      // the title model) cannot expand the selected model list.
      ...profile('indra-console/' + m.id),
      providers: {
        'indra-console': {
          name: m.provider,
          env: ['INDRA_CONSOLE_KEY'],
          package: m.sdk,
          settings: { baseURL: m.baseURL },
          models: { [m.id]: { name: m.id } },
        },
      },
    })
    try {
      const stop = AbortSignal.any([signal, entry.cancel.signal])
      stop.throwIfAborted()
      return await execute(
        { home, config, model: m.model, signal: stop },
        entry.key,
      )
    } finally {
      rmSync(home, { recursive: true, force: true, maxRetries: 3 })
    }
  }
  function revokeMissing(allowed) {
    for (const { user } of active.values()) if (!allowed(user)) forget(user)
  }
  return { preference, status, update, run, forget, revokeMissing }
}
