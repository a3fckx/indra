import { Row } from './controls.jsx'
import React, { useState } from 'react'
import {
  ArrowUpRight,
  ArrowLeft,
  PanelLeft,
  BookOpen,
  ChevronRight,
  ChevronDown,
  Pin,
  PinOff,
  Search,
  Network,
  FlaskConical,
  FolderOpen,
  GitBranch,
  MessageCircle,
  Boxes,
  Database,
  LibraryBig,
  ChartLine,
  Plus,
  Check,
  FileText,
  Bot,
  Globe2,
  Clock,
} from 'lucide-react'
import { mutate, gql, decompose } from './client.mjs'

const kinds = { datasets: 'Dataset', models: 'Model', spaces: 'Space' }
const status = {
  WITHIN_TOLERANCE: 'Within',
  OUTSIDE_TOLERANCE: 'Outside',
  NEEDS_APPROVAL: 'Needs you',
  QUEUED: 'Queued',
  RUNNING: 'Running',
  OPEN: 'Open',
  SUCCEEDED: 'Done',
  COMPLETE: 'Done',
  VERIFIED: 'Verified',
  PLANNED: 'Planned',
  DRAFT: 'Draft',
  PINNED: 'Pinned',
}
const flag = (s) =>
  ({
    WITHIN_TOLERANCE: 's-done',
    SUCCEEDED: 's-done',
    VERIFIED: 's-done',
    COMPLETE: 's-done',
    OUTSIDE_TOLERANCE: 's-bad',
    FAILED: 's-bad',
    RUNNING: 's-run',
    QUEUED: 's-run',
    NEEDS_APPROVAL: 's-need',
  })[s] || 's-idle'
