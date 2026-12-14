import {
  interpret,
  reviewContext,
  interpretationDocuments,
} from './interpret.mjs'
import { forecastPolicy } from './policy.mjs'
import { turningPoints } from './hypotheses.mjs'
import { hash, now } from '../science.mjs'
import { induction, inspectFamily, propose } from './induction.mjs'
import { laws } from './laws.mjs'
import { ledger, studyReading, recentPapers, topicFor } from './literature.mjs'

function context(db, id) {
  const index = induction(db)
  const s = db.turns.find(
    (t) => t.study?.id === id && t.state === 'COMPLETE',
  )?.study
  if (!s || s.artifact?.kind !== 'dsl')
    throw Error('Choose a completed DSL study')
  const original = s.replayOf || id
  const f = index.byStudy.get(original)
  if (
    !f ||
    (s.replayOf &&
      hash(s.artifact) !==
        hash(db.turns.find((t) => t.study?.id === original).study.artifact)) ||
    !f.members.some(
      (m) => m.study === original && m.output === s.artifact.digest,
    )
  )
    throw Error('No matching reproducible study in this project')
  const history = ledger(db)
  const policy = history.findLast((e) => e.family === f.key && !e.paper)
  const family = inspectFamily(index, original, policy?.action === 'hold')
  return { index, s, family, history, policy }
}

export function acceptProposal(db, parent, program, digest) {
  const { family } = context(db, parent)
  const p = family.proposal
  if (!p || p.digest !== digest || p.program !== program)
    throw Error('Proposal changed or paused. Refresh the library.')
  return p
}

// Recompute around this queued turn. Another job claiming the same plan,
// a new family version or a hold invalidates the pending agent round.
export function agentEvidence(db, job) {
  const s = job.study
  const {
    index,
    family,
    s: parent,
    history,
  } = context(
    { ...db, turns: db.turns.filter((t) => t.id !== job.id) },
    s.parent.id,
  )
  if (
    !family.proposal ||
    family.proposal.digest !== s.induction.digest ||
    family.proposal.plan !== s.plan ||
    family.proposal.program !== s.program
  )
    throw Error('Agent proposal changed or paused. Refresh the library.')
  const reading = reviewContext(history, family, parent.artifact)
  const frozen = s.forecastRequest?.forecasting?.reading
  if (frozen && frozen.revision !== reading.revision)
    throw Error('Literature review changed. Refresh the library.')
  return { ...index.families.get(family.key), reading }
}

export function researchLibrary(state) {
  // Only a title returned by this project's public lookup (or the built-in
  // reading list) can be cited. The client supplies a digest, never a URL.
  const fetched = new Map()
  function view({ id }) {
    const { index, s, family, history, policy } = context(state(), id)
    const topic = topicFor(s.artifact)
    const reading = studyReading(s.artifact, history)
    const entries = history.filter((e) =>
      e.paper ? e.study === id : e.family === family.key,
    )
    const catalog = [...index.families.values()].map((f) => ({
      key: f.key,
      label: f.label,
      test: f.test,
      studies: f.members.map((m) => m.study),
    }))
    return {
      family,
      catalog,
      typeCount: index.types.size,
      excluded: index.excluded,
      topic,
      ...reading,
      validation: laws(s.artifact),
      interpretation: interpret(state(), s, family, history),
      forecastPolicy: forecastPolicy(index.families.get(family.key).scores),
      scores: index.families.get(family.key).scores,
      entries,
      policy,
      head: history.at(-1)?.digest || 'start',
    }
  }
  async function search({ topic }) {
    const papers = await recentPapers(topic)
    for (const p of papers) fetched.set(p.digest, p)
    while (fetched.size > 128) fetched.delete(fetched.keys().next().value)
    return papers
  }
  function review(
    { id, version, head, action, note, locator, paper, binding },
    ctx,
  ) {
    if (!ctx?.user) throw Error('Sign in to record a decision')
    const db = state()
    const v = view({ id })
    if (v.family.id !== version || v.head !== head)
      throw Error('Study or review changed. Refresh the library.')
    if (typeof note !== 'string' || note.trim().length < 8 || note.length > 800)
      throw Error('Give a reason in 8–800 characters')
    const entry = {
      study: id,
      family: v.family.key,
      version,
      output: v.validation.output,
      action,
      note: note.trim(),
      by: ctx.user,
      at: now(),
      previous: ledger(db).at(-1)?.digest ?? null,
    }
    if (['hold', 'resume'].includes(action)) {
      if (
        paper ||
        locator ||
        binding != null ||
        v.family.held === (action === 'hold')
      )
        throw Error('Choose a change to the current policy')
    } else {
      const item =
        v.papers.find((x) => x.digest === paper) || fetched.get(paper)
      if (
        !item ||
        (item.topic !== v.topic &&
          !(v.topic === 'masks' && item.topic === 'mean')) ||
        !['context', 'supports', 'challenges', 'exclude'].includes(action)
      )
        throw Error('Choose a paper and a review decision')
      if (!locator?.trim() || locator.length > 160)
        throw Error('Identify the section, page or figure')
      if (binding != null) {
        const node = v.interpretation.nodes.find((n) => n.name === binding)
        if (!node || action === 'exclude')
          throw Error('Choose a valid study step')
        Object.assign(entry, { binding, operation: node.op })
      }
      Object.assign(entry, { paper: item, locator: locator.trim() })
    }
    const record = { ...entry, digest: hash(entry) }
    ;(db.scienceReviews ??= []).push(record)
    return record.digest
  }
  return { view, search, review }
}

