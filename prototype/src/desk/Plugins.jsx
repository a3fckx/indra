import { useQuery } from './useQuery.mjs'
import { domainPrompt, domainIntent } from '../../service/domain-intent.mjs'
import { Segments } from './Widgets.jsx'
import { mutate } from '../client.mjs'
import { scoped } from '../scope.mjs'
import { download } from './download.mjs'
import React, { useState } from 'react'
import { ArrowUpRight, Download, Plus, Puzzle } from 'lucide-react'
import './plugins.css'

const STATES = {
  READY: 'Built in',
  NEEDS_REVIEW: 'Needs review',
  ENABLED: 'Enabled',
  DISABLED: 'Disabled',
  PENDING: 'Needs approval',
  SHARED: 'Shared',
}
const publisher = (plugin) =>
  plugin.scope === 'builtin'
    ? 'Indra'
    : plugin.sharedFrom
      ? 'shared by ' + plugin.sharedFrom
      : plugin.scope === 'shared'
        ? 'shared by ' + plugin.sharedBy
        : 'you'

function PluginCard({ plugin, children }) {
  const caps = plugin.capabilities || []
  const perms = plugin.permissions || []
  return (
    <article
      className="dk-plugin"
      data-id={plugin.id}
      data-plugin={plugin.id}
      data-state={plugin.status}
    >
      <div className="dk-plugin-head">
        <strong>{plugin.name}</strong>
        <span className="dk-plugin-state" data-state={plugin.status}>
          {STATES[plugin.status] || plugin.status}
        </span>
      </div>
      <small className="dk-plugin-meta">
        v{plugin.version} · {publisher(plugin)} ·{' '}
        <code title={plugin.digest}>{plugin.digest.slice(0, 10)}</code>
      </small>
      <p>{plugin.description}</p>
      {caps.length > 0 && (
        <ul className="dk-plugin-caps">
          {caps.map((cap) => (
            <li key={cap}>{cap}</li>
          ))}
        </ul>
      )}
      <small className="dk-plugin-access">
        {perms.length
          ? 'Access · ' + perms.join(' · ')
          : 'No extra access declared.'}
      </small>
      {children && <div className="dk-plugin-actions">{children}</div>}
    </article>
  )
}

const splitList = (text) =>
  text
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean)

const emptyFields = {
  name: '',
  version: '0.1.0',
  description: '',
  capabilities: '',
  permissions: '',
}

function AddLocal({ workspace, reload }) {
  const [fields, edit] = useState(emptyFields)
  const [busy, lock] = useState(false)
  const [error, fail] = useState('')
  const [done, say] = useState('')
  const set = (key) => (event) =>
    edit((f) => ({ ...f, [key]: event.target.value }))
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    lock(true)
    fail('')
    say('')
    try {
      await mutate(
        'addPlugin',
        {
          name: 'String!',
          version: 'String!',
          description: 'String!',
          capabilities: '[String!]!',
          permissions: '[String!]!',
        },
        {
          name: fields.name,
          version: fields.version.trim() || '0.1.0',
          description: fields.description,
          capabilities: splitList(fields.capabilities),
          permissions: splitList(fields.permissions),
        },
      )
      await reload()
      edit(emptyFields)
      say('Added for review. Enable it when the capabilities look right.')
    } catch (err) {
      fail(err.message)
    } finally {
      lock(false)
    }
  }
  return (
    <details className="dk-plugin-add">
      <summary>
        <Plus />
        Add a local plugin
      </summary>
      <p>
        Local plugins belong to you until you share one with {workspace}. A
        manifest states what the plugin provides. Indra validates and records it
        here; code is never run from this form.
      </p>
      {error && (
        <p role="alert" className="dk-error">
          {error}
        </p>
      )}
      <form onSubmit={submit}>
        <label>
          Plugin name
          <input
            value={fields.name}
            onChange={set('name')}
            maxLength={60}
            required
            placeholder="EERIE weekly temperature summary"
          />
        </label>
        <label>
          Version
          <input
            value={fields.version}
            onChange={set('version')}
            maxLength={24}
            placeholder="0.1.0"
          />
        </label>
        <label>
          What it provides
          <textarea
            rows={2}
            value={fields.description}
            onChange={set('description')}
            maxLength={240}
            required
            placeholder="Summarises EERIE monthly temperatures for a chosen year and member."
          />
        </label>
        <label>
          Capabilities (one per line or comma separated)
          <textarea
            rows={2}
            value={fields.capabilities}
            onChange={set('capabilities')}
            maxLength={600}
            required
            placeholder="EERIE temperature summary"
          />
        </label>
        <label>
          Access it needs (optional)
          <textarea
            rows={2}
            value={fields.permissions}
            onChange={set('permissions')}
            maxLength={600}
            placeholder="Reads pinned local snapshots"
          />
        </label>
        <div className="dk-line">
          <button className="dk-new dk-plugin-primary" disabled={busy}>
            {busy ? 'Adding…' : 'Add for review'}
          </button>
          {done && <small role="status">{done}</small>}
        </div>
      </form>
    </details>
  )
}

