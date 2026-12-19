// A second pass over the immutable receipt. Its outputs never enter the original
// measurement hash. Edges refer only to previous nodes in the compiled study.
import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { registerStudy } from './study.mjs'
import { typeName } from './language.mjs'

const hash = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex')
const worker = fileURLToPath(new URL('./distill.py', import.meta.url))
const outputOwner = (dataset, op) =>
  op === 'disagreement'
    ? 'scientist'
    : op === 'area_gap'
      ? 'skeptic'
      : dataset === 'eerie'
        ? 'eerie'
        : 'evidence'

export function decompose(spec) {
  const steps = [],
    depth = new Map()
  function add(id, agent, op, needs, output) {
    if (depth.has(id) || needs.some((k) => !depth.has(k)))
      throw Error('Invalid study dependency')
    const level = 1 + Math.max(0, ...needs.map((k) => depth.get(k)))
    depth.set(id, level)
    steps.push({ id, agent, op, needs, output, level })
  }
  add('$plan', 'planner', 'register', [], 'Pinned study')
  for (const n of spec.nodes) {
    add(
      n.name,
      outputOwner(spec.dataset, n.op),
      n.op,
      n.args.length ? n.args : ['$plan'],
      typeName(n),
    )
  }
  const { target, filter } = spec.test
  if (filter)
    add('$subset', 'skeptic', filter.text, [filter.name], 'Selected records')
  add(
    '$test',
    'reviewer',
    target.text,
    [target.name, ...(filter ? ['$subset'] : [])],
    'Verdict',
  )
  add('$report', 'explainer', 'summarize', ['$test'], 'Measured finding')
  const graph = { version: 1, plan: spec.plan, steps }
  return { ...graph, digest: hash(graph) }
}

const compare = (x, { op, limit }) =>
  ({ '<': x < limit, '>': x > limit, '<=': x <= limit, '>=': x >= limit })[op]
// Resolve from the report backwards. Every shared dependency is checked once.
// Each step sees only its declared arguments and its own recorded column.
function runChecks(graph, spec, rows) {
  const steps = new Map(graph.steps.map((s) => [s.id, s]))
  const nodes = new Map(spec.nodes.map((n) => [n.name, n]))
  const done = new Map(),
    checks = [],
    jobs = []
  const count = spec.dataset === 'icon' ? 32 : 72
  if (rows.length !== count || new Set(rows.map((r) => r.date)).size !== count)
    throw Error('Invalid study window')
  function resolve(id) {
    if (done.has(id)) return done.get(id)
    const step = steps.get(id)
    const inputs = step.needs.map(resolve)
    const n = nodes.get(id)
    let output
    if (id === '$plan') output = spec.plan
    else if (id === '$subset')
      output = inputs[0].map((x) => compare(x, spec.test.filter))
    else if (id === '$test') {
      output = inputs[0].map((value, i) => {
        const selected = inputs[1]?.[i] ?? true
        const pass = selected ? compare(value, spec.test.target) : null
        if (
          rows[i].selected !== selected ||
          rows[i].pass !== pass ||
          rows[i].value !== value
        )
          throw Error('Record verdict mismatch')
        return pass
      })
    } else if (id === '$report') {
      const selected = inputs[0].filter((v) => v !== null).length
      const passes = inputs[0].filter(Boolean).length
      output = {
        selected,
        passes,
        supported: selected ? selected === passes : null,
      }
    } else if (n.type === 'Field' || n.type === 'Mask') {
      // Arrays are deliberately absent from receipts. Only their types and
      // dependencies can be checked here. The pinned interpreter owns the data.
      output = { type: step.output, inputs: inputs.map(hash) }
    } else {
      output = rows.map((r) => r.trace[id])
      if (n.type === 'Comparison') {
        for (const v of output) {
          const counts = [v.left, v.right, v.both]
          if (
            v.total !== 12 * 4 ** n.zoom ||
            !counts.every((x) => Number.isInteger(x) && x >= 0) ||
            counts.reduce((s, x) => s + x, 0) > v.total
          )
            throw Error('Invalid mask counts')
        }
      } else if (!output.every(Number.isFinite)) throw Error('Missing series')
      if (['abs_gap', 'disagreement', 'area_gap'].includes(n.op)) {
        const combine = (x, y) =>
          n.op === 'disagreement' ? x + y : Math.abs(x - y)
        const pairs = output.map((value, i) => {
          const scalar = n.op === 'abs_gap'
          const { left, right, total } = inputs[0][i]
          const [x, y] = scalar ? [inputs[0][i], inputs[1][i]] : [left, right]
          const expected = combine(x, y)
          if (value !== (scalar ? expected : (100 * expected) / total))
            throw Error('Inconsistent arithmetic')
          return [x, y, scalar ? value : Math.round((value * total) / 100)]
        })
        const probes = [
          [0, 0],
          [0, 9],
          [8, 1],
          [4, 4],
          [6, 11],
        ].map(([x, y]) => [x, y, combine(x, y)])
        jobs.push({
          agent: step.agent,
          node: id,
          key: n.op + '/' + n.unit,
          rows: pairs,
          probes,
        })
      }
    }
    done.set(id, output)
    checks.push({
      id,
      kind: !n
        ? 'decision'
        : ['Field', 'Mask'].includes(n.type)
          ? 'type'
          : 'trace',
      records: count,
      digest: hash(output),
    })
    return output
  }
  const verdict = resolve('$report')
  if (done.size !== steps.size) throw Error('Unresolved work')
  return { verdict, checks, jobs }
}

