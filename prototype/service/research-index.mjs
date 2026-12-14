import { recallThreads, replyIndex } from './recall.mjs'
import { hash } from './science.mjs'
import { model, vectors } from './encoder.mjs'
import { documents, rank } from './retrieval.mjs'
import { cloudDocs } from './eerie.mjs'

const dot = (x, y) => x.reduce((s, t, i) => s + t * y[i], 0)
function corpus(db, runs, network, user, question, exclude) {
  const docs = documents(db, runs, network, question).filter(
    (d) => d.agent !== 'orx' || /orx|openresearch/i.test(question),
  )
  const { points, check, expected, ...monthly } = cloudDocs('EERIE')[0]
  docs.push(monthly)
  const archived = new Set(db.archives?.[hash(user)])
  const add = (id, title, quote, link) => {
    const digest = hash([id, title, quote])
    docs.push({ id, title, quote, agent: 'librarian', digest, ...link })
  }
  // Build summary and full-text records together. Searching does not need
  // to construct, hash and sort every entry in the history view.
  const reply = replyIndex(db, user)
  for (const t of recallThreads(db, user)) {
    if (t.id === exclude) continue
    for (const [i, m] of t.messages.entries()) {
      if ((t.id === 'I1' && i < 4) || !m.text) continue
      const turn = reply(t, m)
      const summary = turn?.memory || turn?.card
      if (summary && !turn.study?.artifact) {
        const theme =
          summary.theme ||
          (t.id === db.homeThread ? 'Home' : t.question.slice(0, 60))
        add(
          'memory:' + turn.id,
          theme + ' · ' + summary.title,
          'Conversation summary · ' +
            m.at.slice(0, 10) +
            ' · ' +
            summary.detail,
          { thread: t.id, target: turn.id },
        )
      }
      const target = m.turn || 'm' + i
      for (let n = 0; n < m.text.length; n += 600)
        add(
          'chat:' + t.id + ':' + target + ':' + n,
          'Chat ' + t.id + ' · ' + t.question.slice(0, 72),
          m.text.slice(n, n + 680),
          { thread: t.id, target },
        )
    }
  }
  for (const t of db.threads) {
    if (archived.has(t.id) || t.id === exclude) continue
    for (const h of t.hypotheses)
      if (h.claim)
        add('hypothesis:' + h.id, 'Hypothesis ' + h.id, h.claim, {
          thread: t.id,
        })
  }
  return docs
}

export function researchIndex({ state, runs, network, encode = vectors }) {
  // A workspace() owns one cache, with no cross-project retrieval. Candidate
  // membership is recomputed for the requesting user before vector lookup.
  const cache = new Map()
  let building = Promise.resolve()
  async function search(question, user, { exclude, signal } = {}) {
    if (!user || !question?.trim() || question.length > 1200)
      throw Error('Choose a project and a research question.')
    const db = state()
    let docs = corpus(db, runs(), network(), user, question, exclude)
    const named = question.toUpperCase().match(/\bS\d+\b/g)
    const dates = question.match(/\b\d{4}-\d\d(?:-\d\d)?\b/g)
    if (named) docs = docs.filter((d) => named.includes(d.studyId))
    if (dates)
      docs = docs.filter((d) =>
        dates.some((date) => (d.title + ' ' + d.quote).includes(date)),
      )
    const targeted =
      /\b(task|control|replicat\w*|propos\w*|review\w*|skeptic|hypothes\w*|method\w*|protocol|anomal\w*|flags?|flagged)\b/i.test(
        question,
      )
    const lex = rank(docs, question, [], 12)
    const lexical = new Map(lex.map((d) => [d.digest, d.score / lex[0].score]))
    const deadline = signal
      ? AbortSignal.any([signal, AbortSignal.timeout(18000)])
      : AbortSignal.timeout(18000)
    const block = (doc) => (doc.title + '\n' + doc.quote).slice(0, 1450)
    const ids = docs.map((d) => hash(block(d)))
    const build = async () => {
      const pending = new Map()
      ids.forEach((id, i) => {
        if (!cache.has(id)) pending.set(id, block(docs[i]))
      })
      const items = [...pending]
      for (let i = 0; i < items.length; i += 96) {
        deadline.throwIfAborted()
        const batch = items.slice(i, i + 96)
        const embeddings = await encode(
          batch.map(([, text]) => text),
          deadline,
        )
        batch.forEach(([id], j) => cache.set(id, embeddings[j]))
      }
      while (cache.size > 4096) cache.delete(cache.keys().next().value)
    }
    let query
    try {
      building = building.then(build, build)
      await building
      ;[query] = await encode([question], deadline)
    } catch {
      signal?.throwIfAborted()
      // Ordinary word search remains available if the optional Mac model is offline.
    }
    const hits = []
    const personal = db.studyRatings?.[hash(user)] || {}
    for (const [i, d] of docs.entries()) {
      const vec = cache.get(ids[i])
      const similarity = vec && query ? dot(query, vec) : null
      const literal = lexical.get(d.digest) || 0
      const summary = d.id === d.studyId
      const dated = dates && d.id.includes(':rows:')
      // Never lose a dated measurement to the similarity threshold, even if
      // a review or another excerpt also quotes the date.
      if (!dated && !literal && !(similarity >= 0.39) && !(named && summary))
        continue
      const weight =
        personal[d.studyId] === true
          ? 1.12
          : personal[d.studyId] === false
            ? 0.75
            : 1
      const score =
        ((similarity ?? 0) * 0.65 + literal * 0.35) * weight +
        (summary ? (named && !dates && !targeted ? 1.25 : 0.08) : 0) +
        (dated ? 1.25 : 0)
      hits.push({
        id: d.id,
        digest: d.digest,
        agent: d.agent,
        title: d.title,
        quote: d.quote.slice(0, 680),
        score,
        similarity,
        literal,
        weight,
        thread: d.thread,
        target: d.target,
        runId: d.runId,
        studyId: d.studyId,
        output: d.output,
        plan: d.plan,
        url: d.url,
      })
    }
    hits.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    const seen = new Set()
    return {
      model: query ? model : null,
      count: docs.length,
      embedded: query ? ids.filter((id) => cache.has(id)).length : 0,
      hits: hits
        .filter((d) => {
          const id =
            named && named.length === 1 && d.studyId
              ? d.studyId + ':' + (d.id.includes(':rows:') ? 'rows' : d.id)
              : d.output || d.studyId || d.thread || d.digest
          if (seen.has(id)) return false
          seen.add(id)
          return true
        })
        .slice(0, 8),
    }
  }
  return search
}
