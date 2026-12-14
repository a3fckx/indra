import React, { useEffect, useState } from 'react'
import { ArrowUpRight, RefreshCw } from 'lucide-react'
import { useSubmit } from './useSubmit.mjs'
import { directory, scoped } from '../scope.mjs'

function localRows(turns) {
  const totals = new Map()
  for (const job of turns) {
    const name =
      job.requestedBy ||
      (job.automatic ? 'Background reviews' : 'Earlier turns')
    const row = totals.get(name) ?? { name, count: 0, tokens: 0, reported: 0 }
    row.count++
    if (Number.isSafeInteger(job.usage?.totalTokens)) {
      row.tokens += job.usage.totalTokens
      row.reported++
    }
    totals.set(name, row)
  }
  return [...totals.values()]
}

function ConsoleMembership({ space, act }) {
  const [busy, submit] = useSubmit(act)
  const [route, setRoute] = useState(null)
  const requested = space.consoleRequested
  const [attempt, refresh] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setRoute(null)
    fetch(scoped('/console/account'), {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (r) => {
        if (!r.ok) throw Error()
        const data = await r.json()
        if (!controller.signal.aborted) setRoute(data.route)
      })
      .catch(() => {
        if (!controller.signal.aborted) setRoute('unknown')
      })
    return () => controller.abort()
  }, [space.id, requested, attempt])
  const linked = route === 'member'
  return (
    <section className="dk-box">
      <div className="dk-line">
        <h2>OpenCode Console</h2>
        <button
          type="button"
          className="dk-icon"
          aria-label="Refresh model account"
          disabled={!route}
          onClick={() => refresh((n) => n + 1)}
        >
          <RefreshCw />
        </button>
      </div>
      <p role="status">
        {linked
          ? 'Your Console account is linked. Its limits apply to your research in ' +
            space.name +
            '.'
          : route === 'paused'
            ? 'Model access is paused. The host must reconnect your account.'
            : route === 'unknown'
              ? 'Account status is unavailable.'
              : route === 'host'
                ? 'Your research in ' + space.name + ' uses the host account.'
                : 'Checking model account…'}
      </p>
      {requested ? (
        <p>
          {linked || route === 'unknown'
            ? 'Disconnecting pauses new model requests here. Your Console membership stays active until you leave it separately.'
            : 'The host can see your membership request. You’ll need a separate Console invitation and account setup.'}
        </p>
      ) : (
        <p>
          Ask the host for an invitation to track your usage and get individual
          limits. Your projects and demo stay separate.
        </p>
      )}
      <button
        className="dk-link"
        type="button"
        disabled={busy || !route}
        onClick={() =>
          submit(() =>
            directory({
              action: 'console',
              workspace: space.id,
              name: requested ? 'withdraw' : 'request',
            }),
          )
        }
      >
        {linked || (requested && route === 'unknown')
          ? 'Disconnect and pause access'
          : requested
            ? 'Withdraw request'
            : 'Request Console membership'}
      </button>
    </section>
  )
}