function DomainExample({ plugin, draftPlot, busy, initial }) {
  const [values, setValues] = useState(
    initial || plugin.fields.map((f) => f.value),
  )
  const prompt = domainPrompt(plugin, values)
  const proposed = domainIntent(prompt)
  const valid = proposed?.id === plugin.id
  return (
    <form
      className="dk-domain-example"
      onSubmit={(event) => {
        event.preventDefault()
        if (valid) draftPlot(prompt)
      }}
    >
      <div className="dk-domain-inputs">
        {plugin.fields.map(({ label, min, max, step }, i) => (
          <label key={label}>
            {label}
            <input
              required
              type="number"
              step={step || 1}
              min={min}
              max={max}
              value={values[i]}
              onChange={(event) =>
                setValues(
                  values.map((v, k) => (k === i ? event.target.value : v)),
                )
              }
            />
          </label>
        ))}
      </div>
      {!valid && (
        <small role="alert">
          {proposed?.issue || 'Check the selected inputs.'}
        </small>
      )}
      <div className="dk-domain-prepare">
        <button
          className="dk-new dk-plugin-primary"
          type="submit"
          disabled={busy || !valid}
        >
          Prepare in chat <ArrowUpRight size={16} />
        </button>
        <small>Review the request in chat before sending.</small>
      </div>
    </form>
  )
}

export function WorkflowCard({ ctx, turn, domains, draftPlot }) {
  const { data, navigate } = ctx
  const { workflow: w, id, threadId } = turn
  const [notice, say] = useState('')
  const provider = domains?.find(
    (p) => p.id === w.domain && p.digest === w.provider,
  )
  const route = 'desk/chat/' + threadId + '/' + id
  async function copyLink() {
    const scope = data.scope
    const space = scope.workspaces?.find((s) =>
      s.projects.some((p) => p.id === scope.active),
    )
    const origin = space?.browserOrigin || scope.shareOrigin
    const url = new URL(
      origin ? origin + '/' : location.pathname,
      location.origin,
    )
    url.searchParams.set('project', scope.active)
    url.hash = route
    try {
      await navigator.clipboard.writeText(url.href)
      say('Project link copied. Members need access to this project.')
    } catch {
      say(url.href)
    }
  }
  return (
    <article className="dk-plugin" data-id={id} data-workflow={id}>
      <div className="dk-plugin-head">
        <strong>{w.title}</strong>
        <span className="dk-plugin-state" data-state="READY">
          Replay matched
        </span>
      </div>
      <small className="dk-plugin-meta">
        {w.source} · {turn.requestedBy} · Python 3.12 · {w.plots}{' '}
        {w.plots === 1 ? 'figure' : 'figures'}
      </small>
      <details>
        <summary>Code, inputs and verification</summary>
        <p>
          Includes the executed cell, offline climate library, pinned
          dependencies, captured text and original figures. Review files before
          sharing outside the project.
        </p>
        {!!w.files.length && <p>Attached inputs · {w.files.join(', ')}</p>}
        <p>
          Compare the ZIP checksum before extracting. Review the scripts and
          follow README.txt to run the checks.
        </p>
        <small>
          ZIP SHA-256 · <code>{w.digest}</code>
        </small>
      </details>
      <div className="dk-plot-links">
        <a
          className="dk-link"
          href={scoped('/workflow/' + id + '/' + w.digest)}
          download
        >
          <Download /> Workflow ZIP
        </a>
        <button type="button" className="dk-link" onClick={copyLink}>
          Copy project link
        </button>
        <button
          type="button"
          className="dk-link"
          onClick={() => navigate('desk/data/' + w.source)}
        >
          View code
        </button>
        {domains ? (
          <button
            type="button"
            className="dk-link"
            onClick={() => navigate(route)}
          >
            Source chat
          </button>
        ) : (
          <button
            type="button"
            className="dk-link"
            onClick={() => navigate('desk/plugins/' + id)}
          >
            Open workflow
          </button>
        )}
      </div>
      {notice && <small role="status">{notice}</small>}
      {provider &&
        (provider.status === 'ENABLED' &&
        data.pythonEnabled &&
        data.publicSearchEnabled ? (
          <details>
            <summary>Try different inputs</summary>
            <DomainExample
              plugin={provider}
              initial={w.parameters}
              draftPlot={draftPlot}
            />
          </details>
        ) : (
          <small>
            Enable {provider.name}, Python and public imports for new inputs.
          </small>
        ))}
    </article>
  )
}

