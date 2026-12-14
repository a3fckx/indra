import { hash } from './science.mjs'

// One local-date edition per project member. Only existing project material is
// used. Opening the inbox never starts a model call or approves an experiment.
function collect(db, user, since, until) {
  const items = []
  const hidden = new Set(db.archives?.[hash(user)] || [])
  const visible = (id) => !id || !hidden.has(id)
  const recent = (stamp) =>
    Date.parse(stamp) > since && Date.parse(stamp) <= until
  const add = (kind, id, title, detail, at, thread) =>
    items.push({ kind, id, title, detail, at, thread })
  for (const turn of db.turns) {
    if (!visible(turn.threadId)) continue
    const s = turn.study
    const measured = s?.log.find((e) => e.step === 'Measurements verified')
    if (s?.artifact && measured && recent(measured.at) && !s.replayOf)
      add(
        'study',
        s.id,
        s.artifact.title,
        s.assessment?.requestReview && !s.ideaDecision
          ? s.artifact.finding +
              ' Follow-up proposed. ' +
              s.reviews.find((r) => r.agent === 'scientist').stakes
          : s.artifact.finding,
        measured.at,
        turn.threadId,
      )
    if (turn.goalId && turn.requestedBy === user && turn.state === 'COMPLETE') {
      const goal = db.goals.find((g) => g.id === turn.goalId)
      const reply = db.threads
        .find((t) => t.id === turn.threadId)
        ?.messages.find((m) => m.turn === turn.id && m.actor === 'Indra')
      if (goal && reply && recent(reply.at))
        add(
          'goal',
          turn.id,
          goal.text,
          reply.text.slice(0, 300),
          reply.at,
          turn.threadId,
        )
    }
  }
  for (const e of db.events) {
    if (
      !visible(e.threadId) ||
      !recent(e.at) ||
      !/^R\d+$/.test(e.subjectId) ||
      ['R1', 'R2'].includes(e.subjectId)
    )
      continue
    if (e.kind !== 'SUCCEEDED') continue
    const t = db.threads.find((t) => t.id === e.threadId)
    for (const h of t?.hypotheses || []) {
      const r = h.tests
        .flatMap((test) => test.runs)
        .find((r) => r.id === e.subjectId)
      if (r?.receipt && !r.reusedFrom)
        add(
          'run',
          r.id,
          h.claim,
          r.passed + ' of ' + r.total + ' within tolerance',
          e.at,
          t.id,
        )
    }
  }
  for (const d of db.discussions)
    if (d.task && !d.resolved && visible(d.threadId) && recent(d.at))
      add('task', d.id, d.anchor, d.text.slice(0, 320), d.at, d.threadId)
  for (const n of db.journal || [])
    if (recent(n.at) && visible(n.threadId))
      add(
        'note',
        n.id,
        'Notebook · ' + n.id,
        n.text.slice(0, 230),
        n.at,
        n.threadId,
      )
  return items.sort((a, b) => b.at.localeCompare(a.at))
}
export function briefs({ state, clock = Date.now, canRun = () => true }) {
  const person = (ctx) => {
    if (!ctx?.user) throw Error('Sign in to read the daily brief')
    return ctx.user
  }
  const formatter = new Map()
  function local(zone) {
    if (!formatter.has(zone))
      formatter.set(
        zone,
        new Intl.DateTimeFormat('sv-SE', {
          timeZone: zone,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hourCycle: 'h23',
        }),
      )
    const stamp = formatter.get(zone).format(new Date(clock()))
    return { date: stamp.slice(0, 10), time: stamp.slice(-5) }
  }
  const get = (user) => state().briefs?.[hash(user)]
  function issue(box) {
    if (!box.enabled || !canRun(box.user)) return false
    const { date, time } = local(box.zone)
    if (time < box.time || box.history[0]?.date >= date) return false
    const end = clock()
    const since = box.last ?? end - 86400000
    const items = collect(state(), box.user, since, end)
    box.history.unshift({
      date,
      at: end,
      items: items.slice(0, 20),
      total: items.length,
    })
    box.history.length = Math.min(7, box.history.length)
    box.last = end
    return true
  }
  let minute
  function settle() {
    const current = Math.floor(clock() / 60000)
    if (current === minute) return false
    minute = current
    let changed = false
    for (const box of Object.values(state().briefs || {}))
      if (issue(box)) changed = true
    return changed
  }
  return {
    settle,
    queries: {
      dailyBrief(_, ctx) {
        const box = ctx?.user && get(ctx.user)
        if (!box) return null
        const { user, last, ...visible } = box
        return {
          ...visible,
          unread:
            box.enabled &&
            !!box.history[0]?.total &&
            box.read !== box.history[0].date,
        }
      },
    },
    mutations: {
      configureBrief({ time, zone, enabled, initialize }, ctx) {
        const user = person(ctx)
        const old = get(user)
        if (old && initialize) return true
        if (
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
          !zone ||
          zone.length > 80
        )
          throw Error('Check the time and time zone')
        local(zone)
        const box = old || { user, history: [] }
        if (old && !old.enabled && enabled) box.last = clock()
        Object.assign(box, { time, zone, enabled })
        ;(state().briefs ??= {})[hash(user)] = box
        issue(box)
        return true
      },
      readBrief({ date }, ctx) {
        const box = get(person(ctx))
        if (!box || box.history[0]?.date !== date)
          throw Error('Refresh the daily brief')
        box.read = date
        return true
      },
    },
  }
}
