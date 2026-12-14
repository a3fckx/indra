// Infer reusable programs from checked receipts. No generated JavaScript, new
// evaluator primitives, or circular execution. Each version knows its predecessor.
import {
  contrastQuestion,
  midpointQuestions,
  turningPoints,
  outcomes,
} from './hypotheses.mjs'
import { freezePolicy } from './policy.mjs'
import { hash } from '../science.mjs'
import { registerStudy, runStudy } from './study.mjs'
import { typeName } from './language.mjs'

const checked = new WeakMap()
function verify(study) {
  const { digest, ...body } = study.artifact
  if (
    hash(body) !== digest ||
    body.plan !== study.plan ||
    body.program !== study.program
  )
    return false
  if (checked.get(study) === digest) return true
  try {
    if (runStudy(body.program, body.plan).digest !== digest) return false
    checked.set(study, digest)
    return true
  } catch {
    return false
  }
}

// Anonymous type constructors are interned recursively. Literal values belong
// to an instance, while input wiring, result units, cadence and the test are fixed.
function describe(a, types) {
  const source = a.program.split('\n')
  const refs = new Map(),
    slots = [],
    lines = []
  for (const [i, n] of a.nodes.entries()) {
    const kind = n.op === 'above' ? 'K' : n.op === 'mean' ? 'zoom' : null
    const argTypes = n.args.map((id) => refs.get(id))
    const output = [
      n.type,
      n.unit,
      a.dataset,
      n.op === 'expand' ? n.zoom : null,
    ]
      .filter((x) => x != null)
      .join(' ')
    const definition = { op: n.op, inputs: argTypes, output, parameter: kind }
    const id = hash(definition)
    types.set(id, { id, ...definition })
    refs.set(n.name, id)
    let line = source[i]
    if (kind) {
      slots.push({
        name: n.name,
        kind,
        value: kind === 'K' ? n.threshold : n.zoom,
        index: i,
      })
      line = line.replace(/\S+$/, '?' + kind)
    }
    lines.push(line)
  }
  const test = source.at(-1)
  const root = refs.get(a.test.target.name)
  const key = hash([
    'indra.template/1',
    a.codeHash,
    a.inputs,
    lines,
    test,
    root,
  ])
  const target = a.nodes.find((n) => n.name === a.test.target.name)
  return {
    key,
    root,
    filter: a.test.filter ? refs.get(a.test.filter.name) : null,
    slots,
    test,
    label: target.op + ' · ' + typeName(target),
  }
}

function extend(f, study, slots) {
  const a = study.artifact
  const member = {
    study: study.id,
    plan: study.plan,
    output: a.digest,
    values: slots.map((s) => s.value),
    selected: a.metrics.selected,
    passes: a.metrics.passes,
    supported: a.supported,
  }
  f.members.push(member)
  // Slots stay tied until a counterexample forces the parameter to split.
  const groups = new Map()
  for (const [i, slot] of slots.entries()) {
    const column = f.columns[i]
    column.observed.add(slot.value)
    column.id = hash([column.id, slot.value])
    if (column.observed.size === 1) continue
    const key = column.id
    const observed = [...column.observed]
    if (!groups.has(key))
      groups.set(key, {
        kind: slot.kind,
        bindings: [],
        positions: [],
        observed,
      })
    const g = groups.get(key)
    g.bindings.push(slot.name)
    g.positions.push(i)
  }
  f.parameters = [...groups.values()]
  const previous = f.versions.at(-1)?.id ?? null
  const id = hash([f.key, previous, member, f.parameters])
  f.versions.push({ id, previous, study: study.id, arity: f.parameters.length })
  f.id = id
}

function score(s) {
  const p = s.induction
  if (!p?.prediction) return
  const { digest, ...body } = p
  if (hash(body) !== digest || s.plan !== p.plan || p.program !== s.program)
    throw Error('Invalid prediction record')
  const actual = s.artifact.metrics.selected
  const error = Math.abs(actual - p.prediction.selected)
  const baselineError = Math.abs(actual - p.prediction.baseline)
  const { challenge, policy } = p.prediction
  if (challenge || policy) {
    if (challenge?.round) {
      const { digest, ...request } = s.forecastRequest || {}
      if (
        !digest ||
        hash(request) !== digest ||
        digest !== challenge.round.plan ||
        request.study !== s.id ||
        request.forecasting.program !== p.program
      )
        throw Error('Invalid agent round receipt')
    }
    const { digest, ...receipt } = s.forecast || {}
    if (
      !digest ||
      hash(receipt) !== digest ||
      receipt.proposal !== p.digest ||
      (policy &&
        (receipt.policyDays !== policy.days ||
          policy.days !==
            policy.weight * p.prediction.selected +
              (1 - policy.weight) * p.prediction.baseline)) ||
      hash(receipt.predictions) !==
        hash((challenge?.models ?? []).map((m) => m.days))
    )
      throw Error('Invalid forecast receipt')
  }
  return {
    study: s.id,
    ...p.prediction,
    actual,
    error,
    baselineError,
    ...(challenge
      ? { outcomes: outcomes(challenge, actual), kernel: s.forecast?.revision }
      : {}),
  }
}

