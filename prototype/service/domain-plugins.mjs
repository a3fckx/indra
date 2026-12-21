// Server-shipped providers only. Researcher manifests are descriptions and
// cannot introduce handlers, endpoints, Python or permissions.
import { hash, read } from './science.mjs'
import { domainIntent, domainPrompt, earthExample } from './domain-intent.mjs'
import { acquireEarth } from './earth/source.mjs'
import { DataIssue } from './climate/acquire.mjs'

const earth = {
  id: 'earth-science',
  name: 'Earth Science',
  version: '2.1.0',
  description:
    'Explore climate catalogs, load public monthly fields, evaluate model results and map change with AlphaEarth.',
  capabilities: [
    'Search DKRZ Freva and load supported monthly Waterpark grids',
    'Inspect Copernicus CDS and ESGF records and live CMIP7 availability',
    'Analyze supported DKRZ monthly fields and Climate REF diagnostics',
    'Compare AlphaEarth tiles from 2017 through 2025 where available',
    'Compare two years in a window up to 15.36 km wide at 320 m resolution',
    'Inspect cells and download the vectors, map and editable Python',
  ],
  permissions: [
    'Look up public catalog records and data on your research requests',
    'Public identifiers and facets sent to Freva, CDS, DKRZ, ESGF, Climate Resource and Climate REF',
    'Public tile IDs sent to Source Cooperative',
    'Offline Python',
    'Results saved in this project',
  ],
  operation:
    'Map cosine distance between satellite embeddings at this point for two years. The result does not measure rainfall, vegetation or land cover directly.',
  ...earthExample,
  starter: domainPrompt(earthExample),
  digest: hash(
    [
      'domain-intent.mjs',
      'domain-plugins.mjs',
      'earth/catalogs.mjs',
      'earth/freva.mjs',
      'earth/transport.mjs',
      'earth/zarr.mjs',
      'earth/session.mjs',
      'earth/source.mjs',
      'earth/change.py',
      'earth/tiles.json.gz',
    ].map((path) => hash(read(path))),
  ),
  acquire: acquireEarth,
  program: ({ map }) =>
    read('earth/change.py')
      .toString()
      .replace('HEIGHT', String(map.height))
      .replace('WIDTH', String(map.width)),
}
const providers = new Map([earth].map((p) => [p.id, p]))
export const reservedDomain = (id) => providers.has(id)
const enabled = (db, user, p) =>
  !!user && db.personal?.[hash(user)]?.domains?.[p.id] === p.digest
export function domains(db, user) {
  return Array.from(providers.values(), ({ acquire, program, ...p }) => ({
    ...p,
    scope: 'builtin',
    status: enabled(db, user, p) ? 'ENABLED' : 'DISABLED',
  }))
}
export function reviewDomain(db, user, personal, { id, digest, enabled }) {
  const provider = providers.get(id)
  if (!provider || provider.digest !== digest)
    throw Error('The plugin changed. Reload before reviewing it.')
  personal.domains ??= {}
  if (enabled) personal.domains[id] = digest
  else delete personal.domains[id]
  return domains(db, user).find((p) => p.id === id)
}
export function offerDomain(db, user, question, python, online) {
  const spec = domainIntent(question)
  if (!spec) return
  if (spec.issue) return { tools: {}, fileIssue: spec.issue }
  const p = providers.get(spec.id)
  if (!p || !enabled(db, user, p))
    return {
      tools: {},
      fileIssue:
        'Enable the requested domain under Project → Plugins before importing data.',
    }
  if (!online || !python)
    return {
      tools: {},
      fileIssue:
        'This plugin requires public imports and an enabled Python worker in this project.',
    }
  const plan = { spec, provider: p.digest, operation: p.operation }
  return {
    tools: { RUN_PLUGIN: { ...plan, digest: hash(plan) } },
    download: true,
  }
}
export function checkDomain(db, job) {
  const { spec, provider, digest, operation } = job.plugin
  const p = providers.get(spec.id)
  if (
    !p ||
    !enabled(db, job.requestedBy, p) ||
    p.digest !== provider ||
    hash({ spec, provider, operation }) !== digest ||
    hash(domainIntent(job.request) ?? null) !== hash(spec)
  )
    throw Error(
      'Plugin access or the selected input changed. Review the plugin and request again.',
    )
  return p
}
export async function runDomain(db, job, signal, fetcher, check) {
  const provider = checkDomain(db, job)
  const imported = await provider.acquire(job.plugin, signal, fetcher, check)
  check()
  if (hash(Buffer.from(imported.body)) !== imported.dataset.sha256)
    throw new DataIssue('The plugin input changed before analysis.')
  return { ...imported, code: provider.program(imported.dataset) }
}

