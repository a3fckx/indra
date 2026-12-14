// Only the coordinator sees the full graph. A child gets its own labels,
// role instructions and a priority order. No sibling response is a child input.
import { hash } from './science.mjs'

const responsibilities = {
  evidence: [
    'Check quantity and units',
    'Match dates and spatial support',
    'Choose a measurement',
  ],
  eerie: [
    'Identify members',
    'Check month alignment',
    'Separate the catalogue from measured values',
  ],
  librarian: [
    'Match the question',
    'Verify the cited passage',
    'Prefer primary evidence',
  ],
  commons: [
    'Identify the provider',
    'Check actual use',
    'Separate a receipt from an offer',
  ],
  orx: [
    'Locate the receipt',
    'Match the computation',
    'Verify the scope of replay',
  ],
  lens: [
    'Check relevance',
    'Identify equally supported sources',
    'Apply the preference only to ties',
  ],
  scientist: [
    'Identify the observation',
    'Propose a mechanism',
    'Choose a falsifier',
  ],
  skeptic: [
    'Check the denominator',
    'Find a competing explanation',
    'Specify an independent control',
  ],
}
export const roleNames = Object.keys(responsibilities)
export const roleRevision = hash(responsibilities)

function category(h) {
  if (h.studyId)
    return h.id.endsWith(':plan')
      ? 'method'
      : h.id.includes(':rows:')
        ? 'records'
        : 'study'
  return h.check ? 'receipt' : h.runId ? 'run' : h.url ? 'reference' : 'passage'
}
function observationKind(s) {
  return /maximum|largest/i.test(s)
    ? 'peak'
    : /baseline|median/i.test(s)
      ? 'baseline'
      : /select|calibrat/i.test(s)
        ? 'selection'
        : /pass|met the test/i.test(s)
          ? 'verdict'
          : 'detail'
}

// Ratings can reorder eligible work only. Learn separately per project, member
// and role. Forget withdrawn votes and count a repeated question only once.
function memory(db, job, agent, study) {
  const seen = new Set(),
    scores = new Map()
  function vote(key, kind, positive) {
    if (seen.has(key)) return
    seen.add(key)
    scores.set(kind, (scores.get(kind) || 0) + (positive ? 1 : -1))
  }
  if (!job.requestedBy) return scores
  const archive = new Set(db.archives?.[hash(job.requestedBy)])
  if (db.personal?.[hash(job.requestedBy)]?.recall === false) return scores
  const votes = new Map(
    (db.sourceVotes || []).map((v) => [v.turn + '|' + v.digest, v.useful]),
  )
  for (const prev of db.turns.slice(-128).reverse()) {
    if (
      prev.state !== 'COMPLETE' ||
      prev.requestedBy !== job.requestedBy ||
      archive.has(prev.threadId)
    )
      continue
    if (study) {
      const s = prev.study
      if (
        !s ||
        s.replayOf ||
        s.ideaDecision?.by !== job.requestedBy ||
        (s.artifact?.dataset || s.kind) !==
          (job.study?.artifact?.dataset || job.study?.kind)
      )
        continue
      const review = s.reviews?.find((r) => r.agent === agent)
      // Tracking is a vote for the scientist's proposal only. Never use that
      // preference to influence the independent skeptical review.
      if (agent === 'scientist' && review?.evidence)
        vote(
          s.artifact.digest,
          observationKind(review.evidence),
          s.ideaDecision.pursue,
        )
      continue
    }
    const child = prev.report?.delegation?.children?.find(
      (c) => c.agent === agent,
    )
    const chosen = prev.search?.hits[child?.selected - 1]
    if (
      !chosen ||
      !prev.report.citations.some((h) => h.digest === chosen.digest)
    )
      continue
    const rating = votes.get(prev.id + '|' + chosen.digest)
    if (typeof rating === 'boolean')
      vote(prev.request.trim().toLowerCase(), category(chosen), rating)
  }
  return scores
}

