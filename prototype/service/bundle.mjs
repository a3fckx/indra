import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { hash, now, evaluate } from './science.mjs'
import {
  roleIds,
  compileRole,
  connect,
  pluginHash,
  runtime,
} from './opencode.mjs'

export const base = fileURLToPath(new URL('../', import.meta.url))
const known = {
  review: ['Run', 'run', 'reviewer', 'review'],
  'follow-up': ['Run', 'run', 'planner', 'proposal'],
  simplify: ['MessageRow', 'message', 'explainer', 'draft'],
  critique: ['MessageRow', 'message', 'reviewer', 'review'],
}

export function load(dir = base) {
  const get = (name) => readFileSync(join(dir, name), 'utf8')
  return {
    source: get('components/icon.json'),
    roles: roleIds.map((id) => get('agents/indra-' + id + '.md')),
  }
}
export function compile(files) {
  const { source } = files
  if (source.length > 12000) throw Error('Manifest too large')
  const doc = JSON.parse(source)
  if (
    Object.keys(doc).sort().join() !== 'bindings,name,plugin,project,version' ||
    doc.plugin !== 'indra.link' ||
    doc.project !== 'pilot' ||
    doc.name !== 'ICON evaluation' ||
    !/^\d+\.\d+\.\d+$/.test(doc.version)
  )
    throw Error('Unsupported bundle, project or plugin')
  if (
    !Array.isArray(doc.bindings) ||
    doc.bindings.length !== 4 ||
    new Set(doc.bindings.map((b) => b.id)).size !== 4
  )
    throw Error('Expected four distinct component bindings')
  for (const b of doc.bindings) {
    if (
      Object.keys(b).sort().join() !==
        'component,id,input,label,output,prompt,role' ||
      !Object.hasOwn(known, b.id) ||
      JSON.stringify([b.component, b.input, b.role, b.output]) !==
        JSON.stringify(known[b.id]) ||
      ![b.label, b.prompt].every(
        (s) => typeof s === 'string' && s.trim() && s.length <= 320,
      )
    )
      throw Error('Invalid or unauthorized component binding')
  }
  const roles = roleIds.map((id, i) => compileRole(id, files.roles[i]))
  const digest = hash([source, roles.map((r) => r.revision), pluginHash])
  return { ...doc, roles, source, digest, pluginHash }
}
function projectAddress(id) {
  return 'indra://phi9/indra-pilot/' + id
}
// Check the shipped calculations independently of a researcher's project.
// Older example projects also verify the receipts they originally recorded.
const outputs = {
  R1: 'c5fda95f37df4db474314f75e0e089e2fced87713269591e980d02e54b13535f',
  R2: '4ec076aceec113102cd35864740d194bcc667d4b68f742e0b6c2c755bb709d2d',
}
function replay(run) {
  return ['R1', 'R2'].map((id) => {
    const r = run?.(id),
      result = evaluate(
        r?.parameters ?? {
          metric: id === 'R1' ? 'mean' : 'area',
          threshold: 300,
          zoom: 0,
          window: 'both',
          tolerance: id === 'R1' ? 0.001 : 1,
        },
      )
    const digest = hash(result)
    if (
      (run && digest !== r.receipt?.outputs[0].sha256) ||
      digest !== outputs[id] ||
      result.total !== 64 ||
      result.passed !== (id === 'R1' ? 64 : 0)
    )
      throw Error('Reference mismatch in ' + id)
    return { id, digest, total: result.total, passed: result.passed }
  })
}
function summary(v) {
  const { digest, version, verifiedAt, checks, connection } = v
  return { digest, version, verifiedAt, checks, connection }
}
export function registry({ state, run, save, dir = base, probe = connect }) {
  const db = state()
  db.registry ??= {
    versions: [],
    events: [],
    automatic: false,
    active: null,
    candidate: null,
  }
  const data = () => state().registry
  const get = (d) => data().versions.find((v) => v.digest === d)
  const current = () => get(data().active)
  const log = (kind, detail) => {
    const s = data()
    s.events.unshift({ at: now(), kind, detail })
    s.events = s.events.slice(0, 50)
  }
  function activate(digest, kind) {
    const s = data()
    const version = get(digest)
    if (!version) throw Error('Unknown bundle revision')
    s.active = digest
    s.candidate = null
    log(kind, version.version + ' · ' + digest.slice(0, 12))
  }
  let fingerprint
  function scan(force = false) {
    const s = data()
    try {
      const files = load(dir)
      const stamp = hash(files)
      if (!force && stamp === fingerprint) return false
      fingerprint = stamp
      const v = compile(files)
      const checks = replay(run)
      const connection = probe(v.roles)
      if (!connection?.verified) throw Error('Agent handshake failed')
      Object.assign(v, { verifiedAt: now(), checks, connection })
      const existing = get(v.digest)
      if (!existing) s.versions.push(v)
      else Object.assign(existing, v)
      s.error = null
      if (!s.active) activate(v.digest, 'Installed')
      else if (v.digest === s.active) {
        s.candidate = null
        log('Verified', v.digest.slice(0, 12))
      } else if (s.automatic) activate(v.digest, 'Updated')
      else {
        s.candidate = v.digest
        log('Staged', v.digest.slice(0, 12))
      }
    } catch (err) {
      if (err.code === 'ENOENT') fingerprint = undefined
      const reason =
        err.code === 'ENOENT'
          ? 'Missing agent or component definition'
          : err.message.slice(0, 200)
      if (!current()) throw err
      if (s.error === reason && !force) return false
      s.error = reason
      s.candidate = null
      log('Rejected', reason + ' · kept ' + s.active.slice(0, 12))
    }
    save()
    return true
  }
  // A running pilot can start from the last verified copy when editable files are invalid.
  // Recompile stored definitions against this runtime on restart.
  if (current()) {
    const old = current()
    const checked = compile({
      source: old.source,
      roles: old.roles.map((r) => r.source),
    })
    if (checked.digest === old.digest) Object.assign(old, checked)
    else {
      // A runtime update changes the revision. Keep the approved source,
      // even when the files on disk contain pending edits.
      const checks = replay(run)
      const connection = probe(checked.roles)
      if (!connection?.verified) throw Error('Agent handshake failed')
      Object.assign(checked, { verifiedAt: now(), checks, connection })
      if (!get(checked.digest)) data().versions.push(checked)
      else Object.assign(get(checked.digest), checked)
      activate(checked.digest, 'Recompiled')
    }
  }
  scan()
  function view() {
    const s = data(),
      v = current(),
      next = get(s.candidate)
    return {
      ...summary(v),
      name: v.name,
      project: v.project,
      plugin: v.plugin,
      pluginHash,
      bindings: v.bindings,
      source: v.source,
      versions: s.versions.map(summary),
      automatic: s.automatic,
      events: s.events,
      error: s.error,
      address: projectAddress('bundles/icon'),
      candidate: next
        ? {
            ...summary(next),
            changes: [
              { file: 'icon.json', before: v.source, after: next.source },
              ...next.roles.map((r, i) => ({
                file: r.file,
                before: v.roles[i].source,
                after: r.source,
              })),
            ].filter((c) => c.before !== c.after),
          }
        : null,
    }
  }
  function manage({ action, digest }) {
    const s = data()
    if (action === 'check') scan(true)
    else if (action === 'enable' || action === 'manual') {
      if (digest !== s.active) throw Error('Review the current bundle first')
      s.automatic = action === 'enable'
      log(
        'Policy',
        s.automatic
          ? 'Auto-update on verified local edits'
          : 'Manual activation',
      )
    } else if (action === 'activate' || action === 'restore') {
      if (action === 'activate' && (!s.candidate || s.candidate !== digest))
        throw Error('Candidate changed. Review the current diff.')
      const version = get(digest)
      if (!version) throw Error('Unknown version')
      const checked = compile({
        source: version.source,
        roles: version.roles.map((r) => r.source),
      })
      if (checked.digest !== digest)
        throw Error('Runtime changed. Recompile the bundle.')
      const checks = replay(run),
        connection = probe(checked.roles)
      if (!connection?.verified) throw Error('Agent handshake failed')
      if (action === 'restore') s.automatic = false
      Object.assign(version, checked, { connection, checks, verifiedAt: now() })
      activate(digest, action === 'restore' ? 'Restored' : 'Activated')
    } else throw Error('Unknown bundle action')
    return { digest: s.active, error: s.error }
  }
  return {
    current,
    get,
    log,
    scan,
    manage,
    view,
    info: () => runtime(current().roles),
  }
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const v = compile(load())
  const connection = connect(v.roles)
  mkdirSync(join(base, '.indra'), { recursive: true })
  writeFileSync(
    join(base, '.indra/icon.compiled.json'),
    JSON.stringify({ ...v, connection }, null, 2),
    { mode: 0o600 },
  )
  console.log('Compiled', v.name, v.version, v.digest)
  for (const b of v.bindings)
    console.log(' ', b.component, '→', b.id, '→', b.role, '→', b.output)
  console.log('Connected', connection.plugin, 'to OpenCode', connection.version)
}
