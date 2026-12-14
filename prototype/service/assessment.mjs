import { hash } from './science.mjs'

// Two parallel readings of the same evidence. The shared rubric lives in
// agents/study-review.md. Neither role sees the other role's recommendation.
function read(child, observations) {
  const { agent, session, revision, review } = child
  if (typeof review !== 'string' || review.length > 2400) return
  let data
  try {
    data = JSON.parse(
      review.trim().replace(/^\x60{3}(?:json)?\s*([\s\S]*?)\s*\x60{3}$/i, '$1'),
    )
  } catch {
    return
  }
  const meta = { agent, session, revision }
  if (data === null) return { ...meta, abstained: true }
  const { observation, priority, confidence, decision, stakes, claim, check } =
    data
  if (
    !Number.isInteger(observation) ||
    claim === check ||
    !observations[observation] ||
    // The application quotes the observation. A proposed explanation must
    // not supply a second, possibly inverted pass count.
    [claim, stakes].some((s) => typeof s !== 'string' || /\d/.test(s)) ||
    !['basic', 'critical'].includes(priority) ||
    !['low', 'medium', 'high'].includes(confidence) ||
    !['validity', 'interpretation', 'transfer'].includes(decision) ||
    ![stakes, claim, check].every(
      (s) =>
        typeof s === 'string' &&
        s.trim().length >= 10 &&
        !/\s{5}|(.{2,16})\1{4}/u.test(s) &&
        s.length <= 240 &&
        !/[<>\r\n]|\[\[/.test(s),
    )
  )
    return
  return {
    ...meta,
    ...(Number.isInteger(data.delta) &&
    data.delta !== 0 &&
    Math.abs(data.delta) <= (agent === 'scientist' ? 10 : 2)
      ? { delta: data.delta }
      : {}),
    observation,
    evidence: observations[observation],
    priority,
    confidence,
    decision,
    stakes,
    claim,
    check,
    review: [claim, stakes, check].join(' '),
  }
}

export function assess(search, children = []) {
  const observations = search.observations || []
  const reviews = []
  const reports = ['scientist', 'skeptic'].map((agent) => {
    const matches = children.filter((c) => c.agent === agent)
    const report = matches.length === 1 && read(matches[0], observations)
    if (report?.review) reviews.push(report)
    return report
  })
  const [idea, critique] = reports
  function route() {
    if (reports.some((r) => !r)) return 'incomplete'
    if (search.replayOf) return 'replay'
    if (reports.some((r) => r.abstained)) return 'abstained'
    if (reports.some((r) => r.priority !== 'critical')) return 'routine'
    if (reports.some((r) => r.confidence === 'low')) return 'uncertain'
    if (
      idea.observation !== critique.observation ||
      idea.decision !== critique.decision
    )
      return 'different concerns'
    return 'decision'
  }
  const reason = route()
  const assessment = {
    reason,
    requestReview: reason === 'decision',
    observation: idea?.review ? observations[idea.observation] : undefined,
  }
  return { assessment, reviews, reports: reports.filter(Boolean) }
}

export function ideaDigest(study) {
  const idea = study.reviews?.find((r) => r.agent === 'scientist')?.review
  if (!idea || study.replayOf) return
  const key = [study.id, study.artifact.digest]
  // Retain the original signature for pre-rubric notebook entries.
  return study.assessment
    ? hash([...key, study.assessment, study.reviews])
    : hash([...key, idea])
}
