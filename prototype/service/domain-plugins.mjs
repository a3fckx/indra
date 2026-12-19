// Server-shipped providers only. Researcher manifests are descriptions and
// cannot introduce handlers, endpoints, Python or permissions.
import { hash, read } from './science.mjs'
import { domainIntent, domainPrompt, earthExample } from './domain-intent.mjs'
import { acquireEarth } from './earth/source.mjs'
import { DataIssue } from './climate/acquire.mjs'

const earth = {
  id: 'earth-science',
  name: 'Earth Science',
  version: '2.0.0',
  description:
    'Explore climate catalogs, load public monthly fields, evaluate model results and map change with AlphaEarth.',
  capabilities: [
    'Inspect Copernicus CDS and ESGF records and live CMIP7 availability',
    'Analyze supported DKRZ monthly fields and Climate REF diagnostics',
    'Compare AlphaEarth tiles from 2017 through 2025 where available',
    'Compare two years in a window up to 15.36 km wide at 320 m resolution',
    'Inspect cells and download the vectors, map and editable Python',
  ],
  permissions: [
    'Look up public catalog records and data on your research requests',
    'Public identifiers and facets sent to CDS, DKRZ, ESGF, Climate Resource and Climate REF',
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
