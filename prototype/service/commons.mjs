import { readFileSync } from 'node:fs'
import { hash, now } from './science.mjs'
const cards = JSON.parse(
  readFileSync(new URL('./commons.json', import.meta.url), 'utf8'),
)
export const catalog = () => cards
// No client URLs. Only a public, pre-reviewed Hub repository can be checked.
export async function checkCatalog(id) {
  const card = cards.find((c) => c.id === id)
  if (!card) throw Error('Unknown commons resource')
  const response = await fetch(
    'https://huggingface.co/api/' + card.kind + '/' + card.repo + '?expand=sha',
    { redirect: 'error', signal: AbortSignal.timeout(8000) },
  )
  if (!response.ok) throw Error('Hub returned HTTP ' + response.status)
  const d = await response.json()
  if (d.id !== card.repo || !/^[a-f0-9]{40}$/.test(d.sha))
    throw Error('Could not verify Hub revision')
  return { revision: d.sha, same: d.sha === card.revision, at: now() }
}
export function commons({ state, lab, run, thread, add, plan, bundle, event }) {
  const db = () => state()
  db().pins ??= []
  function pinResource({ id, revision, enabled }) {
    if (!cards.some((c) => c.id === id && c.revision === revision))
      throw Error('Review this version of the resource')
    db().pins = db().pins.filter((c) => c.id !== id)
    if (enabled) db().pins.push({ id, revision, at: now() })
    const target = db().threads.find((t) => t.id === (db().homeThread || 'I1'))
    if (target)
      event(
        target,
        enabled ? 'RESOURCE_PINNED' : 'RESOURCE_UNPINNED',
        id,
        revision,
      )
    return { id, enabled }
  }
  function decompose({ runId, digest }) {
    const parent = run(runId),
      t = thread(parent.threadId)
    if (!parent.receipt) throw Error('A completed run is required')
    if (db().paused) throw Error('Queue paused')
    const job = lab.mutations.invokeComponent({
      threadId: t.id,
      digest,
      id: 'follow-up',
      runId,
    })
    job.decompose = true
    event(t, 'DECOMPOSE', job.id, 'Planner requested for ' + runId)
    return { id: job.id, threadId: t.id, runId }
  }
  // Consume a completed planning turn once. Only bounded parameter choices can become a child.
  function materialise() {
    const job = db().turns.find(
      (j) => j.decompose && j.state === 'COMPLETE' && !j.child,
    )
    if (!job) return false
    const t = thread(job.threadId)
    const parent = t.hypotheses.find((h) =>
      h.tests.some((te) => te.runs.some((r) => r.id === job.sourceRun)),
    )
    if (!job.plan || !parent || job.bundleDigest !== bundle.current().digest) {
      job.child = 'REVIEW'
      event(t, 'PLAN_HELD', job.id, 'Review planner output and current bundle')
      return true
    }
    const p = job.plan
    const prior = t.hypotheses
      .filter((h) => h.parentId === parent.id)
      .flatMap((h) => h.tests)
      .find((te) => hash(te.parameters) === hash(p) && te.runs.length)
    if (prior) job.child = prior.runs.at(-1).id
    else {
      const method =
        p.metric === 'mean'
          ? 'Mean temperature'
          : p.metric === 'first'
            ? 'Count hot cells first'
            : 'Average before counting'
      const h = add(
        t,
        parent.id,
        method +
          ' · zoom ' +
          p.zoom +
          ' · ' +
          p.window +
          ' · every day within ' +
          p.tolerance +
          (p.metric === 'mean' ? ' K' : ' pp'),
        'EXPLORATORY',
        p,
      )
      job.child = plan(h.tests[0].id).id
    }
    event(t, 'PLAN_LINKED', job.id, job.sourceRun + ' → ' + job.child)
    return true
  }
  return {
    materialise,
    mutations: { pinResource, decompose },
    queries: {
      commons: () => ({ catalog: cards, pins: db().pins }),
      checkCatalog: ({ id }) => checkCatalog(id),
    },
  }
}
// Stable public tree for the sidebar, MCP and CLI. Titles and private text stay in the app.
export function tree(db, project = 'pilot') {
  const nodes = []
  const add = (id, parent, kind, state, route, actions = []) =>
    nodes.push({ id, parent, kind, state, route, actions })
  add(project, null, 'project', db.paused ? 'PAUSED' : 'OPEN', 'project')
  for (const t of db.threads) {
    const route = 'thread/' + t.id
    const jobs = db.turns.filter((j) => j.threadId === t.id)
    const active = jobs.find((j) => ['RUNNING', 'QUEUED'].includes(j.state))
    const runs = t.hypotheses.flatMap((h) => h.tests.flatMap((te) => te.runs))
    const busy = runs.find((r) => ['RUNNING', 'QUEUED'].includes(r.state))
    const gate = runs.some((r) => r.state === 'NEEDS_APPROVAL')
    add(
      t.id,
      project,
      'chat',
      active?.state || busy?.state || (gate ? 'NEEDS_APPROVAL' : 'OPEN'),
      route,
      ['askAuto'],
    )
    for (const h of t.hypotheses) {
      const rr = h.tests.flatMap((te) => te.runs),
        r = rr.at(-1)
      add(
        h.id,
        h.parentId || t.id,
        'hypothesis',
        r?.verdict || r?.state || 'PLANNED',
        r ? route + '/evidence/' + r.id : route + '/tree',
        ['branch'],
      )
      for (const r of rr) {
        add(
          r.id,
          h.id,
          'run',
          r.verdict || r.state,
          r.receipt ? 'graph/' + r.id : route + '/evidence/' + r.id,
          r.receipt ? ['review', 'decompose'] : [],
        )
        for (const j of (db.network?.jobs || [])
          .filter((j) => j.runId === r.id)
          .slice(-2))
          add(j.id, r.id, 'check', j.state, 'network/' + j.org)
      }
    }
    for (const j of jobs.slice(-10))
      add(
        j.id,
        j.sourceRun || t.id,
        j.role,
        j.state,
        route + (j.child && j.child !== 'REVIEW' ? '/evidence/' + j.child : ''),
      )
    for (const d of db.drafts.filter((d) => d.threadId === t.id))
      add(d.id, d.sourceRun || t.id, 'artifact', 'DRAFT', 'library/artifacts')
  }
  for (const p of db.pins || [])
    add(p.id, project, 'reference', 'PINNED', 'hub/' + p.id)
  return nodes
}
