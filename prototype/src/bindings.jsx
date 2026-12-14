import React, { useState, useEffect } from 'react'
import {
  Blocks,
  CheckCircle2,
  ChevronRight,
  ArrowUpRight,
  MessageSquare,
  GitBranch,
  BookOpen,
  ArrowRight,
  X,
  RefreshCcw,
  ShieldCheck,
  Layers,
} from 'lucide-react'
import { screen, invoke, manage, mutate } from './client.mjs'
import './bindings.css'
const short = (s) => s.slice(0, 10)
const threadPage = (t, d) => 'thread/' + t + '/thread/' + (d || '')
const active = (data, threadId) =>
  data.turns.some(
    (j) => j.threadId === threadId && ['QUEUED', 'RUNNING'].includes(j.state),
  )
export function ScreenData({ id, CopyBlock }) {
  const [result, set] = useState(null)
  const port = location.port === '4327' ? 'PORT=4327 ' : ''
  const field = /^I[0-9]+$/.test(id) ? 'threadId' : 'route'
  useEffect(() => {
    screen(id)
      .then(set)
      .catch((e) => set({ error: e.message }))
  }, [id])
  return (
    <>
      <p>
        Read this screen from the app, command line or a connected client. The
        summary excludes message text and private notes.
      </p>
      {Object.entries({
        Address: result?.error || result?.address || 'Loading…',
        CLI: port + './indra.mjs screen ' + id,
        GraphQL: '{ screen(' + field + ': ' + JSON.stringify(id) + ') }',
        'MCP tool': 'indra.screen ' + JSON.stringify({ [field]: id }),
      }).map(([name, code]) => (
        <div key={name}>
          <small>{name}</small>
          <CopyBlock text={code} />
        </div>
      ))}
      <details>
        <summary>Live response</summary>
        <CopyBlock text={JSON.stringify(result, null, 2)} />
      </details>
      <details>
        <summary>Connect an OpenCode client</summary>
        <p>
          From the prototype directory, test the read-only tool in a temporary
          OpenCode profile. The command prints a configuration for this machine
          and leaves your settings unchanged.
        </p>
        <CopyBlock text={port + './indra.mjs connect'} />
        <p>
          To keep the connection, merge the returned{' '}
          <code>mcp.servers.indra</code> entry into your client’s project
          configuration.
        </p>
      </details>
    </>
  )
}
export function Bindings({
  ctx,
  input,
  threadId,
  discussionId,
  replies = false,
}) {
  const { data, act, pop, navigate } = ctx
  const b = data.bundle
  const isRun = !!input.runId
  const list = data.discussions.filter(
    (d) =>
      d.threadId === threadId &&
      (isRun ? d.runId === input.runId : d.sourceIndex === input.sourceIndex),
  )
  const [busy, lock] = useState(false)
  const run = async (id) => {
    lock(true)
    await act(
      () => invoke(b, id, threadId, { ...input, discussionId }),
      () => {
        if (!discussionId) navigate('thread/' + threadId)
      },
    )
    lock(false)
  }
  const branch = () => {
    const sel = window.getSelection()
    const origin = sel?.anchorNode?.parentElement?.closest('[id^="message-"]')
    const quote =
      origin?.id === 'message-' + input.sourceIndex
        ? sel.toString().slice(0, 180)
        : ''
    pop({ kind: 'branch', settings: { ...input, threadId, quote } })
  }
  return (
    <>
      {b.bindings
        .filter(
          (x) =>
            x.input === (isRun ? 'run' : 'message') &&
            (replies || x.id !== 'simplify'),
        )
        .map((x) => (
          <button
            type="button"
            key={x.id}
            className="binding-action"
            disabled={busy || !data.runtime.ready || active(data, threadId)}
            onClick={() => run(x.id)}
            title={x.component + ' → ' + x.role + ' · ' + short(b.digest)}
          >
            {x.id === 'simplify' ? <BookOpen /> : <Blocks />}
            {x.label}
          </button>
        ))}
      {!discussionId && (
        <button type="button" onClick={branch}>
          <GitBranch />
          {isRun ? 'Comment' : 'Branch'}
        </button>
      )}
      {!discussionId &&
        list.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => navigate(threadPage(threadId, d.id))}
          >
            <MessageSquare />
            {d.id} · {d.replies.length} replies
          </button>
        ))}
    </>
  )
}
export function StartBranch({ ctx, item, Button }) {
  const { data, act, navigate } = ctx
  const { threadId, runId, sourceIndex, quote } = item
  const t = data.threads.find((t) => t.id === threadId)
  const r = ctx.runs.find((r) => r.id === runId)
  const days = r?.rows || []
  const ranges =
    days.length > 32 ? [days, days.slice(0, 32), days.slice(32)] : [days]
  return (
    <form
      className="fields"
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.target)
        act(
          () =>
            mutate(
              'discuss',
              {
                threadId: 'ID!',
                runId: 'ID',
                sourceIndex: 'Int',
                anchor: 'String!',
                text: 'String!',
              },
              {
                threadId,
                runId,
                sourceIndex,
                anchor: f.get('anchor'),
                text: f.get('body'),
              },
            ),
          (d) => navigate(threadPage(threadId, d.id)),
        )
      }}
    >
      {r ? (
        <label>
          Tag a chart window
          <select name="anchor">
            {ranges.map((rows) => (
              <option key={rows.length + rows[0].date}>
                {runId} ·{' '}
                {rows.length === 64
                  ? 'Both windows'
                  : rows[0].date + ' – ' + rows.at(-1).date}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <>
          <p>{t.messages[sourceIndex].text.slice(0, 200)}</p>
          <label>
            Tag a passage
            <input
              name="anchor"
              required
              maxLength={200}
              defaultValue={quote || 'Message ' + (sourceIndex + 1)}
            />
          </label>
        </>
      )}
      <label>
        Comment
        <textarea
          name="body"
          placeholder="Discuss an assumption, @mention a person or add a #tag…"
          required
          maxLength={1200}
        />
      </label>
      <p>
        Mentions are local labels. Choose an agent in the side panel to request
        a reply.
      </p>
      <Button primary>Start sub-thread</Button>
    </form>
  )
}
export function SideThread({ ctx, d, parts }) {
  const { data, act, navigate } = ctx
  const { Button, IconBtn } = parts
  const [text, set] = useState('')
  const send = (action, alsoMain = false) =>
    act(
      () =>
        mutate(
          'respond',
          { id: 'ID!', action: 'String!', text: 'String', alsoMain: 'Boolean' },
          { id: d.id, action, text, alsoMain },
        ),
      () => set(''),
    )
  useEffect(() => {
    if (innerWidth < 800)
      document.getElementById('discussion')?.scrollIntoView({ block: 'start' })
  }, [d.id])
  return (
    <div id="discussion">
      <div className="between">
        <small>Sub-thread · {d.id}</small>
        <IconBtn
          title="Close sub-thread"
          icon={X}
          onClick={() => navigate('thread/' + d.threadId)}
        />
      </div>
      <button
        className="link anchor"
        onClick={() =>
          navigate(
            d.runId
              ? 'thread/' + d.threadId + '/evidence/' + d.runId
              : threadPage(d.threadId, d.sourceIndex.toString()),
          )
        }
      >
        {d.anchor}
        <ArrowUpRight size={14} />
      </button>
      <p>{d.text}</p>
      <div className="row">
        <Button compact onClick={() => send('task')}>
          {d.task ? 'Remove task' : 'Make a task'}
        </Button>
        <Button compact onClick={() => send('resolve')}>
          {d.resolved ? 'Reopen' : 'Resolve'}
        </Button>
      </div>
      {d.replies.map((m, i) => {
        const j = data.turns.find((j) => j.id === m.turn)
        return (
          <article key={i} className="side-answer">
            <small>{j ? j.role + ' · ' + j.id : m.actor}</small>
            <p>{m.text}</p>
            {j?.plan && (
              <Button
                compact
                onClick={() =>
                  ctx.pop({
                    kind: 'test',
                    settings: j.plan,
                    thread: d.threadId,
                  })
                }
              >
                Review proposed test
              </Button>
            )}
          </article>
        )
      })}
      {!d.resolved && (
        <>
          <div className="capture-actions">
            <Bindings
              ctx={ctx}
              input={
                d.runId ? { runId: d.runId } : { sourceIndex: d.sourceIndex }
              }
              threadId={d.threadId}
              discussionId={d.id}
              replies
            />
          </div>
          <form
            className="fields"
            onSubmit={(e) => {
              e.preventDefault()
              send('reply', e.target.elements.main.checked)
            }}
          >
            <textarea
              aria-label="Sub-thread reply"
              placeholder="Reply…"
              value={text}
              onChange={(e) => set(e.target.value)}
              required
              maxLength={1200}
            />
            <label className="row">
              <input name="main" type="checkbox" />
              Also send to main thread
            </label>
            <Button compact primary>
              Reply
            </Button>
          </form>
        </>
      )}
    </div>
  )
}
export function Bundle({ ctx, parts }) {
  const { act, data, navigate } = ctx
  const { CopyBlock, Button, Tabs } = parts
  const b = data.bundle
  const [view, set] = useState('installed'),
    [busy, lock] = useState(false)
  async function action(op, digest = b.digest) {
    lock(true)
    await act(() => manage(op, digest))
    lock(false)
  }
  return (
    <div className="bundle">
      <Tabs
        value={view}
        set={set}
        items={{
          installed: 'Installed',
          actions: 'Components',
          history: 'History',
        }}
      />
      <div className="between">
        <div className="row">
          <div className="bundle-mark">
            <Layers size={23} />
          </div>
          <div>
            <h2>{b.name}</h2>
            <div className="minor">
              v{b.version} · Indra pilot · {short(b.digest)}
            </div>
          </div>
        </div>
        <Button compact disabled={busy} onClick={() => action('check')}>
          <RefreshCcw size={14} />
          {busy ? 'Checking…' : 'Check local files'}
        </Button>
      </div>
      {b.error && (
        <p className="error" role="alert">
          Update rejected. {b.error} · Keeping {short(b.digest)}.
        </p>
      )}
      {b.candidate && (
        <section className="card">
          <small>Update available · {short(b.candidate.digest)}</small>
          <h3>Review local changes</h3>
          {b.candidate.changes.map((c) => (
            <details key={c.file}>
              <summary>{c.file}</summary>
              <small>Previous</small>
              <CopyBlock text={c.before} />
              <small>Proposed</small>
              <CopyBlock text={c.after} />
            </details>
          ))}
          <Button
            primary
            disabled={busy}
            onClick={() => action('activate', b.candidate.digest)}
          >
            Install for Indra pilot
          </Button>
        </section>
      )}
      {view === 'installed' && (
        <>
          <div className="bundle-steps">
            <div>
              <small>01</small>
              <div>
                <h3>What’s included</h3>
                <p>
                  Three OpenCode agents and four component actions. The{' '}
                  {b.plugin} plugin checks staged agent files before the first
                  prompt.
                </p>
                <button className="link" onClick={() => set('actions')}>
                  Explore components <ArrowRight size={15} />
                </button>
              </div>
            </div>
            <div>
              <small>02</small>
              <div>
                <h3>Permissions</h3>
                <p>
                  The model sees selected evidence or excerpts. Tools are
                  denied. New calculations require a separate approval.
                </p>
              </div>
            </div>
            <div>
              <small>03</small>
              <div>
                <h3>Scope</h3>
                <p>
                  Indra pilot on this machine. A new version applies to future
                  requests. Running work keeps its original version.
                </p>
              </div>
            </div>
            <div>
              <small>04</small>
              <div>
                <h3>Checks before activation</h3>
                <p>
                  <ShieldCheck size={16} /> OpenCode {b.connection.version} ·
                  plugin and definitions verified
                </p>
                {b.checks.map((c) => (
                  <button
                    key={c.id}
                    className="link"
                    onClick={() => navigate('thread/I1/evidence/' + c.id)}
                  >
                    <CheckCircle2 size={14} />
                    {c.id} replay matched · {c.passed}/{c.total} within
                    tolerance <ArrowUpRight size={13} />
                  </button>
                ))}
                <p className="minor">
                  {new Date(b.verifiedAt).toLocaleString()}
                </p>
              </div>
            </div>
          </div>
          <div className="card">
            <h3>Local updates</h3>
            <p>
              Watch the manifest and agent Markdown.{' '}
              {b.automatic
                ? 'Verified edits activate automatically.'
                : 'Review changes before activating them.'}{' '}
              The plugin itself is pinned in the service.
            </p>
            <Button
              compact
              disabled={busy}
              onClick={() => action(b.automatic ? 'manual' : 'enable')}
            >
              {b.automatic ? 'Require review' : 'Enable automatic updates'}
            </Button>
          </div>
          <CopyBlock text="./indra.mjs bundle check" />
        </>
      )}
      {view === 'actions' && (
        <>
          <p>
            Open an action to see its prompt, agent code and command. The
            example opens in the ICON thread.
          </p>
          {b.bindings.map((a) => {
            const role = data.runtime.roles.find((r) => r.id === a.role)
            const isRun = a.input === 'run'
            return (
              <details className="action-code" data-id={a.id} key={a.id}>
                <summary>
                  <span>
                    <small>
                      {a.component} ·{' '}
                      {isRun ? 'Completed result' : 'Selected message'}
                    </small>
                    <span className="binding-title">{a.label}</span>
                    <span>
                      {a.role} → {a.output}
                    </span>
                  </span>
                  <ChevronRight />
                </summary>
                <p>{a.prompt}</p>
                <div className="in-trace">
                  <b>agents/{role.file}</b>
                  <span>
                    Agent {short(role.revision)} · Bundle {short(b.digest)}
                  </span>
                  <span>
                    GraphQL invokeComponent · {a.id} ·{' '}
                    {isRun ? 'runId' : 'sourceIndex'}
                  </span>
                </div>
                <CopyBlock
                  text={
                    './indra.mjs component run ' +
                    a.id +
                    ' I1 ' +
                    (isRun ? 'R2' : '3')
                  }
                />
                <details>
                  <summary>Agent Markdown</summary>
                  <CopyBlock text={role.source} />
                </details>
                <Button
                  compact
                  onClick={() =>
                    navigate(
                      isRun ? 'thread/I1/evidence/R2' : 'thread/I1/thread/3',
                    )
                  }
                >
                  {isRun ? 'Open R2' : 'Open example message'} <ArrowUpRight />
                </Button>
              </details>
            )
          })}
          <button className="link" onClick={() => navigate('library/code')}>
            Inspect agent source <ArrowUpRight size={14} />
          </button>
          <details>
            <summary>Component manifest</summary>
            <CopyBlock text={b.source} />
          </details>
        </>
      )}
      {view === 'history' && (
        <>
          <h3>Verified versions</h3>
          {b.versions
            .slice()
            .reverse()
            .map((v) => (
              <div className="between release" key={v.digest}>
                <span>
                  v{v.version} · {short(v.digest)}
                </span>
                {v.digest === b.digest ? (
                  <small>Active</small>
                ) : v.digest === b.candidate?.digest ? (
                  <small>Staged</small>
                ) : (
                  <Button
                    compact
                    disabled={busy}
                    onClick={() => action('restore', v.digest)}
                  >
                    Restore version
                  </Button>
                )}
              </div>
            ))}
          <p>
            Restoring a version pauses automatic updates. Prior calculations and
            completed turns remain in the record.
          </p>
          {b.events.map((e, i) => (
            <div className="release" key={i}>
              <small>
                {new Date(e.at).toLocaleString()} · {e.kind}
              </small>
              <p>{e.detail}</p>
            </div>
          ))}
        </>
      )}
    </div>
  )
}