export function earthAccess(db, user) {
  return enabled(db, user, earth) ? earth.digest : undefined
}

// Answer setup questions locally, even when the plugin (and hence the
// EARTH command) is unavailable. Never treat a question as consent.
export function earthPluginHelp(db, job, python, online) {
  if (
    !job.requestedBy ||
    job.resumedFrom ||
    job.automatic ||
    job.goalId ||
    job.fileIssue
  )
    return
  const question = job.request.trim()
  const freva = /\bfreva\b/i
  const local = /\b(?:earthkit|cdsapi|cds|copernicus)\b/i
  const setup =
    /\b(?:plug-?ins?|enable|enabled|activation|permissions?)\b/i.test(
      question,
    ) &&
    /^(?:which|what|how|where|is|are|do|does|can|could|why|enable|check|required)\b/i.test(
      question,
    )
  let subject = question
  if (
    setup &&
    !freva.test(question) &&
    !local.test(question) &&
    (/\b(?:that|it|this)\b[?.! ]*$/i.test(question) ||
      /^(?:which|what) plug-?in (?:is required|do I need|should I enable)[?.! ]*$/i.test(
        question,
      ))
  ) {
    const previous = db.turns
      .slice(0, db.turns.indexOf(job))
      .findLast((t) => t.threadId === job.threadId && t.state === 'COMPLETE')
    if (previous?.requestedBy === job.requestedBy) subject = previous.request
  }
  const active = enabled(db, job.requestedBy, earth)
  const missing = [!python && 'Python', !online && 'public imports'].filter(
    Boolean,
  )
  const blocked =
    (!active || missing.length) &&
    freva.test(question) &&
    /^(?:please |can you |could you )*(?:search|fetch|import|load|find|plot|download|query|list)\b/i.test(
      question,
    ) &&
    !/\b(?:offline|without|explain|example|code|instead|local|avoid)\b/i.test(
      question,
    )
  if (!setup && !blocked) return
  const lines = []
  let open = 'datasets'
  const liveFreva = freva.test(subject)
  const cds = /\b(?:cds|copernicus)\b/i.test(subject)
  if (liveFreva || cds || /\bearth science\b/i.test(subject)) {
    lines.push(
      (liveFreva
        ? 'Live Freva requests in Chat use the built-in Earth Science plugin. '
        : cds
          ? 'Indra uses Earth Science to look up CDS catalogue metadata in Chat. '
          : 'Earth Science is a built-in plugin. ') +
        (active
          ? 'It’s enabled for you in this project.'
          : 'It’s disabled for you in this project.'),
    )
    if (missing.length)
      lines.push(
        'Ask the project administrator to enable ' +
          missing.join(' and ') +
          ' first.',
      )
    if (!active) {
      open = 'plugins'
      lines.push(
        'Open Plugins → Installed, review the permissions and select Enable Earth Science.',
      )
    }
    if (liveFreva)
      lines.push(
        'You can browse Data → Freva · Public projects without enabling the plugin. Only supported monthly Waterpark grids can be loaded.',
      )
  }
  if (setup && local.test(subject)) {
    if (!liveFreva && /\b(?:earthkit|example|local|script)\b/i.test(subject))
      open = 'datasets'
    lines.push(
      'The local CDS and Earthkit example needs no Indra plugin. Choose Data → Copernicus CDS and Earthkit → Download Python. For downloads, configure your own CDS account locally and accept the dataset terms. Keep keys out of Chat.',
    )
  }
  if (lines.length)
    return {
      version: earth.version,
      text: lines.join('\n\n') + '\n[[open:' + open + ']]',
    }
}
