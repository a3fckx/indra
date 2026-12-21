import { hash } from '../science.mjs'
import { DataIssue, csv } from '../climate/acquire.mjs'
import { catalogs } from './catalogs.mjs'
import { requireData, transport } from './transport.mjs'

export const earthGuide = [
  'For a requested public Earth Science lookup, import or evaluation, reply only EARTH followed by one JSON object. Use Freva for explicit Freva requests. Otherwise use an exact local measurement when available unless the researcher requests live data. No calls for private, offline, hypothetical or explanatory requests.',
  'Exact first command syntax EARTH {"search":"<provider ID>"}. Optional additional keys: terms (space-separated string of dataset ID or title words matched locally, omit to list), collection (only ESGF or REF), filters (only ESGF or Freva, object of published facet names to string values). Use only the listed keys. Choose dates and fields AFTER search. Never include private data, code or URLs.',
  ...Object.entries(catalogs).map(([id, c]) => id + ' — ' + c.description),
].join('\n')

function actions(catalog, item, metadataOnly = item?.loadable === false) {
  const commands = []
  if (!item && !catalog.inventory)
    commands.push('Inspect a result by number with EARTH {"inspect":<number>}.')
  if (catalog.inventory)
    commands.push(
      'To analyze the matched index rows use EARTH {"load":"inventory"}.',
    )
  if (metadataOnly) {
    commands.push(
      'Metadata only. Refine with another search if needed. Do not load this selection.',
    )
  } else if (catalog.load) {
    commands.push(
      'For a requested calculation now use EARTH {"load":<number>,"field":"<field>"} or replace load with evaluate for comparisons. You may supply an array of up to three compatible result numbers.',
    )
    if (catalog.monthly)
      commands.push(
        'Use the exact readable variable name. Include start and end as YYYY-MM for a monthly subset.',
      )
    else
      commands.push(
        'Field must be one of the offered types. Use scalar for per-model scores and series for indexed values.',
      )
  }
  if (item)
    commands.push(
      'Inspection complete for this result. Do not inspect it again.',
    )
  return (
    commands.join(' ') +
    ' For discovery alone answer directly with descriptive links, dates and limitations. Never present metadata as measurements.'
  )
}
const props = (value, allowed) =>
  requireData(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.keys(value).every((k) => allowed.includes(k)),
    'Choose only the fields offered for this operation.',
  )
const words = (s) =>
  s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
function cell(v) {
  if (v == null) return ''
  requireData(
    ['number', 'boolean', 'string'].includes(typeof v) &&
      !/[\x00-\x1f]/.test(String(v)),
  )
  if (typeof v === 'string') {
    requireData(!/^\s*[=+@-]/.test(v), 'The provider returned unsafe CSV text.')
    return '"' + v.replaceAll('"', '""') + '"'
  }
  return String(v)
}

function table(rows) {
  requireData(
    rows.length && rows.length <= 30000,
    'Choose a nonempty selection of up to 30,000 rows.',
  )
  const columns = [...new Set(rows.flatMap(Object.keys))]
  requireData(columns.every((k) => /^[a-zA-Z][\w.-]*$/.test(k)))
  const body =
    columns.join(',') +
    '\n' +
    rows
      .map((row) =>
        columns
          .map((k) => cell(Object.hasOwn(row, k) ? row[k] : null))
          .join(','),
      )
      .join('\n') +
    '\n'
  requireData(
    Buffer.byteLength(JSON.stringify(body)) <= 2250000,
    'Choose a smaller subset for the offline workspace.',
  )
  csv(body)
  return { body, columns }
}