export function Plugins({ ctx, label: scopeLabel, draftPlot }) {
  const { data, preview } = ctx
  const workspace = data.scope?.workspaces?.find((w) =>
    w.projects.some((p) => p.id === data.scope.active),
  )
  const workspaceName = workspace?.name || 'your workspace'
  const target = ctx.page?.split('/')[2]
  const [tab, choose] = useState(target ? 'shared' : 'installed')
  const [revision, bump] = useState(0)
  const [busy, lock] = useState('')
  const [error, fail] = useState('')
  const [note, say] = useState('')
  const { data: result, error: loadError } = useQuery(
    preview ? null : '{plugins}',
    {},
    { revision },
  )
  const library = result?.plugins
  if (preview)
    return (
      <section className="dk-doc dk-config dk-plugins">
        <div className="dk-line">
          <div>
            <small>{scopeLabel}</small>
            <h1>Plugins</h1>
          </div>
          <Puzzle />
        </div>
        <p>Plugins are managed in the local app.</p>
      </section>
    )
  const builtin = library?.builtin || []
  const domains = library?.domains || []
  const local = library?.local || []
  const shared = library?.shared || []
  const displayed = new Set()
  const workflows = data.turns
    .filter((t) => t.state === 'COMPLETE' && t.workflow)
    .reverse()
    .sort((a, b) => Number(b.id === target) - Number(a.id === target))
    .filter(({ workflow }) => {
      if (displayed.has(workflow.digest)) return false
      displayed.add(workflow.digest)
      return true
    })
  const enabled = local.filter((plugin) => plugin.status === 'ENABLED')
  const sharedMine = (id) => shared.some((plugin) => plugin.id === id)
  const installedShared = (plugin) =>
    local.some(
      (mine) =>
        mine.id === plugin.id &&
        mine.digest === plugin.digest &&
        mine.status === 'ENABLED',
    )
  async function apply(request, done) {
    if (busy) return
    lock('plugin')
    fail('')
    say('')
    try {
      await request()
      bump((n) => n + 1)
      if (done) say(done)
    } catch (err) {
      fail(err.message)
    } finally {
      lock('')
    }
  }
  const review = (plugin, enabled) =>
    apply(
      () =>
        mutate(
          'reviewPlugin',
          { id: 'ID!', digest: 'String!', enabled: 'Boolean!' },
          { id: plugin.id, digest: plugin.digest, enabled },
        ),
      enabled
        ? plugin.name + ' enabled for this project.'
        : plugin.name + ' disabled.',
    )
  const remove = (plugin) =>
    apply(
      () => mutate('removePlugin', { id: 'ID!' }, { id: plugin.id }),
      plugin.name + ' removed from your local plugins.',
    )
  const share = (plugin) =>
    apply(
      () =>
        mutate(
          'sharePlugin',
          { id: 'ID!', digest: 'String!' },
          { id: plugin.id, digest: plugin.digest },
        ),
      'Shared with ' + workspaceName + '.',
    )
  const decideShare = (plugin, approve) =>
    apply(
      () =>
        mutate(
          'reviewSharedPlugin',
          { id: 'ID!', digest: 'String!', approve: 'Boolean!' },
          { id: plugin.id, digest: plugin.digest, approve },
        ),
      approve
        ? plugin.name + ' approved for ' + workspaceName + '.'
        : 'Share declined.',
    )
  const install = (plugin) =>
    apply(
      () =>
        mutate(
          'installSharedPlugin',
          { id: 'ID!', digest: 'String!' },
          { id: plugin.id, digest: plugin.digest },
        ),
      plugin.name + ' added to this project.',
    )
  const unshare = (plugin) =>
    apply(
      () =>
        mutate(
          'unsharePlugin',
          { id: 'ID!', digest: 'String!' },
          { id: plugin.id, digest: plugin.digest },
        ),
      plugin.name + ' is no longer shared.',
    )
  const reload = async () => bump((n) => n + 1)
  const actions = (plugin) => (
    <>
      {plugin.status === 'NEEDS_REVIEW' && (
        <>
          <button
            type="button"
            className="dk-new dk-plugin-primary"
            disabled={!!busy}
            onClick={() => review(plugin, true)}
          >
            Enable plugin
          </button>
          <button
            type="button"
            className="dk-link"
            disabled={!!busy}
            onClick={() => remove(plugin)}
          >
            Remove
          </button>
        </>
      )}
      {plugin.status === 'ENABLED' && (
        <>
          {!plugin.sharedFrom && (
            <button
              type="button"
              className="dk-link"
              disabled={!!busy}
              onClick={() => share(plugin)}
            >
              {sharedMine(plugin.id)
                ? 'Update share in ' + workspaceName
                : 'Share to ' + workspaceName}
            </button>
          )}
          <button
            type="button"
            className="dk-link"
            disabled={!!busy}
            onClick={() => review(plugin, false)}
          >
            Disable
          </button>
        </>
      )}
      {plugin.status === 'DISABLED' && (
        <button
          type="button"
          className="dk-link"
          disabled={!!busy}
          onClick={() => review(plugin, true)}
        >
          Enable
        </button>
      )}
      {plugin.status !== 'NEEDS_REVIEW' && (
        <button
          type="button"
          className="dk-link"
          disabled={!!busy}
          onClick={() => remove(plugin)}
        >
          Remove
        </button>
      )}
    </>
  )
  return (
    <section className="dk-doc dk-config dk-plugins">
      <div className="dk-line">
        <div>
          <small>{scopeLabel}</small>
          <h1>Plugins</h1>
        </div>
        <Puzzle />
      </div>
      <p>
        Choose what Indra can use for your research in {workspaceName}. Your
        choices apply to you in this project.
      </p>
      <Segments
        label="Plugin shelves"
        options={{
          installed: 'Installed',
          local: 'Local',
          shared: 'Shared',
        }}
        value={tab}
        choose={(next) => {
          choose(next)
          fail('')
          say('')
        }}
      />
      {(error || loadError) && (
        <p role="alert" className="dk-error">
          {error || loadError}
        </p>
      )}
      {note && <small role="status">{note}</small>}
      {tab === 'installed' && (
        <>
          {domains.map((plugin) => {
            const on = plugin.status === 'ENABLED'
            const ready = data.pythonEnabled && data.publicSearchEnabled
            return (
              <PluginCard key={plugin.id} plugin={plugin}>
                {on && ready && (
                  <DomainExample
                    plugin={plugin}
                    draftPlot={draftPlot}
                    busy={!!busy}
                  />
                )}
                <button
                  type="button"
                  className={on ? 'dk-link' : 'dk-new dk-plugin-primary'}
                  disabled={!!busy || (!on && !ready)}
                  onClick={() => review(plugin, !on)}
                >
                  {on ? 'Disable' : 'Enable ' + plugin.name}
                </button>
                {!ready && (
                  <small>
                    Requires Python and public imports in this project.
                  </small>
                )}
              </PluginCard>
            )
          })}
          <h2>Built in</h2>
          {builtin.map((plugin) => (
            <PluginCard key={plugin.id} plugin={plugin} />
          ))}
          {!!enabled.length && (
            <p>
              Personal manifests describe capabilities only. They cannot execute
              code.
            </p>
          )}
          {enabled.map((plugin) => (
            <PluginCard key={'local-' + plugin.id} plugin={plugin} />
          ))}
        </>
      )}
      {tab === 'local' && (
        <>
          <p>
            Local plugins are only yours. Add a manifest, review what it asks
            for, then enable it for this project or share it with{' '}
            {workspaceName}.
          </p>
          {!local.length && (
            <p className="dk-plugin-empty">No local plugins yet.</p>
          )}
          {local.map((plugin) => (
            <PluginCard key={plugin.id} plugin={plugin}>
              {actions(plugin)}
            </PluginCard>
          ))}
          <AddLocal workspace={workspaceName} reload={reload} />
        </>
      )}
      {tab === 'shared' && (
        <>
          <h2>Project workflows</h2>
          <p>
            Ask Indra to share a saved analysis. It checks the result in a fresh
            Python session first. Links work for project members.
          </p>
          {workflows.map((turn) => (
            <WorkflowCard
              key={turn.id}
              {...{ ctx, turn, domains, draftPlot }}
            />
          ))}
          <h2>Plugin descriptions</h2>
          <p>
            Shared with {workspaceName}. A workspace owner approves a member's
            share before other members can add it to a project.
          </p>
          {!shared.length && (
            <p className="dk-plugin-empty">
              No plugin descriptions in {workspaceName} yet. Enable a local
              plugin and choose Share.
            </p>
          )}
          {shared.map((plugin) => {
            const installed = installedShared(plugin)
            return (
              <PluginCard key={plugin.id + plugin.digest} plugin={plugin}>
                {plugin.status === 'PENDING' && plugin.canApprove && (
                  <>
                    <button
                      type="button"
                      className="dk-new dk-plugin-primary"
                      disabled={!!busy}
                      onClick={() => decideShare(plugin, true)}
                    >
                      Approve share
                    </button>
                    <button
                      type="button"
                      className="dk-link"
                      disabled={!!busy}
                      onClick={() => decideShare(plugin, false)}
                    >
                      Reject
                    </button>
                  </>
                )}
                {plugin.status === 'PENDING' && !plugin.canApprove && (
                  <small className="dk-plugin-wait">
                    Waiting for the workspace owner.
                  </small>
                )}
                {plugin.status === 'SHARED' && !installed && (
                  <button
                    type="button"
                    className="dk-link"
                    disabled={!!busy}
                    onClick={() => install(plugin)}
                  >
                    Add to this project
                  </button>
                )}
                {plugin.status === 'SHARED' && installed && (
                  <span className="dk-plugin-in">In this project</span>
                )}
                {(plugin.mine || plugin.canApprove) && (
                  <button
                    type="button"
                    className="dk-link"
                    disabled={!!busy}
                    onClick={() => unshare(plugin)}
                  >
                    {plugin.mine ? 'Unshare' : 'Remove share'}
                  </button>
                )}
              </PluginCard>
            )
          })}
        </>
      )}
      <p className="dk-plugin-note">
        Looking for GEMS, OpenCode or MCP clients? They are under{' '}
        <button
          type="button"
          className="dk-link"
          onClick={() => ctx.navigate('desk/environment')}
        >
          Environment
        </button>
        . Other tools stay in their own apps; agents can only propose plugins,
        never enable or share them.
      </p>
    </section>
  )
}

