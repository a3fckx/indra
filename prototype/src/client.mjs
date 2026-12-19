import { scoped } from './scope.mjs'
const endpoint =
  typeof window === 'undefined'
    ? 'http://127.0.0.1:' + (process.env.PORT || 4317) + '/graphql'
    : '/graphql'
export async function gql(query, variables = {}, signal) {
  const res = await fetch(scoped(endpoint), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
    signal,
  })
  const { data, errors, error } = await res.json()
  if (!res.ok || errors)
    throw Error(errors?.[0]?.message || error || 'Request failed')
  return data
}
export const RUN =
  'id reusedFrom replays created error state planDigest estimate {id expiresAt maxCoreSeconds maxEgressBytes maxChargeMinor currency} decision {id allowed} parameters {metric zoom threshold window tolerance} passed total receipt rows {record date measured reference gap pass} evidence {verdict maxAbsDifference}'
export const THREAD =
  'id question cursor attached branchOf messages {actor author text at turn} hypotheses {id claim parentId mode tests {id unit runs {' +
  RUN +
  '}}}'
export const snapshot = () =>
  gql(
    '{threads {' +
      THREAD +
      '} publicSearchEnabled pythonEnabled workTree commons federation bundle feedback productFeedback {id author at threadId turnId text} discussions runtime {ready missing model hosted personal settings roles {id description revision source file}} watching sourceLibrary journal studies homeThread homeCards dailyBrief archivedChats myProfile goals actionSets panelReviews turns {workflow python pythonPlan inputTurn inputFile figure figureRequest briefDate topic entries goalId step goalOffer recalled openOffer id model requestedBy report panel automatic child routerRevision peerJobs bundleDigest component sourceIndex sourceRun discussionId link plan {metric zoom window tolerance threshold} threadId role revision state session version evidence error usage} drafts {id title threadId sourceIndex sourceRun turn versions {number at digest text}} profiles notes paused skills {id runId version description trigger autoLoad lastTest {verdict scope}} proposals {id state skill} connectors {id kind status fiveAnswers} findings(query:"",first:100) {id claim scope limits evidence {runId}} activity {id at subjectId kind summary}}',
  )
export const allRuns = (t) =>
  t.hypotheses.flatMap((h) =>
    h.tests.flatMap((test) =>
      test.runs.map((r) => ({ ...r, h: h.id, claim: h.claim, tid: t.id })),
    ),
  )
export const mutate = async (
  name,
  types,
  values,
  fields = '',
  key = crypto.randomUUID(),
) => {
  const defs = { ...types, key: 'ID!' }
  const args = Object.keys(defs)
    .map((k) => k + ':$' + k)
    .join(',')
  const params = Object.entries(defs)
    .map(([k, v]) => '$' + k + ':' + v)
    .join(',')
  return (
    await gql(
      'mutation(' +
        params +
        '){' +
        name +
        '(' +
        args +
        ')' +
        (fields ? ' {' + fields + '}' : '') +
        '}',
      { ...values, key },
    )
  )[name]
}
export const replay = (id) =>
  mutate('replay', { runId: 'ID!' }, { runId: id }, RUN)
export const plan = (id) =>
  mutate(
    'plan',
    { testId: 'ID!', providerId: 'ID!' },
    { testId: id, providerId: 'local' },
    'id runId planDigest',
  )
export async function decide(r, allow) {
  const values = { estimateId: r.estimate.id, planDigest: r.planDigest }
  const types = { estimateId: 'ID!', planDigest: 'String!' }
  const decision =
    r.decision ||
    (await mutate(
      'decide',
      { ...types, allow: 'Boolean!' },
      { ...values, allow },
      'id allowed',
    ))
  if (!allow && r.decision)
    return mutate('cancel', { runId: 'ID!' }, { runId: r.id }, 'id state')
  if (allow)
    return mutate(
      'submit',
      { ...types, decisionId: 'ID!' },
      { ...values, decisionId: decision.id },
      'id state',
    )
  return decision
}

export const runAgentRound = (parent, p) =>
  mutate(
    'studyProgram',
    {
      parent: 'ID!',
      program: 'String!',
      proposal: 'String!',
      review: 'Boolean!',
      agents: 'Boolean!',
    },
    {
      parent,
      program: p.program,
      proposal: p.digest,
      review: true,
      agents: true,
    },
  )

