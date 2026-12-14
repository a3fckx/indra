// OpenCode chooses a composition. All data and UI come from the local registry.
const layouts = {
  CHART: ['verdict', 'series'],
  TABLE: ['verdict', 'rows'],
  SUMMARY: ['verdict', 'method'],
}
export function panelGuide(preferred) {
  return (
    'Selection task. Design the requested evidence panel. Return exactly one keyword. CHART for a plot or trend, TABLE for individual dates or records, SUMMARY for scope and method, DEFAULT for the reviewed preference (' +
    (preferred || 'CHART') +
    '). No other text.'
  )
}
export function composePanel(job, run, answer) {
  if (
    !run?.receipt ||
    run.id !== job.sourceRun ||
    !job.evidence.includes(run.id)
  )
    throw Error('Panel needs a pinned run in this thread')
  const choice =
    job.automatic && job.preference
      ? 'DEFAULT'
      : answer.trim().toUpperCase().replace(/[.]+$/, '')
  const fallback = job.preference || 'CHART'
  const layout = Object.hasOwn(layouts, choice) ? choice : fallback
  if (!Object.hasOwn(layouts, layout)) throw Error('Unknown panel')
  return {
    runId: run.id,
    output: run.receipt.outputs[0].sha256,
    layout,
    blocks: layouts[layout],
    origin:
      choice === 'DEFAULT'
        ? job.preference
          ? 'Reviewed preference'
          : 'Default'
        : Object.hasOwn(layouts, choice)
          ? 'OpenCode'
          : 'Local fallback',
  }
}
export function preference(state, run) {
  return state.panelReviews.findLast(
    (x) => x.threadId === run.threadId && x.metric === run.parameters.metric,
  )?.layout
}
export function review(run, layout, text) {
  if (!run.receipt || !Object.hasOwn(layouts, layout))
    throw Error('Choose a completed result and a valid layout')
  return {
    runId: run.id,
    threadId: run.threadId,
    metric: run.parameters.metric,
    output: run.receipt.outputs[0].sha256,
    layout,
    text,
    at: new Date().toISOString(),
  }
}