function Row({ title, status, children }) {
  return (
    <details>
      <summary>
        {title}
        {status && <span>{status}</span>}
      </summary>
      {children}
    </details>
  )
}

const statusWord = (text) => text[0] + text.slice(1).toLowerCase()

// Service connections moved out of Plugins: accounts, model runtimes, MCP
// clients and local adapters. Each row states what it reads or runs.
export function Connections({ ctx, show, connection }) {
  const { data, preview } = ctx
  const { runtime, federation } = data
  const connected = (data.connectors || []).filter(
    (c) => c.status === 'CONNECTED',
  )
  return (
    <>
      {!preview && data.scope?.seed && (
        <Row
          title="GEMS · DKRZ"
          status={data.scope.seed.linked ? 'Saved profile' : 'Optional'}
        >
          <p>
            Verify your DKRZ identity and review the catalogue summary for this
            project.
          </p>
          <button
            type="button"
            className="dk-link"
            onClick={() => show({ kind: 'researchProfile' })}
          >
            Manage GEMS connection
          </button>
        </Row>
      )}
      <Row title="OpenCode" status="ACP">
        <p>
          {runtime.model} · {runtime.ready ? 'Ready' : 'Unavailable'}
        </p>
        <p>
          To use Indra from your own ACP client, clone the project and run these
          commands in the prototype directory. Choose a new folder.
        </p>
        <pre>{'npm ci\nnode indra.mjs setup my-indra'}</pre>
        <p>
          Merge the Indra entry from client.json into your client settings.
          Select the indra agent. Your client starts OpenCode locally with your
          own sign-in. Hosted chats and keys stay on the host.
        </p>
        <a
          href="https://github.com/a3fckx/indra"
          target="_blank"
          rel="noreferrer"
        >
          Get the project <ArrowUpRight />
        </a>
        <code>{runtime.settings}</code>
      </Row>
      <Row title="Research tools" status="MCP">
        <p>
          The local profile includes the dataset catalogue and EERIE comparison.
          Add other servers in profile/opencode.json under mcp.servers. Review
          each tool’s permissions in profile/agents/indra.md.
        </p>
        <p>
          To inspect the available local server definitions from the checkout,
          run
        </p>
        <pre>node indra.mjs connect config</pre>
      </Row>
      <Row
        title="Indra Link"
        status={connection?.verified ? 'Verified' : 'Local'}
      >
        <p>
          Checks the installed agent files before a prompt reaches the model.
        </p>
      </Row>
      <Row
        title="ClimateClaw"
        status={federation.climateClaw ? 'Client verified' : 'Unverified'}
      >
        <p>
          The Freva client reads local simulation results. Verification covers
          the client and two output hashes.
        </p>
        {federation.climateClaw && (
          <code>{federation.climateClaw.revision}</code>
        )}
      </Row>
      {connected.map((c) => (
        <Row
          key={c.id}
          title={c.fiveAnswers?.[0] || c.id}
          status={statusWord(c.status)}
        >
          <p>{c.fiveAnswers?.slice(1).join(' · ')}</p>
          <code>{c.id}</code>
        </Row>
      ))}
    </>
  )
}

