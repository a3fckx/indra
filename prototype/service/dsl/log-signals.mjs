// Shared fixed vocabulary. Only the browser sees the source file.
export const signals = {
  restart: [
    'Restart',
    'Does a shift in the series coincide with the restart boundary?',
    /\b(?:restarted|restarting|restart from|resuming from checkpoint)\b/i,
  ],
  invalid: [
    'Invalid values',
    'Which fields first contain non-finite values, and do those dates enter the comparison?',
    /\b(?:NaN|non[- ]finite|floating point exception)\b/i,
  ],
  convergence: [
    'Convergence',
    'Does the result persist after excluding steps with convergence warnings?',
    /\b(?:did not converge|failed to converge|non[- ]convergence)\b/i,
  ],
  missing: [
    'Missing output',
    'Do the compared series cover the same dates after missing records are removed?',
    /\bmissing (?:records?|time ?steps?|output)\b/i,
  ],
  stopped: [
    'Early stop',
    'Does the archive cover the full study window before the job stopped?',
    /\b(?:out of memory|time limit exceeded|walltime exceeded)\b/i,
  ],
}
export function scanLog(text) {
  const hits = new Map()
  let line = 0
  for (const entry of text.split(/\r\n?|\n/)) {
    line++
    for (const [kind, [, , pattern]] of Object.entries(signals)) {
      if (!pattern.test(entry)) continue
      if (!hits.has(kind)) hits.set(kind, { kind, line, count: 0 })
      hits.get(kind).count++
    }
  }
  return [...hits.values()]
}
