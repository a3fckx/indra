// DKRZ's shared Freva vocabulary covers CMIP, CORDEX, reanalyses and
// Waterpark. Resolve public facet values before sending them to DKRZ.
import { hash } from '../science.mjs'
import { requireData, transport } from './transport.mjs'
import { inspectGrid, loadGrid } from './zarr.mjs'

const api = 'https://freva.dkrz.de/api/freva-nextgen/databrowser'
export const publicProjects = [
  'cmip6',
  'cordex',
  'cordex-cmip6',
  'icdc',
  'nukleus',
  'observations',
  'reanalysis',
  'waterpark',
]
const keys = [
  'project',
  'experiment',
  'model',
  'variable',
  'time_frequency',
  'ensemble',
  'institute',
  'grid_label',
  'format',
]
const simple = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,95}$/
const locationLimit = 150

function facetsOf(result, filters) {
  const total = result.total_count
  requireData(Number.isSafeInteger(total) && total >= 0)
  const facets = {}
  for (const key of keys) {
    const values = result.facets?.[key] ?? []
    requireData(Array.isArray(values) && values.length % 2 === 0)
    const pairs = []
    for (let i = 0; i < values.length; i += 2) {
      const value = values[i],
        count = values[i + 1]
      if (typeof value !== 'string' || !simple.test(value)) continue
      if (key === 'project' && !publicProjects.includes(value)) continue
      requireData(Number.isSafeInteger(count) && count >= 0 && count <= total)
      if (count) pairs.push({ value, count })
    }
    if (total && filters[key])
      requireData(
        pairs.some((p) => p.value === filters[key] && p.count === total),
        'Freva did not confirm the complete ' + key + ' selection.',
      )
    facets[key] = pairs
  }
  return { total, facets }
}

const endpoint = (kind, filters) =>
  api +
  '/' +
  kind +
  '/freva/uri?' +
  new URLSearchParams({ ...filters, translate: 'true' })

async function metadata(io, filters) {
  const result = await io.json(endpoint('metadata-search', filters))
  return facetsOf(result, filters)
}

// Data tab. Never forward the local workspace ID or free text.
export function projectMetadata({ project }, { signal }) {
  requireData(project === undefined || publicProjects.includes(project))
  return metadata(
    transport(fetch, signal, () => signal.throwIfAborted()),
    project ? { project } : {},
  )
}

function summary(filters, { total, facets }) {
  const title = filters.project || 'Public projects'
  const counts = filters.project
    ? total
    : facets.project.reduce((n, p) => n + p.count, 0)
  const groups = filters.project ? keys.filter((k) => !filters[k]) : ['project']
  return {
    id: 'freva-index-' + hash(filters).slice(0, 16),
    title,
    matched: counts,
    loadable: false,
    url: endpoint('metadata-search', filters),
    description:
      'Catalogue counts only. Narrow the search to at most ' +
      locationLimit +
      ' locations.',
    fields: Object.fromEntries(
      groups.map((k) => [k, facets[k].slice(0, 12).map((p) => p.value)]),
    ),
    details: {
      indexedObjects: counts,
      exampleFacets: Object.fromEntries(
        groups.map((k) => [k, facets[k].slice(0, 16)]),
      ),
    },
  }
}

function location(row, filters, url) {
  // Locations are data, never instructions to read host files. Only the
  // reviewed Waterpark monthly store layout is a network fetch target.
  const uri = row.uri
  requireData(
    typeof uri === 'string' &&
      uri.length < 2048 &&
      /^(?:file:\/\/\/|https:\/\/|s3:\/\/)[\w./+-]+$/.test(uri) &&
      !uri.split('/').some((p) => p === '..' || p === '.'),
    'Unsupported Freva location.',
  )
  const monthly = uri.match(
    /^https:\/\/s3\.waterpark\.dkrz\.de\/[\w.-]+\/healpix\/([\w.-]+)\/P1M\/level_([0-9])\.zarr$/,
  )
  const loadable = !!monthly && filters.project === 'waterpark'
  const title = loadable
    ? monthly[1] + ' · monthly · level ' + monthly[2]
    : uri.split('/').at(-1)
  const access = loadable
    ? 'Inspect monthly fields before loading.'
    : 'Location only. This file or storage layout cannot be read by Indra. Archive files require authorized provider access.'
  return {
    id: 'freva-' + hash(uri).slice(0, 20),
    title,
    loadable,
    url: loadable ? uri : url,
    ...(loadable ? { cells: 12 * 4 ** Number(monthly[2]) } : {}),
    selectedField: filters.variable,
    description: Object.values(filters).join(' ') + ' · ' + access,
    details: { uri, access },
  }
}

async function search(io, { filters = {} }) {
  if (!Object.keys(filters).length) return [summary({}, await metadata(io, {}))]
  const { project } = filters
  requireData(
    publicProjects.includes(project),
    'Choose a public Freva project or omit filters to list projects.',
  )
  const index = await metadata(io, { project })
  for (const [key, value] of Object.entries(filters)) {
    requireData(
      index.facets[key]?.some((p) => p.value === value),
      'Choose a published Freva ' + key + ' for ' + project + '.',
    )
  }
  const result =
    Object.keys(filters).length === 1 ? index : await metadata(io, filters)
  if (!result.total) return []
  if (result.total > locationLimit) return [summary(filters, result)]
  const url = endpoint('extended-search', filters)
  const page = await io.json(url)
  const { total } = facetsOf(page, filters)
  requireData(
    total === result.total &&
      Array.isArray(page.search_results) &&
      page.search_results.length === total,
    'Freva returned a partial or changed selection. Narrow it and try again.',
  )
  const items = page.search_results.map((row) => location(row, filters, url))
  requireData(
    new Set(items.map((x) => x.id)).size === total,
    'Freva returned duplicate locations.',
  )
  // Coarse grids first, so usable resolutions survive the agent's 12-item window.
  return items.sort((a, b) => (a.cells ?? Infinity) - (b.cells ?? Infinity))
}

export const freva = {
  description:
    'DKRZ Freva. Omit filters to list public projects. Use filters project, experiment, model, variable, time_frequency, ensemble, institute, grid_label or format. For live ERA5 temperature use {"search":"freva","filters":{"project":"waterpark","experiment":"era5","variable":"tas","time_frequency":"mon"}}. Use project cmip6 for CMIP6. Large searches return an index to refine. Only public monthly Waterpark grids can be loaded. Inspect first and choose the finest grid within 30000 cell-months.',
  collections: ['freva'],
  filters: keys,
  monthly: true,
  search,
  async inspect(io, item) {
    if (!item.loadable) return item.details
    const grid = await inspectGrid(io, item)
    requireData(
      Number.isInteger(grid.nside) && 12 * grid.nside ** 2 === item.cells,
      'Freva grid resolution changed.',
    )
    return { ...item.details, ...grid }
  },
  async load(io, item, command) {
    requireData(
      item.loadable,
      'Freva metadata only. Choose a public monthly Waterpark grid.',
    )
    requireData(
      !item.selectedField || item.selectedField === command.field,
      'Choose the variable from the Freva search or search again.',
    )
    await this.inspect(io, item)
    return loadGrid(io, item, command)
  },
}