// Generated objects refer back to their source version and score. They can
// only instantiate an earlier DSL shape, never introduce an executable cycle.
function instantiate(f, known, values, reason, estimate) {
  if (f.points.has(JSON.stringify(values))) return
  const lines = f.program.split('\n'),
    args = {}
  for (const [i, s] of f.slots.entries()) {
    const value = s.kind === 'zoom' ? 'z' + values[i] : values[i] + 'K'
    lines[s.index] = lines[s.index].replace(/\S+$/, value)
    args[s.name] = value
  }
  let spec
  try {
    spec = registerStudy(lines.join('\n'))
  } catch {
    return
  }
  if (known.has(spec.plan) || describe(spec, new Map()).key !== f.key) return
  const prediction = f.filter
    ? {
        ...estimate,
        baseline: f.members.at(-1).selected,
        metric: 'Absolute error in selected days',
      }
    : null
  if (prediction) prediction.policy = freezePolicy(f.scores, prediction)
  const body = {
    version: f.id,
    plan: spec.plan,
    program: spec.program,
    args,
    prediction,
    reason,
  }
  return { ...body, digest: hash(body) }
}

// A losing contrast is a counterexample to the transport assumption for
// this template. Freeze it out. First seek a same-grid interpolation check.
function refine(f, known, options) {
  const failure = f.scores.findLast(
    (x) => x.error > x.baselineError && x.contrasts.length,
  )
  if (!failure) return
  const a = f.members.find((m) => m.study === failure.from)
  const b = f.members.find((m) => m.study === failure.study)
  if (!a || !b) return
  const values = a.values.map((x, i) => (x + b.values[i]) / 2)
  if (
    values.some((x, i) =>
      f.slots[i].kind === 'zoom'
        ? !Number.isInteger(x)
        : Number(x.toFixed(6)) !== x,
    )
  )
    return
  const match = options.find(
    (x) =>
      x.challenge.rule === 'local' &&
      JSON.stringify(x.values) === JSON.stringify(values),
  )
  return instantiate(
    f,
    known,
    values,
    'The transferred effect lost to the baseline in ' +
      b.study +
      '. Test the midpoint between ' +
      a.study +
      ' and ' +
      b.study +
      ' without transferring that effect.',
    {
      method: 'Midpoint',
      ...(match ? { challenge: match.challenge } : {}),
      from: a.study,
      to: b.study,
      contrasts: [],
      selected:
        match?.challenge.models[0].days ??
        Math.round((a.selected + b.selected) / 2),
    },
  )
}