const icon = {
  chat: MessageCircle,
  project: FolderOpen,
  hypothesis: GitBranch,
  run: FlaskConical,
  artifact: FileText,
  reference: Pin,
  check: Check,
}
function label(ctx, n) {
  const { data } = ctx
  if (n.kind === 'project') return 'Indra pilot'
  if (n.kind === 'chat')
    return data.threads.find((t) => t.id === n.id)?.question
  if (n.kind === 'hypothesis')
    return data.threads.flatMap((t) => t.hypotheses).find((h) => h.id === n.id)
      ?.claim
  if (n.kind === 'run')
    return n.id + ' · ' + (status[n.state] || n.state.toLowerCase())
  if (n.kind === 'artifact')
    return data.drafts.find((d) => d.id === n.id)?.title
  if (n.kind === 'reference')
    return data.commons.catalog.find((c) => c.id === n.id)?.title
  if (n.kind === 'check') return n.route.split('/')[1] + ' check'
  return n.kind + ' · ' + n.id
}
export function ProjectTree({ ctx, full = false }) {
  const { data, navigate, page } = ctx,
    nodes = data.workTree
  const [opened, set] = useState({ pilot: true, I1: true, H2: true })
  const render = (n, depth) => {
    const kids = nodes.filter((c) => c.parent === n.id)
    const title = label(ctx, n)
    const I = icon[n.kind] || Bot
    const show = opened[n.id] ?? full
    const state = status[n.state] || n.state.toLowerCase()
    return (
      <div key={n.id} className="twig">
        <div
          className={'twig-row ' + (page === n.route ? 'picked' : '')}
          data-id={'node-' + n.id}
        >
          {kids.length ? (
            <button
              type="button"
              className="disclose"
              aria-label={(show ? 'Collapse ' : 'Expand ') + n.id}
              aria-expanded={show}
              onClick={() => set({ ...opened, [n.id]: !show })}
            >
              {show ? <ChevronDown /> : <ChevronRight />}
            </button>
          ) : (
            <span className="disclose" />
          )}
          <button
            className="twig-link"
            title={n.id + ' · ' + title + ' · ' + state}
            onClick={() => navigate(n.route)}
          >
            {n.kind === 'hypothesis' ? (
              <span className="twig-id">{n.id}</span>
            ) : (
              <I />
            )}
            <span className="twig-title">{title}</span>
            <span className={'iv-st ' + flag(n.state)} aria-label={state}>
              <i />
              {full && state}
            </span>
          </button>
          {full && n.actions.includes('decompose') && (
            <Fork ctx={ctx} id={n.id} />
          )}
        </div>
        {show && kids.length > 0 && (
          <div className={'twigs' + (depth > 4 ? ' deep' : '')}>
            {kids.map((k) => render(k, depth + 1))}
          </div>
        )}
      </div>
    )
  }
  return (
    <div className={'project-tree ' + (full ? 'tree-page' : '')}>
      {render(nodes[0], 0)}
    </div>
  )
}
export function Fork({ ctx, id }) {
  const busy = ctx.data.turns.some(
    (t) =>
      t.threadId === ctx.runs.find((r) => r.id === id)?.tid &&
      ['RUNNING', 'QUEUED'].includes(t.state),
  )
  const [pending, lock] = useState(false)
  const ready = !ctx.data.paused && ctx.data.runtime.ready
  return (
    <button
      className="ix-ghost ix-sm"
      disabled={!ready || busy || pending}
      title="Ask the planner to add one follow-up. New compute still needs approval."
      onClick={async () => {
        lock(true)
        await ctx.act(
          () => decompose(id, ctx.data.bundle.digest),
          () => {
            if (ctx.page !== 'tree')
              ctx.navigate('thread/' + ctx.runs.find((r) => r.id === id).tid)
          },
        )
        lock(false)
      }}
    >
      <GitBranch />
      {busy || pending
        ? 'Working…'
        : !ready
          ? 'Planner offline'
          : 'Plan follow-up'}
    </button>
  )
}
export function TreePage({ ctx }) {
  const { data, navigate } = ctx
  return (
    <div className="science-page">
      <div className="between">
        <div>
          <h1 className="iv-h1">Project tree</h1>
          <p className="iv-lede">
            Follow a question into hypotheses, runs, checks and drafts.
          </p>
        </div>
        <button
          className="ix-ghost"
          onClick={() => ctx.pop({ kind: 'data', thread: 'tree' })}
        >
          Read as an agent <ArrowUpRight />
        </button>
      </div>
      <div className="tree-intro">
        <GitBranch />
        <span>
          <b>Plan follow-up</b> asks the planner for one change to a completed
          run. Matching branches are reused. A new calculation waits for your
          decision.
        </span>
      </div>
      {data.turns
        .filter((j) => j.child || j.error)
        .slice(-2)
        .reverse()
        .map((j) => (
          <button
            key={j.id}
            className="iv-ni"
            onClick={() =>
              navigate(
                j.child && j.child !== 'REVIEW'
                  ? 'thread/' + j.threadId + '/evidence/' + j.child
                  : 'thread/' + j.threadId,
              )
            }
          >
            <Bot />
            {j.error ||
              (j.child === 'REVIEW'
                ? 'Review planner draft'
                : j.id +
                  ' · ' +
                  j.sourceRun +
                  ' → ' +
                  j.child +
                  ' · Inspect plan')}
            <ArrowUpRight />
          </button>
        ))}
      <ProjectTree ctx={ctx} full />
    </div>
  )
}
const source = (c) =>
  'https://huggingface.co/' + (c.kind === 'models' ? '' : c.kind + '/') + c.repo

