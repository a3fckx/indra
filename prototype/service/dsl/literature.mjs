import { hash, now } from '../science.mjs'

// Public topics are fixed. A lookup never serializes a program, study ID,
// project document or question into an external request.
const topics = {
  masks: 'scale spatial verification fractions skill score precipitation',
  mean: 'HEALPix equal area pixelization sphere',
  members: 'large ensemble climate internal variability ensemble size',
}
export const topicFor = (a) =>
  a.dataset === 'eerie'
    ? 'members'
    : a.nodes.some((n) => n.op === 'above')
      ? 'masks'
      : 'mean'
const seeds = {
  reference: [
    '10.1175/MWR-D-24-0120.1',
    'How to Derive Skill from the Fractions Skill Score',
    'Consider a random reference before drawing conclusions from spatial agreement.',
  ],
  masks: [
    '10.1175/2009WAF2222260.1',
    'Intercomparison of Spatial Forecast Verification Methods: Identifying Skillful Spatial Scales Using the Fractions Skill Score',
    'A neighborhood comparison could test sensitivity to scale. This paper assesses precipitation forecasts. Temperature masks from one simulation need their own evaluation.',
  ],
  mean: [
    '10.1086/427976',
    'HEALPix: A Framework for High-Resolution Discretization and Fast Analysis of Data Distributed on the Sphere',
    'Check the equal-area and hierarchical grid assumptions. The grid construction alone cannot establish that a particular reduction preserves a temperature statistic.',
  ],
  members: [
    '10.5194/esd-11-885-2020',
    'How large does a large ensemble need to be?',
    'Consider whether the ensemble size is adequate for the quantity of interest. A two-member comparison cannot establish general variability.',
  ],
}
function paper(topic, doi, title, origin, details = {}) {
  const id = doi.toLowerCase()
  const p = {
    topic,
    id,
    title,
    url: 'https://doi.org/' + id,
    origin,
    ...details,
  }
  return { ...p, digest: hash(p) }
}
export function readingList(topic, entries) {
  const [doi, title, why] = seeds[topic]
  const seed = paper(topic, doi, title, 'Method lead', { why })
  const items = new Map([[seed.id, seed]])
  for (const e of entries)
    if (e.paper?.topic === topic) items.set(e.paper.id, e.paper)
  return { query: topics[topic], papers: [...items.values()] }
}

const relevant = {
  masks: /fractions skill score|spatial verification|precipitation forecast/i,
  members: /climate|internal variability|climatolog/i,
  mean: /healpix|equal.area.+spher/i,
}
export async function recentPapers(topic, get = fetch) {
  if (!Object.hasOwn(topics, topic)) throw Error('Unknown topic')
  const url = new URL('https://api.crossref.org/works')
  const year = new Date().getUTCFullYear()
  url.search = new URLSearchParams({
    'query.title': topics[topic],
    filter:
      'type:journal-article,from-pub-date:' +
      (year - 2) +
      '-01-01,until-pub-date:' +
      now().slice(0, 10),
    rows: '8',
    select: 'title,DOI,published',
  })
  const response = await get(url, {
    signal: AbortSignal.timeout(10000),
    redirect: 'error',
  })
  if (!response.ok)
    throw Error('Crossref unavailable. Local reading list retained.')
  const items = (await response.json()).message.items
  const found = new Map(),
    retrieved = now()
  for (const item of items) {
    const title = item.title?.[0],
      doi = item.DOI
    if (
      typeof title !== 'string' ||
      !relevant[topic].test(title) ||
      !title.trim() ||
      title.length > 360 ||
      typeof doi !== 'string' ||
      !/^10\.\d{4,9}\/[-._;()/:a-z0-9]{1,180}$/i.test(doi)
    )
      continue
    const p = paper(topic, doi, title, 'Crossref metadata', {
      retrieved,
      year: item.published?.['date-parts']?.[0]?.[0],
    })
    found.set(p.id, p)
  }
  return [...found.values()]
}

// Human assessments are scoped to a specific receipt. A later exclusion
// withdraws the note from agent retrieval, preserving the decision record.
export function ledger(db) {
  const history = db.scienceReviews || []
  let previous = null
  for (const { digest, ...entry } of history) {
    if (entry.previous !== previous || hash(entry) !== digest)
      throw Error('Review history failed verification')
    previous = digest
  }
  return history
}
export function reviewDocuments(db) {
  return activeAssessments(ledger(db)).map((e) => ({
    id: 'reading:' + e.digest,
    agent: 'librarian',
    title: e.paper.title,
    url: e.paper.url,
    quote:
      'Researcher assessment for ' +
      e.study +
      (e.binding
        ? ' · ' + e.binding + ' (' + e.operation + ')'
        : ' · whole study') +
      ' · ' +
      e.action +
      ' · ' +
      e.locator +
      ' · ' +
      e.note +
      ' · DOI ' +
      e.paper.id +
      '. This is a review note. Independent replication remains open.',
    digest: e.digest,
    sourceHash: e.paper.digest,
  }))
}