export function propose(f, known) {
  if (!f.parameters.length) {
    // Start with a falsifiable persistence baseline before inferring parameters.
    const [m] = f.members
    const i = f.slots.findIndex((s) => s.kind === 'zoom')
    if (!f.filter || i < 0 || f.members.length !== 1) return
    for (const delta of [-1, 1]) {
      const values = m.values.slice()
      values[i] += delta
      const p = instantiate(
        f,
        known,
        values,
        'Does changing ' +
          f.slots[i].name +
          ' from z' +
          m.values[i] +
          ' to z' +
          values[i] +
          ' preserve the number of qualifying days? Any change refutes count persistence. The dates could still differ.',
        {
          method: 'Count persistence',
          from: m.study,
          contrasts: [],
          selected: m.selected,
        },
      )
      if (p) return p
    }
    return
  }
  // A grid contrast alone cannot test whether a threshold effect transfers.
  // Open the second axis with one controlled change to a common cutoff.
  if (f.filter && f.parameters.every((p) => p.kind === 'zoom')) {
    const m = f.members.at(-1)
    const thresholds = f.slots.flatMap((s, i) =>
      s.kind === 'K' ? [m.values[i]] : [],
    )
    if (thresholds.length && new Set(thresholds).size === 1) {
      const k = thresholds[0],
        next = k >= 1 ? k - 1 : k + 1
      const p = instantiate(
        f,
        known,
        m.values.map((v, i) => (f.slots[i].kind === 'K' ? next : v)),
        'Does changing the shared cutoff from ' +
          k +
          ' K to ' +
          next +
          ' K preserve the count on this grid? Any change refutes persistence. A second grid can then test whether the effect repeats.',
        {
          method: 'Count persistence',
          from: m.study,
          contrasts: [],
          selected: m.selected,
        },
      )
      if (p) return p
    }
  }
  const options = midpointQuestions(f)
  const follow = refine(f, known, options)
  if (follow) return follow
  const bases = f.members.slice(-32).reverse()
  const blocked = f.scores.some(
    (x) => x.error > x.baselineError && x.contrasts.length,
  )
  let budget = 96
  // Keep the first transfer test. After that, prefer tests that distinguish
  // two predictions over a missing combination with no estimated effect.
  if (
    blocked ||
    f.parameters.length === 1 ||
    options.some((o) => o.challenge.rule === 'shared-offset')
  ) {
    for (const { a, b, values, reason, challenge } of options) {
      const p = instantiate(f, known, values, reason, {
        method: 'Linear midpoint',
        from: a.study,
        to: b.study,
        contrasts: [],
        selected: challenge.models[0].days,
        challenge,
      })
      if (p) return p
    }
  }
  for (const fill of [true, false])
    for (const member of bases)
      for (const p of f.parameters) {
        const pos = p.positions[0],
          old = member.values[pos]
        const seen = p.observed.slice(-24)
        const step =
          p.kind === 'zoom'
            ? 1
            : Math.min(1, Math.abs(seen.at(-1) - seen.at(-2)))
        const candidates = fill
          ? seen
          : [Number((old - step).toFixed(6)), Number((old + step).toFixed(6))]
        for (const next of candidates) {
          if (next === old || next < 0 || (!fill && seen.includes(next)))
            continue
          const values = member.values.slice()
          for (const i of p.positions) values[i] = next
          if (f.points.has(JSON.stringify(values))) continue
          if (--budget < 0) return
          const contrasts = []
          if (!blocked)
            for (const anchor of bases) {
              if (anchor.values[pos] !== old) continue
              const other = anchor.values.slice()
              for (const i of p.positions) other[i] = next
              const paired = f.points.get(JSON.stringify(other))
              if (paired)
                contrasts.push({
                  from: anchor.study,
                  to: paired.study,
                  delta: paired.selected - anchor.selected,
                })
            }
          const delta =
            contrasts.reduce((sum, c) => sum + c.delta, 0) /
            (contrasts.length || 1)
          let challenge
          if (f.filter && contrasts.length === 1) {
            const [c] = contrasts
            const show = (x) => (p.kind === 'K' ? x + ' K' : 'z' + x)
            challenge = contrastQuestion(
              member,
              bases.find((m) => m.study === c.from),
              f.members.find((m) => m.study === c.to),
              p.bindings.join(' and ') +
                ' move from ' +
                show(old) +
                ' to ' +
                show(next),
            )
          }
          const proposal = instantiate(
            f,
            known,
            values,
            fill
              ? 'Complete a missing combination of observed settings.'
              : 'Test the next setting beyond the observed range.',
            {
              method: contrasts.length
                ? 'Transferred contrast'
                : 'Parent count',
              from: member.study,
              ...(challenge
                ? { challenge: { ...challenge, rule: 'contrast' } }
                : {}),
              contrasts,
              selected: Math.max(
                0,
                Math.min(32, Math.round(member.selected + delta)),
              ),
            },
          )
          if (proposal) return proposal
        }
      }
}

// The durable index is the project's ordered study log. Rebuild its projection
// locally so old projects need no migration and a removed receipt cannot linger.
export function induction(db) {
  const families = new Map(),
    types = new Map(),
    byStudy = new Map(),
    known = new Set(),
    completed = new Set(),
    excluded = []
  for (const t of db.turns || []) {
    const s = t.study
    if (s?.kind !== 'dsl') continue
    if (['QUEUED', 'RUNNING'].includes(t.state)) known.add(s.plan)
    if (t.state !== 'COMPLETE' || s.replayOf || !s.artifact) continue
    if (!verify(s)) {
      excluded.push(s.id)
      continue
    }
    if (completed.has(s.plan)) continue
    completed.add(s.plan)
    known.add(s.plan)
    const { key, root, filter, slots, test, label } = describe(
      s.artifact,
      types,
    )
    if (!families.has(key))
      families.set(key, {
        key,
        root,
        filter,
        slots,
        label,
        test,
        program: s.program,
        versions: [],
        members: [],
        columns: slots.map((s) => ({ id: s.kind, observed: new Set() })),
        scores: [],
        points: new Map(),
      })
    const f = families.get(key)
    const result = score(s)
    if (result) f.scores.push(result)
    extend(f, s, slots)
    f.points.set(JSON.stringify(slots.map((s) => s.value)), f.members.at(-1))
    byStudy.set(s.id, f)
  }
  return { families, types, byStudy, known, excluded }
}

export function inspectFamily(index, id, held) {
  const f = index.byStudy.get(id)
  if (!f) throw Error('No reproducible original for this study')
  const { points, program, slots, scores, columns, ...info } = f
  const used = new Set()
  function visit(ref) {
    if (used.has(ref)) return
    used.add(ref)
    for (const arg of index.types.get(ref).inputs) visit(arg)
  }
  visit(f.root)
  if (f.filter) visit(f.filter)
  return {
    ...info,
    turningPoints: turningPoints(f),
    transferBlocked: scores.some(
      (x) => x.error > x.baselineError && x.contrasts.length,
    ),
    types: [...used].map((ref) => index.types.get(ref)),
    held,
    proposal: held ? undefined : propose(f, index.known),
  }
}
