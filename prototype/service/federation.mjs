import { candidates } from './chat-tools.mjs'
import { datasetIntent } from './dataset-intent.mjs'
import { socialMessage } from './home.mjs'
import { acceptProposal } from './dsl/library.mjs'
import { lineage } from './dsl/frontier.mjs'
import { protocolFor, queueStudy, studyRegistration } from './discovery.mjs'
import { readProof } from './orx-receipt.mjs'
import { cloudQuestion } from './eerie.mjs'
import { readFileSync, existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import {
  channel,
  checked,
  exact,
  grants,
  preset,
  skill,
  validateCard,
} from './federation-protocol.mjs'
import { hash, now, source } from './science.mjs'

export function route(text, doc) {
  const words = new Set(text.toLowerCase().split(/[^a-z0-9-]+/))
  const matches = (key) => doc[key].some((w) => words.has(w.toLowerCase()))
  if (
    /\b(test|try|run|branch)\b/i.test(text) &&
    /\b(grid|temperature|hot|threshold|mean|icon)\b|\d+\s*k\b/i.test(text) &&
    !/\b(why|explain|fail|replay|verify)\b/i.test(text)
  )
    return 'icon'
  if (matches('planner')) return 'planner'
  if (matches('reviewer') && !/\b(why|explain|simplify)\b/i.test(text))
    return 'reviewer'
  return 'explainer'
}
function readRouter() {
  const doc = skill(
    readFileSync(new URL('../skills/route/SKILL.md', import.meta.url), 'utf8'),
  )
  checked(
    exact(doc, 'name version planner reviewer instructions') &&
      doc.name === 'indra-route' &&
      ['planner', 'reviewer'].every(
        (k) =>
          Array.isArray(doc[k]) &&
          doc[k].length &&
          doc[k].every((w) => /^[a-z0-9-]{1,30}$/i.test(w)),
      ),
    'Invalid routing skill',
  )
  return { ...doc, revision: hash(doc) }
}
function readSSH() {
  if (!process.env.INDRA_DOCKER || !existsSync('/proof/ssh.json')) return null
  try {
    const s = JSON.parse(readFileSync('/proof/ssh.json', 'utf8'))
    checked(
      exact(s, 'script run matched passed worst at') &&
        s.run === 'R2' &&
        s.matched === 64 &&
        s.passed === 0 &&
        Number.isFinite(s.worst) &&
        Math.abs(s.worst - 18.098958333333332) < 1e-10 &&
        s.script ===
          '5ad9e2c9f46234ac8eb88bde7b507aea1fb983c32b54e6db6a11f1591510cc34' &&
        Number.isFinite(Date.parse(s.at)),
    )
    return s
  } catch {
    return null
  }
}
const proofDir = process.env.INDRA_DOCKER
  ? '/proof/'
  : new URL('../.indra/orx/proof/', import.meta.url)
const proofFile = (name) =>
  typeof proofDir === 'string' ? proofDir + name : new URL(name, proofDir)
function readClimateClaw(run) {
  try {
    const f = JSON.parse(readFileSync(proofFile('climateclaw.json'), 'utf8'))
    checked(
      exact(f, 'revision outputs at') &&
        f.revision === '5029a357c0eccf4935a4259e9063abec236026d3' &&
        Number.isFinite(Date.parse(f.at)) &&
        Array.isArray(f.outputs) &&
        f.outputs.length === 2 &&
        ['R1', 'R2'].every(
          (id, i) => f.outputs[i] === run(id).receipt.outputs[0].sha256,
        ),
    )
    return f
  } catch {
    return null
  }
}
export function federation({
  requester = () => undefined,
  sources,
  state,
  save,
  thread,
  event,
  run,
  lab,
  create,
  textOf,
  peerIds = (process.env.INDRA_PEERS || '').split(',').filter(Boolean),
  exchange,
}) {
  const ids = [...new Set(peerIds)]
  for (const id of ids) checked(Object.hasOwn(grants, id))
  const channels = exchange
    ? {}
    : Object.fromEntries(ids.map((id) => [id, channel(id)]))
  const rpc =
    exchange ||
    (async (id, data) => {
      const signed = channels[id].sign('request', data)
      const r = await fetch('http://' + id + ':7600/v1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(signed),
        redirect: 'error',
        signal: AbortSignal.timeout(7000),
      })
      checked(r.ok, 'Provider refused the request')
      const raw = await r.text()
      checked(raw.length < 12000)
      return channels[id].verify('response', JSON.parse(raw), signed.nonce)
    })
  state().network ??= { off: [], cards: {}, jobs: [] }
  const db = () => state().network
  const available = (id) => ids.includes(id) && !db().off.includes(id)
  const status = {}
  let router = readRouter(),
    proof = state().blank ? null : readProof(run('R2')),
    climateClaw = state().blank ? null : readClimateClaw(run),
    ssh = state().blank ? null : readSSH(),
    routerError = null
  const view = () => ({
    peers: ids.map((id) => ({
      id,
      enabled: available(id),
      connected: available(id) && status[id] === 'ready',
      status: !available(id) ? 'Access paused' : status[id] || 'Connecting',
      card: db().cards[id] || null,
    })),
    jobs: db().jobs.slice(-60).reverse(),
    router,
    routerError,
    proof,
    climateClaw,
    ssh,
  })
  const digest = () => hash(view())
  function record(job, kind) {
    event(
      thread('I1'),
      'PEER_' + kind,
      job.id,
      job.org + ' · ' + job.runId + ' · ' + kind,
    )
  }
  for (const j of db().jobs.filter((j) => j.state === 'RUNNING')) {
    j.state = 'INTERRUPTED'
    record(j, j.state)
    save()
  }
  function queue({ id, runId, revision }, repeat = false) {
    preset(runId)
    const card = db().cards[id]
    checked(
      available(id) &&
        status[id] === 'ready' &&
        card &&
        card.revision === revision,
      'Check the organisation connection and current release',
    )
    const prior = db().jobs.findLast(
      (j) => j.org === id && j.runId === runId && j.revision === revision,
    )
    if (prior && (!repeat || ['QUEUED', 'RUNNING'].includes(prior.state)))
      return prior
    const job = {
      id: 'P-' + randomUUID().slice(0, 12),
      org: id,
      revision,
      runId,
      state: 'QUEUED',
      at: now(),
      action: grants[id],
    }
    db().jobs.push(job)
    record(job, 'QUEUED')
    return job
  }
  let refreshing = false,
    working = false,
    next = 0
  async function discover(notify) {
    if (refreshing || Date.now() < next) return
    refreshing = true
    const before = digest()
    try {
      try {
        router = readRouter()
        routerError = null
      } catch {
        routerError = 'Invalid local skill. Keeping last valid definition.'
      }
      proof = state().blank ? null : readProof(run('R2'))
      climateClaw = state().blank ? null : readClimateClaw(run)
      ssh = state().blank ? null : readSSH()
      await Promise.all(
        ids.filter(available).map(async (id) => {
          try {
            const card = validateCard(await rpc(id, { action: 'describe' }), id)
            if (!available(id)) return
            db().cards[id] = card
            status[id] = 'ready'
            if (!state().paused)
              queue({ id, runId: 'R2', revision: card.revision })
          } catch {
            status[id] = 'Unavailable'
          }
        }),
      )
    } finally {
      refreshing = false
      next = Date.now() + 4800
      if (before !== digest()) {
        save()
        notify()
      }
    }
  }
  async function pump(notify = () => {}) {
    await discover(notify)
    if (!ids.length && !exchange) return
    if (state().paused || working) return
    const j = db().jobs.find(
      (j) =>
        j.state === 'QUEUED' && available(j.org) && status[j.org] === 'ready',
    )
    if (!j) return
    working = true
    j.state = 'RUNNING'
    record(j, j.state)
    save()
    notify()
    const live = () => db().jobs.find((x) => x.id === j.id)
    try {
      const result = await rpc(j.org, {
        action: j.action,
        runId: j.runId,
        revision: j.revision,
      })
      checked(
        available(j.org) &&
          live().state === 'RUNNING' &&
          db().cards[j.org].revision === j.revision,
      )
      const r = run(j.runId)
      checked(
        exact(
          result,
          'id runId action revision at source output passed total worst matched',
        ) &&
          result.id === j.org &&
          result.action === j.action &&
          result.revision === j.revision &&
          result.runId === j.runId &&
          result.source === source &&
          result.output === r.receipt.outputs[0].sha256 &&
          result.passed === r.passed &&
          result.total === r.total &&
          Math.abs(result.worst - r.maxAbsDifference) < 1e-10 &&
          (j.org === 'cedar'
            ? result.matched === r.total
            : result.matched === null) &&
          Number.isFinite(Date.parse(result.at)),
      )
      Object.assign(live(), { state: 'VERIFIED', result })
    } catch {
      if (live().state === 'RUNNING') live().state = 'FAILED'
    } finally {
      record(live(), live().state)
      save()
      working = false
      notify()
    }
  }
  function access({ id, enabled }) {
    checked(ids.includes(id))
    db().off = db().off.filter((x) => x !== id)
    if (!enabled) {
      db().off.push(id)
      for (const j of db().jobs.filter(
        (j) => j.org === id && ['RUNNING', 'QUEUED'].includes(j.state),
      ))
        j.state = 'CANCELLED'
    }
    status[id] = 'Connecting'
    next = 0
    event(thread('I1'), 'PEER_ACCESS', id, enabled ? 'Resumed' : 'Paused')
    return { id, enabled }
  }
  function wantsSources(request) {
    return (
      cloudQuestion(request) ||
      /\b\d{4}-\d{2}-\d{2}\b/.test(request) ||
      /\b(search|find|sources?|citations?|cite|documents?|papers?|library|orx|openresearch|climateclaw|freva|receipts?|protocol|reproduce|replay|reproducibility)\b/i.test(
        request,
      )
    )
  }
  function chat({
    id,
    text,
    sourceId,
    capability,
    resume,
    once = false,
    background = false,
    lookup = false,
  }) {
    const question = textOf(text, 1200)
    // A malformed import must not fall through to hosted chat or enter
    // the transcript (where later requests could recall it).
    for (const link of question.match(/https?:\/\/[^\s<>]+/gi) || []) {
      if (
        /\.csv\b/i.test(link) &&
        datasetIntent('Import ' + link)?.kind !== 'csv'
      )
        throw Error(
          'Use a direct public CSV link without credentials or query parameters, or add the file to Project sources.',
        )
    }
    const t = id
      ? thread(id)
      : create(question.replace(/\s+/g, ' ').slice(0, 90), capability)
    const user = requester()
    const foreground = !background && !lookup && !sourceId
    const kind = foreground && protocolFor(question)
    // Explicit DSL commands and scheduled measurements remain replayable.
    if (kind && question.startsWith('/')) {
      const stamp = studyRegistration(kind, question)
      const job = lab.mutations.askAgent({
        measureOnly:
          kind === 'dsl' && /^\/discover\s+measure\b/i.test(question),
        id: t.id,
        role: 'chat',
        conversation: true,
        text: question,
        fresh: true,
      })
      queueStudy(job, stamp)
      event(t, 'STUDY_REGISTERED', job.study.id, job.study.plan)
      return job
    }
    const social = socialMessage(question)
    const options =
      (foreground || once) && !social
        ? candidates({
            db: state(),
            question,
            t,
            user,
            resume,
            once,
            python: lab.pythonEnabled(user),
            online: lab.publicEnabled(user),
          })
        : {}
    const {
      figureProposal: figure,
      tools,
      download,
      recipe,
      fileIssue,
      ...context
    } = options
    if (
      foreground &&
      tools &&
      !download &&
      !fileIssue &&
      !tools.RUN_SEARCH &&
      !figure?.excluded
    ) {
      if (kind) tools.RUN_STUDY = kind
      else if (
        /^(?:please\s+)?(?:test|run|try|branch)\b/i.test(question) &&
        route(question, router) === 'icon'
      )
        tools.PROPOSE_RUN = true
    }

    // Only an explicitly scheduled measurement can bypass foreground planning.
    const local = !!(once && (figure?.plan || figure?.inventory))
    const priorResearch =
      foreground &&
      !figure &&
      state().turns.some((j) => j.study) &&
      /\b(S\d+|(?:prior|past|earlier|previous|our|project|notebook) (?:research|studies|study|experiments?|findings|results|hypotheses)|replication tasks?)\b/i.test(
        question,
      )
    let search
    if (
      !local &&
      !figure &&
      !priorResearch &&
      !download &&
      !tools?.RUN_PYTHON?.inputFile &&
      !tools?.RUN_PYTHON?.datasetTurn &&
      !tools?.RUN_SEARCH &&
      !fileIssue &&
      !social
    ) {
      if (
        background ||
        lookup ||
        wantsSources(question) ||
        (/\bR\d+\b/i.test(question) &&
          !/\b(simplify|rewrite)\b/i.test(question))
      )
        search = sources.search({ question, sourceId })
      else if (state().sources?.length || state().journal?.length) {
        const matches = sources.search({ question })
        const best = matches.hits[0]
        if (
          best?.agent === 'librarian' &&
          (best.matched.length >= 2 || best.adjusted)
        )
          search = matches
      }
    }
    const job = lab.mutations.askAgent({
      id: t.id,
      role: 'chat',
      conversation: true,
      text: question,
      search,
      measureOnly: local,
      fresh: !!(
        figure ||
        download ||
        fileIssue ||
        context.pythonProposal ||
        priorResearch ||
        tools?.RUN_SEARCH
      ),
    })
    if (local) {
      job.figureRequest = figure
      job.model = figure.inventory ? 'Indra data' : 'Indra figures'
      if (figure.digest) event(t, 'FIGURE_REGISTERED', job.id, figure.digest)
    } else if (foreground && tools) {
      Object.assign(job, context, {
        tools,
        figureProposal: figure,
        fileIssue,
        recipe,
      })
      if (priorResearch) job.priorResearch = true
    }
    return job
  }
  function askAuto({ id, text }) {
    const request = textOf(text, id ? 1200 : 320)
    const role = route(request, router)
    if (!state().blank && !id && /\bR[12]\b/i.test(request)) id = 'I1'
    const t = id ? thread(id) : create(request)
    // Preserve the specialist API for a named run. All other Auto requests
    // share Desk's agent, file permissions and tool selection.
    const named = [...new Set(request.toUpperCase().match(/\bR\d+\b/g) || [])]
    if (!named.length || role === 'icon' || role === 'explainer') {
      const job = chat({ id: t.id, text: request })
      return { threadId: t.id, role: 'chat', turn: job.id, peerJobs: [] }
    }
    const sourceRun =
      role === 'planner' &&
      named.length === 1 &&
      /\b(plan|decompose|propose|follow-up)\b/i.test(request)
        ? named[0]
        : undefined
    if (sourceRun) {
      const selected = run(sourceRun)
      checked(
        selected.threadId === t.id && selected.receipt,
        'Plan from a completed run in this chat',
      )
    }
    const job = lab.mutations.askAgent({
      id: t.id,
      role,
      text: request,
      sourceRun,
      fresh: !!sourceRun,
    })
    if (sourceRun) job.decompose = true
    job.routerRevision = router.revision
    const linked = []
    if (
      t.id === 'I1' &&
      /\b(verify|replay|reproduce|check|review|compare)\b/i.test(request)
    ) {
      const refs = [
        ...new Set(request.toUpperCase().match(/\bR\d+\b/g) || ['R2']),
      ]
      for (const org of ids.filter(available)) {
        if (status[org] !== 'ready') continue
        for (const runId of refs.filter((x) => ['R1', 'R2'].includes(x))) {
          const item = queue(
            { id: org, runId, revision: db().cards[org].revision },
            /\b(replay|reproduce)\b/i.test(request),
          )
          linked.push(item.id)
        }
      }
    }
    job.peerJobs = linked
    return { threadId: t.id, role, turn: job.id, peerJobs: linked }
  }
  function home() {
    return (state().homeThread ??= create('Home').id)
  }
  return {
    home,
    pump,
    view,
    sourcesView: () => ({
      ...view(),
      proof: state().blank ? null : readProof(run('R2')),
    }),
    mutations: {
      takeAction(args) {
        return chat({
          id: args.threadId,
          text: lab.resolveAction(args),
          lookup: true,
        })
      },
      askSources({ threadId, text, sourceId }) {
        return chat({ id: threadId, text, sourceId, lookup: true })
      },
      studyProgram({ program, review, parent, proposal, agents }) {
        const source =
          parent &&
          state().turns.find(
            (t) => t.study?.id === parent && t.state === 'COMPLETE',
          )?.study
        if (parent != null && source?.artifact?.kind !== 'dsl')
          throw Error('Choose a completed program in this project')
        const learned =
          proposal != null
            ? acceptProposal(state(), parent, program, proposal)
            : null
        if (agents && (!review || !learned?.prediction))
          throw Error('Choose a current filtered proposal with agent review.')
        const job = chat({
          text: '/discover ' + (review ? 'dsl' : 'measure') + '\n' + program,
        })
        if (learned) job.study.induction = learned
        if (agents) job.study.agentRound = true
        if (source)
          job.study.parent = lineage(
            source,
            studyRegistration('dsl', job.request),
          )
        return { threadId: job.threadId, turn: job.id, study: job.study.id }
      },
      askDesk(args) {
        if (args.home) {
          if (args.id) throw Error('Choose Home or a chat')
          args = { ...args, id: home() }
        }
        const source =
          args.resume &&
          args.id &&
          thread(args.id).messages.find(
            (m) => m.actor === 'Indra' && m.turn === args.resume,
          )
        if (args.resume && !source)
          throw Error('Choose an answer in this chat.')
        const job = chat(args)
        if (source && !job.study) job.resumedFrom = source.turn
        return { threadId: job.threadId, turn: job.id, role: job.role }
      },
      askAuto,
      peerAccess: access,
      requestCheck: (args) => queue(args, true),
    },
  }
}
