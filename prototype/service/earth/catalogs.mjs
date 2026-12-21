import { freva } from './freva.mjs'
import { identifier, requireData } from './transport.mjs'
import { inspectGrid, loadGrid } from './zarr.mjs'

const cds = 'https://cds.climate.copernicus.eu/api'
const esgf = 'https://search.east.esgf.io'
const ref = 'https://api.climate-ref.org/api/v1/diagnostics/'
const km = 'https://km-scale-cloud.dkrz.de/datasets'
const availability =
  'https://www.climate-resource.com/tools/esm-model/cmip7-availability'
const clean = (s) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .slice(0, 360)

async function collections(io) {
  const { collections } = await io.json(cds + '/catalogue/v1/collections')
  return collections.map((x) => ({
    id: identifier(x.id),
    title: x.title,
    extent: x.extent?.temporal?.interval,
    license: x.license,
    url: 'https://cds.climate.copernicus.eu/datasets/' + x.id,
    description: clean(x.description),
  }))
}
async function inspectCds(io, item) {
  const { inputs } = await io.json(cds + '/retrieve/v1/processes/' + item.id)
  return Object.fromEntries(
    Object.entries(inputs).map(([key, { schema }]) => {
      const choices = schema?.items?.enum ?? schema?.enum
      return [
        key,
        choices
          ? {
              count: choices.length,
              values:
                choices.length > 160 && key !== 'variable'
                  ? [choices[0], choices.at(-1)]
                  : choices,
            }
          : schema?.type,
      ]
    }),
  )
}

// Only public facets advertised by the federation can leave the server.
// Arbitrary CQL, URLs, project text and credentials are never forwarded.
async function federation(io, { collection, filters = {} }) {
  const { collections } = await io.json(esgf + '/collections')
  const c = collections.find((x) => x.id === collection)
  requireData(
    c,
    'Select a collection from ' + collections.map((x) => x.id).join(', ') + '.',
  )
  const where = ['latest = true', 'retracted = false']
  for (const [name, value] of Object.entries(filters)) {
    const field = collection.toLowerCase() + ':' + identifier(name)
    requireData(
      Array.isArray(c.summaries?.[field]) &&
        c.summaries[field].includes(identifier(value)),
      'Use a published ' + name + ' in ' + collection + '.',
    )
    where.push('"' + field + '" = \'' + value + "'")
  }
  const query = new URLSearchParams({
    collections: collection,
    limit: '12',
    'filter-lang': 'cql2-text',
    filter: where.join(' AND '),
  })
  const results = await io.json(esgf + '/search?' + query, 6_000_000)
  return results.features.map(
    ({ properties: p, id, assets, collection: actual }) => {
      requireData(
        actual === collection && p.latest === true && p.retracted === false,
      )
      const facets = Object.fromEntries(
        Object.entries(p)
          .filter(([k]) => k.startsWith(collection.toLowerCase() + ':'))
          .map(([k, v]) => [k.split(':')[1], v]),
      )
      requireData(
        Object.entries(filters).every(([key, v]) => facets[key] === v),
      )
      return {
        id,
        title: facets.variable_long_name || facets.variable_id,
        unit: facets.variable_units,
        extent: [p.start_datetime, p.end_datetime],
        matched: results.numberMatched,
        url:
          esgf +
          '/collections/' +
          collection +
          '/items/' +
          encodeURIComponent(id),
        details: {
          facets,
          files: Object.keys(assets).length,
          bytes: p.size,
          assets: Object.entries(assets)
            .slice(0, 5)
            .map(([name, a]) => ({
              name,
              bytes: a['file:size'],
              type: a.type,
            })),
        },
      }
    },
  )
}

async function cmip(io) {
  const html = (await io.get(availability, 10_000_000)).toString()
  const at = html.match(/Index built.*?<time dateTime="([^"]+)"/)?.[1]
  const matches = html.matchAll(
    /aria-label="([\w.-]+) ([\w.-]+): ([\d,]+) requests?, ([\d,]+) datasets?, ([\d,]+) members?"/g,
  )
  const rows = Array.from(matches, ([, model, experiment, ...counts]) => {
    const [requests, datasets, members] = counts.map((v) =>
      Number(v.replaceAll(',', '')),
    )
    return {
      id: model + ' ' + experiment,
      model,
      experiment,
      requests,
      datasets,
      members,
      at,
      url: availability,
    }
  })
  requireData(
    at && rows.length && new Set(rows.map((x) => x.id)).size === rows.length,
    'The live availability index changed format.',
  )
  return rows
}

async function diagnostics(io, { collection }) {
  const suffix = collection ? '?mip_era=' + collection : ''
  const { data } = await io.json(ref + suffix)
  return data.map((x) => {
    const id = identifier(x.provider.slug) + '/' + identifier(x.slug)
    return {
      id,
      title: x.name,
      description: clean(x.description),
      url: ref + id,
      collection,
      types: ['scalar', 'series'].filter((t) => x['has_' + t + '_values']),
      details: {
        method: clean(x.aft_link?.description),
        references: x.reference_datasets,
        groups: x.groups,
        version: x.promoted_version,
      },
    }
  })
}

