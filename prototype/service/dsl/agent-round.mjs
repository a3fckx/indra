import { forecastPolicy } from './policy.mjs'
// Each specialist proposes one count expression against the same frozen archive
// inputs. Only the host can bind variables, select the study, or set tolerance.
import { hash } from '../science.mjs'

const roles = { scientist: 'Scientist', skeptic: 'Skeptic' }
export const forecastInstructions = {
  scientist:
    'Ask a specific question about how the changed setting affects selection. Predict the count from the supplied evidence. Explain the proposed relationship.',
  skeptic:
    'Ask a question that challenges the trend assumption. Construct a conservative rival forecast sensitive to selection or scale.',
}
export const forecastGrammar =
  'Return null to abstain or a single JSON object with exactly three keys. Example shape {"question":"Will the count persist?","hypothesis":"Selection may be insensitive to the change.","expression":"x0"}. Use your own question and expression. Write one short question ending in ? and a tentative hypothesis, each under 240 characters. Expression is JSON, either an available variable like "x0" or [operator,left,right] with operator "mean", "add", "sub", "min" or "max". For example ["mean","x0","x1"] needs both variables. Nest at most three operations deep. No constants or source code. Predict days selected by the where clause, not how many pass the test. The host rejects predictions outside 0 to 32 and scores absolute error with half a day tolerance.'

export function forecastPacket(agent, search) {
  const { feedback, ...evidence } = search.forecasting
  return {
    phase: 'forecast',
    task: forecastInstructions[agent],
    ...evidence,
    previous: feedback[agent],
    response: forecastGrammar,
  }
}

// No agent text is passed to a language parser. Emit a closed set of
// Shunya primitives from a bounded tree and independently evaluate each node.
export function compileCount(tree, inputs) {
  function visit(x, depth) {
    if (typeof x === 'string' && /^x[0-4]$/.test(x) && inputs[Number(x[1])])
      return { code: x, value: inputs[Number(x[1])].selected }
    if (
      depth >= 3 ||
      !Array.isArray(x) ||
      x.length !== 3 ||
      !['mean', 'add', 'sub', 'max', 'min'].includes(x[0])
    )
      throw Error('Invalid count expression')
    const [op, l, r] = x
    const a = visit(l, depth + 1),
      b = visit(r, depth + 1)
    const args = a.code + ' ' + b.code
    const value = {
      mean: (a.value + b.value) / 2,
      add: a.value + b.value,
      sub: a.value - b.value,
      min: Math.min(a.value, b.value),
      max: Math.max(a.value, b.value),
    }[op]
    return {
      code:
        op === 'mean'
          ? '(mul (add ' + args + ') 0.5)'
          : '(' + op + ' ' + args + ')',
      value,
    }
  }
  const { code, value } = visit(tree, 0)
  if (!Number.isFinite(value) || value < 0 || value > 32)
    throw Error('Invalid count forecast')
  const params = inputs.map((_, i) => 'x' + i + ':float').join(' ')
  return { program: '(lambda (' + params + ') ' + code + ')', days: value }
}

