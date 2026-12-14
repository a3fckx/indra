import { Device } from './Device.jsx'
import { CloseButton } from './Widgets.jsx'
import { locationOf, branchChat } from './Project.jsx'
import { tasksFor } from './tasks.mjs'
import React, { useState, useRef, useEffect } from 'react'
import {
  Terminal,
  ArrowUpRight,
  Database,
  Layers,
  Cpu,
  Puzzle,
  BookOpen,
  Check,
} from 'lucide-react'
import { Usage } from './Usage.jsx'
import { scoped } from '../scope.mjs'
import { command, auto, gql, mutate } from '../client.mjs'
import { repo } from './Evidence.jsx'

export function SpacePanel({ ctx, tab, actions, show }) {
  const { data, preview } = ctx
  const { runtime, federation, commons, sourceLibrary } = data
  const [filter, type] = useState('')
  const [matches, setMatches] = useState(null)
  const [error, fail] = useState('')
  const cloud = sourceLibrary?.cloud
  const connection = data.bundle?.versions?.find(
    (v) => v.digest === data.bundle.active,
  )?.connection
  const providers = federation.peers
  useEffect(() => {
    if (tab !== 'datasets' || preview) return
    let live = true
    const timer = setTimeout(async () => {
      try {
        const response = await gql('query($q:String!){datasets(question:$q)}', {
          q: filter,
        })
        if (live) {
          setMatches(response.datasets)
          fail('')
        }
      } catch (e) {
        if (live) fail(e.message)
      }
    }, 200)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [filter, tab, preview])
  if (tab === 'environment')
    return (
      <section className="dk-doc">
        <div className="dk-line">
          <h1>Environment</h1>
          <Cpu />
        </div>
        {!preview && data.scope && <Device ctx={ctx} />}
        <section className="dk-box">
          <h2>Model and computation</h2>
          <p>
            {runtime.model}
            {!runtime.ready && ' · Unavailable'}
          </p>
          <p>
            {data.paused ? 'Queue paused' : 'Queue active'} ·{' '}
            {
              data.turns.filter((t) => ['QUEUED', 'RUNNING'].includes(t.state))
                .length
            }{' '}
            active turns
          </p>
          <p>
            New calculations run locally after approval in chat.{' '}
            {runtime.hosted
              ? 'OpenCode sends chat context and selected source excerpts to the hosted model. Usage counts toward the host account.'
              : 'The local model reads selected evidence and source excerpts.'}
          </p>
          {runtime.missing?.length > 0 && (
            <p role="alert">{runtime.missing.join(', ')}</p>
          )}
          <details>
            <summary>Agent configuration</summary>
            <code>{runtime.settings}</code>
          </details>
        </section>
        {!preview && data.scope && <Usage data={data} />}
        <section className="dk-box">
          <h2>Compute providers</h2>
          <p>
            Local CPU handles the ICON pilot. The Docker labs below simulate
            separate provider policies.
          </p>
          {providers.map((p) => (
            <div className="dk-line dk-provider" key={p.id}>
              <strong>{p.id}</strong>
              <span>{p.enabled ? p.status : 'Paused'}</span>
              {data.scope?.owner && (
                <button
                  className="dk-link"
                  onClick={() =>
                    ctx.act(() =>
                      mutate(
                        'peerAccess',
                        { id: 'ID!', enabled: 'Boolean!' },
                        { id: p.id, enabled: !p.enabled },
                      ),
                    )
                  }
                >
                  {p.enabled ? 'Pause access' : 'Resume access'}
                </button>
              )}
            </div>
          ))}
        </section>
      </section>
    )
  if (tab === 'plugins')
    return (
      <section className="dk-doc">
        <div className="dk-line">
          <h1>Plugins</h1>
          <Puzzle />
        </div>
        <section className="dk-box">
          <h2>Connected tools</h2>
          {!preview && data.myProfile && (
            <details>
              <summary>
                <BookOpen />
                Personal reviewer
                <span>{data.myProfile.specialist ? 'Enabled' : 'Off'}</span>
              </summary>
              <p>
                OpenCode can add a reviewer to compare sources using the skill
                you approve. It can nominate one relevant passage or abstain.
              </p>
              <button
                className="dk-link"
                onClick={() => show({ kind: 'profile' })}
              >
                Manage skill <ArrowUpRight />
              </button>
            </details>
          )}
          <details>
            <summary>
              <Puzzle />
              Indra Link
              <span>{connection?.verified ? 'Verified' : 'Local'}</span>
            </summary>
            <p>
              Checks the installed research agents before a prompt reaches the
              model.
            </p>
            {data.actionSets?.find((s) => s.version) && (
              <p>
                Latest suggestion agent · OpenCode{' '}
                {data.actionSets.find((s) => s.version).version}
              </p>
            )}
          </details>
          <details>
            <summary>
              <Database />
              DKRZ catalogue<span>{cloud?.count} datasets</span>
            </summary>
            <p>
              Search the local index and compare monthly EERIE temperatures.
              Other fields link to their provider.
            </p>
            <a href="#desk/datasets">
              Datasets <ArrowUpRight />
            </a>
          </details>
          <details>
            <summary>
              <Layers />
              ClimateClaw
              <span>
                {federation.climateClaw ? 'Client verified' : 'Unverified'}
              </span>
            </summary>
            <p>
              The Freva client reads local simulation results. Verification
              covers the client and two output hashes.
            </p>
            {federation.climateClaw && (
              <code>{federation.climateClaw.revision}</code>
            )}
          </details>
          {data.connectors?.map((c) => (
            <details key={c.id}>
              <summary>
                {c.kind}
                <span>{c.status}</span>
              </summary>
              <code>{c.id}</code>
            </details>
          ))}
        </section>
        <section className="dk-box">
          <h2>Research agents</h2>
          {runtime.roles.map((r) => (
            <details key={r.id}>
              <summary>
                {r.id}
                <span>{r.revision.slice(0, 10)}</span>
              </summary>
              <p>{r.description}</p>
            </details>
          ))}
        </section>
      </section>
    )
  const results = commons.catalog.filter((c) =>
    (c.title + ' ' + c.summary).toLowerCase().includes(filter.toLowerCase()),
  )
  return (
    <section className="dk-doc">
      <div className="dk-line">
        <h1>Datasets</h1>
        <Database />
      </div>
      <section className="dk-box">
        <h2>Available in this project</h2>
        <details>
          <summary>
            <Layers />
            ICON · d3hp003<span>64 days</span>
          </summary>
          <p>
            Daily 2 m air temperatures on two equal-area grids from one
            simulation.
          </p>
          <a
            href={
              preview
                ? repo + '/blob/main/research/icon/daily.csv'
                : scoped('/files/daily.csv')
            }
          >
            Pilot CSV <ArrowUpRight />
          </a>
        </details>
        {cloud && (
          <details>
            <summary>
              <Database />
              EERIE · ICON SSP2-4.5<span>{cloud.loaded.length} members</span>
            </summary>
            <p>
              Monthly global air temperatures and their time coordinates.
              Catalogue snapshot from {cloud.at.slice(0, 10)}.
            </p>
            {cloud.loaded.map((id) => (
              <code key={id}>{id}</code>
            ))}
            <div className="dk-buttons">
              <a href={scoped('/files/dkrz.json')} download="indra-dkrz.json">
                Download index and data
              </a>
              <a href={cloud.guide} target="_blank" rel="noreferrer">
                Access guide <ArrowUpRight />
              </a>
            </div>
          </details>
        )}
        {sourceLibrary?.sources.map((s) => (
          <details key={s.id}>
            <summary>
              <BookOpen />
              {s.title}
              <span>Imported</span>
            </summary>
            <code>{s.digest}</code>
          </details>
        ))}
      </section>
      {actions}
      <section className="dk-box">
        <h2>Catalogue</h2>
        <input
          type="search"
          value={filter}
          onChange={(e) => type(e.target.value)}
          maxLength={240}
          aria-label="Search datasets"
          placeholder="Search by model, experiment or grid"
        />
        {error && <p role="alert">{error}</p>}
        {matches && (
          <>
            <p>
              {matches.total} of {matches.count} DKRZ entries ·{' '}
              {matches.items.length} shown
            </p>
            {matches.items.map((d) => (
              <details key={d.id}>
                <summary>
                  {d.id}
                  {d.loaded && <Check aria-label="Available locally" />}
                </summary>
                <p>
                  {d.loaded
                    ? 'Monthly global temperatures cached.'
                    : 'Only the catalogue entry is indexed.'}
                </p>
                <a
                  href={d.url + '/.zmetadata'}
                  target="_blank"
                  rel="noreferrer"
                >
                  Zarr metadata <ArrowUpRight />
                </a>
              </details>
            ))}
          </>
        )}
        {results.map((c) => (
          <details key={c.id}>
            <summary>
              {c.title}
              <span>{c.kind}</span>
            </summary>
            <p>{c.summary}</p>
            <code>
              {c.repo} · {c.revision}
            </code>
            <a
              target="_blank"
              rel="noreferrer"
              href={
                'https://huggingface.co/' +
                (c.kind === 'models' ? '' : c.kind + '/') +
                c.repo +
                '/tree/' +
                c.revision
              }
            >
              Provider details <ArrowUpRight />
            </a>
          </details>
        ))}
      </section>
    </section>
  )
}
export function TerminalDock({
  ctx,
  shown,
  close,
  request,
  thread,
  selectThread,
  inspect,
  review,
}) {
  const { label } = locationOf(ctx.data)
  const current = ctx.data.threads.find((t) => t.id === thread)
  const tasks = tasksFor(ctx)
  const history = useRef(-1)
  const [live, track] = useState(null)
  const turn = ctx.data.turns.find((t) => t.id === live)
  const reply =
    turn &&
    ctx.data.threads
      .find((t) => t.id === turn.threadId)
      ?.messages.find((m) => m.turn === live)
  const output =
    turn &&
    (reply?.text ||
      turn.error ||
      (ctx.stream?.id === live && ctx.stream.text) ||
      turn.state)
  const [lines, set] = useState([]),
    [input, type] = useState(''),
    [busy, lock] = useState(false)
  const scroll = useRef(null),
    field = useRef(null)
  useEffect(() => {
    if (shown) field.current?.focus()
  }, [shown])
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight
  }, [lines, shown, output])
  const options = ['help', 'brief', 'evidence <run ID>']
  useEffect(() => {
    if (request) run(request.command)
  }, [request])
  async function run(cmd) {
    cmd = cmd
      .trim()
      .replace(/^\//, '')
      .replace(/^indra\s+/, '')
    if (!cmd || busy) return
    if (cmd === 'clear') {
      set([])
      track(null)
      type('')
      return
    }
    lock(true)
    history.current = -1
    type('')
    let result
    try {
      if (ctx.preview) {
        const r = ctx.runs.find((x) => 'evidence ' + x.id === cmd && x.receipt)
        result = r
          ? r.evidence
          : cmd === 'climateclaw status'
            ? ctx.data.federation.climateClaw
            : cmd === 'brief'
              ? ctx.runs.map((x) => [x.id, x.claim, x.state])
              : options
      } else if (cmd === 'here')
        result =
          label +
          ' · ' +
          (current ? thread + ' · ' + current.question : 'New chat')
      else if (cmd === 'tasks')
        result =
          tasks.map((x) => [x.id, x.status, x.title].join(' · ')).join('\n') ||
          'No active tasks.'
      else if (cmd === 'chats')
        result =
          ctx.data.threads
            .filter(
              (t) =>
                !ctx.data.archivedChats.includes(t.id) &&
                (t.id !== 'I1' ||
                  t.messages.length > 4 ||
                  ctx.data.watching.includes('I1')),
            )
            .map((t) => t.id + ' · ' + t.question)
            .join('\n') || 'No chats yet.'
      else if (cmd === 'notebook')
        result =
          ctx.data.journal
            .map((n) => n.id + ' · ' + n.text.slice(0, 160))
            .join('\n') || 'No saved notes yet.'
      else if (cmd.startsWith('note ')) {
        const n = await mutate(
          'saveEntry',
          { threadId: 'ID', text: 'String!' },
          { threadId: thread, text: cmd.slice(5) },
        )
        await ctx.act(async () => {})
        result = 'Saved ' + n.id + ' in ' + label
      } else if (cmd === 'branch') {
        if (!current?.messages.length) throw Error('Open a chat to branch.')
        const fork = await branchChat(thread, current.messages.length - 1)
        await ctx.act(
          async () => {},
          () => selectThread(fork.id),
        )
        result = 'Branched ' + thread + ' into ' + fork.id
      } else if (cmd.startsWith('open ')) {
        const id = cmd.slice(5).trim().toUpperCase()
        const run = ctx.runs.find((r) => r.id === id)
        const task = tasks.find((x) => x.id === id)
        if (run) run.receipt ? inspect(id) : review(id)
        else if (task) selectThread(task.thread)
        else if (ctx.data.threads.some((t) => t.id === id)) selectThread(id)
        else if (ctx.data.journal.some((n) => n.id === id))
          ctx.navigate('desk/notebook/' + id)
        else
          throw Error(
            'Choose a chat, note, run or active task in this project.',
          )
        result = 'Opened ' + id
      } else if (cmd === 'help')
        result = [
          'here · chats · notebook · tasks · spaces · members',
          'open <ID> · branch · clear',
          'note <text> · auto <question> · thread new <question>',
          ...(await command('help')),
        ].join('\n')
      else if (cmd === 'spaces' || cmd === 'projects')
        result = ctx.data.scope.workspaces.map(({ name, projects }) => ({
          workspace: name,
          projects: projects.filter((p) => !p.archived).map((p) => p.name),
        }))
      else if (cmd === 'members')
        result = ctx.data.scope.workspaces.find((w) =>
          w.projects.some((p) => p.id === ctx.data.scope.active),
        ).members
      else if (/^(auto|thread new)\s+\S/.test(cmd)) {
        const fresh = cmd.startsWith('thread new')
        result = await auto(
          fresh ? null : thread,
          cmd.replace(/^(auto|thread new)\s+/, ''),
        )
        await ctx.act(
          async () => {},
          () => selectThread(result.threadId),
        )
        track(result.turn)
        result = 'Sent to ' + result.threadId + ' · ' + result.turn
      } else result = await command(cmd)
    } catch (e) {
      result = e.message
    }
    set((old) => [
      ...old.slice(-29),
      [
        cmd,
        typeof result === 'string'
          ? result
          : (JSON.stringify(result, null, 2) ?? 'No receipt yet'),
      ],
    ])
    lock(false)
    field.current?.focus()
  }
  return (
    <section hidden={!shown} className="dk-terminal" aria-label="Terminal">
      <div className="dk-line">
        <strong>
          <Terminal />
          Indra Terminal
        </strong>
        <CloseButton onClick={close} aria-label="Close terminal" />
      </div>
      <div className="dk-path">
        {label} · {thread || 'New chat'}
      </div>
      <div ref={scroll} className="dk-log" role="log">
        {!lines.length && (
          <>Project commands and agent chat. Type help for commands.</>
        )}
        {lines.map(([cmd, out], i) => (
          <pre key={i}>
            $ indra {cmd}
            {'\n'}
            {out}
          </pre>
        ))}
        {output && (
          <pre>
            {live} · {turn.threadId} · {output}
          </pre>
        )}
      </div>
      {!ctx.preview && (
        <div className="dk-terminal-tools">
          {['here', 'tasks', 'notebook', 'chats', 'help'].map((c) => (
            <button key={c} onClick={() => run(c)} disabled={busy}>
              {c}
            </button>
          ))}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          run(input.trim())
        }}
      >
        $ indra{' '}
        <input
          ref={field}
          placeholder={ctx.preview ? 'help' : 'auto <question> or a command'}
          onKeyDown={(e) => {
            if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return
            e.preventDefault()
            history.current = Math.max(
              -1,
              Math.min(
                lines.length - 1,
                history.current + (e.key === 'ArrowUp' ? 1 : -1),
              ),
            )
            type(lines[lines.length - 1 - history.current]?.[0] || '')
          }}
          aria-label="Indra command"
          value={input}
          onChange={(e) => type(e.target.value)}
        />
      </form>
    </section>
  )
}
