import React from 'react'

const display = (agent) =>
  agent === 'eerie' ? 'EERIE' : agent[0].toUpperCase() + agent.slice(1)
const status = {
  replay:
    'An earlier study already measured this program. Replay does not teach it again.',
  disabled: 'Shunya is disabled on this host.',
  unavailable:
    'Shunya could not complete the arithmetic checks. Measurements are preserved.',
  'no scalar pair': 'This program has no eligible pair of scalar inputs.',
}

export function StudyWork({ record, edit, open }) {
  const { work, proposals, study, handoff, branches } = record
  const groups = new Map()
  for (const step of work.graph.steps) {
    if (!groups.has(step.agent)) groups.set(step.agent, [])
    groups.get(step.agent).push(step)
  }
  const byId = new Map(work.graph.steps.map((step) => [step.id, step]))
  const cross = work.graph.steps.flatMap((to) =>
    to.needs
      .map((id) => byId.get(id))
      .filter((from) => from.agent !== to.agent)
      .map((from) => ({ from, to })),
  )
  return (
    <>
      <div>
        <small>Local computation</small>
        <h2>
          {groups.size} roles · {work.graph.steps.length} steps
        </h2>
        <p>
          Roles group the calculation and its checks. Steps on the same level
          can run independently. Shared inputs appear once.
        </p>
      </div>
      <div className="dk-work">
        {[...groups].map(([agent, steps]) => (
          <details key={agent} data-id={agent}>
            <summary>
              {display(agent)}{' '}
              <span>{steps.map((s) => s.id.replace('$', '')).join(' · ')}</span>
            </summary>
            {steps.map((s) => (
              <div key={s.id}>
                <strong>
                  Level {s.level} · {s.id.replace('$', '')} · {s.op}
                </strong>
                <p>
                  {s.needs.map((k) => k.replace('$', '')).join(' + ') ||
                    'Program'}{' '}
                  → {s.output}
                </p>
              </div>
            ))}
          </details>
        ))}
        <details>
          <summary>
            Handoffs between roles <span>{cross.length}</span>
          </summary>
          {cross.map(({ from, to }) => (
            <p key={from.id + ':' + to.id}>
              {display(from.agent)} · {from.id.replace('$', '')} →{' '}
              {display(to.agent)} · {to.id.replace('$', '')}
            </p>
          ))}
        </details>
      </div>
      {handoff && (
        <>
          <h2>{handoff.merge}</h2>
          {handoff.tasks.map((t) => (
            <div key={t.agent}>
              <strong>
                {display(t.agent)} · {t.state}
              </strong>
              <p>{t.steps.join(' → ')}</p>
              <small>
                Observation order · {t.order.join(', ')}
                {t.selected != null ? ' · Selected ' + t.selected : ''}
              </small>
            </div>
          ))}
        </>
      )}
      <h2>Shunya checks</h2>
      {status[work.learning] && <p>{status[work.learning]}</p>}
      {work.skills.map((m) => (
        <div className="dk-box" key={m.node}>
          <strong>
            {display(m.agent)} · {m.node} · {m.status}
          </strong>
          {m.from ? (
            <button
              type="button"
              className="dk-link"
              onClick={() => open(m.from)}
            >
              Frozen formula from {display(m.owner)} · {m.from}
            </button>
          ) : (
            <small>Fitted on the first {m.fit} records</small>
          )}
          <code>{m.program}</code>
          <p>
            {m.matches} of {m.held} held-out records and {m.probeMatches} of{' '}
            {m.probes} synthetic checks matched.
          </p>
          {m.revisions.map((r, i) => (
            <details key={i}>
              <summary>Rejected formula {i + 1}</summary>
              <code>{r.rejected}</code>
              <p>
                Swapping the training inputs gave{' '}
                {r.counterexample.slice(0, 2).join(' and ')}. The expected
                result was {r.counterexample[2]}.
              </p>
            </details>
          ))}
        </div>
      ))}
      {work.skills.length > 0 && (
        <small>
          These checks reconstruct arithmetic from program traces. They do not
          establish a physical mechanism.
        </small>
      )}
      {(study.parent || branches.length > 0) && (
        <>
          <h2>Related studies</h2>
          {study.parent && (
            <button
              type="button"
              className="dk-link"
              onClick={() => open(study.parent.id)}
            >
              Parent · {study.parent.id}
            </button>
          )}
          {branches.map((b) => (
            <button
              key={b.id}
              type="button"
              className="dk-link"
              onClick={() => open(b.id)}
            >
              Branch · {b.id} · {b.state}
            </button>
          ))}
        </>
      )}
      {!!proposals.length && (
        <>
          <h2>Next checks</h2>
          <p>
            Each proposal varies one parameter. The test and selection criteria
            stay fixed.
          </p>
          {proposals.map((p) => (
            <div className="dk-box" key={p.agent}>
              <strong>
                {display(p.agent)} · {p.change}
              </strong>
              <small>{p.origin}</small>
              {p.completed ? (
                <button
                  type="button"
                  className="dk-link"
                  onClick={() => open(p.completed)}
                >
                  View completed study · {p.completed}
                </button>
              ) : (
                <button
                  type="button"
                  className="dk-link"
                  onClick={() => edit(p.program)}
                >
                  Inspect {p.agent} proposal
                </button>
              )}
            </div>
          ))}
        </>
      )}
    </>
  )
}