export function forecastPlan(study, family, version) {
  const proposal = study.induction
  const pred = proposal.prediction
  const members = family.members
  const byStudy = new Map(members.map((m) => [m.study, m]))
  function settings(id) {
    const m = byStudy.get(id)
    if (!m) throw Error('Missing forecast evidence')
    return Object.fromEntries(
      family.slots.map((s, j) => [
        s.name,
        s.kind === 'zoom' ? 'z' + m.values[j] : m.values[j] + 'K',
      ]),
    )
  }
  const inputs = (pred.challenge?.inputs ?? members.slice(-5)).map(
    ({ study, selected }, i) => {
      if (byStudy.get(study)?.selected !== selected)
        throw Error('Missing forecast evidence')
      return { variable: 'x' + i, study, selected, settings: settings(study) }
    },
  )
  const feedback = {}
  for (const agent of Object.keys(roles)) {
    feedback[agent] = family.scores
      .filter((s) => s.challenge?.models.some((x) => x.agent === agent))
      .slice(-4)
      .map((s) => {
        const m = s.challenge?.models.find((x) => x.agent === agent)
        return {
          study: s.study,
          settings: settings(s.study),
          expression: m.expression,
          inputs: s.challenge.inputs.map((x) => ({
            days: x.selected,
            settings: settings(x.study),
          })),
          predicted: m.days,
          actual: s.actual,
          error: Math.abs(m.days - s.actual),
          baselineError: s.baselineError,
        }
      })
  }
  const learned = forecastPolicy(family.scores)
  const forecasting = {
    reading: family.reading,
    ...(learned.mae
      ? {
          pastPerformance: {
            plan: learned.plan,
            trials: learned.trials.length,
            meanAbsoluteErrorDays: learned.mae,
            baselineWeight: learned.probabilities.baseline,
            guidance:
              'Use these past errors to challenge your assumption. The weight compares prior estimates with persistence. It is not a measured outcome or a target.',
          },
        }
      : {}),
    program: proposal.program,
    inputs,
    feedback,
    baseline: pred.baseline,
    scope:
      'Previously examined 32-day ICON window. The new setting has not been measured in this study family.',
  }
  const plan = {
    study: study.id,
    question: 'Predict selection before measurement',
    forecasting,
    version,
    observations: inputs.map(
      (x) => x.study + ' selected ' + x.selected + ' days.',
    ),
    hits: inputs.map((x) => ({
      title: x.study,
      quote: JSON.stringify(x.settings),
      digest: hash(x),
    })),
  }
  return { ...plan, digest: hash(plan) }
}

export function registerAgents(proposal, search, children = [], model) {
  const { digest, ...body } = proposal
  const { digest: plan, ...request } = search
  if (
    hash(body) !== digest ||
    hash(request) !== plan ||
    proposal.program !== search.forecasting.program
  )
    throw Error('Forecast request changed')
  const { inputs } = search.forecasting
  const prediction = body.prediction
  const challenge = prediction.challenge ?? {
    rule: 'agent',
    question: 'How many days will qualify under the proposed settings?',
    tolerance: 0.5,
    inputs: inputs.map(({ study, selected }) => ({ study, selected })),
    models: [],
  }
  const models = [...challenge.models],
    reports = []
  for (const [agent, label] of Object.entries(roles)) {
    const matches = children.filter((x) => x.agent === agent)
    const child = matches[0]
    const report = {
      agent,
      status: 'invalid',
      reason: 'Expected one submission from this role.',
    }
    reports.push(report)
    if (
      matches.length !== 1 ||
      typeof child.review !== 'string' ||
      child.review.length > 2400
    )
      continue
    try {
      report.reason = 'Expected a JSON object or null.'
      const data = JSON.parse(
        child.review
          .trim()
          .replace(/^\x60{3}(?:json)?\s*([\s\S]*?)\s*\x60{3}$/i, '$1'),
      )
      if (data === null) {
        delete report.reason
        report.status = 'abstained'
        continue
      }
      report.reason = 'Expected question, hypothesis and expression only.'
      if (
        Object.keys(data).sort().join(',') !== 'expression,hypothesis,question'
      )
        continue
      report.reason =
        'Expected a short question ending in ? and a one-line hypothesis.'
      const { question, hypothesis, expression } = data
      if (
        ![question, hypothesis].every(
          (s) =>
            typeof s === 'string' &&
            s.trim().length >= 10 &&
            s.length <= 240 &&
            !/[\r\n]/.test(s),
        ) ||
        !question.trim().endsWith('?')
      )
        continue
      report.reason =
        'The count program used unsupported inputs or operations, or produced a result outside the window.'
      const compiled = compileCount(expression, inputs)
      delete report.reason
      models.push({
        agent,
        label,
        question,
        hypothesis,
        expression,
        ...compiled,
      })
      Object.assign(report, {
        status: 'registered',
        session: child.session,
        revision: child.revision,
      })
    } catch {
      /* A malformed submission cannot become a forecast. */
    }
  }
  if (!models.some((x) => x.agent))
    throw Error(
      'Neither specialist supplied a valid prediction. No measurement was made. ' +
        reports.map((r) => r.agent + ' · ' + (r.reason || r.status)).join(' '),
    )
  const round = { proposal: digest, plan, model, reports }
  const registered = {
    ...body,
    prediction: { ...prediction, challenge: { ...challenge, models, round } },
  }
  return { ...registered, digest: hash(registered) }
}
