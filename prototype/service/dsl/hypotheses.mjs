// Generate only from completed scalar receipts. No candidate rows or executable
// source supplied by a user enter the search. Emit Shunya terms and calculate
// their expected values independently for the pre-measurement kernel check.
function contest(question, sources, build) {
  const inputs = sources.map(({ study, selected }) => ({ study, selected }))
  const args = inputs.map(({ selected }, i) => ({
    code: 'x' + i,
    value: selected,
  }))
  const term = (op, a, b, value) => ({
    code: '(' + op + ' ' + a.code + ' ' + b.code + ')',
    value,
  })
  const add = (a, b) => term('add', a, b, a.value + b.value)
  const sub = (a, b) => term('sub', a, b, a.value - b.value)
  const mean = (a, b) =>
    term('mul', add(a, b), { code: '0.5' }, (a.value + b.value) / 2)
  const params = args.map((x) => x.code + ':float').join(' ')
  const models = build(args, { add, sub, mean }).map(([label, expr]) => ({
    label,
    program: '(lambda (' + params + ') ' + expr.code + ')',
    days: expr.value,
  }))
  if (models.some((m) => m.days < 0 || m.days > 32)) return
  const separation = Math.abs(models[0].days - models[1].days)
  // A qualifying count is an integer. Allow either nearest integer in a tie.
  // Skip comparisons whose two acceptance intervals overlap.
  if (separation <= 1) return
  return { question, inputs, models, separation, tolerance: 0.5 }
}

export function contrastQuestion(base, anchor, paired, change) {
  return contest(
    'Does the change in qualifying days repeat when ' + change + '?',
    [base, anchor, paired],
    ([x, a, b], { add, sub }) => [
      ['Same change', add(x, sub(b, a))],
      ['No change', x],
    ],
  )
}

// Application scope: a common temperature cutoff and one aggregation grid.
// Match bracketing thresholds exactly. A partial rectangle cannot supply a
// cross-grid midpoint residual. A missing midpoint is never training data.
function series(f) {
  if (!f.filter) return
  const grid = f.slots.findIndex((s) => s.kind === 'zoom')
  const temp = f.slots.findIndex((s) => s.kind === 'K')
  if (
    grid < 0 ||
    temp < 0 ||
    f.slots.filter((s) => s.kind === 'zoom').length !== 1
  )
    return
  const rows = f.members.slice(-32)
  if (
    f.members.some((m) =>
      m.values.some((v, i) => i !== grid && v !== m.values[temp]),
    )
  )
    return
  const grids = [...new Set(f.members.map((m) => m.values[grid]))]
  return { grid, temp, rows, grids }
}

// A strict interior maximum or minimum contradicts monotonicity in either
// direction. Retain the witnesses even when later studies subdivide the range.
export function turningPoints(f) {
  const data = series(f)
  if (!data) return []
  const { grid, temp, grids } = data
  const results = []
  for (const z of grids) {
    const line = f.members
      .filter((m) => m.values[grid] === z)
      .sort((a, b) => a.values[temp] - b.values[temp])
    const runs = line.filter(
      (m, i) => !i || m.selected !== line[i - 1].selected,
    )
    for (let i = 2; i < runs.length; i++) {
      const [a, b, c] = runs.slice(i - 2, i + 1)
      if ((b.selected - a.selected) * (c.selected - b.selected) >= 0) continue
      const points = [a, b, c].map((m) => ({
        study: m.study,
        kelvin: m.values[temp],
        days: m.selected,
      }))
      const summary =
        'On z' +
        z +
        ', ' +
        points
          .map(
            (p) =>
              p.kelvin +
              ' K selected ' +
              p.days +
              ' ' +
              (p.days === 1 ? 'day' : 'days') +
              ' (' +
              p.study +
              ')',
          )
          .join(', ') +
        '. The count reverses direction as the cutoff rises. A monotone response cannot fit these three counts.'
      results.push({ grid: z, summary, points })
      break
    }
  }
  return results
}

export function midpointQuestions(f) {
  const data = series(f)
  if (!data) return []
  const { grid, temp, rows, grids } = data
  const options = []
  const rejected = f.scores.some(
    (x) =>
      x.challenge?.rule === 'shared-offset' &&
      x.outcomes[1].error > x.outcomes[0].error &&
      !x.outcomes[1].within,
  )
  for (const z of grids) {
    const line = rows
      .filter((m) => m.values[grid] === z)
      .sort((a, b) => a.values[temp] - b.values[temp])
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1],
        b = line[i]
      const low = a.values[temp],
        high = b.values[temp]
      const mid = (Math.round(low * 1e6) + Math.round(high * 1e6)) / 2e6
      if (Number(mid.toFixed(6)) !== mid) continue
      const at = (g, k) => a.values.map((_, j) => (j === grid ? g : k))
      const values = at(z, mid)
      if (f.points.has(JSON.stringify(values))) continue
      const setting = 'at ' + mid + ' K on z' + z
      const reason =
        a.study +
        ' and ' +
        b.study +
        ' selected ' +
        a.selected +
        ' and ' +
        b.selected +
        ' days at ' +
        low +
        ' and ' +
        high +
        ' K on z' +
        z +
        '.'
      const local = contest(
        'Does the qualifying count ' +
          setting +
          ' follow a straight line or stay at the lower cutoff’s count?',
        [a, b],
        ([x, y], { mean }) => [
          ['Linear midpoint', mean(x, y)],
          ['Lower cutoff persists', x],
        ],
      )
      if (local)
        options.push({
          values,
          a,
          b,
          reason,
          challenge: { ...local, rule: 'local' },
        })
      if (rejected) continue
      for (const g of grids) {
        if (g === z) continue
        const [c, d, e] = [low, mid, high].map((k) =>
          f.points.get(JSON.stringify(at(g, k))),
        )
        if (!c || !d || !e) continue
        const offset = d.selected - (c.selected + e.selected) / 2
        const shared = contest(
          'Does the qualifying count ' +
            setting +
            ' deviate from a straight line by the same amount as on z' +
            g +
            '?',
          [a, b, c, d, e],
          ([x, y, l, m, h], { mean, add, sub }) => [
            ['Linear midpoint', mean(x, y)],
            ['Same offset as z' + g, add(mean(x, y), sub(m, mean(l, h)))],
          ],
        )
        if (shared)
          options.push({
            values,
            a,
            b,
            reason:
              reason +
              ' On z' +
              g +
              ', ' +
              d.study +
              ' selected ' +
              d.selected +
              ' days, ' +
              Math.abs(offset) +
              (offset < 0 ? ' below' : ' above') +
              ' the midpoint of ' +
              c.study +
              ' and ' +
              e.study +
              '.',
            challenge: { ...shared, rule: 'shared-offset' },
          })
      }
    }
  }
  // Prefer a matched second grid, then the most distinguishable predictions.
  return options.sort(
    (a, b) =>
      Number(b.challenge.rule === 'shared-offset') -
        Number(a.challenge.rule === 'shared-offset') ||
      b.challenge.separation - a.challenge.separation,
  )
}

export function outcomes(challenge, actual) {
  return challenge.models.map(({ label, days }) => {
    const error = Math.abs(days - actual)
    return { label, days, error, within: error <= challenge.tolerance }
  })
}
