import { Row } from './controls.jsx'
import React, { useState } from 'react'
import {
  ArrowUpRight,
  Check,
  Copy,
  ShieldCheck,
  Terminal,
  GitBranch,
  Network,
  BookOpen,
} from 'lucide-react'
function Command({ text }) {
  const [note, set] = useState('')
  return (
    <div className="command-sample">
      <pre className="in-trace">{text}</pre>
      <button
        type="button"
        title="Copy command"
        className="iv-ib"
        aria-label="Copy command"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text)
            set('Copied')
          } catch {
            set('Select to copy')
          }
        }}
      >
        {note === 'Copied' ? <Check /> : <Copy />}
      </button>
      {note && (
        <span className="minor" role="status">
          {note}
        </span>
      )}
    </div>
  )
}
export function AgentRows({ ctx, versions = false }) {
  const { data, activeChat, navigate } = ctx
  return (
    <div className="iv-rows">
      {data.runtime.roles.map((r) => (
        <Row
          key={r.id}
          id={r.id}
          title={
            r.id[0].toUpperCase() +
            r.id.slice(1) +
            (versions ? ' · ' + r.revision.slice(0, 8) : '')
          }
          titleText={'Open in ' + activeChat.question}
          subtitle={r.description}
          icon={<span className="ix-avatar">{r.id[0].toUpperCase()}</span>}
          end={'Open chat · ' + activeChat.id}
          onClick={() =>
            navigate('thread/' + activeChat.id + '/thread/role-' + r.id)
          }
        />
      ))}
    </div>
  )
}
export function Connect({ ctx }) {
  const { data, navigate, pop } = ctx
  const [tab, set] = useState(
      ctx.page === 'agents/cluster' ? 'A cluster' : 'This computer',
    ),
    [alias, update] = useState(''),
    [grant, allow] = useState('Read only')
  const valid = /^[a-zA-Z][a-zA-Z0-9_-]{0,62}$/.test(alias)
  const ssh = data.federation.ssh
  const cli = 'PORT=' + location.port + ' ./indra.mjs '
  const cards = {
    'This computer': [
      'Local research agents',
      'A chat starts an OpenCode session over ACP. Auto chooses a role and passes a question, the relevant evidence and a versioned set of instructions.',
      <>
        <AgentRows ctx={ctx} versions />
        <button className="ix-ghost" onClick={() => navigate('library/code')}>
          Agent definitions <ArrowUpRight />
        </button>
        <button className="ix-plain" onClick={() => set('MCP tools')}>
          Connect a client
        </button>
      </>,
      'Each role runs with tools denied. The workspace supplies measured values and controls changes. Credentials and personal notes stay outside the prompt.',
    ],
    'MCP tools': [
      'Use Indra from another agent',
      'In the prototype folder, run the first command to test an isolated OpenCode client. Copy the second command to print the selected configuration.',
      <>
        <Command text={cli + 'connect'} />
        <div className="iv-seg">
          {['Read only', 'Read and plan'].map((k) => (
            <button
              key={k}
              className={grant === k ? 'on' : ''}
              aria-pressed={grant === k}
              onClick={() => allow(k)}
            >
              {k}
            </button>
          ))}
        </div>
        <Command
          text={cli + 'connect ' + (grant === 'Read only' ? 'config' : 'plan')}
        />
        <h3>Tools exposed to this client</h3>
        <p>
          <b>indra.screen</b> reads IDs, states, actions and revisions. Use the
          tree to find completed runs.
        </p>
        <pre>{'indra.screen ' + JSON.stringify({ route: 'tree' })}</pre>
        {grant !== 'Read only' && (
          <p>
            <b>indra.decompose</b> can spend local inference time and create a
            proposal in the project. Provide a run ID, the tree revision and a
            fresh request UUID. Retries use the same UUID.
          </p>
        )}
        <button
          className="ix-ghost"
          onClick={() => pop({ kind: 'data', thread: 'tree' })}
        >
          Inspect returned data
        </button>
      </>,
      'The printed configuration takes effect only when installed in a client. Neither profile exposes approval, terminal commands or SSH. The planning profile can create repeated local jobs. Give it only to trusted clients.',
    ],
    'A cluster': [
      'Replay on an approved SSH host',
      'Use a trusted SSH alias already configured on this Mac. The browser only prepares commands. Run them in the Indra project root after verifying the target and export policy.',
      <>
        <label className="alias-field">
          Host alias
          <input
            value={alias}
            autoComplete="off"
            placeholder="climate-lab"
            maxLength={63}
            onChange={(e) => update(e.target.value)}
          />
        </label>
        {alias && !valid && (
          <p role="alert">
            Use a short alias starting with a letter. No account, hostname, path
            or key is needed here.
          </p>
        )}
        {valid && (
          <>
            <p>Inspect the package locally</p>
            <Command
              text={'node scripts/cluster-replay.mjs --preview ' + alias}
            />
            <p>Run once on the approved host</p>
            <Command text={'node scripts/cluster-replay.mjs --run ' + alias} />
          </>
        )}
        <h3>Replay receipt</h3>
        <p>
          {ssh
            ? 'Matched ' +
              ssh.matched +
              ' daily records · ' +
              new Date(ssh.at).toLocaleString()
            : 'No SSH replay recorded. This host must permit Python 3 and direct CPU work.'}
        </p>
        <button className="ix-plain" onClick={() => navigate('graph/R2')}>
          Inspect R2 <ArrowUpRight />
        </button>
      </>,
      'Only the fixed public R2 replay and bundled reference inputs leave the Mac. The host uses OpenSSH with host verification. No key is copied to Docker and no agent forwarding is enabled. For scheduler-only systems use the institution’s job submission process.',
    ],
    'Another organisation': [
      'Connect a provider',
      'An operator registers a lab and pairs a dedicated key. Its signed SKILL.md and screen.json select a fixed operation and local components.',
      <>
        <div className="iv-rows">
          {data.federation.peers.map((p) => (
            <Row
              key={p.id}
              id={p.id}
              title={p.card?.name || p.id}
              subtitle={p.card?.skill.name}
              icon={<Network />}
              end={p.connected ? 'Connected' : p.status}
              onClick={() => navigate('network/' + p.id)}
            />
          ))}
        </div>
        <button className="ix-ghost" onClick={() => navigate('network')}>
          Manage access
        </button>
      </>,
      'These are two local pilot labs. Each accepts only R1 and R2. A new institution needs its own identity, data agreement, endpoint and compute policy.',
    ],
  }
  const [title, description, body, limit] = cards[tab]
  return (
    <>
      <div className="iv-tabs connect-tabs">
        {Object.keys(cards).map((k) => (
          <button
            key={k}
            className={tab === k ? 'on' : ''}
            aria-pressed={tab === k}
            onClick={() => set(k)}
          >
            {k}
          </button>
        ))}
      </div>
      <div className="graph-layout">
        <div className="connect-form">
          <h3>{title}</h3>
          <p>{description}</p>
          {body}
        </div>
        <div className="iv-tcard">
          <h2>
            <ShieldCheck /> Access
          </h2>
          <p>{limit}</p>
        </div>
      </div>
    </>
  )
}
