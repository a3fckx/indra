// Only deterministic code renders measured numbers and chooses valid settings.
// OpenCode ranks a bounded set of next actions for the pilot.
export function guide(role, runs) {
  if (!runs.length || role === 'explainer') return ''
  if (role === 'reviewer')
    return 'Selection task. Which measurements should the review cover? Return exactly one keyword. BOTH for comparing quantities or all results, FAILED for a question about rejected substitutions, MEAN for mean only, AREA for hot area only. No other text.'
  return 'Selection task. Choose a single follow-up for this request. Return only one keyword. ORDER for thresholding fine cells before averaging, FINER to compare a different supported zoom, WINDOW to test a different time slice. Prefer ORDER when a hot area test fails. No other text.'
}
function describe(p) {
  return p.metric === 'mean'
    ? 'Global mean temperature'
    : p.metric === 'area'
      ? 'Area above ' + p.threshold + ' K after averaging'
      : 'Area above ' + p.threshold + ' K with thresholding first'
}
function summary(r) {
  const p = r.parameters
  return (
    r.id +
    ' · ' +
    describe(p) +
    ' at zoom ' +
    p.zoom +
    ' — ' +
    r.passed +
    ' of ' +
    r.total +
    ' days passed (tolerance ' +
    p.tolerance +
    (p.metric === 'mean'
      ? ' K'
      : p.tolerance === 1
        ? ' percentage point'
        : ' percentage points') +
    '). ' +
    (r.passed === r.total
      ? 'Within tolerance for this sample.'
      : 'Rejected for this sample.')
  )
}
export function render(job, runs, answer) {
  if (!job.selection || !runs.length) return { text: answer }
  const code = answer
    .trim()
    .replace(/^[*_`"']+|[.*_`"']+$/g, '')
    .toUpperCase()
    .split(/\s+/)[0]
  const failed = (r) => r.verdict === 'OUTSIDE_TOLERANCE'
  if (job.role === 'reviewer') {
    const choices = {
      ...Object.fromEntries(runs.map((r) => [r.id, [r]])),
      BOTH: runs,
      MEAN: runs.filter((r) => r.parameters.metric === 'mean'),
      AREA: runs.filter((r) => r.parameters.metric !== 'mean'),
      FAILED: runs.filter(failed),
    }
    const selected =
      Object.hasOwn(choices, code) && choices[code].length
        ? choices[code]
        : null
    const requested = runs.filter((r) =>
      new RegExp('\\b' + r.id + '\\b', 'i').test(job.request),
    )
    const rows = requested.length ? requested : (selected ?? runs)
    const decision = requested.length
      ? 'Named runs'
      : selected
        ? 'OpenCode selection · ' + code
        : 'No matching selection · all runs'
    const caution = rows.some(
      (r) => failed(r) && r.parameters.metric === 'area',
    )
      ? 'Averaging can hide hot cells. Keep the finer field for this quantity.'
      : 'These checks apply only to this simulation.'
    return {
      text:
        rows.map(summary).join('\n') +
        '\n\n' +
        caution +
        '\n' +
        decision +
        ' · Results from Indra receipts.',
    }
  }
  const baseline =
    runs.findLast((r) => failed(r) && r.parameters.metric === 'area') ??
    runs.at(-1)
  const p = { ...baseline.parameters }
  const action =
    code === 'ORDER' && p.metric === 'area'
      ? 'ORDER'
      : code === 'FINER' && p.zoom < 2
        ? 'FINER'
        : code === 'WINDOW'
          ? 'WINDOW'
          : null
  const change = action ?? (p.metric === 'area' ? 'ORDER' : 'WINDOW')
  let description
  if (change === 'ORDER') {
    p.metric = 'first'
    description =
      'Count each fine cell above ' +
      p.threshold +
      ' K before averaging. Agreement is expected by construction and still requires the fine field.'
  } else if (change === 'FINER') {
    p.zoom += 1
    description =
      'Move the test grid to zoom ' +
      p.zoom +
      ' while retaining zoom 3 as the reference.'
  } else {
    p.window = p.window === 'summer' ? 'winter' : 'summer'
    description =
      'Restrict the comparison to the ' +
      (p.window === 'summer' ? 'July–August' : 'January–February') +
      ' sample. This reuses existing dates.'
  }
  return {
    plan: p,
    text:
      'Proposed test from ' +
      baseline.id +
      ' · ' +
      (action ? 'OpenCode selection' : 'Indra fallback') +
      '\n' +
      description +
      '\nPrediction: every day meets the original tolerance of ' +
      p.tolerance +
      (p.metric === 'mean'
        ? ' K'
        : p.tolerance === 1
          ? ' percentage point'
          : ' percentage points') +
      '. One miss rejects the prediction. No calculation has started.',
  }
}