// Make inferred types and negative results available to librarian searches
// without letting a template compete with primary measured evidence.
export function templateDocuments(db, question) {
  const explain =
    /\bS\d+\b/i.test(question) &&
    /\b(interpret\w*|explain\w*|literature|papers?|methods?|why|equations?|references?|overlap|selection)\b/i.test(
      question,
    )
  if (
    !explain &&
    !/\b(abstractions?|templates?|transfers?|predictions?|counterexamples?|monoton\w*|reversals?|library|types?|baseline errors?|hypothes[ie]s|questions?|falsif\w*|next stud(?:y|ies))\b/i.test(
      question,
    )
  )
    return []
  const index = induction(db)
  const { families, known } = index
  const history = ledger(db)
  const docs = explain
    ? interpretationDocuments(db, question, index, history)
    : []
  for (const f of families.values()) {
    if (!f.parameters.length && !f.filter) continue
    if (
      history.findLast((e) => e.family === f.key && !e.paper)?.action === 'hold'
    )
      continue
    const title = 'Study template · ' + f.label
    const params = f.parameters
      .map((p) => p.bindings.join(' + ') + ' (' + p.kind + ')')
      .join(', ')
    const summary =
      'Exploratory template ' +
      f.test +
      '. Inferred parameter types ' +
      params +
      '. Derived from ' +
      f.members
        .map((m) => m.study)
        .slice(-16)
        .join(', ') +
      '. Independent replication pending.'
    const add = (key, quote, meta = {}) =>
      docs.push({
        id: 'template:' + f.key + ':' + key,
        title,
        quote,
        agent: 'librarian',
        sourceHash: f.id,
        digest: hash([f.id, quote]),
        ...meta,
      })
    if (f.parameters.length) add('method', summary)
    for (const x of turningPoints(f))
      add(
        'reversal-' + x.grid,
        'Counterexample in the same archive. ' + x.summary,
        { studyId: x.points[1].study },
      )
    if (
      /\b(hypothes[ie]s|questions?|falsif\w*|next stud(?:y|ies))\b/i.test(
        question,
      )
    ) {
      const p = propose(f, known)
      const c = p?.prediction?.challenge
      if (p)
        add(
          'question',
          'Open research question. Untested proposal. ' +
            (c
              ? c.question +
                ' ' +
                c.models
                  .map((m) => m.label + ' predicts ' + m.days + ' days')
                  .join('. ') +
                '. Reject each prediction if the absolute error exceeds ' +
                c.tolerance +
                ' days. '
              : '') +
            p.reason,
          { studyId: f.members.at(-1).study },
        )
    }
    for (const x of f.scores) {
      for (const m of x.challenge?.models || [])
        if (m.agent)
          add(
            x.study + '-' + m.agent,
            x.study +
              ' · ' +
              m.label +
              ' hypothesis (unverified interpretation). ' +
              m.question +
              ' ' +
              m.hypothesis +
              ' Forecast ' +
              m.days +
              ' qualifying days. Measured ' +
              x.actual +
              '. Absolute error ' +
              Math.abs(m.days - x.actual) +
              '. Baseline error ' +
              x.baselineError +
              '. Same archive.',
            { studyId: x.study },
          )
      add(
        x.study,
        x.study +
          ' prediction check · ' +
          (x.method || 'Transferred contrast') +
          '. Predicted ' +
          x.selected +
          ' selected days. Actual ' +
          x.actual +
          '. Absolute error ' +
          x.error +
          ' days. Last study baseline error ' +
          x.baselineError +
          ' days. Retrospective only.' +
          (x.outcomes
            ? ' ' +
              x.challenge.question +
              ' ' +
              x.outcomes
                .map(
                  (o) =>
                    o.label +
                    ' ' +
                    (o.within ? 'within tolerance' : 'outside tolerance'),
                )
                .join('. ')
            : ''),
        { studyId: x.study },
      )
    }
  }
  return docs
}
