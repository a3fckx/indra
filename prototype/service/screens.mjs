import { catalog, tree } from './commons.mjs'
// A public shape for the local pilot. Only expose ids, counts, actions and outcomes.
export function inspect({ threadId, route }, state, version, investigation) {
  if (threadId != null && route != null)
    throw Error('Choose a thread or a route')
  if (threadId != null) return investigation(threadId)
  const words = typeof route === 'string' ? route.split('/') : []
  const [page, id, tab, focus] = words
  if (
    !page ||
    words.length > 4 ||
    !words.every((w) => /^[a-zA-Z0-9_.-]+$/.test(w))
  )
    throw Error('Unknown screen')
  if (page === 'thread') {
    if (
      !/^I\d+$/.test(id) ||
      (tab &&
        !['thread', 'tree', 'notebook', 'files', 'evidence', 'cli'].includes(
          tab,
        ))
    )
      throw Error('Unknown investigation')
    const record = investigation(id)
    if (!tab) return record
    if (
      focus &&
      !(
        (tab === 'thread' &&
          ((/^\d+$/.test(focus) && Number(focus) < record.messages) ||
            version.roles.some((r) => 'role-' + r.id === focus) ||
            state.discussions.some(
              (d) => d.id === focus && d.threadId === id,
            ))) ||
        (tab === 'evidence' && record.runs.some((r) => r.id === focus))
      )
    )
      throw Error('Unknown screen focus')
    return {
      ...record,
      address: record.address + '/' + words.slice(2).join('/'),
      view: tab,
      focus,
    }
  }
  const sections = {
    desk: ['chat','notebook','commons'],
    tree: [],
    today: [],
    everything: state.threads.map((t) => t.id),
    agents: ['connect','cluster'],
    graph: runsForGraph(state),
    network: Object.keys(state.network?.cards || {}),
    tasks: [],
    threads: [],
    compute: [],
    journal: [],
    people: [],
    org: [],
    atlas: [],
    benchmark: [],
    library: ['notes', 'artifacts', 'code', 'bundles'],
    project: ['ask', 'agents', 'findings', 'skills', 'directory', 'models'],
    article: ['0', '1', '2'],
    hub: [...state.profiles.map((p) => p.id), ...catalog().map((c) => c.id)],
  }
  if (
    !Object.hasOwn(sections, page) ||
    tab ||
    (id && !sections[page].includes(id))
  )
    throw Error('Unknown screen')
  const runs = state.threads.flatMap((t) =>
    t.hypotheses.flatMap((h) => h.tests.flatMap((test) => test.runs)),
  )
  const header = {
    address: 'indra://phi9/indra-pilot/' + route,
    revision: version.digest,
    route,
  }
  if (page === 'tree') return { ...header, nodes: tree(state) }
  if (page === 'hub')
    return {
      ...header,
      views: sections.hub.length,
      resources: catalog()
        .filter((c) => !id || c.id === id)
        .map(({ id, repo, revision, kind, license }) => ({
          id,
          kind,
          repo,
          revision,
          license,
          pinned: state.pins.some((p) => p.id === id),
        })),
    }
  if (['network', 'agents', 'everything', 'graph'].includes(page))
    return {
      ...header,
      providers: Object.values(state.network.cards)
        .filter((c) => !id || page !== 'network' || c.id === id)
        .map((c) => ({
          id: c.id,
          skill: c.skill.name,
          revision: c.revision,
          blocks: c.blocks,
          enabled: !state.network.off.includes(c.id),
        })),
      checks: state.network.jobs
        .filter(
          (j) =>
            !id ||
            (page === 'graph'
              ? j.runId === id
              : page === 'network'
                ? j.org === id
                : true),
        )
        .slice(-16)
        .map(({ id, org, runId, state }) => ({ id, org, runId, state })),
      runs: runs
        .filter(
          (r) =>
            !id ||
            (page === 'graph'
              ? r.id === id
              : page === 'everything'
                ? r.threadId === id
                : true),
        )
        .map(({ id, state, passed, total }) => ({ id, state, passed, total })),
    }
  if (page === 'library') {
    if (id === 'bundles' || id === 'code')
      return {
        ...header,
        plugin: version.plugin,
        actions: version.bindings.map(
          ({ id, role, input, output, component }) => ({
            id,
            role,
            input,
            output,
            component,
          }),
        ),
      }
    if (id === 'artifacts')
      return {
        ...header,
        artifacts: state.drafts.map((d) => ({
          id: d.id,
          revision: d.versions.length,
        })),
      }
    return { ...header, personalNotes: 'Browser only' }
  }
  if (page === 'tasks' || page === 'today' || page === 'compute')
    return {
      ...header,
      paused: state.paused,
      needsApproval: runs
        .filter((r) => r.state === 'NEEDS_APPROVAL')
        .map((r) => r.id),
      computing: runs
        .filter((r) => ['QUEUED', 'RUNNING'].includes(r.state))
        .map((r) => r.id),
      tasks: state.discussions
        .filter((d) => d.task && !d.resolved)
        .map((d) => d.id),
      agents: state.turns.map(({ id, role, state, threadId }) => ({
        id,
        role,
        state,
        threadId,
      })),
      watching: 'Local component and role files',
    }
  if (page === 'project' || page === 'threads')
    return {
      ...header,
      chats: state.threads.map((t) => ({
        id: t.id,
        messages: t.messages.length,
        hypotheses: t.hypotheses.length,
      })),
    }
  return {
    ...header,
    views: page === 'hub' ? sections[page].length : sections[page],
  }
}

function runsForGraph(state) {
  return state.threads.flatMap((t) =>
    t.hypotheses.flatMap((h) =>
      h.tests.flatMap((test) =>
        test.runs.filter((r) => r.receipt).map((r) => r.id),
      ),
    ),
  )
}
