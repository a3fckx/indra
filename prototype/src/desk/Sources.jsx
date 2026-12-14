import { CloseButton, ResultFrame } from './Widgets.jsx'
import { SeriesCurve } from './Curve.jsx'
import React, { useState, useRef } from 'react'
import {
  BookOpen,
  FilePlus2,
  ThumbsUp,
  ThumbsDown,
  ArrowUpRight,
  Search,
} from 'lucide-react'
import { gql, mutate } from '../client.mjs'
import { scoped } from '../scope.mjs'

export function Sources({ ctx, thread, busy, selectThread, modal }) {
  const [query, type] = useState(''),
    [body, write] = useState(''),
    [title, name] = useState('')
  const [hits, results] = useState(null),
    [source, choose] = useState(''),
    [error, fail] = useState(''),
    [pending, lock] = useState(false)
  const { sources, reviews, rules } = ctx.data.sourceLibrary
  const input = { question: query.trim(), sourceId: source || null }
  async function submit(task) {
    if (pending) return
    lock(true)
    fail('')
    try {
      if (task === 'find') {
        const data = await gql(
          'query($question:String!,$sourceId:ID){ searchSources(question:$question,sourceId:$sourceId) }',
          input,
        )
        results(data.searchSources.hits)
      } else if (task === 'ask') {
        const job = await mutate(
          'askSources',
          { threadId: 'ID', text: 'String!', sourceId: 'ID' },
          { threadId: thread, text: input.question, sourceId: input.sourceId },
          'threadId',
        )
        modal.current.close()
        await ctx.act(
          async () => {},
          () => selectThread(job.threadId),
        )
        type('')
        results(null)
      } else {
        const id = await mutate(
          'addSource',
          { title: 'String!', body: 'String!' },
          { title, body },
        )
        await ctx.act(async () => {})
        choose(id)
        name('')
        write('')
        results(null)
        modal.current.querySelector('details').open = false
      }
    } catch (e) {
      fail(e.message)
    } finally {
      lock(false)
    }
  }
  return (
    <>
      <button
        type="button"
        className="dk-icon"
        title="Search and add project sources"
        aria-label="Project sources"
        onClick={() => modal.current.showModal()}
      >
        <BookOpen />
      </button>
      <dialog
        ref={modal}
        aria-label="Project sources"
        className="dk-directory dk-sources"
      >
        <div className="dk-line">
          <h2>Project sources</h2>
          <CloseButton
            type="button"
            aria-label="Close sources"

            onClick={() => modal.current.close()}
          />
        </div>
        <p>
          Search this project’s measurements, protocol, replay records,
          catalogue, artifacts and reviewed skills. Try “Compare EERIE in 2020”
          or “Find EERIE ocean datasets”.
        </p>
        <select
          aria-label="Search scope"
          value={source}
          onChange={(e) => {
            choose(e.target.value)
            results(null)
          }}
        >
          <option value="">All project sources</option>
          {sources.map((s) => (
            <option value={s.id} key={s.id}>
              {s.title}
            </option>
          ))}
        </select>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit('find')
          }}
        >
          <input
            aria-label="Search sources"
            placeholder="Search by topic, dataset or run ID"
            value={query}
            maxLength={1200}
            required
            onChange={(e) => {
              type(e.target.value)
              results(null)
            }}
          />
          <button className="dk-link" disabled={pending || !input.question}>
            <Search />
            Search
          </button>
        </form>
        <button
          className="dk-link"
          disabled={pending || busy || !input.question}
          onClick={() => submit('ask')}
        >
          Ask Indra with citations <ArrowUpRight />
        </button>
        {hits &&
          (hits.length ? (
            hits.map((h) => (
              <section key={h.id}>
                <strong>{h.title}</strong>
                <p>{h.quote}</p>
              </section>
            ))
          ) : (
            <p>No matching passages in this selection.</p>
          ))}
        <details>
          <summary>
            <FilePlus2 /> Add a source
          </summary>
          <p>
            Saved to this project for all members. Add text, Markdown or CSV.
            Source text and past citations stay in the project history.
          </p>
          <input
            aria-label="Import text file"
            type="file"
            accept=".txt,.md,.csv"
            onChange={async (e) => {
              const file = e.target.files[0]
              if (!file) return
              if (file.size > 40000) {
                fail('Choose a text file under 40 KB.')
                return
              }
              name(file.name.slice(0, 100))
              write(await file.text())
              fail('')
            }}
          />
          <input
            aria-label="Source title"
            placeholder="Source title"
            maxLength={100}
            value={title}
            onChange={(e) => name(e.target.value)}
          />
          <textarea
            rows={6}
            aria-label="Source text"
            placeholder="Paste text or import a file above"
            value={body}
            maxLength={40000}
            onChange={(e) => write(e.target.value)}
          />
          <button
            className="dk-link"
            disabled={!body.trim() || !title.trim() || pending}
            onClick={() => submit('save')}
          >
            Save to project
          </button>
        </details>
        <details>
          <summary>Search feedback · {reviews}</summary>
          <p>
            Two different questions with consistent feedback can adjust rankings
            for related searches. Only passages matching the question qualify.
          </p>
          {rules.map((r) => (
            <p key={r.word + r.agent}>
              {r.word} · {r.agent} · {r.positive} useful, {r.negative} unhelpful
            </p>
          ))}
        </details>
        {error && (
          <p className="dk-error" role="alert">
            {error}
          </p>
        )}
      </dialog>
    </>
  )
}

