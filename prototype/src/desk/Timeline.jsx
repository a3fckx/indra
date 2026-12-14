import React, { useState, useEffect } from 'react'
import { Download, ArrowUpRight, BookOpen } from 'lucide-react'
import { gql } from '../client.mjs'
import './timeline.css'

export function downloadText(name, text) {
  const anchor = document.createElement('a')
  anchor.href = URL.createObjectURL(
    new Blob([text], { type: 'text/plain;charset=utf-8' }),
  )
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(anchor.href), 1000)
}

export function Timeline({ ctx, open, close, show }) {
  const [items, set] = useState(null),
    [error, fail] = useState(''),
    [filter, search] = useState(''),
    [theme, pick] = useState(''),
    [limit, more] = useState(12)
  const data = ctx.data
  useEffect(() => {
    let active = true
    gql('{timeline}').then(
      (result) => {
        if (active) set(result.timeline)
      },
      (e) => {
        if (active) fail(e.message)
      },
    )
    return () => {
      active = false
    }
  }, [
    data.scope?.active,
    data.turns.length,
    data.turns.at(-1)?.state,
    data.myProfile?.recall,
    data.archivedChats?.join(),
  ])
  if (data.myProfile?.recall === false)
    return (
      <div className="dk-inbox">
        <p>Project recall is off.</p>
        <button className="dk-link" onClick={() => show({ kind: 'profile' })}>
          Review preferences
        </button>
      </div>
    )
  if (!items) return <p>{error || 'Loading history…'}</p>
  if (!items.length)
    return <p>Completed conversations in this project will appear here.</p>
  const topics = [...new Set(items.map((i) => i.theme))].sort()
  const filtered = items.filter(
    (i) =>
      (!theme || i.theme === theme) &&
      [i.title, i.detail, i.theme, i.at, i.id, i.thread, i.study?.id]
        .join(' ')
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
  )
  const dates = new Map()
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
  for (const item of filtered.slice(0, limit)) {
    const day = date.format(new Date(item.at))
    if (!dates.has(day)) dates.set(day, [])
    dates.get(day).push(item)
  }
  async function save() {
    try {
      const { exportNotes } = await gql(
        'query($ids:[ID!]!){exportNotes(ids:$ids)}',
        { ids: filtered.map((i) => i.id) },
      )
      downloadText('timeline.md', exportNotes)
    } catch (e) {
      fail(e.message)
    }
  }
  const byId = new Map(items.map((i) => [i.id, i]))
  return (
    <div className="dk-inbox dk-timeline">
      <input
        type="search"
        aria-label="Search timeline"
        placeholder="Search topics, dates or replies"
        value={filter}
        onChange={(e) => {
          search(e.target.value)
          more(12)
        }}
      />
      <div className="dk-line">
        <select
          aria-label="Filter by topic"
          value={theme}
          onChange={(e) => {
            pick(e.target.value)
            more(12)
          }}
        >
          <option value="">All topics</option>
          {topics.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <button className="dk-link" disabled={!filtered.length} onClick={save}>
          <Download />
          Markdown · {filtered.length}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {filtered.some((i) => i.study) && (
        <small>
          The export includes a workflow for the simulation studies in this
          view.
        </small>
      )}
      {!filtered.length && <p>No matching entries.</p>}
      {Array.from(dates, ([day, group]) => (
        <section key={day} className="dk-group">
          <h3>{day}</h3>
          {group.map((i) => (
            <details key={i.id} data-id={i.id}>
              <summary>
                <span>
                  <small>
                    {i.theme} · {i.kind}
                  </small>
                  <strong>{i.title}</strong>
                </span>
              </summary>
              <p>{i.detail}</p>
              {i.question && <p>{i.question}</p>}
              <div className="dk-line">
                <button
                  className="dk-link"
                  onClick={() => open(i.thread + '/' + i.id)}
                >
                  Original reply · {i.id}
                  <ArrowUpRight />
                </button>
                {i.study && (
                  <button
                    className="dk-link"
                    onClick={() => {
                      close()
                      ctx.navigate('desk/notebook/' + i.study.id)
                    }}
                  >
                    <BookOpen />
                    {i.study.id}
                  </button>
                )}
              </div>
              {i.parents.map((id) => (
                <button
                  className="dk-link"
                  key={id}
                  onClick={() => open(byId.get(id).thread + '/' + id)}
                >
                  Related · {byId.get(id).title}
                  <ArrowUpRight />
                </button>
              ))}
            </details>
          ))}
        </section>
      ))}
      {filtered.length > limit && (
        <button className="dk-link" onClick={() => more((n) => n + 12)}>
          Earlier entries
        </button>
      )}
    </div>
  )
}
