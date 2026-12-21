import { climateModels } from '../../service/dataset-intent.mjs'
import { PlotSources } from './ProjectHome.jsx'
import { useQuery } from './useQuery.mjs'
import { Plugins, Connections, LocalFiles } from './Plugins.jsx'
import { Device } from './Device.jsx'
import { Copernicus, PublicRuns } from './PublicRuns.jsx'
import { portals } from '../../service/figure-intent.mjs'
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
  BookOpen,
  Check,
} from 'lucide-react'
import { Usage } from './Usage.jsx'
import { scoped } from '../scope.mjs'
import { command, auto, mutate } from '../client.mjs'
import { repo } from './Evidence.jsx'

export function SpacePanel({ ctx, tab, actions, show, draftPlot }) {
  const { data, preview } = ctx
  const { federation, commons, sourceLibrary } = data
  const requested = tab === 'datasets' ? ctx.page.split('/')[2] : ''
  const era5 = ctx.page === 'desk/datasets/freva/era5'
  const cds = ctx.page === 'desk/datasets/copernicus'
  const initial =
    !era5 && !cds && /^[a-z0-9_.-]{1,300}$/i.test(requested || '')
      ? requested
      : ''
  const [filter, type] = useState(initial)
  const { data: catalog, error } = useQuery(
    tab === 'datasets' && !preview
      ? 'query($q:String!){datasets(question:$q)}'
      : null,
    { q: filter },
    { delay: 200 },
  )
  const pins = data.myProfile?.datasets || []
  const { label } = locationOf(data)
  const pin = (id, pinned) =>
    ctx.act(() =>
      mutate('pinDataset', { id: 'ID!', pinned: 'Boolean!' }, { id, pinned }),
    )
  const matches = catalog?.datasets
  const cloud = sourceLibrary?.cloud
  const connection = data.bundle?.versions?.find(
    (v) => v.digest === data.bundle.active,
  )?.connection
  const providers = federation.peers
  if (tab === 'connections')
    return (
      <section className="dk-doc dk-config">
        <div className="dk-line">
          <div>
            <small>{label}</small>
            <h1>Connections</h1>
          </div>
          <button
            type="button"
            className="dk-link"
            onClick={() => ctx.navigate('desk/plugins')}
          >
            Manage plugins
          </button>
        </div>
        <section className="dk-box">
          <Connections ctx={ctx} show={show} connection={connection} />
        </section>
      </section>
    )
  if (tab === 'environment')
    return (
      <section className="dk-doc dk-config">
        <div className="dk-line">
          <div>
            <small>{label}</small>
            <h1>Environment</h1>
          </div>
          <Cpu />
        </div>
        {!preview && data.scope && <Device ctx={ctx} />}
        <section className="dk-box">
          <h2>Computation</h2>
          <p>
            {data.paused ? 'Queue paused' : 'Queue active'} ·{' '}
            {
              data.turns.filter((t) => ['QUEUED', 'RUNNING'].includes(t.state))
                .length
            }{' '}
            active turns
          </p>
          <p>
            New calculations run locally after approval in chat. Indra sends
            chat context and selected source excerpts to the hosted model.
          </p>
          <a href="#desk/plugins">
            Plugins <ArrowUpRight />
          </a>
        </section>
        {!preview && data.scope && <Usage data={data} act={ctx.act} />}
        <section className="dk-box">
          <h2>Connections</h2>
          <p>
            Accounts, clients and local adapters this project can use. Each row
            states what it reads or runs.
          </p>
          <Connections ctx={ctx} show={show} connection={connection} />
        </section>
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
        {!preview && <LocalFiles />}
      </section>
    )
  if (tab === 'plugins')
    return <Plugins {...{ ctx, show, connection, label, draftPlot }} />
  const results = commons.catalog.filter((c) =>
    (c.title + ' ' + c.summary).toLowerCase().includes(filter.toLowerCase()),
  )
  return (
    <section className="dk-doc">
      <div className="dk-line">
        <div>
          <small>{label}</small>
          <h1>Datasets</h1>
        </div>
        <Database />
      </div>
      {!preview && data.pythonEnabled && (
        <button
          className="dk-link"
          type="button"
          onClick={() => ctx.navigate('desk/data/new')}
        >
          New Python cell
        </button>
      )}
      {!preview &&
        data.turns.some(
          (t) => (t.figure || t.python) && t.state === 'COMPLETE',
        ) && (
          <button
            type="button"
            className="dk-link"
            onClick={() => ctx.navigate('desk/data')}
          >
            Plot data and Python
          </button>
        )}
      <section className="dk-box">
        {!preview && era5 && (
          <PublicRuns projects ctx={ctx} draft={draftPlot} era5 />
        )}
        {!preview && cds && <Copernicus expanded />}
        {pins.length > 0 && (
          <>
            <h2>Your datasets</h2>
            <p>
              Indra uses these preferences in this project. Pinning an entry
              does not download its data.
            </p>
            {pins.map((id) => (
              <div key={id} className="dk-line dk-pin">
                <button className="dk-link" onClick={() => type(id)}>
                  {id}
                </button>
                <button
                  className="dk-link"
                  aria-label={'Unpin ' + id}
                  onClick={() => pin(id, false)}
                >
                  Unpin
                </button>
              </div>
            ))}
          </>
        )}
        <h2>Ready to plot in chat</h2>
        {preview ? (
          <p>Open the app to prepare plots from the loaded snapshots.</p>
        ) : (
          <>
            <p>
              Choose a dataset to prepare an editable request in a new chat.
            </p>
            <PlotSources prepare={draftPlot} python={data.pythonEnabled} />
            {data.publicSearchEnabled && data.pythonEnabled && (
              <>
                <h2>Fetch public data</h2>
                <p>
                  Choose a request to edit the location, years or model. Sending
                  it saves the downloaded table with the result.
                </p>
                <PlotSources prepare={draftPlot} online />
                <details>
                  <summary>More models and public CSV files</summary>
                  <p>
                    Use one to three Open-Meteo models for a single latitude and
                    longitude. Choose daily mean temperature or precipitation
                    totals.
                  </p>
                  <p>{climateModels.join(', ')}</p>
                  <p>
                    To import a table, type “Import” followed by a direct public
                    HTTPS CSV link in Chat. Supported hosts include
                    raw.githubusercontent.com, Zenodo records, NOAA,
                    data.nasa.gov, Our World in Data and DataHub. Use files
                    under 1.9 MB without credentials.
                  </p>
                </details>
              </>
            )}
          </>
        )}
        {!preview && (
          <>
            {!era5 && <PublicRuns projects ctx={ctx} draft={draftPlot} />}
            <PublicRuns draft={draftPlot} />
            {!cds && <Copernicus />}
          </>
        )}
        <details>
          <summary>
            External catalogues and evaluations · {portals.length}
          </summary>
          <p>
            These links open external services. Only the snapshots listed here
            are loaded in Indra.
          </p>
          {portals.map((p) => (
            <p key={p.url}>
              <a href={p.url} target="_blank" rel="noreferrer">
                {p.title} ↗
              </a>{' '}
              · {p.description}
            </p>
          ))}
        </details>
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
        {matches?.cmip7 && (
          <details key={filter} open={!!filter && matches.cmip7.total > 0}>
            <summary>
              CMIP7 availability · {matches.cmip7.total} of{' '}
              {matches.cmip7.count} pairs
            </summary>
            <p>
              Model and experiment counts from{' '}
              <a href={matches.cmip7.url} target="_blank" rel="noreferrer">
                Climate Resource
              </a>{' '}
              · {matches.cmip7.at.slice(0, 10)}. Metadata only.
            </p>
            {matches.cmip7.items.map(
              ([model, experiment, , count, members]) => (
                <p key={model + ':' + experiment}>
                  <strong>
                    {model} · {experiment}
                  </strong>{' '}
                  · {count} datasets · {members}{' '}
                  {members === 1 ? 'member' : 'members'}
                </p>
              ),
            )}
          </details>
        )}
        {matches && !/\bcmip[ -]?7\b/i.test(filter) && (
          <>
            <p>
              {matches.total} of {matches.count} DKRZ entries ·{' '}
              {matches.items.length} shown
            </p>
            {matches.items.map((d) => (
              <details key={d.id} open={initial === d.id || undefined}>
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
                {!preview && (
                  <button
                    className="dk-link"
                    aria-pressed={pins.includes(d.id)}
                    onClick={() => pin(d.id, !pins.includes(d.id))}
                  >
                    {pins.includes(d.id)
                      ? 'Unpin dataset'
                      : 'Pin for this project'}
                  </button>
                )}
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
