import { hash, now } from './science.mjs'
import { experiment, register } from './experiment.mjs'
import { specialistVersion } from './specialists.mjs'

export function protocolFor(q) {
  // Normal questions about methods, papers or earlier studies stay in chat.
  const direct = q.match(/^\/discover\s+(eerie|icon)\b/i)
  if (direct) return direct[1].toLowerCase()
  if (
    !/^(?:(?:please|could you|can you)\s+)?(?:run (?:a )?discovery|discover|scan|investigate|look for|find|search for|detect|test)\b/i.test(
      q,
    ) ||
    !/\b(anomal(?:y|ies|ous)|outliers?|persistence|discover(?:y)?|hot area|hypotheses)\b/i.test(
      q,
    ) ||
    /\b(salinity|rainfall|precipitation|ocean|sst|wind|observations|historical|local|daily extremes|papers?|literature)\b/i.test(
      q,
    )
  )
    return null
  if (/\beerie\b/i.test(q)) return 'eerie'
  if (/\b(icon|d3hp003|healpix)\b/i.test(q)) return 'icon'
  return null
}

export function queueStudy(job, kind) {
  const stamp = register(kind)
  job.study = {
    id: 'S' + job.id.slice(1),
    kind,
    plan: stamp.plan,
    rules: stamp.rules,
    log: [{ at: now(), step: 'Plan registered', digest: stamp.plan }],
  }
}
export async function compute(study, signal) {
  let artifact
  if (process.env.INDRA_DOCKER === '1') {
    const r = await fetch('http://scientist:7800/' + study.kind, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
      redirect: 'error',
    })
    if (!r.ok) throw Error('Research sandbox could not verify the snapshot')
    artifact = await r.json()
  } else artifact = experiment(study.kind)
  const { digest, ...payload } = artifact
  if (
    payload.plan !== study.plan ||
    hash(payload) !== digest ||
    register(study.kind).plan !== study.plan
  )
    throw Error('Experiment changed after registration')
  return artifact
}

// Keep private preference weights and scores out of shared reports.
function citation({ weight, literal, similarity, score, ...hit }) {
  return hit
}
export function priorPlan(question, mapping) {
  const hits = mapping.hits
    .filter((h) => !h.thread && ['evidence', 'librarian'].includes(h.agent))
    .slice(0, 4)
  const plan = {
    question,
    hits: hits.map((h, i) => ({ ...citation(h), score: 100 - 20 * i })),
    version: specialistVersion,
    policy: hash([mapping.model, hits.map((h) => h.digest)]),
  }
  return { ...plan, digest: hash(plan) }
}
export function studyPlan(job, artifact, mapping) {
  const { id } = job.study
  const a = artifact
  const make = (key, title, quote, url, score) => ({
    id: key,
    agent: 'evidence',
    title,
    quote,
    url,
    score,
    digest: hash([key, quote, a.digest, a.plan]),
    studyId: id,
    plan: a.plan,
    output: a.digest,
  })
  const m = a.metrics
  const diagnostics =
    a.kind === 'eerie'
      ? ' Calibration median ' +
        m.center +
        ' K, robust scale ' +
        m.spread +
        ' K. Block MAE in K (start, persistence, median) ' +
        JSON.stringify(m.blocks.map((b) => [b.start, b.mae, b.baseline]))
      : ' Calibration by zoom (mean absolute error in percentage points, days within tolerance) ' +
        JSON.stringify(m.candidates)
  const hits = [
    make(
      id,
      a.title,
      a.finding +
        ' ' +
        (a.kind === 'eerie'
          ? 'Flagged test months ' +
            a.rows
              .filter((r) => r.flag && r.split === 'test')
              .map((r) => r.date)
              .join(', ') +
            '. '
          : '') +
        a.caveat,
      a.citations[0].url,
      100,
    ),
    make(
      id + ':test',
      id + ' · Registered test',
      a.rules.observable +
        ' ' +
        a.hypothesis +
        ' ' +
        a.rules.decision +
        ' Decision: ' +
        (a.supported ? 'passed' : 'did not pass') +
        '. ' +
        a.scope +
        diagnostics,
      a.citations[0].url,
      90,
    ),
  ]
  // Project context helps formulate proposals. It never replaces a measurement.
  const prior = mapping.hits.find(
    (h) =>
      !h.thread &&
      h.id !== id &&
      h.studyId !== id &&
      h.output !== a.digest &&
      h.agent !== 'orx' &&
      h.agent !== 'commons' &&
      (h.literal > 0 || h.similarity > 0.48),
  )
  if (prior)
    hits.push({
      ...citation(prior),
      score: 30,
      title: 'Earlier context · ' + prior.title,
    })
  const plan = {
    question: job.request,
    study: id,
    hits,
    version: specialistVersion,
    policy: hash([mapping.model, hits.map((h) => h.digest)]),
  }
  return { ...plan, digest: hash(plan) }
}

export function studies(db, user) {
  return db.turns
    .filter((j) => j.study)
    .reverse()
    .map((j) => {
      const { artifact, ...s } = j.study
      return {
        ...s,
        ideaDigest: s.reviews?.some((r) => r.agent === 'scientist')
          ? hash([
              s.id,
              artifact.digest,
              s.reviews.find((r) => r.agent === 'scientist').review,
            ])
          : undefined,
        turn: j.id,
        threadId: j.threadId,
        state: j.state,
        owner: j.requestedBy,
        rating: user ? db.studyRatings?.[hash(user)]?.[s.id] : undefined,
        title: artifact?.title || s.kind.toUpperCase() + ' · Discovery',
        finding: artifact?.finding,
        supported: artifact?.supported,
        digest: artifact?.digest,
      }
    })
}
export function studyArtifact(db, id, user) {
  const summary = studies(db, user).find((s) => s.id === id)
  if (!summary) throw Error('Unknown study in this project')
  const j = db.turns.find((t) => t.id === summary.turn)
  const { rating, ...shared } = summary
  return {
    study: shared,
    artifact: j.study.artifact,
    question: j.request,
    interpretation: db.threads
      .find((t) => t.id === j.threadId)
      ?.messages.find((m) => m.actor === 'Indra' && m.turn === j.id)?.text,
    model: j.model,
    version: j.version,
    task: db.discussions.find((d) => d.id === summary.task),
    references: j.report?.citations,
  }
}
