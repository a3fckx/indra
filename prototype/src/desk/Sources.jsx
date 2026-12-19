import {
  FilePlus2,
  ThumbsUp,
  ThumbsDown,
  ArrowUpRight,
  MessageCircle,
  Search,
} from 'lucide-react'
import { PanelDialog, CloseButton, ResultFrame } from './Widgets.jsx'
import { SeriesCurve } from './Curve.jsx'
import React, { useState, useRef, useImperativeHandle } from 'react'
import { gql, mutate } from '../client.mjs'
import { scoped } from '../scope.mjs'

export function Sources({ ctx, thread, busy, selectThread, modal: controls }) {
  const modal = useRef(null)
  const add = useRef(null)
  const [query, type] = useState(''),
    [body, write] = useState(''),
    [title, name] = useState('')
  const [hits, results] = useState(null),
    [source, choose] = useState(''),
    [error, fail] = useState(''),
    [pending, lock] = useState(false)
  const { sources, reviews, rules } = ctx.data.sourceLibrary
  useImperativeHandle(controls, () => ({
    open(id) {
      choose(sources.some((s) => s.id === id) ? id : '')
      results(null)
      add.current.open = id === 'add'
      modal.current.showModal()
      if (id === 'add') add.current.querySelector('input')?.focus()
    },
  }))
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
        add.current.open = false
      }
    } catch (e) {
      fail(e.message)
    } finally {
      lock(false)
    }
  }
  return (
    <PanelDialog
      dialog={modal}
      title="Project sources"
      className="dk-sources"
      closeLabel="Close sources"
    >
      <p>
        Search this project’s measurements, protocol, replay records, catalogue,
        artifacts and reviewed skills. Try “Compare EERIE in 2020” or “Find
        EERIE ocean datasets”.
      </p>
      {ctx.data.publicSearchEnabled && (
        <small>
          For public records, ask in chat “Find papers and datasets on Indian
          monsoon rainfall”. The topic goes to Crossref and DataCite.
        </small>
      )}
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
      <details ref={add}>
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
    </PanelDialog>
  )
}

export function Citations({
  ctx,
  turn,
  inspect,
  ask,
  open = null,
  onOpen,
  selectThread,
}) {
  const { citations, delegation, plan } = turn.report
  const [own, chooseOwn] = useState(null)
  const show = open ?? own
  const select = onOpen ?? chooseOwn
  const sourceId = React.useId()
  const sourceButton = useRef(null)
  const hit = citations[show]
  const referenceTitle =
    hit?.index && (hit.index + ' · ' + hit.title).slice(0, 100)
  const saved =
    referenceTitle &&
    ctx.data.sourceLibrary.sources.some((s) => s.title === referenceTitle)
  const comparison = citations.find(
    (c) => c.id === 'eerie:comparison' && c.points?.length,
  )
  if (!citations.length) return null
  const elsewhere = hit
    ? (ctx.data.turns || [])
        .filter(
          (job) =>
            job.id !== turn.id &&
            job.report?.citations?.some(
              (c) => c.id === hit.id || c.digest === hit.digest,
            ),
        )
        .map((job) => ({
          job,
          thread: (ctx.data.threads || []).find((t) => t.id === job.threadId),
        }))
        .slice(0, 8)
    : []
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
            : 'Indra checked ' + c.months + ' paired months'}
        </small>
      ))}
      {(!onOpen || !citations.every((c) => c.index)) && (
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
      )}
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
          <blockquote>
            {hit.index ? hit.quote.replace(hit.title + ' · ', '') : hit.quote}
          </blockquote>
          <small>
            {hit.studyId
              ? 'Study record'
              : hit.selected
                ? 'Selected excerpt'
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
                {hit.index
                  ? 'Open DOI'
                  : hit.studyId
                    ? 'Study source'
                    : 'DKRZ source'}{' '}
                <ArrowUpRight />
              </a>
            )}
            {hit.index && (
              <button
                type="button"
                disabled={!!saved || ctx.offline}
                onClick={() =>
                  ctx.act(() =>
                    mutate(
                      'addSource',
                      { title: 'String!', body: 'String!' },
                      {
                        title: referenceTitle,
                        body: hit.quote + '\n' + hit.url,
                      },
                    ),
                  )
                }
              >
                {saved ? 'Saved to project' : 'Save reference'}
              </button>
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
            {hit.index ? null : hit.studyId ? (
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
          {selectThread && (!hit.index || elsewhere.length > 0) && (
            <div className="dk-backlinks">
              <small>Backlinks · cited in</small>
              <button
                type="button"
                className="dk-link"
                aria-current="true"
                onClick={() => {
                  select(null)
                  sourceButton.current?.focus()
                }}
              >
                <MessageCircle /> {turn.id} · this reply
              </button>
              {elsewhere.map(({ job, thread }) => (
                <button
                  type="button"
                  className="dk-link"
                  key={job.id}
                  onClick={() => selectThread(job.threadId + '/' + job.id)}
                >
                  <MessageCircle />
                  <span>
                    {job.id} · {thread?.question || job.request || job.threadId}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}
      {delegation && (
        <details>
          <summary>
            Indra · {delegation.children.map((c) => c.agent).join(' · ')}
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
