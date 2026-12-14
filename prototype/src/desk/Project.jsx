import { useSubmit } from './useSubmit.mjs'
import { chatTitle } from './tasks.mjs'
import { Discover, SourceChat, StudyList, StudyPage } from './Discovery.jsx'
import React, { useState, useRef, useEffect } from 'react'
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  GitBranch,
  MessageCircle,
  BookOpen,
  Check,
  NotebookPen,
  FlaskConical,
  ArrowLeft,
  Clock3,
  ListChecks,
  ChevronRight,
} from 'lucide-react'
import { mutate } from '../client.mjs'
import { Notebook } from './Evidence.jsx'
import { runTitle } from '../controls.jsx'

export function locationOf(data) {
  const scope = data.scope
  const workspace = scope?.workspaces.find((w) =>
    w.projects.some((p) => p.id === scope.active),
  )
  const project = workspace?.projects.find((p) => p.id === scope.active)
  return {
    workspace,
    project,
    label: workspace ? workspace.name + ' / ' + project.name : 'Public preview',
  }
}
export const branchChat = (threadId, through) =>
  mutate(
    'branchChat',
    { threadId: 'ID!', through: 'Int!' },
    { threadId, through },
    'id',
  )
export function History({
  ctx,
  selectThread,
  current,
  history,
  running,
  newChat,
}) {
  const { data, act } = ctx
  const [archive, toggle] = useState(false)
  const archived = data.archivedChats || []
  useEffect(() => {
    if (current && !archived.includes(current)) toggle(false)
  }, [current])
  const active = history.filter((t) => archived.includes(t.id) === archive)
  const visible = new Set(active.map((t) => t.id))
  const children = new Map()
  const top = []
  for (const t of active) {
    const parent = t.branchOf?.threadId
    if (!visible.has(parent)) top.push(t)
    else {
      if (!children.has(parent)) children.set(parent, [])
      children.get(parent).push(t)
    }
  }
  function tree(t) {
    const nested = children.get(t.id)
    return (
      <React.Fragment key={t.id}>
        {row(t)}
        {nested && <div className="dk-subchats">{nested.map(tree)}</div>}
      </React.Fragment>
    )
  }
  const home = data.homeThread
  const topics =
    !archive &&
    home &&
    !archived.includes(home) &&
    data.myProfile?.recall !== false
      ? data.turns
          .filter(
            (j) =>
              j.threadId === home &&
              j.state === 'COMPLETE' &&
              (j.topic || j.briefDate),
          )
          .reverse()
      : []
  const example = data.threads.find((t) => t.id === 'I1')
  const study = !!example
  function row(t) {
    const hidden = archived.includes(t.id)
    const status = data.turns.some((j) => j.threadId === t.id && running(j))
    const title = chatTitle(t, data)
    return (
      <div className="dk-chat-row" key={t.id} data-id={t.id}>
        <button
          title={title}
          aria-current={current === t.id ? 'page' : undefined}
          onClick={() => selectThread(t.id)}
        >
          {status ? <Clock3 /> : t.branchOf ? <GitBranch /> : <MessageCircle />}
          <span>{title}</span>
        </button>
        <button
          className="dk-file"
          title={hidden ? 'Restore chat' : 'Archive for me'}
          aria-label={(hidden ? 'Restore ' : 'Archive ') + title}
          onClick={() =>
            act(
              () =>
                mutate(
                  'archiveChat',
                  { threadId: 'ID!', archived: 'Boolean!' },
                  { threadId: t.id, archived: !hidden },
                ),
              () => {
                if (!hidden && current === t.id) newChat()
              },
            )
          }
        >
          {hidden ? <ArchiveRestore /> : <Archive />}
        </button>
      </div>
    )
  }
  return (
    <>
      <div className="dk-caption dk-line">
        {archive ? 'Archived' : 'Chats'}
        <button
          className="dk-link"
          aria-label={archive ? 'Show chats' : 'Archived chats'}
          title={archive ? 'Show chats' : 'Archived chats'}
          onClick={() => toggle(!archive)}
        >
          {archive ? <ArrowLeft /> : <Archive />}
          {archived.length || null}
        </button>
      </div>
      <div className="dk-history">
        {archive && (
          <small>
            Personal archive. Shared chats and background tasks stay available.
          </small>
        )}
        {topics.length > 0 && (
          <details className="dk-topics">
            <summary>In Home · {topics.length}</summary>
            {topics.map((j) => (
              <button
                key={j.id}
                className="dk-link"
                onClick={() => selectThread(home + '/' + j.id)}
              >
                {j.briefDate ? 'Daily brief · ' + j.briefDate : j.topic}
              </button>
            ))}
          </details>
        )}
        {top.map(tree)}
        {study && archived.includes('I1') === archive && row(example)}
        {!archive && !topics.length && !study && !active.length && (
          <small>Your chats will appear here.</small>
        )}
        {archive && !archived.length && <small>No archived chats.</small>}
      </div>
    </>
  )
}
export function ReplyTools({ ctx, thread, turn, through, selectThread }) {
  const tracked =
    turn &&
    ctx.data.discussions?.find(
      (d) => d.turnId === turn.id && d.task && !d.resolved,
    )
  const saved = ctx.data.journal?.find((n) => n.turnId === turn?.id)
  const [busy, submit] = useSubmit(ctx.act)
  return (
    <>
      {turn && (
        <button
          disabled={busy}
          className="dk-link dk-keep"
          aria-label={saved ? 'Saved · ' + saved.id : 'Save to notebook'}
          title={saved ? 'Open ' + saved.id : 'Save to notebook'}
          onClick={() =>
            saved
              ? ctx.navigate('desk/notebook/' + saved.id)
              : submit(() =>
                  mutate(
                    'saveEntry',
                    { threadId: 'ID!', turnId: 'ID!' },
                    { threadId: thread.id, turnId: turn.id },
                  ),
                )
          }
        >
          {saved ? (
            <>
              <Check />
              <span>Saved · {saved.id}</span>
            </>
          ) : (
            <>
              <BookOpen />
              <span>Save to notebook</span>
            </>
          )}
        </button>
      )}
      <button
        className="dk-link dk-fork"
        aria-label="Branch here"
        title="Branch here"
        disabled={busy}
        onClick={() =>
          submit(
            () => branchChat(thread.id, through),
            (r) => selectThread(r.id),
          )
        }
      >
        <GitBranch />
        <span>Branch here</span>
      </button>
      {turn && (
        <button
          className="dk-link dk-file"
          aria-label={tracked ? 'Finish task' : 'Add to tasks'}
          title={tracked ? 'Finish task' : 'Add to tasks'}
          aria-pressed={!!tracked}
          disabled={busy}
          onClick={() =>
            submit(() =>
              tracked
                ? mutate(
                    'respond',
                    { id: 'ID!', action: 'String!' },
                    { id: tracked.id, action: 'resolve' },
                  )
                : mutate('trackReply', { turnId: 'ID!' }, { turnId: turn.id }),
            )
          }
        >
          <ListChecks />
        </button>
      )}
    </>
  )
}
export function ProjectNotebook({
  timeline,
  ctx,
  thread,
  complete,
  inspect,
  selectThread,
  ask,
  selected,
  choose,
}) {
  const { data, preview, navigate, act } = ctx
  const [text, write] = useState(''),
    [picked, pick] = useState([])
  const [busy, submit] = useSubmit(act)
  const [filter, set] = useState('')
  const journal = data.journal || []
  const target = ctx.page.split('/')[2]
  const { label } = locationOf(data)
  const explicit = complete.find((r) => r.id === target)
  const example = thread.id === 'I1'
  const runs = complete.filter((r) => !['R1', 'R2'].includes(r.id) || example)
  const origin = data.threads.find((t) => t.id === explicit?.tid)
  const noteRef = useRef(null)
  useEffect(() => {
    if (target?.startsWith('N')) {
      set('')
      requestAnimationFrame(() =>
        noteRef.current?.scrollIntoView({ block: 'center' }),
      )
    }
  }, [target])
  if (preview) return <Notebook {...{ ctx, selected, choose, complete, ask }} />
  if (target === 'discover')
    return <Discover {...{ ctx, label, selectThread }} />
  const study = data.studies?.find((s) => s.id === target)
  if (study)
    return (
      <StudyPage key={target} s={study} {...{ ctx, label, selectThread }} />
    )
  if (explicit)
    return (
      <>
        <div className="dk-run-source">
          <SourceChat onClick={() => selectThread(origin.id)} />
        </div>
        <Notebook
          key={target}
          ctx={ctx}
          selected={target}
          choose={inspect}
          complete={complete}
          ask={(s) => ask(s, explicit.tid)}
        />
      </>
    )
  const entries = journal.filter(
    (n) =>
      !filter ||
      (n.text + ' ' + n.id + ' ' + n.author)
        .toLowerCase()
        .includes(filter.toLowerCase()),
  )
  return (
    <section className="dk-doc dk-journal">
      <div>
        <small>{label}</small>
        <h1>Notebook</h1>
        <button className="dk-link" onClick={timeline}>
          <Clock3 /> Timeline
        </button>
        <p>Notes, saved replies and results from this project.</p>
      </div>
      <StudyList ctx={ctx} />
      <form
        className="dk-box"
        onSubmit={(e) => {
          e.preventDefault()
          submit(
            () =>
              mutate(
                'saveEntry',
                { text: 'String!', threadId: 'ID' },
                { text, threadId: thread.id },
              ),
            (n) => {
              write('')
              set('')
              navigate('desk/notebook/' + n.id)
            },
          )
        }}
      >
        <textarea
          aria-label="New notebook entry"
          placeholder="Record a finding, question or idea…"
          rows={3}
          maxLength={4000}
          value={text}
          onChange={(e) => write(e.target.value)}
        />
        <div className="dk-line">
          <small>{thread.id ? 'Linked to ' + thread.id : 'Project note'}</small>
          <button disabled={busy || !text.trim()} className="dk-new">
            <NotebookPen />
            Save note
          </button>
        </div>
      </form>
      {journal.length > 0 && (
        <>
          <div className="dk-line dk-index">
            <input
              aria-label="Find notes"
              placeholder="Find notes"
              value={filter}
              onChange={(e) => set(e.target.value)}
            />
            <button
              className="dk-link"
              disabled={busy || !picked.length || !data.runtime.ready}
              onClick={() =>
                submit(
                  () =>
                    mutate(
                      'discussEntries',
                      { ids: '[ID!]!' },
                      { ids: picked },
                    ),
                  (j) => selectThread(j.threadId),
                )
              }
            >
              <MessageCircle />
              Discuss {picked.length || ''}
            </button>
          </div>
          <small>
            Discuss up to five entries in a new chat. Indra uses the first 1,800
            characters of each.
          </small>
          {entries.map((n) => (
            <article
              key={n.id}
              ref={n.id === target ? noteRef : null}
              className={'dk-box' + (target === n.id ? ' dk-highlight' : '')}
              data-id={n.id}
            >
              <div className="dk-line">
                <label>
                  <input
                    type="checkbox"
                    aria-label={'Select ' + n.id}
                    checked={picked.includes(n.id)}
                    disabled={!picked.includes(n.id) && picked.length >= 5}
                    onChange={(e) =>
                      pick(
                        e.target.checked
                          ? [...picked, n.id]
                          : picked.filter((id) => id !== n.id),
                      )
                    }
                  />
                  {n.id} · {n.turnId ? 'Saved reply' : 'Note'}
                </label>
                <small>{n.at.slice(0, 10)}</small>
              </div>
              <div className="dk-note-body">{n.text}</div>
              <div className="dk-line">
                <small>{n.author}</small>
                {n.threadId && (
                  <button
                    className="dk-link"
                    onClick={() =>
                      selectThread(
                        n.threadId + (n.turnId ? '/' + n.turnId : ''),
                      )
                    }
                  >
                    Source chat <ArrowRight />
                  </button>
                )}
              </div>
            </article>
          ))}
          {!entries.length && <p>No matching notes.</p>}
        </>
      )}
      {runs.length > 0 && (
        <div className="dk-box">
          <h2>Results</h2>
          {runs.map((r) => (
            <button
              key={r.id}
              className="dk-link"
              onClick={() => inspect(r.id)}
            >
              <FlaskConical />
              {r.id} · {runTitle(r)} <ChevronRight />
            </button>
          ))}
        </div>
      )}
      {!example && data.threads.some((t) => t.id === 'I1') && (
        <details className="dk-example-box">
          <summary>Examples</summary>
          <button className="dk-link" onClick={() => selectThread('I1')}>
            <FlaskConical />
            ICON example
          </button>
        </details>
      )}
    </section>
  )
}