function PinButton({ ctx, c, compact = false }) {
  const [busy, set] = useState(false)
  const pinned = ctx.data.commons.pins.some(
    (p) => p.id === c.id && p.revision === c.revision,
  )
  const label = pinned ? 'Unpin from project' : 'Pin to project'
  return (
    <button
      type="button"
      aria-label={compact ? label + ' · ' + c.title : label}
      title={label}
      className={
        compact
          ? 'iv-ib pin-now' + (pinned ? ' pinned' : '')
          : pinned
            ? 'ix-ghost'
            : 'ix-primary'
      }
      disabled={busy}
      aria-pressed={pinned}
      onClick={async () => {
        set(true)
        await ctx.act(() =>
          mutate(
            'pinResource',
            { id: 'ID!', revision: 'String!', enabled: 'Boolean!' },
            { id: c.id, revision: c.revision, enabled: !pinned },
          ),
        )
        set(false)
      }}
    >
      {pinned ? <PinOff /> : <Pin />}
      {!compact && label}
    </button>
  )
}
function Preview({ c }) {
  return (
    <div className="embedded-view">
      <iframe
        key={c.id}
        sandbox="allow-scripts allow-same-origin"
        referrerPolicy="no-referrer"
        title={c.title + ' preview'}
        src={c.viewer}
      />
      <a href={c.viewer} target="_blank" rel="noreferrer">
        Open viewer in a separate tab <ArrowUpRight />
      </a>
    </div>
  )
}
function Resource({ ctx, c }) {
  const [preview, show] = useState(false),
    [check, set] = useState('')
  const { navigate, data, act } = ctx
  const refresh = async () => {
    set('Checking Hugging Face…')
    try {
      const { checkCatalog: v } = await gql(
        'query($id:ID!){checkCatalog(id:$id)}',
        { id: c.id },
      )
      set(
        (v.same
          ? 'Revision matches'
          : 'Upstream changed · ' + v.revision.slice(0, 10)) +
          ' · ' +
          new Date(v.at).toLocaleTimeString(),
      )
    } catch {
      set('Hub unavailable. Showing the saved revision.')
    }
  }
  return (
    <div className="science-page resource">
      <button className="ix-plain" onClick={() => navigate('hub')}>
        <ArrowLeft /> Climate commons
      </button>
      <div className="between">
        <div>
          <span className="iv-sec">
            {kinds[c.kind]} · {c.repo.split('/')[0]} / Hugging Face
          </span>
          <h1 className="iv-h1">{c.title}</h1>
        </div>
        <PinButton ctx={ctx} c={c} />
      </div>
      <div className="graph-layout">
        <div>
          <h3>Resource card</h3>
          <p>{c.summary}</p>
          <div className="in-trace">{c.repo}</div>
          <div className="row">
            <a
              className="ix-ghost"
              target="_blank"
              rel="noreferrer"
              href={source(c) + '/tree/' + c.revision}
            >
              Files at revision <ArrowUpRight />
            </a>
            <a
              className="ix-plain"
              href={source(c)}
              target="_blank"
              rel="noreferrer"
            >
              Open on Hub <ArrowUpRight />
            </a>
          </div>
          <h3>Access and use</h3>
          <p>
            Pinning saves a public citation to the project tree. It downloads no
            data or weights. This resource has no validated compute adapter
            here.
          </p>
          <button
            className="ix-ghost ask-resource"
            onClick={() =>
              ctx.pop({
                kind: 'assistant',
                initial: 'explainer',
                draft:
                  'What should I check before using ' +
                  c.repo +
                  ' (' +
                  c.revision.slice(0, 10) +
                  ')? Based only on this catalogue description, list questions for the provider. ' +
                  c.summary,
              })
            }
          >
            Ask about suitability <ArrowUpRight />
          </button>
        </div>
        <div className="iv-tcard">
          <h2>Source record</h2>
          <span>License · {c.license || 'Not supplied'}</span>
          <span>
            {c.files.toLocaleString()} files · {c.revision.slice(0, 10)}
          </span>
          <p>Listed only · review the license and intended use at source.</p>
          <button className="ix-ghost" onClick={refresh}>
            Check current revision
          </button>
          <span role="status" className="minor">
            {check}
          </span>
        </div>
      </div>
      {c.viewer && (
        <div className="external-view">
          <div className="between">
            <div>
              <h3>{c.kind === 'spaces' ? 'Live Space' : 'Dataset viewer'}</h3>
              <p>
                Opens a live third-party view. The provider and its embedded
                services can receive browser requests. The live view may differ
                from the pinned revision.
              </p>
            </div>
            <button className="ix-ghost" onClick={() => show(!preview)}>
              {preview ? 'Close viewer' : 'Load preview'}
            </button>
          </div>
          {preview && <Preview c={c} />}
        </div>
      )}
    </div>
  )
}
export function Commons({ ctx, id }) {
  const { data, navigate } = ctx
  const c = data.commons.catalog.find((c) => c.id === id)
  const [viewer, show] = useState(null)
  const [tab, change] = useState('Data & tools'),
    [query, set] = useState('')
  React.useEffect(() => show(null), [tab, id, query])
  if (c) return <Resource key={c.id} ctx={ctx} c={c} />
  const items = [
    ...data.profiles.map((p) => ({
      id: p.id,
      tab: 'Data & tools',
      name: p.name,
      org: p.provider.institution,
      meta: p.provides.summary,
      route: 'hub/' + p.id,
      access: ['local.indra.icon', 'local.indra.healpix'].includes(p.id)
        ? 'Local'
        : 'Draft',
    })),
    ...data.commons.catalog.map((c) => ({
      id: c.id,
      tab:
        c.kind === 'models'
          ? 'Models'
          : c.kind === 'spaces'
            ? 'Spaces'
            : 'Data & tools',
      name: c.title,
      org: c.repo.split('/')[0],
      meta:
        'Hugging Face · ' +
        c.repo +
        ' · ' +
        (c.license || 'License unspecified'),
      route: 'hub/' + c.id,
      access: data.commons.pins.some((p) => p.id === c.id)
        ? 'Pinned'
        : 'Listed',
    })),
    ...data.federation.peers
      .filter((p) => p.card)
      .map((p) => ({
        id: p.id,
        tab: 'Data & tools',
        name: p.card.title,
        org: p.card.name,
        meta: p.card.skill.name + ' · ' + p.card.skill.agent,
        route: 'network/' + p.id,
        access: p.connected ? 'Connected' : p.status,
      })),
    ...data.runtime.roles.map((r) => ({
      id: r.id,
      tab: 'Assistants',
      name: r.id,
      org: 'OpenCode',
      meta: r.description,
      route: 'thread/' + ctx.activeChat.id + '/thread/role-' + r.id,
      access: data.runtime.ready ? 'Local' : 'Offline',
    })),
    ...data.skills.map((r) => ({
      id: r.id,
      tab: 'Skills',
      name: r.id,
      org: 'Indra',
      meta: r.description,
      route: 'project/skills',
      access: r.autoLoad ? 'Auto' : 'Saved',
    })),
    {
      id: 'auto',
      tab: 'Skills',
      name: 'Route a research question',
      org: 'Indra',
      meta: 'SKILL.md · ' + data.federation.router.name,
      route: 'agents',
      access: 'Auto',
    },
    ...data.federation.peers
      .filter((p) => p.card)
      .map((p) => ({
        id: p.id + '-skill',
        tab: 'Skills',
        name: p.card.skill.name,
        org: p.card.name,
        meta: 'SKILL.md · ' + p.card.skill.version + ' · ' + p.card.skill.agent,
        route: 'network/' + p.id,
        access: p.connected ? 'Connected' : p.status,
      })),
  ]
  const list = items.filter((r) =>
    query.trim()
      ? [r.name, r.org, r.meta, r.tab]
          .join(' ')
          .toLowerCase()
          .includes(query.trim().toLowerCase())
      : r.tab === tab,
  )
  return (
    <div className="science-page commons">
      <div className="between">
        <div>
          <h1 className="iv-h1">Climate commons</h1>
          <p className="iv-lede">
            Find data, tools and models. Check access before planning an
            experiment.
          </p>
        </div>
        <button className="ix-ghost" onClick={() => navigate('org')}>
          <Plus />
          Add resource
        </button>
      </div>
      <div className="iv-tabs">
        {['Data & tools', 'Models', 'Spaces', 'Assistants', 'Skills'].map(
          (k) => (
            <button
              key={k}
              className={!query.trim() && tab === k ? 'on' : ''}
              onClick={() => {
                change(k)
                set('')
              }}
            >
              {k}{' '}
              <span className="minor">
                {items.filter((i) => i.tab === k).length}
              </span>
            </button>
          ),
        )}
      </div>
      <div className="between commons-search">
        <label>
          <Search />
          <input
            value={query}
            type="search"
            aria-label="Find a resource"
            placeholder="Search across the commons"
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <span className="minor">
          {query.trim()
            ? list.length + ' matches'
            : 'Preview opens an external viewer'}
        </span>
      </div>
      <div className="iv-rows">
        {list.map((r) => {
          const resource = data.commons.catalog.find((c) => c.id === r.id)
          return (
            <React.Fragment key={r.id}>
              <Row
                id={r.id}
                title={
                  <>
                    {r.name} <span className="minor">· {r.org}</span>
                  </>
                }
                subtitle={r.meta}
                icon={
                  <span className="iv-logo">
                    {r.name.slice(0, 2).toUpperCase()}
                  </span>
                }
                end={<span className="access-label">{r.access}</span>}
                onClick={() => navigate(r.route)}
                actions={
                  resource && (
                    <>
                      {resource.viewer && (
                        <button
                          className="ix-ghost ix-sm"
                          type="button"
                          aria-expanded={viewer === r.id}
                          title="Load the live view from Hugging Face"
                          onClick={() => show(viewer === r.id ? null : r.id)}
                        >
                          {viewer === r.id ? 'Close viewer' : 'Load preview'}
                        </button>
                      )}
                      <PinButton ctx={ctx} c={resource} compact />
                    </>
                  )
                }
              />
              {viewer === r.id && resource?.viewer && <Preview c={resource} />}
            </React.Fragment>
          )
        })}
        {!list.length && <p>No matching resources. Try “ERA5” or “ICON”.</p>}
      </div>
      <p className="minor">
        Hugging Face entries are curated public references. Load a viewer or
        check a revision to contact the Hub.
      </p>
    </div>
  )
}