function ConsoleReport({ space }) {
  const [result, set] = useState(null)
  const [attempt, refresh] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    set(null)
    fetch(scoped('/console/usage'), {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (r) => {
        if (!r.ok) throw Error()
        const report = await r.json()
        if (!controller.signal.aborted) set(report)
      })
      .catch(() => {
        if (!controller.signal.aborted) set({ error: true })
      })
    return () => controller.abort()
  }, [attempt, JSON.stringify(space.consoleRequests)])
  const requests =
    space.consoleRequests?.filter(
      (request) =>
        !result?.members?.some(
          (m) => m.login === request.login && m.route === 'member',
        ),
    ) || []
  return (
    <section className="dk-box">
      <div className="dk-line">
        <h2>OpenCode Console</h2>
        <button
          type="button"
          className="dk-icon"
          aria-label="Refresh Console usage"
          disabled={!result}
          onClick={() => refresh(attempt + 1)}
        >
          <RefreshCw />
        </button>
      </div>
      {result && requests.length > 0 && (
        <div>
          <strong>Membership requests · {requests.length}</strong>
          {requests.map((r) => (
            <div key={r.id} className="dk-usage">
              <span>{r.login}</span>
              <small>{new Date(r.at).toLocaleDateString()}</small>
            </div>
          ))}
          <p>
            Review membership in OpenCode Console before inviting anyone. Check
            the plan and set limits before linking accounts.
          </p>
        </div>
      )}
      {result?.members?.length > 0 && (
        <details>
          <summary>Model accounts · {result.members.length}</summary>
          {result.members.map(({ login, route }) => (
            <div key={login} className="dk-usage">
              <span>{login}</span>
              <b>
                {
                  {
                    host: 'Host account',
                    member: 'Linked member',
                    paused: 'Paused',
                  }[route]
                }
              </b>
            </div>
          ))}
          <p>
            Linked members use their own OpenCode budgets. Everyone on the host
            account shares its limits.
          </p>
        </details>
      )}
      {!result ? (
        <p>Checking connection…</p>
      ) : result.error ? (
        <p role="alert">
          Could not verify usage. Check the Console connection on the Mac.
        </p>
      ) : result.connected ? (
        <>
          <strong>
            {result.workspace} · USD {result.costUsd}
          </strong>
          <p>
            Last 30 days across this Console workspace, including activity
            outside Indra. Members match by exact email. Other accounts are
            grouped together.
          </p>
          {result.accounts.map((row) => (
            <div key={row.name} className="dk-usage">
              <span>
                {row.name}
                <small>
                  {row.requests} requests · {row.input} input · {row.output}{' '}
                  output tokens
                </small>
              </span>
              <b>USD {row.costUsd}</b>
            </div>
          ))}
        </>
      ) : (
        <>
          <p>Console spending reports are off for {space.name}.</p>
          <details>
            <summary>Connect usage reporting</summary>
            <p>
              Create a custom Console service key with only Usage Read enabled.
              Run this from the prototype folder on the Mac. Paste the key at
              the hidden prompt.
            </p>
            <code>
              {'./indra.mjs console link ' + space.id + ' org_REPLACE_ME'}
            </code>
            <p>
              Replace org_REPLACE_ME with the Console workspace ID. Refresh
              after linking. This connection only reads usage.
            </p>
          </details>
        </>
      )}
      <a
        className="dk-link"
        href="https://opencode.ai/console"
        target="_blank"
        rel="noreferrer"
      >
        Manage keys and billing <ArrowUpRight />
      </a>
    </section>
  )
}

export function Usage({ data: { scope, turns, runtime }, act }) {
  const space = scope.workspaces.find((w) =>
    w.projects.some((p) => p.id === scope.active),
  )
  return (
    <>
      <section className="dk-box">
        <h2>Agent usage</h2>
        {scope.demo && (
          <p>
            Personal demo · {scope.demo.remaining} of {scope.demo.limit}{' '}
            requests available across your projects today. Resets at midnight
            UTC.
          </p>
        )}
        <p>
          OpenCode turns in this project. Only turns that report a token count
          contribute to the total. Suggestions are excluded.
        </p>
        {turns.length === 0 && <small>No agent turns yet.</small>}
        {localRows(turns).map((row) => (
          <div className="dk-usage" key={row.name}>
            <span>
              {row.name}
              <small>
                {row.reported
                  ? row.tokens.toLocaleString() +
                    ' tokens reported across ' +
                    row.reported +
                    ' of ' +
                    row.count
                  : 'No token count reported'}
              </small>
            </span>
            <b>
              {row.count} {row.count === 1 ? 'turn' : 'turns'}
            </b>
          </div>
        ))}
      </section>
      {!scope.owner &&
        !scope.demo &&
        !space.sponsor &&
        runtime.hosted &&
        !runtime.personal &&
        /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(scope.user) && (
          <ConsoleMembership key={space.id} space={space} act={act} />
        )}
      {scope.owner && <ConsoleReport key={space.id} space={space} />}
    </>
  )
}