export async function command(input, write = false) {
  const [a, b, c, ...rest] = input
    .trim()
    .replace(/^indra\s+/, '')
    .split(/\s+/)
  if (a === 'help' || !a)
    return [
      'brief',
      'search <question>',
      'datasets <model or grid>',
      'learning',
      'agenda',
      'library <study ID>',
      'interpret <study ID>',

      'climateclaw status',
      'screen I1',
      'screen tree',
      'screen network',
      'screen graph/R2',
      'bundle show',
      'agent ls',
      'agent show reviewer',
      'agent status A1',
      'artifact ls',
      'hyp tree I1',
      'hub search ICON',
      'gate ls',
      'compute ls',
      'logs R2',
      'evidence R2',
      ...(write
        ? [
            'papers <masks|mean|members> (queries Crossref)',
            'round <study ID> <proposal digest> (uses hosted agents)',
            'agent ask reviewer I1 <question>',
            'auto I1 Review R2',
            'decompose R2',
            'connect',
            'connect config',
            'component run review I1 R2',
            'component run simplify I1 2',
            'bundle check',
            'bundle activate <digest>',
            'bundle restore <digest>',
            'agent stop A1',
            'thread new <question>',
            'hyp branch H2 <claim>',
            'plan T3',
            'gate approve P3 <digest>',
            'gate deny P3 <digest>',
            'replay R2',
            'q <graphql>',
          ]
        : []),
    ]
  if (a === 'datasets')
    return (
      await gql('query($q:String!){datasets(question:$q)}', {
        q: [b, c, ...rest].filter(Boolean).join(' '),
      })
    ).datasets
  if (a === 'search' && b)
    return (
      await gql('query($q:String!){searchSources(question:$q)}', {
        q: [b, c, ...rest].filter(Boolean).join(' '),
      })
    ).searchSources
  if (a === 'agenda' && !b)
    return (await gql('{researchAgenda}')).researchAgenda
  if (a === 'interpret' && b && !c)
    return (await command('library ' + b)).interpretation
  if (a === 'library' && b && !c)
    return (await gql('query($id:ID!){studyLibrary(id:$id)}', { id: b }))
      .studyLibrary
  if (a === 'round' && write && b && c && !rest.length) {
    const p = (await command('library ' + b)).family.proposal
    if (!p?.prediction || p.digest !== c)
      throw Error('Choose the current forecast digest from library ' + b)
    return runAgentRound(b, p)
  }
  if (a === 'papers' && b && !c && write)
    return (
      await gql('query($topic:String!){literatureSearch(topic:$topic)}', {
        topic: b,
      })
    ).literatureSearch
  if (a === 'learning') return (await gql('{sourceLibrary}')).sourceLibrary
  if (a === 'decompose' && write && b)
    return decompose(b, (await screen('tree')).revision)
  if (a === 'auto' && write && b && c) return auto(b, [c, ...rest].join(' '))
  if (a === 'screen') return screen(b || 'I1')
  if (a === 'bundle' && b === 'show') return (await gql('{bundle}')).bundle
  if (a === 'bundle' && write) return manage(b, c)
  if (a === 'component' && b === 'run' && write) {
    const bundle = (await gql('{bundle}')).bundle
    const [threadId, source] = rest
    if (!source) throw Error('Select a run ID or zero-based message index')
    return invoke(
      bundle,
      c,
      threadId,
      source.startsWith('R')
        ? { runId: source }
        : { sourceIndex: Number(source) },
    )
  }
  if (a === 'q' && write) return gql([b, c, ...rest].join(' '))
  if (a === 'agent' && b === 'ask' && write) {
    if (!rest[0] || rest.length < 2)
      throw Error('Use agent ask <role> <thread> <question>')
    return mutate(
      'askAgent',
      { id: 'ID!', role: 'ID!', text: 'String!' },
      { id: rest[0], role: c, text: rest.slice(1).join(' ') },
      'id role threadId state evidence',
    )
  }
  if (a === 'agent' && b === 'stop' && write)
    return mutate('stopAgent', { id: 'ID!' }, { id: c }, 'id state')
  if (a === 'thread' && b === 'new' && write) {
    const question = [c, ...rest].join(' ')
    const { threadId } = await auto(null, question)
    return { id: threadId, question }
  }
  if (a === 'plan' && write) return plan(b)
  if (a === 'replay' && write) return replay(b)
  if (a === 'hub' && b === 'search')
    return (
      await gql('query($q:String!){discover(query:$q){id purpose kind}}', {
        q: [c, ...rest].join(' ').trim(),
      })
    ).discover
  const d = await snapshot(),
    runs = d.threads.flatMap(allRuns)
  if (a === 'agent' && b === 'ls') {
    const { roles, ready, missing, model } = d.runtime
    return {
      ready,
      missing,
      model,
      roles: roles.map(({ id, description, revision }) => ({
        id,
        description,
        revision,
      })),
    }
  }
  if (a === 'agent' && b === 'show')
    return d.runtime.roles.find((x) => x.id === c) ?? 'Unknown role'
  if (a === 'agent' && b === 'status') {
    const job = d.turns.find((x) => x.id === c)
    if (!job) return 'Unknown turn'
    const reply = job.discussionId
      ? d.discussions
          .find((x) => x.id === job.discussionId)
          ?.replies.find((m) => m.turn === job.id)
      : d.threads
          .find((t) => t.id === job.threadId)
          ?.messages.find((m) => m.turn === job.id)
    return { ...job, text: reply?.text }
  }
  if (a === 'artifact' && b === 'ls')
    return d.drafts.map((d) => ({
      id: d.id,
      title: d.title,
      thread: d.threadId,
      revision: d.versions.length,
    }))
  if (a === 'orx' && b === 'status')
    return (
      d.federation.proof ??
      'No verified local replay. Run node scripts/orx-replay.mjs from the repository root.'
    )
  if (a === 'climateclaw' && b === 'status')
    return (
      d.federation.climateClaw ??
      'No client receipt. Run ./scripts/check-climateclaw.sh from the repository root.'
    )
  if (a === 'brief')
    return d.threads.map((t) => ({
      id: t.id,
      question: t.question,
      latest: t.messages.at(-1)?.text,
      waiting: allRuns(t)
        .filter((r) => r.state === 'NEEDS_APPROVAL')
        .map((r) => r.estimate.id),
    }))
  if (a === 'hyp' && b === 'tree')
    return (
      d.threads
        .find((t) => t.id === (c || 'I1'))
        ?.hypotheses.map((h) => ({
          id: h.id,
          parent: h.parentId,
          claim: h.claim,
          test: h.tests[0].id,
          runs: h.tests[0].runs.map((r) => r.id),
        })) || []
    )
  if (a === 'hyp' && b === 'branch' && write) {
    const t = d.threads.find((t) => t.hypotheses.some((h) => h.id === c))
    if (!t) throw Error('Unknown parent')
    return mutate(
      'branch',
      { id: 'ID!', parentId: 'ID!', claim: 'String!', mode: 'Mode!' },
      { id: t.id, parentId: c, claim: rest.join(' '), mode: 'EXPLORATORY' },
      'id tests {id}',
    )
  }
  if (a === 'gate' && b === 'ls')
    return runs
      .filter((r) => r.state === 'NEEDS_APPROVAL')
      .map((r) => ({
        run: r.id,
        ...r.estimate,
        planDigest: r.planDigest,
        ...r.parameters,
      }))
  if (a === 'gate' && ['approve', 'deny'].includes(b) && write) {
    const r = runs.find((r) => r.estimate.id === c)
    if (!r || rest[0] !== r.planDigest)
      throw Error('Inspect gate ls and supply the full matching plan digest')
    return decide(r, b === 'approve')
  }
  if (a === 'compute' && b === 'ls')
    return runs.map((r) => ({ id: r.id, state: r.state, claim: r.claim }))
  if (a === 'logs') return d.activity.filter((e) => !b || e.subjectId === b)
  if (a === 'evidence')
    return (
      runs.find((r) => r.id === b)?.receipt || 'No completed run by that ID.'
    )
  throw Error('Use help to see the available commands.')
}

export const screen = async (target) =>
  /^I[0-9]+$/.test(target)
    ? (await gql('query($id:ID!){screen(threadId:$id)}', { id: target })).screen
    : (
        await gql('query($route:String!){screen(route:$route)}', {
          route: target,
        })
      ).screen
export const manage = (action, digest) =>
  mutate(
    'manageBundle',
    { action: 'String!', digest: 'String' },
    { action, digest },
  )
export const invoke = (bundle, id, threadId, input) =>
  mutate(
    'invokeComponent',
    {
      id: 'ID!',
      threadId: 'ID!',
      sourceIndex: 'Int',
      runId: 'ID',
      digest: 'String!',
      discussionId: 'ID',
    },
    { id, threadId, digest: bundle.digest, ...input },
    'id role state threadId component bundleDigest',
  )

export const auto = (id, text, capability) =>
  mutate(
    'askDesk',
    { id: 'ID', text: 'String!', capability: 'String' },
    { id, text, capability },
  )
export const decompose = (runId, digest) =>
  mutate('decompose', { runId: 'ID!', digest: 'String!' }, { runId, digest })
