import { cmipAvailability, cmipDocs } from './cmip7.mjs'
import { read, hash } from './science.mjs'
import { compareEerie } from './research-tools.mjs'
const source = JSON.parse(read('dkrz.json'))
const { catalog, plan, series, guide, catalogueHash, at } = source
const { points, ...comparison } = compareEerie(source)
export const catalogHas = (id) => catalog.includes(id)
const lookup = new Map(series.map((s) => [s.id, s]))
export const cloud = {
  guide,
  at,
  count: catalog.length,
  hash: catalogueHash,
  provider: plan.provider,
  loaded: plan.ids,
}
const fields = (s) =>
  s
    .toLowerCase()
    .replace(/\berrie\b/g, 'eerie')
    .replace(/\batmosphere|\batmospheric/g, 'atmos')
    .replace(/\bmonthly\b/g, 'mon')
    .replace(/\bdaily\b/g, 'day')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
const indexed = catalog.map((id) => ({
  id,
  terms: new Set(fields(id).map((x) => (x === 'daily' ? 'day' : x))),
}))
const vocabulary = new Set(indexed.flatMap((d) => [...d.terms]))
export const cloudQuestion = (q) =>
  /\b(cmip[ -]?7|eerie|errie|tas_gmean|ssp245|km-scale|dkrz cloud|cloud datasets?|datasets?|ifs-fesom2|icon-esm-er|cordex-cmip6|nextgems)\b/i.test(
    q,
  ) || q.includes('km-scale-cloud.dkrz.de')
export function datasets(question, limit = 10) {
  const q = question
    .toLowerCase()
    .replace(/\berrie\b/g, 'eerie')
    .replace(/\bifs[- ]fesom\b/g, 'ifs-fesom2')
    .replace(/sea surface temperature/g, 'sst')
  const terms = [
    ...new Set(
      fields(q).filter(
        (t) =>
          vocabulary.has(t) &&
          !['dkrz', 'eerie', 'a', 'in', 'r2', 'r3'].includes(t) &&
          !/^\d{4}$/.test(t),
      ),
    ),
  ]
  const exact = indexed.filter((d) => q.includes(d.id.toLowerCase()))
  const matches = exact.length
    ? exact
    : indexed
        .filter(
          (d) =>
            terms.every((t) => d.terms.has(t)) &&
            (!/\beerie\b/.test(q) ||
              /^(icon-esm-er|ifs-fesom2-sr|ifs-nemo-er)\./i.test(d.id)),
        )
        .sort((a, b) => Number(lookup.has(b.id)) - Number(lookup.has(a.id)))
  return {
    ...cloud,
    cmip7: cmipAvailability(q),
    total: matches.length,
    terms,
    items: matches.slice(0, limit).map(({ id }) => ({
      id,
      loaded: lookup.has(id),
      url: plan.provider + '/' + id + '/kerchunk',
    })),
  }
}
export function cloudDocs(question) {
  if (!cloudQuestion(question)) return []
  if (/\bcmip[ -]?7\b/i.test(question)) return cmipDocs(question)
  const { items, terms } = datasets(question, 5)
  const docs = []
  function add(id, title, quote, metadata = {}) {
    docs.push({
      id,
      agent: 'eerie',
      title,
      quote,
      digest: hash([id, quote]),
      url: guide,
      ...metadata,
    })
  }
  const stamp = question.match(/\b\d{4}-\d{2}(?:-\d{2})?\b/)?.[0]
  const ocean =
    /\b(ocean|land|sst|ifs|cordex|historical|precipitation|wind|salinity|nextgems)\b/i.test(
      question,
    )
  const relevant =
    !ocean &&
    (items.some((x) => x.loaded) ||
      !terms.length ||
      terms.every((t) => fields(plan.ids.join(' ')).includes(t)))
  const years = [...question.matchAll(/\b(19\d{2}|20\d{2})\b/g)].map(
    (m) => m[1],
  )
  if (relevant && !stamp) {
    const selected = years.length
      ? points.filter(
          ([month]) =>
            month.slice(0, 4) >= years[0] && month.slice(0, 4) <= years.at(-1),
        )
      : points
    if (!selected.length) return []
    const difference =
      selected.reduce((sum, [, v]) => sum + v, 0) / selected.length
    const windowPlan = years.length
      ? hash([comparison.plan, years])
      : comparison.plan
    add(
      'eerie:comparison',
      'EERIE · ICON SSP2-4.5 · tas_gmean',
      'Across ' +
        selected.length +
        ' shared monthly timestamps (' +
        selected[0][0] +
        ' to ' +
        selected.at(-1)[0] +
        '), member 3 minus member 2 averaged ' +
        difference +
        ' K for global 2 m air temperature. This ' +
        (Math.abs(difference) <= plan.toleranceK ? 'meets' : 'exceeds') +
        ' the ' +
        plan.toleranceK +
        ' K exploratory tolerance for the mean difference. These are simulations. A monthly global mean cannot recover daily hot area in R2.',
      {
        check: 'eerie_compare',
        expected: comparison,
        points: selected,
        sourceHash: comparison.source,
        plan: windowPlan,
        ids: plan.ids,
      },
    )
  }
  if (relevant && stamp) {
    for (const s of series) {
      const row = s.rows.find(([date]) => date.startsWith(stamp))
      if (row)
        add(
          'eerie:' + s.id + ':' + stamp,
          'EERIE · ' + s.id,
          s.id.split('.')[2] +
            ' · At ' +
            row[0] +
            ', global 2 m air temperature (tas_gmean) was ' +
            row[1] +
            ' K. Monthly simulation time coordinate.',
          {
            url: plan.provider + '/' + s.id + '/kerchunk',
            sourceHash: hash(s),
          },
        )
    }
    return docs
  }
  if (
    !stamp &&
    (!relevant || /catalog|index|access|dataset|icon-esm-er/i.test(question))
  ) {
    for (const { id, url, loaded } of items.slice(0, 3))
      add(
        'dkrz:' + id,
        'DKRZ · ' + id,
        loaded
          ? 'Local tas_gmean and time coordinates available.'
          : 'Catalogue entry only. No measurements loaded for this dataset.',
        { url, sourceHash: catalogueHash },
      )
  }
  if (
    !stamp &&
    (!items.length || /catalog|index|access|dataset/i.test(question))
  )
    add(
      'eerie:catalog',
      'DKRZ · km-scale cloud',
      catalog.length +
        ' dataset IDs indexed on ' +
        at.slice(0, 10) +
        '. Two EERIE ICON SSP2-4.5 members have monthly temperatures available locally. Search model, experiment, grid or frequency. Other entries link to the provider’s Zarr data.',
      { sourceHash: catalogueHash },
    )
  return docs
}