export function Citations({ ctx, turn, inspect, ask }) {
  const { citations, delegation, plan } = turn.report
  const [show, select] = useState(null)
  const sourceId = React.useId()
  const sourceButton = useRef(null)
  const hit = citations[show]
  const comparison = citations.find((c) => c.id === 'eerie:comparison')
  if (!citations.length) return null
  const rate = (useful) =>
    ctx.act(() =>
      mutate(
        'rateSource',
        { turn: 'ID!', digest: 'String!', useful: 'Boolean' },
        {
          turn: turn.id,
          digest: hit.digest,
          useful: hit.vote === useful ? null : useful,
        },
      ),
    )
  return (
    <div className="dk-citations">
      {comparison && (
        <div className="dk-series">
          <ResultFrame
            title="Monthly global temperature difference · K"
            label="EERIE chart"
          >
            <small>ICON SSP2-4.5 · Member 3 minus member 2</small>
            <SeriesCurve
              points={comparison.points}
              label="EERIE temperature difference in kelvin"
              unit="K"
              caption="Maximum"
              ask={(date) => ask('EERIE · ' + date)}
            />
          </ResultFrame>
        </div>
      )}
      {delegation?.checks?.map((c) => (
        <small key={c.id} className="dk-checked">
          {c.id === 'orx_check'
            ? 'Indra verified the saved result'
            : 'OpenCode checked ' + c.months + ' paired months'}
        </small>
      ))}
      <div className="dk-buttons">
        {citations.map((h, i) => (
          <button
            key={h.id}
            className="dk-citation-toggle"
            aria-expanded={show === i}
            aria-controls={show === i ? sourceId : undefined}
            onClick={(e) => {
              sourceButton.current = e.currentTarget
              select(show === i ? null : i)
            }}
          >
            [{i + 1}] {h.title}
          </button>
        ))}
      </div>
      {hit && (
        <section id={sourceId}>
          <div className="dk-widget-heading">
            <strong>{hit.title}</strong>
            <CloseButton
              aria-label="Close source"
              onClick={() => {
                select(null)
                sourceButton.current?.focus()
              }}
            />
          </div>
          <blockquote>{hit.quote}</blockquote>
          <small>
            {hit.studyId
              ? 'Study record'
              : hit.selected
                ? 'OpenCode selection'
                : 'Search match'}{' '}
            · {hit.agent} · {hit.digest.slice(0, 12)}
            {hit.adjusted ? ' · Feedback applied' : ''}
          </small>
          <div className="dk-buttons">
            {hit.agent === 'eerie' && (
              <a href={scoped('/files/dkrz.json')} download="indra-dkrz.json">
                Download indexed data
              </a>
            )}
            {hit.url && (
              <a
                href={
                  hit.url.endsWith('/kerchunk')
                    ? hit.url + '/.zmetadata'
                    : hit.url
                }
                target="_blank"
                rel="noreferrer"
              >
                {hit.studyId ? 'Study source' : 'DKRZ source'} <ArrowUpRight />
              </a>
            )}
            {hit.ids?.map((id) => (
              <a
                key={id}
                href={
                  'https://km-scale-cloud.dkrz.de/datasets/' +
                  id +
                  '/kerchunk/.zmetadata'
                }
                target="_blank"
                rel="noreferrer"
              >
                {id}
              </a>
            ))}
            {hit.runId && (
              <button onClick={() => inspect(hit.runId)}>
                Inspect {hit.runId}
              </button>
            )}
            {hit.id.startsWith('method:') && (
              <a
                href={scoped('/files/protocol.md')}
                target="_blank"
                rel="noreferrer"
              >
                Read protocol
              </a>
            )}
            {hit.studyId ? (
              <button
                onClick={() => ctx.navigate('desk/notebook/' + hit.studyId)}
              >
                Open study {hit.studyId}
              </button>
            ) : (
              <>
                {' '}
                <button
                  aria-pressed={hit.vote === true}
                  onClick={() => rate(true)}
                >
                  <ThumbsUp />
                  Useful
                </button>
                <button
                  aria-pressed={hit.vote === false}
                  onClick={() => rate(false)}
                >
                  <ThumbsDown />
                  Not relevant
                </button>
              </>
            )}
          </div>
        </section>
      )}
      {delegation && (
        <details>
          <summary>
            OpenCode · {delegation.children.map((c) => c.agent).join(' · ')}
          </summary>
          <small>
            {delegation.checks?.map((c) => (
              <React.Fragment key={c.tool}>
                {c.tool} · {c.output || c.source}
                <br />
              </React.Fragment>
            ))}
            Plan {plan} <br />
            Parent {delegation.parent}
          </small>
          {delegation.children.map((c) => (
            <small key={c.agent}>
              {c.agent} · {c.session} ·{' '}
              {c.review
                ? 'Review recorded'
                : c.selected
                  ? 'Source selected'
                  : c.abstained
                    ? 'No selection'
                    : 'Used search ranking'}
            </small>
          ))}
        </details>
      )}
    </div>
  )
}
