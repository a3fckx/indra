import React, { useState, useRef, useEffect } from 'react'
import {
  Terminal,
  ArrowUpRight,
  X,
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
        <h2>Available in this space</h2>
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
              href={
                preview
                  ? 'https://huggingface.co/' +
                    (c.kind === 'models' ? '' : c.kind + '/') +
                    c.repo +
                    '/tree/' +
                    c.revision
                  : '#hub/' + c.id
              }
            >
              Catalogue details <ArrowUpRight />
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
}) {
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
  }, [lines, shown])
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
    lock(true)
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
      } else if (cmd === 'help')
        result = [
          'spaces',
          'members',
          'auto <question>',
          'thread new <question>',
          ...(await command('help')),
        ]
      else if (cmd === 'spaces' || cmd === 'projects')
        result = ctx.data.scope.workspaces.map(({ name, projects }) => ({
          workspace: name,
          spaces: projects,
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
      } else result = await command(cmd)
    } catch (e) {
      result = e.message
    }
    set((old) => [
      ...old.slice(-29),
      [cmd, JSON.stringify(result, null, 2) ?? 'No receipt yet'],
    ])
    lock(false)
    field.current?.focus()
  }
  return (
    <section hidden={!shown} className="dk-terminal" aria-label="Terminal">
      <div className="dk-line">
        <strong>
          <Terminal /> Indra CLI ·{' '}
          {ctx.preview ? 'public snapshot' : 'Auto · ' + (thread || 'New chat')}
        </strong>
        <button onClick={close} aria-label="Close terminal">
          <X />
        </button>
      </div>
      <div ref={scroll} className="dk-log" role="log">
        {lines.map(([cmd, out], i) => (
          <pre key={i}>
            $ indra {cmd}
            {'\n'}
            {out}
          </pre>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          run(input.trim())
        }}
      >
        $ indra{' '}
        <input
          ref={field}
          placeholder="help"
          aria-label="Indra command"
          value={input}
          onChange={(e) => type(e.target.value)}
        />
      </form>
    </section>
  )
}
