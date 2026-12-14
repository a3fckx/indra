import { scoped } from './scope.mjs'
import { Bindings, Bundle } from './bindings.jsx'
import React, { useState, useEffect } from 'react'
import {
  NotebookPen,
  FileText,
  Download,
  ArrowUpRight,
  BookOpen,
  Undo2,
  Plus,
  ChevronRight,
  Check,
} from 'lucide-react'
import { mutate } from './client.mjs'

const storageKey = scoped('indra.personal.v1')
function readNotes() {
  return JSON.parse(localStorage.getItem(storageKey) || '[]')
}
function remember(note, remove = false) {
  const notes = readNotes().filter((n) => n.id !== note.id)
  if (!remove) notes.unshift({ ...note, updated: new Date().toISOString() })
  localStorage.setItem(storageKey, JSON.stringify(notes))
  window.dispatchEvent(new Event('notes-changed'))
}
function download(name, body) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([body], { type: 'text/markdown' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
function sourceLink(item) {
  return (
    'thread/' +
    item.threadId +
    (item.sourceRun
      ? '/evidence/' + item.sourceRun
      : item.sourceIndex != null
        ? '/thread/' + item.sourceIndex
        : '')
  )
}
const date = (value) =>
  new Date(value).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
export function Library({ ctx, parts, tab }) {
  const { data, pop, navigate } = ctx
  const { Button, Head, Tabs, CopyBlock } = parts
  const [notes, update] = useState(readNotes)
  const [filter, setFilter] = useState('')
  useEffect(() => {
    const changed = () => update(readNotes())
    window.addEventListener('storage', changed)
    window.addEventListener('notes-changed', changed)
    return () => {
      window.removeEventListener('storage', changed)
      window.removeEventListener('notes-changed', changed)
    }
  }, [])
  const personal = tab !== 'artifacts'
  const items = (personal ? notes : data.drafts).filter((n) =>
    (n.title + ' ' + (n.text || n.versions?.at(-1)?.text))
      .toLowerCase()
      .includes(filter.toLowerCase()),
  )
  return (
    <>
      <Head
        tag="Library"
        title={
          tab === 'bundles'
            ? 'Skills & bundles'
            : tab === 'code'
              ? 'Agent code'
              : personal
                ? 'My notes'
                : 'Project artifacts'
        }
        actions={
          personal && tab !== 'code' && tab !== 'bundles' ? (
            <Button
              onClick={() =>
                pop({ kind: 'personal', settings: { title: '', text: '' } })
              }
            >
              <Plus />
              New note
            </Button>
          ) : null
        }
      >
        {tab === 'bundles'
          ? 'Review the local installation, compare revisions and inspect actions.'
          : tab === 'code'
            ? 'Inspect the actual Markdown used for local sessions.'
            : personal
              ? 'Only this browser profile stores these notes. Agents and project exports cannot see them. Clearing site data removes them.'
              : 'Editable research drafts linked to their original message or result. Each saved revision keeps its own fingerprint.'}
      </Head>
      <Tabs
        items={{
          notes: 'Personal notes · ' + notes.length,
          artifacts: 'Project artifacts · ' + data.drafts.length,
          code: 'Agent code',
          bundles: 'Skills & bundles',
        }}
        value={tab || 'notes'}
        set={(v) => navigate('library/' + v)}
      />
      {tab === 'bundles' ? (
        <Bundle ctx={ctx} parts={parts} />
      ) : tab === 'code' ? (
        <AgentCode ctx={ctx} parts={parts} />
      ) : (
        <>
          <input
            aria-label="Search library"
            type="search"
            value={filter}
            placeholder={
              personal ? 'Search personal notes…' : 'Find a project artifact…'
            }
            onChange={(e) => setFilter(e.target.value)}
          />
          {items.length === 0 ? (
            <section className="card">
              <small>{filter ? 'No matches' : 'From the investigation'}</small>
              <h2>
                {filter
                  ? 'Try a different phrase'
                  : personal
                    ? 'Keep a thought for yourself'
                    : 'Turn a result into a draft'}
              </h2>
              <p>
                {personal
                  ? 'Choose Note on a message or result. Edit your copy here or export it as Markdown.'
                  : 'Choose Artifact on a message or run. Start from that source and refine the draft without altering the evidence.'}
              </p>
              <Button onClick={() => navigate('thread/I1')}>
                Open the ICON study <ArrowUpRight />
              </Button>
            </section>
          ) : (
            items.map((n) => (
              <button
                key={n.id}
                className="listitem library-item"
                onClick={() =>
                  pop({ kind: personal ? 'personal' : 'artifact', settings: n })
                }
              >
                <div>
                  <small>
                    {personal
                      ? 'Personal · ' + date(n.updated)
                      : n.id +
                        ' · Revision ' +
                        n.versions.length +
                        (n.turn ? ' · ' + n.turn : '')}
                    {n.threadId ? ' · ' + n.threadId : ''}
                  </small>
                  <h3>{n.title}</h3>
                  <p>
                    {(personal ? n.text : n.versions.at(-1).text).slice(0, 200)}
                  </p>
                </div>
                <ChevronRight />
              </button>
            ))
          )}
        </>
      )}
    </>
  )
}
export function AgentCode({ ctx, parts }) {
  const { data, navigate } = ctx
  const { Button, CopyBlock, Tabs } = parts
  const { roles, ready, model, settings, missing } = data.runtime
  const [id, set] = useState(roles[0].id)
  const r = roles.find((a) => a.id === id)
  return (
    <div className="agent-code">
      <small>OpenCode · ACP · {model}</small>
      <h2>Research agents</h2>
      <button className="link" onClick={() => navigate('library/bundles')}>
        Skills & bundles · v{data.bundle.version} <ArrowUpRight size={16} />
      </button>
      <p>
        {ready
          ? 'Local runtime installed. Select a role in the composer to start a session.'
          : 'Missing ' +
            missing.join(', ') +
            '. See the prototype setup guide.'}{' '}
        Each role receives the question, up to four completed run summaries and
        its own prior turns. The model cannot execute tools or approve compute.
        For completed runs, the reviewer picks evidence and the planner proposes
        a supported comparison. Indra fills in the numbers.
      </p>
      <Tabs
        value={id}
        set={set}
        items={Object.fromEntries(
          roles.map((a) => [a.id, a.id[0].toUpperCase() + a.id.slice(1)]),
        )}
      />
      <div className="between">
        <b>{r.file}</b>
        <small>SHA-256 · {r.revision.slice(0, 12)}</small>
      </div>
      <CopyBlock text={r.source} />
      <div className="row">
        <Button compact onClick={() => download(r.file, r.source)}>
          <Download />
          Download agent
        </Button>
        <Button compact onClick={() => navigate('desk/chat')}>
          Open Auto chat <ArrowUpRight />
        </Button>
      </div>
      <details>
        <summary>Runtime configuration</summary>
        <p>
          The service fills in a temporary localhost port at startup. Agent code
          lives in the agents folder. Edits are checked automatically. Use
          Skills & bundles to review or activate a revision.
        </p>
        <CopyBlock text={settings} />
      </details>
    </div>
  )
}

export function Capture({ ctx, parts, kind, item }) {
  const { act, close, data, pop, navigate } = ctx
  const { Button } = parts
  const personal = kind === 'personal'
  const [title, name] = useState(item.title)
  const [text, edit] = useState(item.text ?? item.versions.at(-1).text)
  const [failure, warn] = useState('')
  const [confirm, ask] = useState(false)
  const [busy, setBusy] = useState(false)
  const [id] = useState(() => item.id || crypto.randomUUID())
  const [saved, mark] = useState(!!item.id)
  const turn = data.turns.find((x) => x.id === item.turn)
  function saveLocal(next, body) {
    try {
      remember({ ...item, id, title: next || 'Untitled note', text: body })
      mark(true)
      warn('')
    } catch {
      warn('Could not save in this browser. Download your copy.')
    }
  }
  function update(next, body) {
    name(next)
    edit(body)
    if (personal) saveLocal(next, body)
  }
  async function save(e) {
    e.preventDefault()
    if (personal) {
      if (!saved) saveLocal(title, text)
      if (readNotes().some((n) => n.id === id)) navigate('library/notes')
      return
    }
    setBusy(true)
    const { threadId, sourceIndex, sourceRun } = item
    await act(
      () =>
        item.id
          ? mutate(
              'reviseDraft',
              { id: 'ID!', base: 'String!', text: 'String!' },
              { id, base: item.versions.at(-1).digest, text },
              'id',
            )
          : mutate(
              'makeDraft',
              {
                threadId: 'ID!',
                title: 'String!',
                text: 'String!',
                sourceIndex: 'Int',
                sourceRun: 'ID',
              },
              { threadId, sourceIndex, sourceRun, title, text },
              'id',
            ),
      () => navigate('library/artifacts'),
    )
    setBusy(false)
  }
  const source = item.threadId ? '#' + sourceLink(item) : ''
  function exportText() {
    const meta = [
      source ? 'Source · ' + location.origin + scoped('/') + source : '',
      turn
        ? 'OpenCode · ' +
          turn.role +
          ' · ' +
          turn.revision +
          ' · ' +
          turn.evidence.join(', ')
        : '',
    ].filter(Boolean)
    download('Indra-' + id + '.md', ['# ' + title, text, ...meta].join('\n\n'))
  }
  return (
    <form className="fields capture" onSubmit={save}>
      <p>
        {personal
          ? 'Stored only in this browser profile. ' +
            (saved ? 'Changes saved.' : 'Edit to save automatically.')
          : 'This draft is visible to anyone using this local project. The original evidence stays unchanged.'}
      </p>
      {failure && <p className="error">{failure}</p>}
      <label>
        Title
        <input
          required
          readOnly={!personal && !!item.id}
          maxLength={150}
          value={title}
          onChange={(e) => update(e.target.value, text)}
        />
      </label>
      <label>
        {personal ? 'Personal text' : 'Artifact text'}
        <textarea
          rows={8}
          maxLength={16000}
          required
          value={text}
          onChange={(e) => update(title, e.target.value)}
        />
      </label>
      {source && (
        <button
          type="button"
          className="link"
          onClick={() => navigate(source.slice(1))}
        >
          <BookOpen size={15} />
          Source · {item.threadId}
          {item.sourceRun
            ? ' / ' + item.sourceRun
            : item.sourceIndex != null
              ? ' / Message ' + (item.sourceIndex + 1)
              : ''}
          <ArrowUpRight size={15} />
        </button>
      )}
      {item.versions && (
        <details>
          <summary>History · {item.versions.length} revisions</summary>
          {item.versions
            .slice()
            .reverse()
            .map((v) => (
              <div key={v.digest} className="revision">
                <small>
                  v{v.number} · {date(v.at)} · {v.digest.slice(0, 10)}
                </small>
                <p>{v.text}</p>
                <button
                  type="button"
                  className="link"
                  onClick={() => edit(v.text)}
                >
                  <Undo2 size={14} />
                  Use this text
                </button>
              </div>
            ))}
        </details>
      )}
      <div className="row">
        <Button
          disabled={
            busy ||
            !!failure ||
            (!personal && item.versions?.at(-1).text === text)
          }
          primary
        >
          {personal
            ? 'View my notes'
            : item.id
              ? 'Save revision'
              : 'Create artifact'}
        </Button>
        <Button type="button" onClick={exportText}>
          <Download />
          Markdown
        </Button>
      </div>
      {personal && saved && (
        <div className="between">
          {item.threadId && (
            <button
              type="button"
              className="link"
              onClick={() =>
                pop({
                  kind: 'artifact',
                  settings: {
                    threadId: item.threadId,
                    sourceIndex: item.sourceIndex,
                    sourceRun: item.sourceRun,
                    title,
                    text,
                  },
                })
              }
            >
              Copy to project draft <ArrowUpRight size={15} />
            </button>
          )}
          <button
            type="button"
            className="link"
            onClick={() => {
              if (!confirm) return ask(true)
              remember({ id }, true)
              close()
            }}
          >
            {confirm ? 'Confirm delete' : 'Delete note'}
          </button>
        </div>
      )}
    </form>
  )
}
export function SaveActions({ ctx, item, explain }) {
  const { pop } = ctx
  return (
    <div className="capture-actions">
      <button
        type="button"
        onClick={() => pop({ kind: 'personal', settings: item })}
      >
        <NotebookPen />
        Note
      </button>
      <button
        type="button"
        onClick={() => pop({ kind: 'artifact', settings: item })}
      >
        <FileText />
        Artifact
      </button>
      <Bindings
        ctx={ctx}
        threadId={item.threadId}
        input={
          item.sourceRun
            ? { runId: item.sourceRun }
            : { sourceIndex: item.sourceIndex }
        }
        replies={!!explain}
      />
    </div>
  )
}
