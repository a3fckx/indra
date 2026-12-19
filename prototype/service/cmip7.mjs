import { read, hash } from './science.mjs'
const { at, rows, plan } = JSON.parse(read('cmip7.json'))
const vocabulary = new Set(
  rows.flatMap(([m, e]) => [m.toLowerCase(), e.toLowerCase()]),
)
export function cmipAvailability(question, limit = 64) {
  const q = question
    .toLowerCase()
    .replace(/\bcmip[ -]?7\b/g, '')
    .trim()
  const items = rows.filter(([model, experiment]) =>
    q
      .split(/\s+/)
      .every((t) => (model + ' ' + experiment).toLowerCase().includes(t)),
  )
  return {
    at,
    url: plan.url,
    total: items.length,
    count: rows.length,
    items: items.slice(0, limit),
  }
}
export function cmipDocs(question) {
  if (!/\bcmip[ -]?7\b/i.test(question)) return []
  const terms =
    question
      .toLowerCase()
      .match(/[a-z0-9.-]+/g)
      ?.filter((t) => vocabulary.has(t)) || []
  const { items } = cmipAvailability(terms.join(' '), 8)
  return items.map(([model, experiment, requests, datasets, members]) => {
    const title = 'CMIP7 · ' + model + ' · ' + experiment
    const quote = `Climate Resource availability index (${at}). ${datasets} datasets, ${members} members, ${requests} requests. Metadata only. Variable coverage and evaluation results require separate checks.`
    return {
      id: 'cmip7:' + model + ':' + experiment,
      agent: 'eerie',
      title,
      quote,
      digest: hash([title, quote]),
      url: plan.url,
    }
  })
}
