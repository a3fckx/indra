import { workflow } from './workflow.mjs'
import { hash } from './science.mjs'
import { excerpt, topicKey } from './home.mjs'

// Every leaf resolves to a shared, completed answer in this project. Resolve
// personal visibility before connecting edges, summarizing or ranking.
export function timeline(db, user) {
  if (!user || db.personal?.[hash(user)]?.recall === false) return []
  const hidden = new Set(db.archives?.[hash(user)])
  const turns = new Map(db.turns.map((j) => [j.id, j]))
  const entries = new Map()
  const threads = new Map(db.threads.map((t) => [t.id, t]))
  for (const t of db.threads) {
    if (hidden.has(t.id)) continue
    const previous = new Map()
    for (const m of t.messages) {
      const j = turns.get(m.turn)
      if (
        !j ||
        j.threadId !== t.id ||
        j.state !== 'COMPLETE' ||
        m.actor !== 'Indra' ||
        (j.goalId && j.requestedBy !== user)
      )
        continue
      const study = j.study?.artifact
      const summary = j.memory || j.card
      const title =
        summary?.title ||
        study?.title ||
        excerpt(j.request || t.question).slice(0, 100)
      const topic = topicKey(summary)
      const parents = [
        j.resumedFrom,
        previous.get(topic),
        ...(j.remembered || []),
        ...(j.recalled || []).map((h) => h.target),
      ]
      if (topic) previous.set(topic, j.id)
      if (t.branchOf) {
        const origin = threads.get(t.branchOf.threadId)
        parents.push(
          origin?.messages
            .slice(0, t.branchOf.through + 1)
            .findLast((x) => x.turn)?.turn,
        )
      }
      entries.set(j.id, {
        id: j.id,
        thread: t.id,
        at: m.at,
        title,
        theme:
          summary?.theme ||
          study?.kind.toUpperCase() ||
          (t.id === db.homeThread ? 'Home' : t.question.slice(0, 60)),
        detail: study?.finding || summary?.detail || excerpt(m.text),
        kind: study ? 'Measurement' : summary ? 'Summary' : 'Excerpt',
        source: hash([t.id, j.id, m.text]),
        parents: [...new Set(parents.filter(Boolean))],
        study: study
          ? {
              id: j.study.id,
              kind: study.kind,
              plan: study.plan,
              digest: study.digest,
            }
          : undefined,
        question: summary?.question,
      })
    }
  }
  for (const item of entries.values())
    item.parents = item.parents.filter(
      (id) => id !== item.id && entries.has(id),
    )
  return [...entries.values()].sort((a, b) => b.at.localeCompare(a.at))
}

const words = (text) =>
  new Set(text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || [])

// Recent messages already travel with the ACP session. Retain a bounded set
// of earlier topics and their sources when context rolls over.
export function olderContext(db, job) {
  const t = db.threads.find((t) => t.id === job.threadId)
  if (
    !job.conversation ||
    job.study ||
    job.goalId ||
    job.briefDate ||
    !t ||
    t.messages.length <= 7
  )
    return []
  const recent = new Set(t.messages.slice(-7).map((m) => m.turn))
  const rows = timeline(db, job.requestedBy).filter(
    (e) => e.thread === t.id && !recent.has(e.id),
  )
  const terms = words(job.request)
  const candidates = rows
    .map((e) => {
      const tokens = words([e.theme, e.title, e.detail].join(' '))
      const score = [...terms].filter((w) => tokens.has(w)).length
      return { e, score }
    })
    .filter(({ e, score }) => score || !job.session || job.resumedFrom === e.id)
  candidates.sort((a, b) => b.score - a.score)
  const chosen = new Map(),
    topics = new Set()
  const byId = new Map(rows.map((e) => [e.id, e]))
  const visit = (e) => {
    if (!e || chosen.has(e.id) || chosen.size >= 4) return
    chosen.set(e.id, e)
    topics.add(e.theme)
    for (const id of e.parents) visit(byId.get(id))
  }
  for (const { e } of candidates) if (!topics.has(e.theme)) visit(e)
  return [...chosen.values()].map(({ id, theme, title, detail }) => ({
    id,
    theme,
    title,
    detail,
  }))
}

// Indent untrusted prose so a chat cannot introduce a workflow block.
export function exportNotes(db, user, ids) {
  const selected = new Set(ids)
  const items = timeline(db, user).filter((e) => selected.has(e.id))
  if (!items.length || items.length !== selected.size)
    throw Error('Select visible timeline entries')
  const lines = [
    '# Indra research timeline',
    '',
    'Project notes. Check summaries against the original replies before relying on them.',
    '',
  ]
  const studies = new Map()
  for (const e of items.reverse()) {
    lines.push(
      '## ' +
        e.at.slice(0, 10) +
        ' · ' +
        e.thread +
        ' / ' +
        e.id +
        ' · ' +
        e.kind,
      '',
    )
    for (const text of [e.theme + ' / ' + e.title, e.detail, e.question])
      if (text) lines.push('    ' + text.replace(/[\r\n]+/g, ' '), '')
    if (e.parents.length)
      lines.push('Related replies · ' + e.parents.join(', '), '')
    lines.push('Source SHA-256 · ' + e.source, '')
    if (e.study) {
      const { kind, plan, digest } = e.study
      studies.set(digest, { kind, plan, digest })
    }
  }
  if (studies.size) lines.push(workflow([...studies.values()], 'timeline.md'))
  return lines.join('\n')
}
