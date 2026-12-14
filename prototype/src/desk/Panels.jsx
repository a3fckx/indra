import React, { useState, useRef, useEffect } from 'react'
import {
  ArrowUpRight,
  ArrowRight,
  X,
  Terminal,
  BookOpen,
  Layers,
  Database,
  Orbit,
  GitBranch,
} from 'lucide-react'
import { command } from '../client.mjs'
import { repo, molab } from './Evidence.jsx'

function ReplayControl({ paused }) {
  const [status, set] = useState(null),
    [error, fail] = useState('')
  useEffect(() => {
    let live = true,
      timer
    async function poll() {
      try {
        const result = await (await fetch('/orx/replay')).json()
        if (live) {
          set(result)
          if (result.state === 'running') timer = setTimeout(poll, 1200)
        }
      } catch {
        if (live) fail('Could not read ORX status.')
      }
    }
    poll()
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [status?.state])
  async function run() {
    try {
      fail('')
      const res = await fetch('/orx/replay', {
        method: 'POST',
        headers: { 'X-Indra-Action': 'approve-local-r2' },
      })
      const next = await res.json()
      if (!res.ok) throw Error(next.error || 'Unable to start ORX')
      set(next)
    } catch (e) {
      fail(e.message)
    }
  }
  if (error) return <p role="alert">{error}</p>
  if (!status?.available) return null
  return (
    <div>
      <p>
        One fixed R2 replay on local CPU. Requires ORX, Git and Python. Only
        public pilot data are used.
      </p>
      <button
        className="dk-primary"
        disabled={paused || status.state === 'running'}
        onClick={run}
      >
        {status.state === 'running'
          ? 'Replaying…'
          : paused
            ? 'Queue paused'
            : 'Approve local ORX replay'}
      </button>
      {status.state === 'failed' && (
        <p role="alert">
          Replay failed. Check the host CLI with the command above. Earlier
          receipts remain visible.
        </p>
      )}
      {status.state === 'complete' && (
        <p role="status">
          Replay complete. The receipt refreshes within five seconds.
        </p>
      )}
    </div>
  )
}
export function Commons({ ctx, inspect }) {
  const {
    federation: { proof, climateClaw, peers },
    commons,
  } = ctx.data
  const [filter, search] = useState('')
  const matches = commons.catalog.filter((c) =>
    (c.title + ' ' + c.summary).toLowerCase().includes(filter.toLowerCase()),
  )
  return (
    <section className="dk-doc">
      <div className="dk-line">
        <h1>Climate commons</h1>
        <a
          href={repo + '/blob/main/docs/commons-mapping.md'}
          target="_blank"
          rel="noreferrer"
        >
          kScale mapping <ArrowUpRight />
        </a>
      </div>
      <section className="dk-box">
        <h2>Can another lab reproduce R2?</h2>
        <p>
          Start with the same 64 ICON days. Check each daily value, then explain
          why a successful replay can still reject the approximation.
        </p>
        <div className="dk-buttons">
          <button onClick={() => inspect('R2')}>
            Inspect R2 <ArrowRight />
          </button>
          <a href={molab} target="_blank" rel="noreferrer">
            Open in molab <ArrowUpRight />
          </a>
        </div>
      </section>
      <section className="dk-box">
        <h2>How the check works</h2>
        {[
          [
            Database,
            'MPI-M · ICON d3hp003',
            '64 days',
            'The pilot includes daily simulated air temperatures on two equal-area grids. It cannot establish weather accuracy.',
            repo + '/tree/main/research/icon',
          ],
          [
            Orbit,
            'ClimateClaw',
            climateClaw ? 'Client verified' : 'Setup available',
            'The Freva client discovers a read-only MCP tool and requests the global mean and hot area. Compare both output hashes. A live Freva chat remains untested.',
            repo + '/tree/main/research/climateclaw',
            './scripts/check-climateclaw.sh',
          ],
          [
            GitBranch,
            'OpenResearch · ORX',
            proof ? proof.matched + ' matched' : 'Replay available',
            'ORX runs a committed Python replay on local CPU. Match all daily values before reporting the scientific verdict.',
            repo + '/blob/main/scripts/orx-replay.mjs',
            'node scripts/orx-replay.mjs',
          ],
          [
            Layers,
            'Provider checks',
            peers.length
              ? peers.filter((p) => p.connected).length + ' connected'
              : 'Optional Docker pilot',
            'Delta and Cedar simulate separate provider policies on the same host. The community experiment still needs three independent institutions and two full assistant workflows.',
            repo + '/blob/main/research/federation.md',
          ],
        ].map(([Icon, title, status, body, url, cmd]) => (
          <details key={title}>
            <summary>
              <Icon />
              {title}
              <span>{status}</span>
            </summary>
            <p>{body}</p>
            {cmd && <code>{cmd}</code>}
            {title === 'ClimateClaw' && climateClaw && (
              <code>
                Client {climateClaw.revision.slice(0, 10)} ·{' '}
                {climateClaw.at.slice(0, 10)} · 2 matching outputs
              </code>
            )}
            {title.includes('ORX') && !ctx.preview && (
              <ReplayControl paused={ctx.data.paused} />
            )}
            {title.includes('ORX') && proof && (
              <code>
                Commit {proof.commit.slice(0, 10)} · Run {proof.run}
                <br />
                {proof.passed} of {proof.matched} within tolerance
              </code>
            )}
            <a href={url} target="_blank" rel="noreferrer">
              Read the procedure <ArrowUpRight />
            </a>
          </details>
        ))}
      </section>
      <section className="dk-box">
        <h2>Explore the catalogue</h2>
        <p>
          These resources are candidates for future work. The pilot uses ICON
          alone.
        </p>
        <input
          type="search"
          aria-label="Search resources"
          placeholder="Search data and models"
          value={filter}
          onChange={(e) => search(e.target.value)}
        />
        {matches.map((c) => (
          <details key={c.id}>
            <summary>
              <BookOpen />
              {c.title}
              <span>{c.kind}</span>
            </summary>
            <p>{c.summary}</p>
            <code>
              {c.repo} @ {c.revision.slice(0, 10)}
            </code>
            {!ctx.preview ? (
              <button
                className="dk-link"
                onClick={() => ctx.navigate('hub/' + c.id)}
              >
                Inspect and pin <ArrowRight />
              </button>
            ) : (
              <a
                href={
                  'https://huggingface.co/' +
                  (c.kind === 'models' ? '' : c.kind + '/') +
                  c.repo +
                  '/tree/' +
                  c.revision
                }
                target="_blank"
                rel="noreferrer"
              >
                View source <ArrowUpRight />
              </a>
            )}
          </details>
        ))}
        {!matches.length && <p>No matching resources.</p>}
      </section>
    </section>
  )
}

export function TerminalDock({ ctx, shown, close }) {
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
  const options = ['brief', 'evidence R2', 'orx status', 'climateclaw status']
  async function run(cmd) {
    if (!cmd.trim() || busy) return
    lock(true)
    type('')
    let result
    try {
      if (ctx.preview) {
        const r = ctx.runs.find((x) => 'evidence ' + x.id === cmd && x.receipt)
        result = r
          ? r.evidence
          : cmd === 'orx status'
            ? ctx.data.federation.proof
            : cmd === 'climateclaw status'
              ? ctx.data.federation.climateClaw
              : cmd === 'brief'
                ? ctx.runs.map((x) => [x.id, x.claim, x.state])
                : options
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
          {ctx.preview ? 'public snapshot' : 'read only'}
        </strong>
        <button onClick={close} aria-label="Close terminal">
          <X />
        </button>
      </div>
      <div className="dk-buttons">
        {options.map((c) => (
          <button disabled={busy} key={c} onClick={() => run(c)}>
            {c}
          </button>
        ))}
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
