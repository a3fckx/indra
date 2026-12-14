import React, { useEffect, useState } from 'react'
import { Download, ArrowUpRight } from 'lucide-react'
import { gql } from '../client.mjs'
import { Segments } from './Widgets.jsx'
import { downloadText } from './Timeline.jsx'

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
function File({ file, source, revision }) {
  const name = file.split('/').at(-1)
  return (
    <Row title={name} status={revision?.slice(0, 8)}>
      <code>{file}</code>
      <pre>{source}</pre>
      <button className="dk-link" onClick={() => downloadText(name, source)}>
        <Download />
        Save file
      </button>
    </Row>
  )
}
export function Plugins({ ctx, show, connection }) {
  const { data, preview } = ctx
  const { runtime, federation, myProfile, sourceLibrary } = data
  const [tab, choose] = useState('connections'),
    [setup, load] = useState(null),
    [error, fail] = useState('')
  useEffect(() => {
    if (preview || tab === 'connections' || setup) return
    let active = true
    gql('{setupFiles workflowExample}').then(
      (result) => {
        if (active) load(result)
      },
      (e) => {
        if (active) fail(e.message)
      },
    )
    return () => {
      active = false
    }
  }, [tab, preview])
  const files = setup?.setupFiles || []
  const connected = (data.connectors || []).filter(
    (c) => c.status === 'CONNECTED',
  )
  const listed = (data.connectors || []).filter(
    (c) => c.status === 'LISTED' && c.id !== 'ClimateClaw',
  )
  const groups = [...new Set(listed.map((c) => c.kind))]
  const label = (text) => text[0] + text.slice(1).toLowerCase()
  const profiles = runtime.roles.map((r) => ({
    ...r,
    file: 'agents/' + r.file,
  }))
  return (
    <section className="dk-doc dk-config">
      <h1>Plugins</h1>
      <Segments
        label="Plugin sections"
        options={{
          connections: 'Connections',
          files: 'Files',
          ...(!preview ? { workflows: 'Workflows' } : {}),
        }}
        value={tab}
        choose={choose}
      />
      {error && <p role="alert">{error}</p>}
      {tab === 'connections' && (
        <>
          <section className="dk-box">
            <h2>Clients and tools</h2>
            <Row title="OpenCode" status="ACP">
              <p>
                {runtime.model} · {runtime.ready ? 'Ready' : 'Unavailable'}
              </p>
              <p>
                To use Indra from your own ACP client, clone the project and run
                these commands in the prototype directory. Choose a new folder.
              </p>
              <pre>{'npm ci\nnode indra.mjs setup my-indra'}</pre>
              <p>
                Merge the Indra entry from client.json into your client
                settings. Select the indra agent. Your client starts OpenCode
                locally with your own sign-in. Hosted chats and keys stay on the
                host.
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
                The local profile includes the dataset catalogue and EERIE
                comparison. Add other servers in profile/opencode.json under
                mcp.servers. Review each tool’s permissions in
                profile/agents/indra.md.
              </p>
              <p>
                To inspect the available local server definitions from the
                checkout, run
              </p>
              <pre>node indra.mjs connect config</pre>
            </Row>
            <Row
              title="Indra Link"
              status={connection?.verified ? 'Verified' : 'Local'}
            >
              <p>
                Checks the installed agent files before a prompt reaches the
                model.
              </p>
            </Row>
            <Row
              title="ClimateClaw"
              status={federation.climateClaw ? 'Client verified' : 'Unverified'}
            >
              <p>
                The Freva client reads local simulation results. Verification
                covers the client and two output hashes.
              </p>
              {federation.climateClaw && (
                <code>{federation.climateClaw.revision}</code>
              )}
            </Row>
            {connected.map((c) => (
              <Row
                key={c.id}
                title={c.fiveAnswers?.[0] || c.id}
                status={label(c.status)}
              >
                <p>{c.fiveAnswers?.slice(1).join(' · ')}</p>
                <code>{c.id}</code>
              </Row>
            ))}
          </section>
          <section className="dk-box">
            <h2>Project resources</h2>
            {sourceLibrary?.cloud && (
              <Row
                title="DKRZ catalogue"
                status={sourceLibrary.cloud.count + ' datasets'}
              >
                <p>
                  Indexed snapshot · {sourceLibrary.cloud.at.slice(0, 10)}.
                  EERIE temperatures are available locally.
                </p>
                <a href="#desk/datasets">
                  Browse datasets <ArrowUpRight />
                </a>
              </Row>
            )}
            <a className="dk-link" href="#desk/datasets">
              Simulation data <ArrowUpRight />
            </a>
            {!preview && (
              <button
                className="dk-link"
                onClick={() => show({ kind: 'profile' })}
              >
                Personal skill ·{' '}
                {myProfile?.specialist ? 'Reviewer enabled' : 'Preferences'}{' '}
                <ArrowUpRight />
              </button>
            )}
          </section>
          {listed.length > 0 && (
            <section className="dk-box">
              <h2>Connector directory</h2>
              <small>
                Listed for discovery. These providers have no project access.
              </small>
              {groups.map((kind) => (
                <Row
                  key={kind}
                  title={label(kind)}
                  status={listed.filter((c) => c.kind === kind).length}
                >
                  <p>
                    {listed
                      .filter((c) => c.kind === kind)
                      .map((c) => c.id)
                      .join(' · ')}
                  </p>
                </Row>
              ))}
            </section>
          )}
        </>
      )}
      {tab === 'files' && (
        <section className="dk-box">
          <h2>Agent instructions</h2>
          {[
            ...files.filter((f) => !f.file.startsWith('skills/')),
            ...profiles,
          ].map((f) => (
            <File key={f.file} {...f} />
          ))}
          {!preview && (
            <>
              <h2>Skills</h2>
              {files
                .filter((f) => f.file.startsWith('skills/'))
                .map((f) => (
                  <File key={f.file} {...f} />
                ))}
              {data.skills?.map((s) => (
                <Row key={s.id} title={s.id} status={'v' + s.version}>
                  <p>{s.description}</p>
                  <small>{s.trigger}</small>
                </Row>
              ))}
              <button
                className="dk-link"
                onClick={() => show({ kind: 'profile' })}
              >
                Edit personal skill <ArrowUpRight />
              </button>
            </>
          )}
        </section>
      )}
      {tab === 'workflows' && (
        <section className="dk-box">
          <h2>Replay a study</h2>
          <p>
            Start with EERIE and ICON. Keep the steps you need in workflow.md
            and run them from the prototype directory.
          </p>
          <button
            className="dk-link"
            disabled={!setup}
            onClick={() => downloadText('workflow.md', setup.workflowExample)}
          >
            <Download />
            Download workflow.md
          </button>
          <pre>node indra.mjs workflow workflow.md</pre>
          <p>
            For your own results, export a timeline with simulation entries.
            Replay verifies the original plans and outputs. Agent
            interpretations may vary.
          </p>
          <button
            className="dk-link"
            onClick={() => show({ kind: 'timeline' })}
          >
            Choose timeline entries <ArrowUpRight />
          </button>
          <pre>node indra.mjs workflow timeline.md</pre>
        </section>
      )}
    </section>
  )
}
