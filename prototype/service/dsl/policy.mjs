import { hash } from '../science.mjs'

// Logged feedback adaptation of Delightful Policy Gradient, algorithm 1.
// Each history suffix has its own categorical logits, including the empty
// suffix shared across all contexts. No shared model or mutable global state.
export function policy(actions, order = 2) {
  if (
    !actions.length ||
    new Set(actions).size !== actions.length ||
    ![0, 1, 2].includes(order)
  )
    throw Error('Invalid policy')
  const rows = new Map()
  let history = [],
    last = null
  function keys(past) {
    return Array.from({ length: 1 + Math.min(past.length, order) }, (_, i) =>
      JSON.stringify(i ? past.slice(-i) : []),
    )
  }
  function predict(past = history) {
    const contexts = keys(past)
    const logits = actions.map((_, i) =>
      contexts.reduce((sum, key) => sum + (rows.get(key)?.[i] ?? 0), 0),
    )
    const max = Math.max(...logits)
    const weights = logits.map((x) => Math.exp(x - max))
    const total = weights.reduce((a, b) => a + b)
    return Object.fromEntries(actions.map((a, i) => [a, weights[i] / total]))
  }
  function observe(action, advantage, token = action) {
    if (
      !actions.includes(action) ||
      !Number.isFinite(advantage) ||
      Math.abs(advantage) > 1
    )
      throw Error('Invalid policy feedback')
    const p = predict(),
      contexts = keys(history)
    const surprise = -Math.log(Math.max(Number.MIN_VALUE, p[action]))
    const gate = 1 / (1 + Math.exp(-advantage * surprise))
    const step = (0.5 * advantage * gate) / contexts.length
    for (const key of contexts) {
      const row = rows.get(key) ?? actions.map(() => 0)
      rows.set(
        key,
        actions.map((a, i) => row[i] + step * (Number(a === action) - p[a])),
      )
    }
    last = { action, advantage, prior: p[action], gate, context: history }
    history = order ? [...history, token].slice(-order) : []
  }
  return {
    predict,
    observe,
    snapshot: () => ({ probabilities: predict(), history, last }),
  }
}

const comparison = {
  version: 'indra.policy/1',
  order: 2,
  rate: 0.5,
  temperature: 1,
  days: 32,
  loss: 'absolute',
  decision: 'mixture',
}
export function forecastPolicy(scores) {
  const model = policy(['estimate', 'baseline'])
  const trials = scores.map(
    ({ study, selected, baseline, actual, policy: registered }) => {
      const weight = model.predict().estimate
      const predicted = weight * selected + (1 - weight) * baseline
      const estimate = Math.abs(actual - selected),
        reference = Math.abs(actual - baseline)
      const delta = reference - estimate
      model.observe(
        'estimate',
        delta / comparison.days,
        delta > 0 ? 'win' : delta < 0 ? 'loss' : 'tie',
      )
      return {
        study,
        ...(registered ? { registered: registered.days } : {}),
        weight,
        predicted,
        actual,
        estimate,
        baseline: reference,
        equal: Math.abs((selected + baseline) / 2 - actual),
        mixture: Math.abs(predicted - actual),
      }
    },
  )
  function errors(rows) {
    if (!rows.length) return null
    const mean = (key) => rows.reduce((s, t) => s + t[key], 0) / rows.length
    return {
      mixture: mean('mixture'),
      estimate: mean('estimate'),
      baseline: mean('baseline'),
      equal: mean('equal'),
    }
  }
  const forward = trials
    .filter((t) => t.registered !== undefined)
    .map((t) => ({ ...t, mixture: Math.abs(t.registered - t.actual) }))
  return {
    plan: hash(comparison),
    trials,
    mae: errors(trials),
    forward: { count: forward.length, mae: errors(forward) },
    ...model.snapshot(),
  }
}

// This program is generated entirely by the host. The agents still submit
// expressions from the restricted count grammar without arbitrary literals.
export function freezePolicy(scores, { selected, baseline }) {
  const { plan, probabilities } = forecastPolicy(scores)
  const weight = probabilities.estimate
  const literal = (x) => (Number.isInteger(x) ? x + '.0' : String(x))
  return {
    plan,
    history: hash(
      scores.map((s) => [s.study, s.selected, s.baseline, s.actual]),
    ),
    weight,
    program:
      '(lambda (x0:float x1:float) (add (mul x0 ' +
      literal(weight) +
      ') (mul x1 ' +
      literal(1 - weight) +
      ')))',
    days: weight * selected + (1 - weight) * baseline,
  }
}
