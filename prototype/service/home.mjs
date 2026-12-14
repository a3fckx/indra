import { recallThreads, replyIndex } from './recall.mjs'

// Match entire social messages only. A greeting followed by a request still
// goes through the normal research route.
export const socialMessage = (text) =>
  /^(?:hi|hey|hello|hiya|good (?:morning|afternoon|evening)|thanks(?: a lot)?|thank you(?: so much)?|bye|goodbye|namaste)(?:[, ]+indra)?[!.?\s👋🙏]*$/iu.test(
    text?.trim() || '',
  )

function usableQuestion(question, request) {
  if (
    !question ||
    !/^\p{L}[^\n\r[\]<>]{6,158}[?？]$/u.test(question) ||
    /https?:|\b(?:delete|install|upload|publish|execute|send|approve|shell|command)\b/i.test(
      question,
    )
  )
    return false
  const normalize = (x) =>
    (x || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  return normalize(question) !== normalize(request)
}

// Read a standalone closing question for older replies without a resume card.
// A deliberate dash, task or decision overrides this fallback.
function nextQuestion(j, message) {
  if (
    !j.conversation ||
    j.memory ||
    j.goalId ||
    j.goalOffer ||
    j.openOffer ||
    j.automatic ||
    j.briefDate ||
    socialMessage(j.request)
  )
    return
  const study = j.study
  if (!j.card && study?.artifact?.kind === 'dsl' && !study.replayOf) {
    const { metrics, ylabel, rows } = study.artifact
    if (!metrics || !ylabel) return
    const { selected, passes, records, peakDate } = metrics
    const metric = ylabel.toLowerCase()
    if (!selected)
      return `Which record came closest to passing the selection rule in ${study.id}?`
    if (passes === selected - 1) {
      const miss = rows?.find((r) => r.selected && r.pass === false)
      if (miss)
        return `How far was ${metric} from the threshold on ${miss.date}?`
    }
    if (passes < selected)
      return `What do the ${selected - passes} records that missed the ${metric} threshold have in common?`
    if (records > selected)
      return `How does ${metric} compare between the ${selected} selected and ${records - selected} excluded records?`
    if (peakDate)
      return `How unusual was the peak in ${metric} on ${peakDate} compared with the rest of the period?`
    return
  }
  const question =
    j.card?.question ?? message.text.trim().split('\n').at(-1)?.trim()
  if (
    !j.card &&
    !/^(?:what|which|why|how|when|where|does|do|is|are|could|would|can)\b/i.test(
      question,
    )
  )
    return
  if (
    /^(?:would you|do you|should I|can I|could you|what (?:else|would you))\b/i.test(
      question,
    )
  )
    return
  if (usableQuestion(question, j.request)) return question
}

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
  const threads = new Map(recallThreads(db, user).map((t) => [t.id, t]))
  if (!threads.size) return []
  const reply = replyIndex(db, user)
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
      const j = reply(t, m)
      if (!j || j.discussionId) continue
      const study = j.study
      const note = notes.get(j.id)
      const pending =
        study?.assessment?.requestReview &&
        !study.ideaDecision &&
        !study.replayOf
      const linkedTask = tasks.get(j.id)
      const important = pending || linkedTask
      // A greeting should not close a research thread.
      if (!important && !note && socialMessage(j.request)) continue
      if (j.resumedFrom) resumed.add(j.resumedFrom)
      if (j.briefDate || study?.replayOf) continue
      // Home can hold several research topics. A reply replaces its parent
      // even when the agent revises the title. Decisions stay until reviewed.
      const topic = topicKey(j.card || j.memory)
      const candidate =
        !resumed.has(j.id) && (home && topic ? !topics.has(topic) : latest)
      latest = false
      if (topic) topics.add(topic)
      const question = nextQuestion(j, m)
      const legacy = !home && j.card === undefined
      const useful =
        question ||
        (j.card && !socialMessage(j.request)) ||
        legacy ||
        study ||
        note ||
        j.goalId ||
        j.panel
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
            ? question
            : undefined,
        decision: !!pending,
        task: linkedTask?.id,
        links,
      }
      cards.push(card)
    }
  }
  const mine = new Set(
    db.turns.filter((j) => j.requestedBy === user).map((j) => j.id),
  )
  const rank = (c) =>
    c.decision
      ? 4
      : c.task
        ? 3
        : c.question && mine.has(c.turn)
          ? 2
          : c.question
            ? 1
            : 0
  return cards.sort((a, b) => rank(b) - rank(a) || b.at.localeCompare(a.at))
}