export function assignments(search) {
  const labels = search.hits.map((_, i) => i + 1)
  const agents = search.study
    ? ['scientist', 'skeptic']
    : [...new Set(search.hits.map((h) => h.agent))].slice(0, 3)
  if (!search.study && search.lens) agents.push('lens')
  return agents.map((agent) => {
    if (
      !Object.hasOwn(responsibilities, agent) ||
      (!search.study && ['scientist', 'skeptic'].includes(agent))
    )
      throw Error('Unknown specialist scope')
    const ids =
      search.study || agent === 'lens'
        ? labels
        : labels.filter((i) => search.hits[i - 1].agent === agent)
    const leaves = search.study
      ? search.observations?.map((_, i) => i) || []
      : ids
    const order =
      search.work?.find((item) => item.agent === agent)?.order || leaves
    if (
      order.length !== leaves.length ||
      new Set(order).size !== leaves.length ||
      order.some((i) => !leaves.includes(i))
    )
      throw Error('Work exceeds specialist scope')
    return {
      agent,
      ids: search.study ? ids : order,
      order,
      steps: responsibilities[agent],
    }
  })
}

export function planTeam(db, job, search) {
  const { digest, ...base } = search
  if (hash(base) !== digest) throw Error('Source review plan changed')
  const work = assignments(base).map(({ agent, order }) => {
    const scores = memory(db, job, agent, !!search.study)
    function score(i) {
      const k = search.study
        ? observationKind(search.observations[i])
        : category(search.hits[i - 1])
      const weight = scores.get(k) || 0
      return Math.abs(weight) >= 2 ? weight : 0
    }
    return { agent, order: [...order].sort((a, b) => score(b) - score(a)) }
  })
  const plan = { ...base, work }
  return { ...plan, digest: hash(plan) }
}

export function validSelections(search, children = []) {
  const accepted = []
  for (const { agent, ids } of assignments(search)) {
    const matches = children.filter((c) => c.agent === agent)
    if (matches.length !== 1) continue
    const c = matches[0]
    if (
      ids.includes(c.selected) ||
      (c.abstained === true && c.selected == null)
    )
      accepted.push(c)
  }
  return accepted
}

export function handoff(search, children = []) {
  const tasks = assignments(search).map(({ agent, ids, order, steps }) => {
    const child = children.find((c) => c.agent === agent)
    const selected = search.study ? child?.observation : child?.selected
    const state = child?.abstained
      ? 'abstained'
      : order.includes(selected)
        ? 'returned'
        : 'missing'
    return {
      agent,
      steps,
      ids,
      order,
      state,
      ...(state === 'returned' ? { selected } : {}),
    }
  })
  return {
    plan: search.digest,
    tasks,
    merge: search.study ? 'Independent reviews' : 'Ranked citations',
    digest: hash([search.digest, tasks]),
  }
}

const primary = {
  chat: [
    'Answer the latest request directly',
    'For research, distinguish the measured result from its interpretation',
    'Explain the important uncertainty and offer a next question only when work remains open',
  ],
  planner: [
    'State the prediction',
    'Vary one input',
    'Define the stopping rule',
  ],
  reviewer: [
    'Determine the measured scope',
    'Check the baseline',
    'State the strongest limitation',
  ],
  explainer: [
    'Identify the quantity',
    'Retain units and qualifications',
    'Explain the finding',
  ],
  actions: [
    'Inspect each supplied subject',
    'Exclude repeated questions',
    'Return proposed questions only',
  ],
}

// The host supplies this contract. The model cannot expand its own scope.
export function primaryWork(job) {
  const steps = Object.hasOwn(primary, job.role) ? primary[job.role] : null
  if (!steps) return
  const work = {
    role: job.role,
    steps,
    inputs: [...new Set(job.evidence || [])],
    ...(job.search ? { review: job.search.digest } : {}),
    ...(job.study ? { study: job.study.plan } : {}),
  }
  return { ...work, digest: hash(work) }
}