export function shunya(root, batch, signal) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      join(root, '.venv/bin/python'),
      ['-I', '-B', worker, root],
      {
        signal,
        timeout: 10000,
        maxBuffer: 65536,
        env: { PATH: '/usr/bin:/bin' },
      },
      (err, stdout) => {
        if (err) return reject(err)
        try {
          resolve(JSON.parse(stdout))
        } catch (e) {
          reject(e)
        }
      },
    )
    child.stdin.on('error', reject)
    child.stdin.end(JSON.stringify(batch))
  })
}

// Check the proposal before opening the candidate snapshot. A configured
// kernel must agree with both predictions. Never fit on the answer.
export async function checkForecast(
  study,
  signal,
  root = process.env.INDRA_SHUNYA_ROOT,
) {
  const p = study.induction
  if (!p?.prediction?.challenge && !p?.prediction?.policy) return
  const { digest, ...body } = p
  if (
    hash(body) !== digest ||
    study.plan !== p.plan ||
    study.program !== p.program
  )
    throw Error('Forecast registration changed')
  const { policy, challenge, selected, baseline } = p.prediction
  const result = { proposal: digest, predictions: [] }
  async function check(counts, models) {
    const expected = models.map((x) => x.days)
    if (root) {
      const { revision, predictions } = await shunya(
        root,
        { counts, programs: models.map((x) => x.program) },
        signal,
      )
      if (
        !/^[0-9a-f]{64}$/.test(revision) ||
        (result.revision && result.revision !== revision) ||
        hash(predictions) !== hash(expected)
      )
        throw Error('Shunya forecast mismatch')
      result.revision = revision
    }
    return expected
  }
  if (challenge)
    result.predictions = await check(
      challenge.inputs.map((x) => x.selected),
      challenge.models,
    )
  if (policy) {
    if (
      policy.days !==
      policy.weight * selected + (1 - policy.weight) * baseline
    )
      throw Error('Policy forecast mismatch')
    result.policyDays = (await check([selected, baseline], [policy]))[0]
  }
  return { ...result, digest: hash(result) }
}

function incumbent(history, key) {
  for (const s of history) {
    if (s.replayOf || !s.work || s.work.output !== s.artifact?.digest) continue
    const { digest, ...work } = s.work
    if (hash(work) !== digest) continue
    const skill = work.skills.find(
      (m) => m.key === key && m.status === 'matched' && !m.from,
    )
    if (skill)
      return {
        program: skill.program,
        study: s.id,
        agent: skill.agent,
        revision: work.revision,
      }
  }
}

export async function auditStudy(
  a,
  history = [],
  { root = process.env.INDRA_SHUNYA_ROOT, signal, replayOf } = {},
) {
  const { digest, ...payload } = a
  if (hash(payload) !== digest) throw Error('Invalid study receipt')
  const spec = registerStudy(a.program)
  if (
    spec.plan !== a.plan ||
    Object.keys(spec).some((k) => hash(a[k]) !== hash(spec[k]))
  )
    throw Error('Invalid operation graph')
  const graph = decompose(spec)
  const { jobs, checks, verdict } = runChecks(graph, spec, a.rows)
  if (
    verdict.selected !== a.metrics.selected ||
    verdict.passes !== a.metrics.passes ||
    a.metrics.records !== a.rows.length ||
    a.supported !== verdict.supported
  )
    throw Error('Study verdict mismatch')
  for (const job of jobs) job.old = incumbent(history, job.key)
  const result = {
    graph,
    checks,
    output: digest,
    skills: [],
    learning: replayOf
      ? 'replay'
      : !root
        ? 'disabled'
        : !jobs.length
          ? 'no scalar pair'
          : 'pending',
  }
  if (result.learning === 'pending') {
    try {
      const batch = jobs.map(({ rows, probes, old }) => ({
        rows,
        probes,
        prior: old?.program,
      }))
      const { revision, results } = await shunya(root, batch, signal)
      if (!/^[0-9a-f]{64}$/.test(revision) || results.length !== jobs.length)
        throw Error('Invalid Shunya output')
      result.revision = revision
      result.skills = jobs.map(({ node, key, agent, old, rows, probes }, i) => {
        const x = results[i]
        const matched =
          x.symmetric &&
          x.fit === (old ? 0 : Math.floor(rows.length / 2)) &&
          x.fit + x.held === rows.length &&
          x.held > 0 &&
          x.fitMatches === x.fit &&
          x.matches === x.held &&
          x.probes === probes.length &&
          x.probeMatches === x.probes &&
          (!old || (old.program === x.program && old.revision === revision))
        return {
          node,
          key,
          agent,
          ...(old ? { from: old.study, owner: old.agent } : {}),
          ...x,
          status: matched ? 'matched' : 'rejected',
        }
      })
      result.learning = 'checked'
    } catch (error) {
      if (signal?.aborted) throw error
      result.learning = 'unavailable'
    }
  }
  return { ...result, digest: hash(result) }
}
