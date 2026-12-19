import { domains, reservedDomain, reviewDomain } from './domain-plugins.mjs'
// Capability packs for a project. Built-in plugins describe code shipped with
// Indra; local plugins are manifests a researcher adds for themselves; shared
// plugins are local manifests a workspace member shared for review.
//
// Only shipped domain providers can run. The host never executes
// code supplied from it, and a manifest cannot grant membership, publish or
// approve anything.
import { hash, read } from './science.mjs'

const source = (files) => hash(files.map((file) => read(file).toString()))

// Digests come from the files that implement each pack, so a card names the
// exact code it describes.
const builtins = [
  {
    id: 'climate-figures',
    name: 'Climate figures',
    version: '1.0.0',
    description:
      'Verified plots, data checks and paper drafts for four local climate datasets.',
    capabilities: [
      'Graph, Evidence and Paper modes',
      'NCEP rain, ERA5 map, EERIE ICON and NextGEMS analyses',
      'CSV, Python and molab exports',
    ],
    permissions: ['Reads pinned local snapshots', 'Runs local CPU arithmetic'],
    files: ['figures.mjs', 'figure-intent.mjs', 'graph.mjs'],
  },
  {
    id: 'program-studies',
    name: 'Program studies',
    version: '1.0.0',
    description:
      'Typed climate study programs that check a plan before anything runs.',
    capabilities: [
      'Program editor and type check (study_check)',
      'Registered local replays',
      'Replay receipts and evidence blocks',
    ],
    permissions: ['Reads pinned local snapshots', 'Runs local CPU arithmetic'],
    files: ['dsl/language.mjs', 'dsl/study.mjs', 'dsl/work.mjs'],
  },
  {
    id: 'source-review',
    name: 'Source review',
    version: '1.0.0',
    description:
      'Scientist and skeptic specialists review a study against project sources and a shared rubric.',
    capabilities: [
      'Scientist and skeptic specialist reviews',
      'Shared study-review rubric',
      'Cited project passages',
    ],
    permissions: [
      'Reads project sources',
      'Uses model credits when dispatched',
    ],
    files: [
      'specialists.mjs',
      '../agents/study-review.md',
      '../agents/specialists/indra-scientist.md',
      '../agents/specialists/indra-skeptic.md',
    ],
  },
  {
    id: 'research-tools',
    name: 'Research tools (MCP)',
    version: '1.0.0',
    description:
      'Read-only MCP tools for external ACP clients: figures, catalogue search, study checks and receipts.',
    capabilities: [
      'climate_figure, datasets, study_check, orx_check and eerie_compare tools',
      'Bounded local computations for ACP clients',
    ],
    permissions: [
      'Read-only local computation',
      'No project files or credentials',
    ],
    files: ['research-tools.mjs'],
  },
].map(({ files, ...plugin }) => ({
  ...plugin,
  digest: source(files),
  scope: 'builtin',
  publisher: 'Indra',
  status: 'READY',
}))

const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/

export function slug(name) {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
}

const clean = (value, max) =>
  typeof value === 'string'
    ? value
        .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
    : ''

const items = (value, max, count) =>
  (Array.isArray(value) ? value : [])
    .map((item) => clean(item, max))
    .filter(Boolean)
    .slice(0, count)

// Validate the fields a researcher can enter and derive a stable manifest
// digest. Unknown fields are dropped. Errors say what to fix.
export function manifest(input = {}) {
  const name = clean(input.name, 60)
  if (name.length < 3) throw Error('Give the plugin a name of 3–60 characters.')
  const id = slug(name)
  if (!/^[a-z][a-z0-9-]{1,47}$/.test(id))
    throw Error(
      'Use letters or numbers in the plugin name so it has a short ID.',
    )
  if (reservedDomain(id) || builtins.some((plugin) => plugin.id === id))
    throw Error('That name is reserved by a built-in plugin.')
  const version = clean(input.version, 24) || '0.1.0'
  if (!VERSION.test(version)) throw Error('Version must look like 0.1.0.')
  const description = clean(input.description, 240)
  if (description.length < 10)
    throw Error('Describe the plugin in 10–240 characters.')
  const capabilities = items(input.capabilities, 80, 6)
  if (!capabilities.length) throw Error('List at least one capability.')
  const permissions = items(input.permissions, 80, 6)
  return {
    id,
    name,
    version,
    description,
    capabilities,
    permissions,
    digest: hash([id, version, name, description, capabilities, permissions]),
  }
}

const blankProfile = () => ({
  depth: 'Auto',
  skill: '',
  specialist: false,
  recall: true,
  version: 0,
})

function localView(p) {
  return {
    id: p.id,
    name: p.name,
    version: p.version,
    description: p.description,
    capabilities: p.capabilities,
    permissions: p.permissions,
    digest: p.digest,
    scope: 'local',
    status: p.status,
    addedAt: p.addedAt,
    enabledAt: p.enabledAt || null,
    sharedFrom: p.sharedFrom || null,
  }
}

function sharedView(s, user, approver) {
  return {
    id: s.id,
    name: s.name,
    version: s.version,
    description: s.description,
    capabilities: s.capabilities,
    permissions: s.permissions,
    digest: s.digest,
    scope: 'shared',
    status: s.state,
    sharedBy: s.sharedBy,
    sharedAt: s.sharedAt,
    approvedBy: s.approvedBy || null,
    mine: s.sharedBy === user,
    canApprove: s.state === 'PENDING' && approver(user),
  }
}

