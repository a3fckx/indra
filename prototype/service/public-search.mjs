import { hash } from './science.mjs'
import { specialistVersion } from './specialists.mjs'

const clean = (v) =>
  String(v || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[\u0000-\u001f\s]+/g, ' ')
    .trim()
    .slice(0, 240)
function entry(index, item) {
  const dataset = index === 'DataCite',
    a = item.attributes
  if (dataset && a?.types?.resourceTypeGeneral !== 'Dataset') return
  const doi = clean(dataset ? item.id : item.DOI).toLowerCase()
  const title = clean(dataset ? a.titles?.[0]?.title : item.title?.[0])
  if (!title || !/^10\.\d{4,9}\/[-._;()/:a-z\d]+$/i.test(doi)) return
  const date = clean(
    dataset ? a.publicationYear : item.published?.['date-parts']?.[0]?.[0],
  )
  const year = /^\d{4}$/.test(date) ? date : ''
  const publisher = clean(dataset ? a.publisher : item['container-title']?.[0])
  const author = clean(
    dataset ? a.creators?.[0]?.name : item.author?.[0]?.family,
  )
  const url = 'https://doi.org/' + doi
  const kind = dataset ? 'Dataset' : 'Journal article'
  const quote = [kind, title, author, year, publisher, index + ' metadata', doi]
    .filter(Boolean)
    .join(' · ')
  return {
    id: 'doi:' + doi,
    agent: dataset ? 'commons' : 'librarian',
    index,
    kind,
    title,
    year,
    quote,
    url,
    digest: hash([doi, quote]),
    matched: [],
    adjusted: false,
  }
}
async function lookup(index, terms, signal, fetcher) {
  const article = index === 'Crossref'
  const url = new URL(
    article
      ? 'https://api.crossref.org/works'
      : 'https://api.datacite.org/dois',
  )
  url.search = new URLSearchParams(
    article
      ? {
          'query.bibliographic': terms,
          filter: 'type:journal-article',
          rows: 8,
          select: 'title,DOI,published,container-title,author',
        }
      : { query: terms, 'resource-type-id': 'dataset', 'page[size]': 12 },
  )
  const response = await fetcher(url, {
    redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    headers: { accept: 'application/json' },
  })
  if (!response.ok) throw Error('Index unavailable')
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    if ((size += chunk.length) > 2000000) throw Error('Response too large')
    chunks.push(chunk)
  }
  const data = JSON.parse(Buffer.concat(chunks))
  const seen = new Set()
  const hits = []
  for (const item of article ? data.message.items : data.data) {
    const h = entry(index, item)
    if (!h || seen.has(h.title.toLowerCase()) || seen.has(h.id)) continue
    seen.add(h.title.toLowerCase())
    seen.add(h.id)
    // DataCite can match a word in a contributor or affiliation alone.
    // Prefer explicit title matches and remove unrelated catalogue hits.
    const words = (v) => v.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []
    const title = words(h.title)
    const matched = words(terms).filter(
      (w) =>
        w.length >= 2 &&
        title.some(
          (t) => t === w || (w.length >= 5 && t.startsWith(w.slice(0, 5))),
        ),
    )
    if (!matched.length && !article) continue
    hits.push({ ...h, matched, score: 10 + matched.length - hits.length / 10 })
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, 3)
}

export async function publicSearch(
  { terms, indexes },
  signal,
  fetcher = fetch,
) {
  const results = await Promise.allSettled(
    indexes.map((index) => lookup(index, terms, signal, fetcher)),
  )
  signal.throwIfAborted()
  const hits = [],
    issues = []
  for (const [i, r] of results.entries()) {
    if (r.status !== 'fulfilled') issues.push(indexes[i] + ' is unavailable.')
    else if (!r.value.length)
      issues.push(indexes[i] + ' returned no matching records.')
    else hits.push(...r.value)
  }
  const plan = {
    publicQuery: { terms, indexes, issues },
    question: terms,
    hits,
    version: specialistVersion,
    policy: hash('indra.public-search/1'),
  }
  return { ...plan, digest: hash(plan) }
}

export function publicResults(search, children) {
  const { issues, indexes } = search.publicQuery
  const citations = []
  for (const index of indexes) {
    const matches = search.hits
      .map((h, i) => ({
        ...h,
        selected: children.some(
          (c) => c.agent === h.agent && c.selected === i + 1,
        ),
      }))
      .filter((h) => h.index === index)
    citations.push(
      ...matches
        .sort((a, b) => Number(b.selected) - Number(a.selected))
        .slice(0, 2),
    )
  }
  const rows = citations.map(
    (h, i) =>
      '- ' +
      h.kind +
      (h.year ? ' · ' + h.year : '') +
      ' · ' +
      h.title.replace(/[\[\]*`]/g, '').replace(/https?:\/\//gi, '') +
      ' [' +
      (i + 1) +
      ']',
  )
  const text = [
    ...rows,
    ...issues,
    ...(rows.length
      ? [
          'Catalogue records only. Open a citation to view the DOI or save it to the project.',
        ]
      : []),
  ].join('\n')
  return { text, citations }
}
