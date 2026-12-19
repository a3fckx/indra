import { ResultFrame } from './Widgets.jsx'
import React from 'react'
import {
  ArrowUpRight,
  Globe,
  Check,
  CheckSquare,
  Square,
  LoaderCircle,
} from 'lucide-react'

const cells = (line) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((s) => s.trim())
const rule = (line) =>
  line?.includes('|') && cells(line).every((c) => /^:?-{3,}:?$/.test(c))
const inlinePattern =
  /(\[[^\]\n]{1,180}\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<>()]+|\*\*[^*\n]+\*\*|\x60[^\x60\n]+\x60|\[\d+\])/g
export function Reply({ text, citations = 0, onCitation }) {
  const links = new Map()
  function inline(s) {
    return s.split(inlinePattern).map((part, i) => {
      if (i % 2 === 0) return part
      const citation = part.match(/^\[(\d+)\]$/)
      if (citation && onCitation && +citation[1] >= 1 && +citation[1] <= citations)
        return (
          <button
            type='button'
            key={i}
            className='dk-cite'
            aria-label={'Open citation ' + citation[1]}
            title={'Citation ' + citation[1]}
            onClick={() => onCitation(+citation[1] - 1)}
          >
            {part}
          </button>
        )
      if (citation) return part
      if (part.startsWith('**'))
        return <strong key={i}>{part.slice(2, -2)}</strong>
      if (part.startsWith('\x60'))
        return <code key={i}>{part.slice(1, -1)}</code>
      const named = part.match(/^\[(.+)\]\((.+)\)$/)
      const href = named ? named[2] : part.replace(/[.,;!]+$/, '')
      let url
      try {
        url = new URL(href)
      } catch {
        return part
      }
      if (
        !['https:', 'http:'].includes(url.protocol) ||
        url.username ||
        url.password
      )
        return part
      const label = named?.[1] || href
      links.set(url.href, { label, host: url.host })
      return (
        <React.Fragment key={i}>
          <a
            href={url.href}
            target="_blank"
            rel="noopener noreferrer"
            title={url.host}
          >
            {label}
          </a>
          {!named && part.slice(href.length)}
        </React.Fragment>
      )
    })
  }
  const lines = text.split('\n'),
    blocks = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i],
      k = i
    if (line.startsWith('\x60\x60\x60')) {
      const body = []
      while (i + 1 < lines.length && !lines[++i].startsWith('\x60\x60\x60'))
        body.push(lines[i])
      blocks.push(<pre key={k}>{body.join('\n')}</pre>)
    } else if (
      line.includes('|') &&
      rule(lines[i + 1]) &&
      cells(line).length === cells(lines[i + 1]).length
    ) {
      const head = cells(line),
        rows = []
      i++
      while (
        lines[i + 1]?.includes('|') &&
        cells(lines[i + 1]).length === head.length
      )
        rows.push(cells(lines[++i]))
      blocks.push(
        <ResultFrame
          key={k}
          label="table"
          title={
            'Table · ' + rows.length + (rows.length === 1 ? ' row' : ' rows')
          }
        >
          <div className="dk-answer-grid" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  {head.map((c, j) => (
                    <th key={j}>{inline(c)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, j) => (
                  <tr key={j}>
                    {row.map((c, h) => (
                      <td key={h}>{inline(c)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ResultFrame>,
      )
    } else if (/^#{1,5} /.test(line))
      blocks.push(<h3 key={k}>{inline(line.replace(/^#+ /, ''))}</h3>)
    else if (/^[-*] \[[ xX]\] /.test(line))
      blocks.push(
        <div className="dk-check" key={k}>
          {line[3] === ' ' ? <Square /> : <CheckSquare />}
          <span>{inline(line.slice(6))}</span>
        </div>,
      )
    else if (/^[-*] /.test(line))
      blocks.push(
        <div className="dk-check" key={k}>
          •<span>{inline(line.slice(2))}</span>
        </div>,
      )
    else
      blocks.push(
        line ? (
          <div key={k}>{inline(line)}</div>
        ) : (
          <div key={k} className="dk-break" />
        ),
      )
  }
  return (
    <div className="dk-answer">
      {blocks}
      {[...links].slice(0, 3).map(([href, { host, label }]) => (
        <a
          className="dk-bookmark"
          key={href}
          href={href}
          rel="noopener noreferrer"
          target="_blank"
        >
          <Globe />
          <span>
            <strong>{label}</strong>
            <small>{host}</small>
          </span>
          <ArrowUpRight />
        </a>
      ))}
    </div>
  )
}

const labels = {
  orx: 'Replay',
  commons: 'Catalog',
  scientist: 'Climate scientist',
  skeptic: 'Reviewer',
  lens: 'Personal reviewer',
  librarian: 'Library',
  eerie: 'EERIE',
  evidence: 'Evidence',
}
export function LiveReply({ active, stream, paused, children }) {
  const frame = stream?.id === active.id ? stream : null
  const count = frame?.sourceCount
  const complete = frame?.completed || []
  const phase =
    active.state === 'QUEUED'
      ? paused
        ? 'Queue paused'
        : 'Queued'
      : frame?.stage === 'Writing'
        ? 'Writing answer'
        : frame?.stage === 'Reviewing sources' && count
          ? 'Reviewing ' + count + (count === 1 ? ' source' : ' sources')
          : frame?.stage || 'Working on your question'
  return (
    <div className="dk-reply dk-live" role="status" aria-live="off">
      <div className="dk-progress">
        <LoaderCircle aria-hidden="true" />
        <span aria-live="polite">
          {active.goalId && 'Step ' + active.step + ' · '}
          {phase}
        </span>
        {children}
      </div>
      {(!!frame?.agents?.length || !!frame?.recalled) && (
        <div className="dk-reviewers">
          {!!frame.recalled && (
            <span>
              <Check /> {frame.recalled} related{' '}
              {frame.recalled === 1 ? 'chat' : 'chats'}
            </span>
          )}
          {frame.agents.map((a) => (
            <span key={a} data-complete={complete.includes(a)}>
              {complete.includes(a) ? (
                <Check aria-label="Done" />
              ) : (
                <LoaderCircle aria-label="Working" />
              )}
              {labels[a] || a}
            </span>
          ))}
        </div>
      )}
      {frame?.text && (
        <div dir="auto">
          <Reply text={frame.text} />
        </div>
      )}
    </div>
  )
}