export function pluginLibrary(state, user, approver = () => false) {
  const db = state()
  const personal = user ? db.personal?.[hash(user)] : null
  return {
    domains: domains(db, user),
    builtin: builtins.map((plugin) => ({ ...plugin })),
    local: (personal?.plugins || []).map(localView),
    shared: (db.plugins?.shared || []).map((s) =>
      sharedView(s, user, approver),
    ),
  }
}

export function plugins({ state, approver = () => false }) {
  const at = () => new Date().toISOString()
  function open(ctx) {
    if (!ctx?.user) throw Error('Sign in to continue.')
    const db = state()
    const personal = ((db.personal ??= {})[hash(ctx.user)] ??= blankProfile())
    personal.plugins ??= []
    db.plugins ??= {}
    db.plugins.shared ??= []
    return { user: ctx.user, mine: personal.plugins, shared: db.plugins.shared }
  }
  const findLocal = (mine, id) => {
    const p = mine.find((plugin) => plugin.id === id)
    if (!p) throw Error('That plugin is not in your local plugins.')
    return p
  }
  const findShared = (shared, id, digest) => {
    const i = shared.findIndex(
      (plugin) => plugin.id === id && (!digest || plugin.digest === digest),
    )
    if (i < 0) throw Error('Shared plugin not found. Reload the library.')
    return i
  }
  return {
    queries: {
      plugins: (_, ctx) => pluginLibrary(state, ctx?.user, approver),
    },
    mutations: {
      addPlugin(input, ctx) {
        const { mine } = open(ctx)
        const next = manifest(input)
        const prior = mine.find((plugin) => plugin.id === next.id)
        if (prior?.digest === next.digest)
          throw Error('That plugin is already added.')
        const record = { ...next, status: 'NEEDS_REVIEW', addedAt: at() }
        if (prior) Object.assign(prior, record)
        else mine.push(record)
        return localView(record)
      },
      reviewPlugin({ id, digest, enabled }, ctx) {
        if (reservedDomain(id)) {
          const { user } = open(ctx)
          const db = state()
          return reviewDomain(db, user, db.personal[hash(user)], {
            id,
            digest,
            enabled,
          })
        }
        const { mine } = open(ctx)
        const p = findLocal(mine, id)
        if (p.digest !== digest)
          throw Error('The plugin changed. Reload before reviewing it.')
        if (enabled) {
          p.status = 'ENABLED'
          p.enabledAt = at()
        } else p.status = 'DISABLED'
        return localView(p)
      },
      removePlugin({ id }, ctx) {
        const { mine } = open(ctx)
        const i = mine.findIndex((plugin) => plugin.id === id)
        if (i < 0) throw Error('That plugin is not in your local plugins.')
        mine.splice(i, 1)
        return true
      },
      sharePlugin({ id, digest }, ctx) {
        const { user, mine, shared } = open(ctx)
        const p = findLocal(mine, id)
        if (p.digest !== digest)
          throw Error('The plugin changed. Reload before sharing it.')
        if (p.status !== 'ENABLED')
          throw Error('Enable the plugin before sharing it.')
        if (p.sharedFrom)
          throw Error('This plugin was shared by another member.')
        const existing = shared.find((plugin) => plugin.id === id)
        if (existing && existing.sharedBy !== user)
          throw Error('Another member already shared a plugin with this ID.')
        const approved = approver(user)
        const record = {
          id: p.id,
          name: p.name,
          version: p.version,
          description: p.description,
          capabilities: [...p.capabilities],
          permissions: [...p.permissions],
          digest: p.digest,
          state: approved ? 'SHARED' : 'PENDING',
          sharedBy: user,
          sharedAt: at(),
          approvedBy: approved ? user : null,
          approvedAt: approved ? at() : null,
        }
        if (existing) Object.assign(existing, record)
        else shared.push(record)
        return sharedView(record, user, approver)
      },
      reviewSharedPlugin({ id, digest, approve }, ctx) {
        const user = ctx?.user
        const { shared } = open(ctx)
        if (!approver(user))
          throw Error('Only a workspace owner can review shared plugins.')
        const i = findShared(shared, id, digest)
        if (shared[i].state !== 'PENDING')
          throw Error('That share has already been reviewed.')
        if (!approve) {
          shared.splice(i, 1)
          return { id, state: 'REJECTED' }
        }
        Object.assign(shared[i], {
          state: 'SHARED',
          approvedBy: user,
          approvedAt: at(),
        })
        return sharedView(shared[i], user, approver)
      },
      unsharePlugin({ id, digest }, ctx) {
        const { user, shared } = open(ctx)
        const i = findShared(shared, id, digest)
        if (shared[i].sharedBy !== user && !approver(user))
          throw Error(
            'Only its sharer or a workspace owner can remove this share.',
          )
        shared.splice(i, 1)
        return true
      },
      installSharedPlugin({ id, digest }, ctx) {
        const { mine, shared } = open(ctx)
        const s = shared[findShared(shared, id, digest)]
        if (s.state !== 'SHARED')
          throw Error('This plugin is still waiting for approval.')
        const prior = mine.find((plugin) => plugin.id === id)
        if (prior?.digest === digest) {
          prior.status = 'ENABLED'
          prior.enabledAt = at()
          return localView(prior)
        }
        if (prior)
          throw Error(
            'You already have a local plugin with this ID. Remove it before adding the shared one.',
          )
        const record = {
          id: s.id,
          name: s.name,
          version: s.version,
          description: s.description,
          capabilities: [...s.capabilities],
          permissions: [...s.permissions],
          digest: s.digest,
          status: 'ENABLED',
          addedAt: at(),
          enabledAt: at(),
          sharedFrom: s.sharedBy,
        }
        mine.push(record)
        return localView(record)
      },
    },
  }
}
