// One controlled change per branch. A scientist can vary a shared threshold,
// a skeptic can vary a single aggregation grid. Decision and selection stay fixed.
import { compile } from './language.mjs'
import { registerStudy } from './study.mjs'

function parameter(a, agent) {
  const op =
    agent === 'scientist' ? 'above' : agent === 'skeptic' ? 'mean' : null
  const nodes = a.nodes.filter((n) => n.op === op)
  if (!nodes.length) return
  if (op === 'mean' && nodes.length === 1) return nodes[0].zoom
  if (op === 'above' && nodes.every((n) => n.threshold === nodes[0].threshold))
    return nodes[0].threshold
}

export function variation(a, agent, delta) {
  if (
    a?.kind !== 'dsl' ||
    !Number.isInteger(delta) ||
    !delta ||
    Math.abs(delta) > (agent === 'scientist' ? 10 : 2)
  )
    return
  const old = parameter(a, agent)
  if (old == null) return
  const threshold = agent === 'scientist'
  const op = threshold ? 'above' : 'mean'
  const value = old + delta
  if (threshold ? value < 0 || value > 1000 : value < 0 || value > 2) return
  const format = (x) => (threshold ? x + 'K' : 'z' + x)
  const lines = a.program.split('\n')
  a.nodes.forEach((n, i) => {
    if (n.op === op) lines[i] = lines[i].replace(/\S+$/, format(value))
  })
  try {
    const program = compile(lines.join('\n')).program
    return {
      agent,
      delta,
      program,
      change:
        (threshold ? 'Temperature threshold' : 'Aggregation grid') +
        ' ' +
        format(old) +
        ' → ' +
        format(value),
    }
  } catch {
    return
  }
}

export function lineage(parent, child) {
  const link = { id: parent.id, digest: parent.artifact.digest }
  for (const agent of ['scientist', 'skeptic']) {
    const delta = parameter(child, agent) - parameter(parent.artifact, agent)
    if (variation(parent.artifact, agent, delta)?.program === child.program)
      return { ...link, agent, delta }
  }
  return link
}

export function frontier(db, study) {
  const a = study.artifact
  if (a?.kind !== 'dsl') return []
  const completed = db.turns
    .filter((t) => t.state === 'COMPLETE' && t.study?.artifact?.kind === 'dsl')
    .map((t) => t.study)
  const known = new Map(
    completed.filter((s) => !s.replayOf).map((s) => [s.plan, s.id]),
  )
  // Only completed, explicitly branched work in this project supplies examples.
  // Transfer the edit, never its result or the researcher's private feedback.
  const previous = completed
    .filter(
      (s) => s.parent?.agent && !s.replayOf && s.artifact.dataset === a.dataset,
    )
    .slice(-64)
    .reverse()
  const proposals = []
  for (const agent of ['scientist', 'skeptic']) {
    const review = study.reviews?.find((r) => r.agent === agent)
    const candidates = [
      ...(review?.delta ? [{ delta: review.delta, origin: 'Review' }] : []),
      ...previous
        .filter((s) => s.parent.agent === agent)
        .map((s) => ({ delta: s.parent.delta, origin: 'Reused from ' + s.id })),
      {
        delta: agent === 'scientist' ? 1 : -1,
        origin: 'Default sensitivity check',
      },
      {
        delta: agent === 'scientist' ? -1 : 1,
        origin: 'Default sensitivity check',
      },
    ]
    for (const { delta, origin } of candidates) {
      const v = variation(a, agent, delta)
      if (!v) continue
      const { plan } = registerStudy(v.program)
      proposals.push({ ...v, origin, plan, completed: known.get(plan) })
      break
    }
  }
  return proposals
}
