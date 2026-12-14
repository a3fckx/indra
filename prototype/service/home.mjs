import { hash } from './science.mjs'

// An agent contributes text, never a route, resource ID, command or permission.
// A partial directive must not flash in the streaming reply.
export function visibleReply(text) {
  return text
    .replace(/\[\[(?:next|goal|open|resume):[\s\S]*$/i, '')
    .replace(
      /\[\[(?:n|ne|nex|next|g|go|goa|goal|o|op|ope|open|r|re|res|resu|resum|resume)?$/i,
      '',
    )
    .replace(/\[$/, '')
}

export function continuation(text) {
  const match = text.match(/\[\[resume:([\s\S]*)$/i)
  if (!match) return { text, card: null }
  const body = text.slice(0, match.index).trim()
  const parts = match[1]
    .trim()
    .match(/^([^[\]<>\r\n]+)\]\]$/u)?.[1]
    .split('|')
    .map((s) => s.trim())
  if (
    !body ||
    parts?.length !== 3 ||
    parts.some((s) => !s || /https?:|^\//i.test(s))
  )
    return { text: body, card: null }
  const [heading, detail, question] = parts
  const split = heading.indexOf(' / ')
  const title = split > 0 ? heading.slice(split + 3).trim() : heading
  const theme = split > 0 ? heading.slice(0, split).trim() : undefined
  if (
    !title ||
    title.length > 80 ||
    (theme && theme.length > 50) ||
    detail.length > 200 ||
    (question !== '-' && !/^\p{L}.{6,158}[?？]$/u.test(question))
  )
    return { text: body, card: null }
  if (question === '-')
    return { text: body, card: null, memory: { theme, title, detail } }
  return { text: body, card: { theme, title, detail, question } }
}

// The same topic may appear under different themes in a long Home thread.
export function topicKey(summary) {
  if (summary?.title)
    return JSON.stringify([summary.theme || '', summary.title])
      .normalize('NFC')
      .toLowerCase()
}

export function excerpt(text) {
  const prose =
    text.split('\n').find((line) => line.trim() && !/^\s*[#|]/.test(line)) ||
    text
  return prose
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, '$1')
    .replace(/[*#\x60|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240)
}

// Project-local projection of chat → turn → evidence and chat → chat links.
// Resolve edges on read so an archive or changed preference takes effect
// immediately. Never copy a transcript into a second feed.
export function homeCards(db, user) {
  if (!user || db.personal?.[hash(user)]?.recall === false) return []
  const hidden = new Set(db.archives?.[hash(user)])
  const threads = new Map(
    db.threads.filter((t) => !hidden.has(t.id)).map((t) => [t.id, t]),
  )
  const turns = new Map(db.turns.map((j) => [j.id, j]))
  const tasks = new Map()
  for (const d of db.discussions) {
    if (!d.task || d.resolved) continue
    const id =
      d.turnId || threads.get(d.threadId)?.messages[d.sourceIndex]?.turn
    if (id && !tasks.has(id)) tasks.set(id, d)
  }
  const notes = new Map()
  for (const n of db.journal || []) if (n.turnId) notes.set(n.turnId, n)
  const cards = []
  for (const t of threads.values()) {
    const home = t.id === db.homeThread
    const topics = new Set()
    const resumed = new Set()
    let latest = true
    for (let i = t.messages.length - 1; i >= 0; i--) {
      const m = t.messages[i]
      const j = turns.get(m.turn)
      if (
        m.actor !== 'Indra' ||
        j?.threadId !== t.id ||
        j.state !== 'COMPLETE' ||
        j.discussionId
      )
        continue
      if (j.goalId && j.requestedBy !== user) continue
      const study = j.study
      const note = notes.get(j.id)
      const pending =
        study?.assessment?.requestReview &&
        !study.ideaDecision &&
        !study.replayOf
      const linkedTask = tasks.get(j.id)
      const important = pending || linkedTask
      if (j.resumedFrom) resumed.add(j.resumedFrom)
      if (j.briefDate || study?.replayOf) continue
      // Home can hold several research topics. A reply replaces its parent
      // even when the agent revises the title. Decisions stay until reviewed.
      const topic = topicKey(j.card || j.memory)
      const candidate =
        !resumed.has(j.id) && (home && topic ? !topics.has(topic) : latest)
      latest = false
      if (topic) topics.add(topic)
      const legacy = !home && j.card === undefined
      const useful = j.card || legacy || study || note || j.goalId || j.panel
      if (!important && (!candidate || !useful)) continue
      const links = []
      if (study?.artifact) links.push({ kind: 'notebook', id: study.id })
      if (note) links.push({ kind: 'notebook', id: note.id })
      if (j.panel?.runId) links.push({ kind: 'notebook', id: j.panel.runId })
      for (const id of new Set([
        t.branchOf?.threadId,
        ...(j.recalled || []).map((r) => r.id),
      ])) {
        if (id && id !== t.id && threads.has(id))
          links.push({ kind: 'chat', id })
      }
      const card = {
        thread: t.id,
        turn: j.id,
        at: m.at,
        title:
          j.card?.title ||
          study?.artifact?.title ||
          excerpt(j.request || t.question).slice(0, 90),
        detail: excerpt(
          linkedTask?.text ||
            study?.artifact?.finding ||
            j.card?.detail ||
            m.text,
        ),
        question:
          candidate && !important && !study?.ideaDecision
            ? j.card?.question
            : undefined,
        decision: !!pending,
        task: linkedTask?.id,
        links,
      }
      cards.push(card)
    }
  }
  const rank = (c) => (c.decision ? 2 : c.task ? 1 : 0)
  return cards.sort((a, b) => rank(b) - rank(a) || b.at.localeCompare(a.at))
}
