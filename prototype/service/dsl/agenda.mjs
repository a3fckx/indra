import { hash, now } from '../science.mjs'
import { induction, propose } from './induction.mjs'
import { ledger, studyReading, methodsFor } from './literature.mjs'
import { policy } from './policy.mjs'
import { signals } from './log-signals.mjs'

const labels = {
  scale: 'Grid and threshold sensitivity',
  transfer: 'Transfer tests',
  control: 'Controls',
  mechanism: 'Physical mechanisms',
  literature: 'Literature',
  diagnostic: 'Run quality',
}
const actions = Object.keys(labels)

function candidates(db, logs, visibleTurns) {
  const index = induction(db),
    history = ledger(db)
  const included = new Set(visibleTurns.map((t) => t.study?.id))
  const items = []
  function add(action, source, question, tab, receipt) {
    items.push({
      id: hash([action, source, receipt, question]),
      action,
      source,
      question,
      tab,
      receipt,
    })
  }
  for (const t of [...visibleTurns].reverse()) {
    const s = t.study
    if (!s || s.replayOf) continue
    if (['FAILED', 'INTERRUPTED'].includes(t.state) && s.log?.length) {
      const event = s.log.at(-1)
      add(
        'diagnostic',
        s.id,
        'What stopped this study after “' +
          event.step +
          '”? Check the last recorded step before interpreting any output.',
        'log',
        event.digest,
      )
      continue
    }
    const f = index.byStudy.get(s.id)
    if (
      !f ||
      history.findLast((e) => e.family === f.key && !e.paper)?.action === 'hold'
    )
      continue
    // Never suggest a different program from the one actually available in
    // Library, or quote evidence from an archived chat in a recommendation.
    if (
      s.id === f.members.at(-1).study &&
      f.members.every((m) => included.has(m.study))
    ) {
      const p = propose(f, index.known)
      if (p)
        add(
          ['contrast', 'shared-offset'].includes(p.prediction?.challenge?.rule)
            ? 'transfer'
            : 'scale',
          s.id,
          p.prediction?.challenge?.question || p.reason,
          'library',
          p.digest,
        )
      const paper = studyReading(s.artifact, history).papers.find(
        (p) => !history.some((e) => e.family === f.key && e.paper?.id === p.id),
      )
      if (paper)
        add(
          'literature',
          s.id,
          methodsFor(s.artifact).find((m) => m.id === paper.id)?.question ??
            'Does the method in “' +
              paper.title +
              '” apply to this comparison?',
          'interpret',
          paper.digest,
        )
    }
    if (db.discussions?.some((d) => d.id === s.task && d.resolved)) continue
    for (const r of s.reviews || []) {
      if (!r.check || !['scientist', 'skeptic'].includes(r.agent)) continue
      if (r.agent === 'scientist' && s.ideaDecision) continue
      add(
        r.agent === 'scientist' ? 'mechanism' : 'control',
        s.id,
        r.check,
        'review',
        hash(r),
      )
    }
    if (s.artifact.metrics.selected === 0)
      add(
        'diagnostic',
        s.id,
        'No days qualified. Which filter excluded the last remaining day?',
        'results',
        s.artifact.digest,
      )
  }
  for (const log of logs)
    for (const { kind, line, count } of log.hits) {
      const [label, question] = signals[kind]
      add(
        'diagnostic',
        label +
          ' · line ' +
          line +
          ' · ' +
          count +
          (count === 1 ? ' match' : ' matches'),
        question,
        null,
        log.digest,
      )
    }
  return items
}

export function researchAgenda(state) {
  function scope(ctx) {
    const db = state(),
      id = ctx?.user && hash(ctx.user)
    const enabled = !!id && db.personal?.[id]?.recall !== false
    const prefs = db.agenda?.[id] ?? { events: [], logs: [] }
    const hidden = new Set(db.archives?.[id])
    const visible = (t) =>
      !hidden.has(t.threadId) && (!t.goalId || t.requestedBy === ctx?.user)
    return {
      db,
      id,
      enabled,
      prefs,
      turns: db.turns.filter(visible),
    }
  }
  function view(_, ctx) {
    const { enabled, prefs, db, turns } = scope(ctx)
    if (!enabled) return { enabled: false }
    const items = candidates(db, prefs.logs, turns)
    const model = policy(actions)
    const events = prefs.events.filter(
      (e) => !e.study || turns.some((t) => t.study?.id === e.study),
    )
    for (const e of events)
      model.observe(e.action, e.reward, (e.reward > 0 ? '+' : '-') + e.action)
    const snapshot = model.snapshot()
    for (const item of items)
      item.vote = events.find((e) => e.id === item.id)?.reward ?? 0
    items.sort(
      (a, b) =>
        snapshot.probabilities[b.action] - snapshot.probabilities[a.action],
    )
    return {
      enabled,
      items,
      labels,
      focus: prefs.focus,
      logs: prefs.logs,
      choices: events.length,
      ...snapshot,
    }
  }
  function change(ctx, fn) {
    const { db, id, enabled, prefs } = scope(ctx)
    if (!id || !enabled) throw Error('Sign in and enable personal recall first')
    fn(prefs)
    ;(db.agenda ??= {})[id] = prefs
    return true
  }
  const mutations = {
    rateResearch({ id, useful }, ctx) {
      return change(ctx, (p) => {
        const item = view({}, ctx).items.find((x) => x.id === id)
        if (!item) throw Error('Question changed. Refresh Notebook.')
        const reward = useful == null ? 0 : useful ? 1 : -1
        if (item.vote === reward) return
        p.events = p.events.filter((e) => e.id !== id)
        if (reward)
          p.events.push({
            id,
            reward,
            action: item.action,
            ...(item.tab ? { study: item.source } : { log: item.receipt }),
            at: now(),
          })
      })
    },
    setResearchFocus({ focus }, ctx) {
      return change(ctx, (p) => {
        if (focus && !actions.includes(focus))
          throw Error('Unknown research preference')
        p.focus = focus || null
        p.events = p.events.filter((e) => e.id !== 'focus')
        if (focus)
          p.events.unshift({ id: 'focus', action: focus, reward: 1, at: now() })
      })
    },
    resetResearch(_, ctx) {
      const { db, id } = scope(ctx)
      if (!id) throw Error('Sign in first')
      if (db.agenda) delete db.agenda[id]
      return true
    },
    researchLog({ digest, hits }, ctx) {
      return change(ctx, (p) => {
        if (!/^[a-f0-9]{64}$/.test(digest)) throw Error('Invalid file digest')
        if (hits == null) {
          p.logs = p.logs.filter((l) => l.digest !== digest)
          p.events = p.events.filter((e) => e.log !== digest)
          return
        }
        if (p.logs.some((l) => l.digest === digest)) return
        if (p.logs.length >= 32)
          throw Error('Remove a log before adding another')
        const valid = (n) => Number.isInteger(n) && n > 0 && n <= 2097153
        if (
          !Array.isArray(hits) ||
          !hits.length ||
          hits.length > Object.keys(signals).length ||
          hits.some(
            (h) =>
              !h ||
              typeof h.kind !== 'string' ||
              !Object.hasOwn(signals, h.kind) ||
              !valid(h.line) ||
              !valid(h.count),
          ) ||
          new Set(hits.map((h) => h.kind)).size !== hits.length
        )
          throw Error('Invalid log markers')
        p.logs.unshift({
          digest,
          hits: hits.map(({ kind, line, count }) => ({ kind, line, count })),
        })
      })
    },
  }
  return { view, mutations }
}