export function earthSession({ fetcher, signal, check, provider }) {
  const io = transport(fetcher, signal, check)
  let catalog, search, results, choices
  const record = (n) => {
    requireData(
      Number.isInteger(n) && n > 0 && n <= choices?.length,
      'Choose a numbered catalog result from this search.',
    )
    return choices[n - 1]
  }
  async function step(command) {
    check()
    if (!catalog || Object.hasOwn(command, 'search')) {
      // A failed replacement search must not leave old numbered results usable.
      choices = []
      results = []
      props(command, ['search', 'terms', 'collection', 'filters'])
      const { search: id, terms = '', collection, filters } = command
      requireData(
        typeof id === 'string' &&
          Object.hasOwn(catalogs, id) &&
          typeof terms === 'string' &&
          terms.length <= 160,
        'Select one available Earth Science catalog.',
      )
      const adapter = catalogs[id]
      if (collection !== undefined)
        requireData(
          adapter.collections?.includes(collection),
          'Select a supported collection for this catalog.',
        )
      if (filters !== undefined) {
        requireData(adapter.filters, 'This catalog uses terms only.')
        props(filters, adapter.filters)
      }
      const query = words(terms)
      const all = await adapter.search(io, command)
      search = command
      catalog = adapter
      results = all.filter((r) => {
        const text = words(
          [
            r.id,
            r.title,
            r.description,
            r.collection,
            JSON.stringify(r.fields),
          ].join(' '),
        )
        return query.every((t) => text.includes(t))
      })
      choices = results.slice(0, 12)
      return {
        info: {
          provider: id,
          scope: catalog.description,
          matches: results.length,
          ...(results.length
            ? {}
            : {
                availableIDs: all.slice(0, 5).map((r) => r.id),
                hint: 'Use a shorter search or omit terms. No rows matched.',
              }),
          items: choices.map(({ details, description, meta, ...r }, i) => ({
            number: i + 1,
            ...r,
          })),
          actions: results.length
            ? actions(
                catalog,
                undefined,
                choices.every((x) => x.loadable === false),
              )
            : earthGuide,
        },
      }
    }
    if (Object.hasOwn(command, 'inspect')) {
      props(command, ['inspect'])
      const item = record(command.inspect)
      const details = (await catalog.inspect?.(io, item)) ?? item.details
      return {
        info: {
          number: command.inspect,
          id: item.id,
          url: item.url,
          description: item.description,
          details,
          fields:
            item.types ??
            details?.variables?.filter((x) => x.readable).map((x) => x.name),
          actions: actions(catalog, item),
        },
      }
    }
    props(command, ['load', 'evaluate', 'field', 'start', 'end'])
    requireData(
      Object.hasOwn(command, 'load') !== Object.hasOwn(command, 'evaluate'),
    )
    const selection = command.load ?? command.evaluate
    const inventory = selection === 'inventory'
    const numbers = Array.isArray(selection) ? selection : [selection]
    requireData(
      numbers.length &&
        numbers.length <= 3 &&
        new Set(numbers).size === numbers.length,
    )
    const picks = inventory ? [] : numbers.map(record)
    requireData(
      !inventory || results.length > 0,
      'No matching inventory records were found.',
    )
    requireData(
      inventory
        ? catalog.inventory && command.field === undefined
        : catalog.load && typeof command.field === 'string',
      'This selection provides metadata only or requires a readable field. Inspect the result for supported inputs.',
    )
    for (const date of [command.start, command.end])
      if (date !== undefined)
        requireData(
          catalog.monthly &&
            typeof date === 'string' &&
            /^\d{4}-(0[1-9]|1[0-2])$/.test(date),
          'Use exact YYYY-MM bounds only on monthly fields.',
        )
    const ids = picks.map((x) => x.id)
    const plan = { version: 'indra.earth/1', provider, search, command, ids }
    const digest = hash(plan)
    const parts = []
    for (const r of picks) parts.push(await catalog.load(io, r, command))
    check()
    const first = parts[0] ?? {
      note: 'Climate Resource model/experiment counts only. Rows reflect the published index date, not climate measurements.',
      unit: 'counts',
    }
    requireData(
      parts.every(
        (x) =>
          x.unit === first.unit &&
          x.start === first.start &&
          x.end === first.end &&
          String(Object.keys(x.rows[0])) === String(Object.keys(first.rows[0])),
      ),
      'The selected fields differ in units, coverage or dimensions.',
    )
    const rows = inventory
      ? results.map(
          ({ model, experiment, requests, datasets, members, at }) => ({
            model,
            experiment,
            requests,
            datasets,
            members,
            at,
          }),
        )
      : parts.flatMap((p, i) =>
          p.rows.map((row) => ({ ...row, source: ids[i] })),
        )
    const { body, columns } = table(rows)
    // A small data dictionary lets the agent use exact category names and
    // handle missing units without sending full data columns to the model.
    const categories = {}
    for (const key of columns) {
      const unique = new Set()
      for (const row of rows) {
        const value = row[key]
        if (value == null) continue
        if (
          typeof value === 'number' ||
          String(value).length > 60 ||
          unique.size > 8
        ) {
          unique.clear()
          break
        }
        unique.add(value)
      }
      if (unique.size && unique.size <= 8) categories[key] = [...unique]
    }
    const label = inventory
      ? 'CMIP7 availability'
      : search.search.toUpperCase() +
        ' · ' +
        ids.join(', ') +
        ' · ' +
        command.field
    const bytes = Buffer.from(body)
    return {
      dataset: {
        ...plan,
        digest,
        spec: { id: 'earth-science', kind: 'table', label },
        url: (picks[0] ?? results[0]).url,
        unit: first.unit,
        note: first.note,
        attribution:
          search.search === 'freva' &&
          picks.some((x) => x.url.includes('/reanalysis/healpix/era5/'))
            ? catalogs.era5.attribution
            : catalog.attribution,
        fetchedAt: new Date().toISOString(),
        sources: io.sources,
        columns,
        categories,
        rows: rows.length,
        start: first.start,
        end: first.end,
        bytes: bytes.length,
        sha256: hash(bytes),
      },
      body,
    }
  }
  return async (command) => {
    try {
      return await step(command)
    } catch (e) {
      signal.throwIfAborted()
      check()
      if (e instanceof DataIssue) throw e
      throw new DataIssue(
        'Could not verify the requested public data. No analysis ran.',
      )
    }
  }
}
