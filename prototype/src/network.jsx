import { Row } from './controls.jsx'
import { Connect, AgentRows } from './connect.jsx'
import React, { useState } from 'react'
import {
  ArrowUpRight,
  ChevronRight,
  ShieldCheck,
  Bot,
  Building2,
  Blocks,
  Network,
  Globe2,
  FlaskConical,
  Check,
  Server,
  ArrowLeft,
  CodeXml,
} from 'lucide-react'
import { mutate } from './client.mjs'
import { Series, Seg, Provenance, Receipt, Outcome } from './science.jsx'
function Title({ title, children, action }) {
  return (
    <div className="between">
      <div>
        <h1 className="iv-h1">{title}</h1>
        <p className="iv-lede">{children}</p>
      </div>
      {action}
    </div>
  )
}
function PeerRows({ ctx, manage = false }) {
  const { data, navigate, act } = ctx
  return (
    <div className="iv-rows">
      {data.federation.peers.map((p) => (
        <Row
          key={p.id}
          id={p.id}
          icon={
            <span className="iv-logo">{p.id.slice(0, 2).toUpperCase()}</span>
          }
          title={p.card?.name || p.id}
          subtitle={
            p.card ? p.card.skill.name + ' · ' + p.card.skill.agent : p.status
          }
          onClick={() => navigate('network/' + p.id)}
          end={
            <span className={'iv-st ' + (p.connected ? 's-done' : 's-idle')}>
              <i />
              {p.connected ? 'Connected' : p.status}
            </span>
          }
          actions={
            manage && (
              <button
                type="button"
                className="ix-ghost ix-sm"
                aria-label={(p.enabled ? 'Pause ' : 'Resume ') + p.id}
                onClick={() =>
                  act(() =>
                    mutate(
                      'peerAccess',
                      { id: 'ID!', enabled: 'Boolean!' },
                      { id: p.id, enabled: !p.enabled },
                    ),
                  )
                }
              >
                {p.enabled ? 'Pause' : 'Resume'}
              </button>
            )
          }
        />
      ))}
      {!data.federation.peers.length && (
        <p>Start the Docker workspace to connect the two pilot labs.</p>
      )}
    </div>
  )
}
export function Agents({ ctx, connect }) {
  const { data, navigate } = ctx
  const f = data.federation
  return (
    <div className="science-page">
      <Title
        title={connect ? 'Connect an agent' : 'Agents'}
        action={
          <button
            className="ix-ghost"
            onClick={() => navigate(connect ? 'agents' : 'agents/connect')}
          >
            {connect ? 'Back to team' : 'Connect an agent'} <ChevronRight />
          </button>
        }
      >
        {connect
          ? 'Choose where work runs and what each connection can do.'
          : 'Auto chooses a role for each request. Inspect its instructions or start a chat.'}
      </Title>
      {connect ? (
        <Connect ctx={ctx} />
      ) : (
        <>
          <div className="graph-layout">
            <div>
              <h3>Research team</h3>
              <AgentRows ctx={ctx} />
              <p className="minor">
                {data.runtime.model} · OpenCode {data.bundle.connection.version}
              </p>
              <h3>Peers in other organisations</h3>
              <PeerRows ctx={ctx} />
              <button className="ix-plain" onClick={() => navigate('network')}>
                Manage organisation access <ArrowUpRight />
              </button>
            </div>
            <div className="iv-tcard">
              <h2>How Auto works</h2>
              <p>{f.router.instructions.replace(/^#[^\n]*\n/, '')}</p>
              <details>
                <summary>View routing skill</summary>
                <pre className="in-trace">
                  {JSON.stringify(f.router, null, 2)}
                </pre>
              </details>
              {f.routerError && <p role="alert">{f.routerError}</p>}
              <button
                className="ix-ghost"
                onClick={() => navigate('library/code')}
              >
                <CodeXml />
                Inspect agent code
              </button>
              <button
                className="ix-ghost"
                onClick={() => navigate('library/bundles')}
              >
                <Blocks />
                Skills &amp; bundles
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
function Guardrails() {
  return (
    <div className="iv-tcard">
      <h2>
        <ShieldCheck /> What can leave?
      </h2>
      <p>
        Each lab receives one public benchmark ID, the action and its revision.
        The request also has a timestamp, a unique ID and an authentication tag.
      </p>
      <p>
        Chats, personal notes, drafts and model context stay out of peer
        requests. Public reference checks run automatically.
      </p>
      <p>
        Local pilot for a single trusted user. Anyone with access to this local
        service can operate this workspace.
      </p>
    </div>
  )
}
function Dynamic({ ctx, p }) {
  const [id, choose] = useState('R2')
  const { act, data, runs, navigate } = ctx,
    card = p.card
  const r = runs.find((r) => r.id === id)
  const job = data.federation.jobs.find(
    (j) => j.org === p.id && j.runId === id && j.revision === card?.revision,
  )
  if (!card)
    return (
      <>
        <p>{p.status}</p>
        <button onClick={() => navigate('network')}>
          Back to organisations
        </button>
      </>
    )
  const controls = {
    series: <Series key={id} r={r} inspections={ctx.inspections} />,
    lineage: <Provenance ctx={ctx} r={r} />,
    verdict: <Outcome r={r} job={job} />,
    receipt: <Receipt ctx={ctx} r={r} job={job} />,
  }
  const running = ['QUEUED', 'RUNNING'].includes(job?.state)
  return (
    <div className="science-page">
      <button className="ix-plain" onClick={() => navigate('network')}>
        <ArrowLeft /> Organisations
      </button>
      <Title
        title={card.title}
        action={<Seg selected={id} items={['R1', 'R2']} set={choose} />}
      >
        {card.name} · {card.skill.agent} ·{' '}
        {p.connected ? 'Connected' : p.status}
      </Title>
      <div className="graph-layout">
        <div className="graph-primary">
          <div className="between">
            <span
              className={
                'iv-st ' +
                (job?.state === 'VERIFIED'
                  ? 's-done'
                  : running
                    ? 's-run'
                    : 's-idle')
              }
            >
              <i />
              {job?.state === 'VERIFIED'
                ? 'Peer result verified'
                : job?.state || 'Local data · awaiting check'}
            </span>
            <button
              className="ix-primary"
              disabled={!p.connected || running || data.paused}
              onClick={() =>
                act(() =>
                  mutate(
                    'requestCheck',
                    { id: 'ID!', runId: 'ID!', revision: 'String!' },
                    { id: p.id, runId: id, revision: card.revision },
                  ),
                )
              }
            >
              {running ? 'Checking…' : 'Check ' + id + ' again'}
            </button>
          </div>
          {card.blocks.map((b) => (
            <div key={b} data-id={card.id + '-' + b}>
              {controls[b]}
            </div>
          ))}
        </div>
        <div className="iv-rail">
          <div className="iv-tcard">
            <h2>Provider definition</h2>
            <p>
              {card.skill.name} · v{card.skill.version}
            </p>
            <details>
              <summary>SKILL.md</summary>
              <pre>{card.skill.instructions}</pre>
            </details>
            <details>
              <summary>screen.json</summary>
              <pre>
                {JSON.stringify(
                  {
                    id: card.id,
                    name: card.name,
                    title: card.title,
                    blocks: card.blocks,
                  },
                  null,
                  2,
                )}
              </pre>
            </details>
            <span className="minor">
              Verified definition · {card.revision.slice(0, 12)}
            </span>
            <p>
              These blocks use Indra’s local components and design tokens. The
              graph shows the local daily series. The lab returns a summary and
              a digest.
            </p>
          </div>
          <button className="ix-plain" onClick={() => navigate('thread/I1')}>
            Discuss in chat <ArrowUpRight />
          </button>
        </div>
      </div>
    </div>
  )
}
export function NetworkPage({ ctx, id }) {
  const { data, navigate } = ctx
  const { peers, jobs } = data.federation
  const peer = peers.find((p) => p.id === id)
  if (peer) return <Dynamic key={id} p={peer} ctx={ctx} />
  return (
    <div className="science-page">
      <Title
        title="Organisations"
        action={
          <button className="ix-ghost" onClick={() => navigate('org')}>
            Resource onboarding <ChevronRight />
          </button>
        }
      >
        Two local labs demonstrate how an organisation can offer a check while
        keeping its data in place.
      </Title>
      <div className="graph-layout">
        <div>
          <h3>Connected labs</h3>
          <PeerRows ctx={ctx} manage />
          <p className="minor">
            Pause blocks new requests and discards pending replies. Verified
            results remain in history.
          </p>
          <h3>Activity</h3>
          <div className="iv-rows">
            {jobs.slice(0, 10).map((j) => (
              <Row
                key={j.id}
                id={j.id}
                icon={<FlaskConical />}
                title={j.runId + ' · ' + j.action}
                subtitle={[
                  j.org,
                  new Date(j.at).toLocaleTimeString(),
                  j.revision.slice(0, 8),
                ].join(' · ')}
                end={j.state.toLowerCase()}
                onClick={() => navigate('graph/' + j.runId)}
              />
            ))}
          </div>
        </div>
        <div className="iv-rail">
          <Guardrails />
          <details>
            <summary>How providers connect</summary>
            <p>
              Each pilot lab serves SKILL.md and screen.json from a separate
              Docker network. The workspace checks a per-lab authentication tag
              and a permitted operation. A new institution needs a trusted
              operator to pair it.
            </p>
          </details>
        </div>
      </div>
    </div>
  )
}