// Explicit reading guides for known methods. Crossref titles alone never
// acquire an interpretation by lexical similarity.
const guides = {
  reference: {
    method: 'Random reference',
    locator: 'Abstract',
    scope:
      'Antonio and Aitchison (2025) derive a random forecast reference for the fractions skill score and show that the choice of reference affects the inferred scale of skill.',
    link: 'Indra asks a related cell-level question by holding both hot-cell totals fixed and randomizing location.',
    limit:
      'This is a separate overlap calculation. A random placement loses spatial structure and cannot establish forecast skill.',
    question:
      'How much overlap would remain if one mask kept its hot-cell count but lost its spatial pattern?',
    operations: ['compare', 'area_gap', 'disagreement'],
  },
  masks: {
    method: 'Neighborhood verification',
    locator: 'Abstract',
    scope:
      'The authors examine how precipitation forecast skill varies with spatial scale, including displacement in geometric examples.',
    link: 'The study compares hot cells. A neighborhood analysis could distinguish a small shift in location from disagreement that persists over a larger region.',
    limit:
      'Both maps here come from climate output. Comparing them does not establish forecast skill against observations. Indra has not computed a fractions skill score.',
    question:
      'Does disagreement shrink when the two masks are compared over larger neighborhoods?',
    operations: [
      'above',
      'expand',
      'compare',
      'area',
      'area_gap',
      'disagreement',
    ],
  },
  mean: {
    method: 'Equal-area grids',
    locator: 'Abstract',
    scope:
      'HEALPix organizes a spherical map into a hierarchy of equal-area pixels.',
    link: 'An unweighted average represents area only when each participating cell represents equal area.',
    limit:
      'A grid definition alone cannot verify the indexing, completeness or weighting of these files.',
    question:
      'Do the stored grid levels use the same cell hierarchy and equal weights?',
    operations: [
      'icon',
      'icon.z0',
      'global',
      'mean',
      'expand',
      'area',
      'area_gap',
      'disagreement',
    ],
  },
  members: {
    method: 'Ensemble size',
    locator: 'Abstract',
    scope:
      'The authors estimate how many ensemble members an analysis requires for a chosen climate quantity.',
    link: 'The paired series here describe a difference between two members. Estimating the spread of the full ensemble is a separate question.',
    limit:
      'The paper uses a different ensemble. Its sample sizes cannot be applied directly to this pair.',
    question:
      'Would the conclusion persist across other pairs of independent members?',
    operations: ['eerie.r2', 'eerie.r3', 'abs_gap'],
  },
}
export function methodsFor(a) {
  const topic = topicFor(a)
  const keys =
    topic === 'masks'
      ? [
          'masks',
          'mean',
          ...(a.nodes.some((n) => n.op === 'compare') ? ['reference'] : []),
        ]
      : [topic]
  return keys.map((key) => {
    const { operations, ...guide } = guides[key]
    return {
      ...guide,
      id: seeds[key][0].toLowerCase(),
      title: seeds[key][1],
      nodes: a.nodes
        .filter((n) => operations.includes(n.op))
        .map((n) => n.name),
    }
  })
}
export function studyReading(a, history) {
  const topic = topicFor(a)
  const list = readingList(topic, history)
  if (topic === 'masks')
    list.papers.push(...readingList('mean', history).papers)
  if (topic === 'masks' && a.nodes.some((n) => n.op === 'compare')) {
    const [doi, title, why] = seeds.reference
    const ref = paper('masks', doi, title, 'Method lead', { why, year: 2025 })
    if (!list.papers.some((p) => p.id === ref.id)) list.papers.push(ref)
  }
  list.papers = [...new Map(list.papers.map((p) => [p.id, p])).values()]
  return list
}

// A newer note replaces only the same binding. Exclusion withdraws the
// entire DOI for that study, including notes written before step links existed.
export function activeAssessments(history) {
  const latest = new Map()
  for (const e of history) {
    if (!e.paper) continue
    const key = JSON.stringify([e.study, e.paper.id])
    if (e.action === 'exclude') {
      latest.delete(key)
      continue
    }
    if (!latest.has(key)) latest.set(key, new Map())
    latest.get(key).set(e.binding ?? null, e)
  }
  const active = new Set([...latest.values()].flatMap((m) => [...m.values()]))
  return history.filter((e) => active.has(e))
}
