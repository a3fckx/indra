const words = (s) => [
  ...new Set(s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []),
]
export function searchableChats({ threads, archivedChats, myProfile }) {
  if (myProfile?.recall === false) return []
  const archived = new Set(archivedChats)
  return threads.filter((t) => !archived.has(t.id))
}

// Only index the active project's already-visible chat history, in memory.
export function chatIndex(threads) {
  const index = new Map(),
    records = []
  for (const t of threads) {
    const add = (text, target, time) => {
      const n =
        records.push({ title: t.question, thread: t.id, text, target, time }) -
        1
      for (const word of words(text)) {
        if (!index.has(word)) index.set(word, [])
        index.get(word).push(n)
      }
    }
    if (!t.messages[0]?.text.startsWith(t.question) || t.id === 'I1')
      add(t.question, null, t.messages[0]?.at)
    t.messages.forEach((m, i) => {
      if (t.id === 'I1' && i < 4 && t.messages.length >= 4) return
      add(m.text, m.turn || 'm' + i, m.at)
    })
  }
  const vocabulary = [...index.keys()].sort()
  function prefix(term) {
    // All matching tokens are adjacent in sorted order.
    let lo = 0,
      hi = vocabulary.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (vocabulary[mid] < term) lo = mid + 1
      else hi = mid
    }
    const matches = new Set()
    for (let i = lo; vocabulary[i]?.startsWith(term); i++)
      for (const n of index.get(vocabulary[i])) matches.add(n)
    return matches
  }
  return (q) => {
    const terms = words(q)
    if (!terms.length) return []
    const sets = terms.map(prefix).sort((a, b) => a.size - b.size)
    return [...sets[0]]
      .filter((n) => sets.every((set) => set.has(n)))
      .map((n) => records[n])
      .sort((a, b) => (b.time || '').localeCompare(a.time || ''))
      .slice(0, 8)
      .map((record) => {
        const start = Math.max(
          0,
          record.text.toLowerCase().indexOf(terms[0]) - 40,
        )
        return {
          ...record,
          excerpt:
            (start ? '…' : '') +
            record.text.slice(start, start + 180).replace(/\s+/g, ' '),
        }
      })
  }
}
