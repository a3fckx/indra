// Frozen smoke set. Before scoring: expect >= 9/12 first hits and no false
// positives on the two absent subjects. Compare term overlap on the same corpus.
// Excludes proof files so the evaluation is reproducible on clean checkouts.
import { workspace } from '../service/workspace.mjs'
import { documents, rank, tokens } from '../service/retrieval.mjs'
import { hash } from '../service/science.mjs'

const queries = [
  ['How large was the worst temperature gap for R1?', 'R1'],
  ['How many days failed R2?', 'R2'],
  ['Global mean temperature tolerance in kelvin', 'R1'],
  ['Which run measured hot area above 300 K?', 'R2'],
  ['Why do HEALPix cells get equal weight?', 'method:9'],
  ['How many finer cells make up each coarse cell?', 'method:12'],
  ['Where is the DKRZ object storage?', 'method:5'],
  [
    'Which catalogue has daily maximum and minimum air temperatures?',
    'hub:chirts',
  ],
  ['What benchmark labels climate claims?', 'hub:climate-fever'],
  ['Forecasting errors across lead times', 'hub:prithvi-rollout'],
  ['Pluto orbital eccentricity', null],
  ['R997 hot area rejection', null],
]
const db = workspace()
const runs = db.root
  .threads()[0]
  .hypotheses.flatMap((h) => h.tests.flatMap((t) => t.runs))
  .filter((r) => ['R1', 'R2'].includes(r.id))
const corpus = documents({ skills: [] }, runs, {})
const plan = {
  queries,
  corpus: corpus.map((d) => [d.id, d.digest]),
  minimum: 9,
  absent: 2,
}
console.log('plan', hash(plan))
const overlap = (q) =>
  corpus
    .map((d) => {
      const words = new Set(tokens(d.title + ' ' + d.quote))
      return {
        id: d.id,
        score: [...new Set(tokens(q))].filter((t) => words.has(t)).length,
      }
    })
    .filter((d) => d.score)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))[0]?.id ??
  null
const rows = queries.map(([question, expected]) => ({
  question,
  expected,
  overlap: overlap(question),
  rank: rank(corpus, question)[0]?.id ?? null,
}))
console.table(rows)
for (const key of ['overlap', 'rank'])
  console.log(
    key,
    rows.filter((r) => r[key] === r.expected).length,
    '/',
    rows.length,
  )
if (
  rows.filter((r) => r.rank === r.expected).length < plan.minimum ||
  rows.some((r) => !r.expected && r.rank)
)
  process.exitCode = 1