// Agent prompts, skills and the editable workflow used to live in the Plugins
// page. They are local files and developer setup, so they sit with Environment.
export function LocalFiles() {
  const { data: setup, error } = useQuery('{setupFiles workflowExample}')
  const files = setup?.setupFiles || []
  return (
    <section className="dk-box">
      <h2>Local agent files</h2>
      <p>
        The role prompts, instructions and skills installed with this checkout.
        Review them before enabling edits.
      </p>
      {error && (
        <p role="alert" className="dk-error">
          {error}
        </p>
      )}
      {files.map((file) => (
        <details key={file.file}>
          <summary>
            {file.file.split('/').at(-1)}
            <span>{file.revision.slice(0, 8)}</span>
          </summary>
          <code>{file.file}</code>
          <pre>{file.source}</pre>
        </details>
      ))}
      <details>
        <summary>Replay a study from a timeline</summary>
        <p>
          Download the editable example workflow, keep the steps you need in
          workflow.md and run it from the prototype directory.
        </p>
        <button
          type="button"
          className="dk-link"
          disabled={!setup}
          onClick={() => download('workflow.md', setup.workflowExample)}
        >
          <Download />
          Download workflow.md
        </button>
        <pre>node indra.mjs workflow workflow.md</pre>
        <p>
          Export a timeline with simulation entries to replay your own results.
          Original plans and outputs are verified; agent interpretations may
          vary.
        </p>
      </details>
    </section>
  )
}