async function metrics(io, source, { field }) {
  requireData(
    source.types.includes(field),
    'Select one available REF metric type.',
  )
  const limit = field === 'series' ? 25 : 500
  const url =
    source.url +
    '/values?value_type=' +
    field +
    '&limit=' +
    limit +
    (source.collection ? '&mip_era=' + source.collection : '')
  const rows = []
  let expected
  for (let page = 0; page < 4; page++) {
    const part = await io.json(url + '&offset=' + page * limit, 6_000_000)
    requireData(
      Number.isSafeInteger(part.total_count) &&
        part.total_count > 0 &&
        part.total_count <= 4 * limit &&
        (expected === undefined || expected === part.total_count),
      'No complete REF selection fits this request. Narrow the diagnostic or select one CMIP era.',
    )
    expected = part.total_count
    requireData(part.data.length === Math.min(limit, expected - page * limit))
    for (const r of part.data) {
      requireData(
        Number.isSafeInteger(r.id) &&
          Number.isSafeInteger(r.execution_id) &&
          r.dimensions &&
          (!source.collection ||
            !r.dimensions.mip_era ||
            r.dimensions.mip_era === source.collection),
      )
      const base = {
        ...r.dimensions,
        kind: r.kind,
        execution_id: r.execution_id,
        metric_id: r.id,
        units: r.value_units ?? r.attributes?.value_units ?? null,
        verification: r.verification_status ?? 'unspecified',
        outlier: r.is_outlier ?? null,
      }
      if (field === 'scalar') {
        requireData(Number.isFinite(r.value))
        rows.push({ ...base, value: r.value })
      } else {
        requireData(
          r.index?.length > 0 &&
            r.index.length === r.values?.length &&
            r.values.every(Number.isFinite),
        )
        r.values.forEach((value, i) =>
          rows.push({
            ...base,
            index_name: r.index_name,
            index: r.index[i],
            calendar: r.calendar,
            value,
          }),
        )
      }
      requireData(rows.length <= 30000)
    }
    if (page * limit + part.data.length === part.total_count) break
  }
  requireData(
    new Set(rows.map((x) => JSON.stringify([x.metric_id, x.index]))).size ===
      rows.length,
  )
  return {
    rows,
    unit: rows.some((r) => r.units)
      ? 'see units column'
      : 'No units supplied by provider',
    note:
      'Published Climate REF diagnostic outputs. ' +
      source.description +
      ' Keep model, reference, metric, region, member, experiment, verification flags and era distinct. Keep missing units blank. Report numbers without a unit suffix in that case and mention once that the provider omitted the units. Never mix unlike metrics. Reference-only entries can appear alongside model results.',
  }
}

export const catalogs = {
  freva,
  cds: {
    description:
      'Copernicus CDS collections, date coverage, license and request schema. Metadata only. Retrieval requires a CDS account.',
    search: collections,
    inspect: inspectCds,
  },
  esgf: {
    description:
      'Live ESGF STAC. Required collection (CMIP6 or CMIP7 for model data) and optional filters by published source_id, experiment_id, variable_id, frequency, member_id or variant_label. Sample of at most 12 latest datasets, file metadata only. Always distinguish sample from total.',
    collections: [
      'CMIP6',
      'CMIP7',
      'CMIP6Plus',
      'CORDEX-CMIP6',
      'obs4MIPs',
      'obs4REF',
    ],
    filters: [
      'experiment_id',
      'variable_id',
      'frequency',
      'member_id',
      'variant_label',
      'source_id',
      'table_id',
      'grid_label',
      'activity_id',
      'institution_id',
    ],
    search: federation,
  },
  cmip7: {
    description:
      'Climate Resource live model and experiment availability counts. Load inventory only, never climate measurements.',
    search: cmip,
    inventory: true,
  },
  ref: {
    description:
      'Climate REF methods and precomputed dashboard diagnostics. Optional collection CMIP6 or CMIP7. Load field scalar or series if available.',
    collections: ['CMIP6', 'CMIP7'],
    search: diagnostics,
    load: metrics,
  },
  dkrz: {
    description:
      'Live DKRZ km-scale cloud. Search dataset ID terms. Inspect variables before loading a monthly single series.',
    search: async (io) =>
      (await io.json(km)).map((id) => ({
        id: identifier(id),
        url: km + '/' + id + '/kerchunk',
      })),
    monthly: true,
    inspect: inspectGrid,
    load: loadGrid,
  },
  era5: {
    description:
      'ERA5 monthly reanalysis via DKRZ Waterpark. Omit terms to see all native fields. Coarse HEALPix grid. Use highest resolution fitting 30000 cell-months. No accumulation conversions.',
    search: async (io) => {
      const items = [1, 2, 3].map((level) => ({
        id: 'ERA5 monthly HEALPix NSIDE ' + 2 ** level,
        cells: 12 * 4 ** level,
        url:
          'https://s3.waterpark.dkrz.de/reanalysis/healpix/era5/P1M/level_' +
          level +
          '.zarr',
      }))
      // The same product is offered at multiple resolutions. Discover the
      // fields once, then revalidate them on the selected grid before loading.
      const { variables } = await inspectGrid(io, items[0])
      const fields = variables
        .filter((v) => v.readable)
        .map(({ name, label, unit, original }) => ({
          name,
          label,
          unit,
          original,
        }))
      return items.map((item) => ({ ...item, fields }))
    },
    monthly: true,
    inspect: inspectGrid,
    load: loadGrid,
    attribution:
      'Contains modified Copernicus Climate Change Service information via DKRZ Waterpark, CC BY 4.0. The European Commission and ECMWF are not responsible for this use.',
  },
}
