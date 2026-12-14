import { outcomes } from './dsl/hypotheses.mjs'
import { laws } from './dsl/laws.mjs'
import { frontier } from './dsl/frontier.mjs'
import { decompose } from './dsl/work.mjs'
import { registerStudy, runStudy } from './dsl/study.mjs'
import { examples } from './dsl/language.mjs'
import { ideaDigest } from './assessment.mjs'
import { hash, now } from './science.mjs'
import { experiment, register } from './experiment.mjs'
import { specialistVersion } from './specialists.mjs'

export function protocolFor(q) {
  // Normal questions about methods, papers or earlier studies stay in chat.
  if (/^\/discover\s+overlap$/i.test(q)) return 'dsl'
  if (/^\/discover\s+(?:dsl|measure)\b/i.test(q)) return 'dsl'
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

export function studyRegistration(kind, question) {
  if (kind !== 'dsl') return register(kind)
  return registerStudy(
    /^\/discover\s+overlap$/i.test(question)
      ? examples.overlap
      : question.replace(/^\/discover\s+(?:dsl|measure)\b/i, '').trim(),
  )
}
export function queueStudy(job, stamp) {
  const { kind } = stamp
  job.study = {
    id: 'S' + job.id.slice(1),
    kind,
    ...(stamp.program
      ? {
          program: stamp.program,
          measureOnly: job.measureOnly,
          graph: decompose(stamp).digest,
        }
      : {}),
    plan: stamp.plan,
    rules: stamp.rules,
    log: [{ at: now(), step: 'Plan registered', digest: stamp.plan }],
  }
}
export async function compute(study, signal) {
  const dsl = study.kind === 'dsl'
  const spec = dsl ? registerStudy(study.program) : register(study.kind)
  if (spec.plan !== study.plan)
    throw Error('Experiment changed after registration')
  let artifact
  if (process.env.INDRA_DOCKER === '1') {
    const r = await fetch('http://scientist:7800/' + study.kind, {
      ...(dsl
        ? {
            method: 'POST',
            body: JSON.stringify({ program: spec.program, plan: spec.plan }),
          }
        : {}),
      signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
      redirect: 'error',
    })
    if (!r.ok) throw Error('Research sandbox could not verify the snapshot')
    artifact = await r.json()
  } else
    artifact = dsl ? runStudy(spec.program, spec.plan) : experiment(study.kind)
  const { digest, ...payload } = artifact
  if (
    payload.plan !== study.plan ||
    hash(payload) !== digest ||
    payload.kind !== spec.kind ||
    (dsl && payload.program !== spec.program)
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
  const prediction = job.study.induction?.prediction
  const challenge = prediction?.challenge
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
    a.kind === 'dsl'
      ? ' Registered operations (in order) ' + a.program.replaceAll('\n', ' / ')
      : a.kind === 'eerie'
        ? ' Calibration median ' +
          m.center +
          ' K, robust scale ' +
          m.spread +
          ' K. Block MAE in K (start, persistence, median) ' +
          JSON.stringify(m.blocks.map((b) => [b.start, b.mae, b.baseline]))
        : ' Calibration used the first 32 days to select the fallback grid. All errors and pass counts in [1] refer to the separate 32 later days.'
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
        (a.supported === null
          ? 'inconclusive'
          : a.supported
            ? 'passed'
            : 'did not pass') +
        '. ' +
        a.scope +
        diagnostics,
      a.citations[0].url,
      90,
    ),
  ]
  // Keep other experiments linked in the notebook. Their denominators
  // and test windows cannot be substituted into this registered result.
  const plan = {
    question: job.request,
    study: id,
    ...(a.program
      ? {
          program: a.program,
          science: laws(a),
          ...(challenge
            ? {
                ...(challenge.round
                  ? {
                      proposed: Object.fromEntries(
                        challenge.models
                          .filter((m) => m.agent)
                          .map(
                            ({
                              agent,
                              question,
                              hypothesis,
                              program,
                              days,
                            }) => [
                              agent,
                              { question, hypothesis, program, days },
                            ],
                          ),
                      ),
                    }
                  : {}),
                comparison: {
                  question: challenge.question,
                  tolerance: challenge.tolerance,
                  baseline: prediction.baseline,
                  selected: m.selected,
                  outcomes: outcomes(challenge, m.selected),
                },
              }
            : {}),
          spatialSelection:
            a.test.target.name === 'changed' &&
            a.test.filter?.name === 'gap' &&
            ['<', '<='].includes(a.test.filter.op) &&
            a.nodes.some((n) => n.op === 'mean'),
        }
      : {}),
    observations: a.finding.split(/(?<=\.)\s+/),
    ...(job.study.replayOf ? { replayOf: job.study.replayOf } : {}),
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
      const { artifact, work, ...s } = j.study
      return {
        ...s,
        ideaDigest: ideaDigest(j.study),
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
    work: j.study.work,
    proposals: frontier(db, j.study),
    branches: db.turns
      .filter((t) => t.study?.parent?.id === id)
      .map((t) => ({ id: t.study.id, state: t.state })),
    handoff: j.report?.handoff,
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
