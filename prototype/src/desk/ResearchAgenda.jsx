import React, { useState } from 'react'
import { ArrowUpRight, ChevronDown } from 'lucide-react'
import { mutate } from '../client.mjs'
import { scanLog } from '../../service/dsl/log-signals.mjs'
import { useSubmit } from './useSubmit.mjs'
import { useQuery } from './useQuery.mjs'

async function importLog(file) {
  if (file.size > 2097152) throw Error('Choose a text log up to 2 MiB.')
  const bytes = await file.arrayBuffer()
  const hits = scanLog(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  if (!hits.length)
    throw Error(
      'No known warning patterns found. This does not verify the run.',
    )
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  const digest = Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
  return mutate(
    'researchLog',
    { digest: 'String!', hits: 'JSON' },
    { digest, hits },
  )
}

export function ResearchAgenda({ ctx }) {
  const [version, refresh] = useState(0)
  const [expanded, toggle] = useState(false)
  const [busy, submit] = useSubmit(ctx.act)
  const { data, error } = useQuery(
    '{researchAgenda}',
    {},
    {
      revision: [
        version,
        ctx.data.myProfile?.recall,
        ctx.data.archivedChats,
        ctx.data.discussions?.map((d) => [d.id, d.resolved]),
        ctx.data.studies.map((s) => [s.id, s.state, s.ideaDecision?.at]),
      ],
    },
  )
  const agenda = data?.researchAgenda
  const update = (fn) => submit(fn, () => refresh((n) => n + 1))
  const change = (name, types, values) =>
    update(() => mutate(name, types, values))
  if (error) return <p role="alert">{error}</p>
  if (!agenda) return <small>Checking prior studies…</small>
  if (!agenda.enabled)
    return (
      <small>
        Personal questions are off. Enable recall in your profile to use them.
      </small>
    )
  const { items, focus, choices, labels, logs, probabilities, last } = agenda
  const first = new Set()
  const shortlist = items
    .filter((x) => !first.has(x.action) && first.add(x.action))
    .slice(0, 3)
  return (
    <section className="dk-box dk-study dk-agenda" aria-label="Research agenda">
      <div>
        <h2>What to investigate next</h2>
        <p>
          {!items.length
            ? 'Start a study or check a run log to get your first question.'
            : 'Based on this project’s studies and your feedback. Only you see this order.'}
        </p>
      </div>
      <label>
        Prioritize{' '}
        <select
          value={focus || ''}
          disabled={busy}
          onChange={(e) =>
            change(
              'setResearchFocus',
              { focus: 'String' },
              { focus: e.target.value || null },
            )
          }
        >
          <option value="">No starting preference</option>
          {Object.entries(labels).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {(expanded ? items : shortlist).map((item) => (
        <article key={item.id}>
          <small>
            {labels[item.action]} · {item.source}
            {!item.tab && ' · Unverified log ' + item.receipt.slice(0, 8)}
          </small>
          <p>{item.question}</p>
          <div className="dk-buttons">
            {item.tab && (
              <button
                className="dk-link"
                onClick={() =>
                  ctx.navigate('desk/notebook/' + item.source + '/' + item.tab)
                }
              >
                Open{' '}
                {item.tab === 'library'
                  ? 'Library'
                  : item.tab === 'interpret'
                    ? 'literature map'
                    : item.tab === 'log'
                      ? 'run log'
                      : item.tab}{' '}
                <ArrowUpRight />
              </button>
            )}
            {[1, -1].map((r) => (
              <button
                key={r}
                className="dk-link"
                aria-pressed={item.vote === r}
                disabled={busy}
                onClick={() =>
                  change(
                    'rateResearch',
                    { id: 'ID!', useful: 'Boolean' },
                    { id: item.id, useful: item.vote === r ? null : r === 1 },
                  )
                }
              >
                {item.vote === r ? 'Undo ' : ''}
                {r === 1 ? 'More like this' : 'Less like this'}
              </button>
            ))}
          </div>
        </article>
      ))}
      {items.length > shortlist.length && (
        <button className="dk-link" onClick={() => toggle(!expanded)}>
          {expanded
            ? 'Show top questions'
            : 'All ' + items.length + ' questions'}
        </button>
      )}
      <details open={logs.length > 0 || undefined}>
        <summary>
          <ChevronDown />
          Check a prior run log
        </summary>
        <p>
          Look for restarts, invalid values, convergence warnings, missing
          output and early stops. Only the file digest, warning types, first
          line numbers and counts are saved to this profile. Verify matches
          against the original.
        </p>
        <input
          type="file"
          aria-label="Check a log"
          accept=".txt,.log,.jsonl"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file)
              update(async () => {
                await importLog(file)
                toggle(true)
              })
          }}
        />
        {logs.map((log) => (
          <div key={log.digest} className="dk-buttons">
            <small>
              {log.digest.slice(0, 8)} ·{' '}
              {log.hits.map((h) => h.kind + ' at line ' + h.line).join(', ')}
            </small>
            <button
              disabled={busy}
              className="dk-link"
              onClick={() =>
                change(
                  'researchLog',
                  { digest: 'String!' },
                  { digest: log.digest },
                )
              }
            >
              Remove log
            </button>
          </div>
        ))}
      </details>
      <details>
        <summary>
          <ChevronDown />
          How Indra ranks questions{' '}
          <span>
            {choices} {choices === 1 ? 'choice' : 'choices'}
          </span>
        </summary>
        <p>
          Each choice updates the weights for this project. Indra learns
          patterns in your last two choices and across all choices. The
          shortlist shows one question per category. These weights never change
          test criteria or count as evidence.
        </p>
        {Object.entries(labels).map(([key, label]) => (
          <div className="dk-line" key={key}>
            {label}
            <small>{(probabilities[key] * 100).toFixed(1)}%</small>
          </div>
        ))}
        {last && (
          <small>
            Last update · {labels[last.action]} ·{' '}
            {last.advantage > 0 ? 'More' : 'Less'} · Prior weight{' '}
            {(last.prior * 100).toFixed(1)}% · Learning gate{' '}
            {last.gate.toFixed(3)}
          </small>
        )}
        {!!(choices || logs.length) && (
          <button
            className="dk-link"
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  'Clear your ranking preferences and imported log markers in this project?',
                )
              )
                change('resetResearch', {}, {})
            }}
          >
            Reset preferences and log markers
          </button>
        )}
      </details>
    </section>
  )
}
