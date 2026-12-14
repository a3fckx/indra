import { hash } from '../science.mjs'
import { cancellation, equations } from './laws.mjs'
import { typeName } from './language.mjs'
import { activeAssessments, methodsFor } from './literature.mjs'

export function randomOverlap(partition) {
  const { left, right, both, total } = partition
  const { changed } = cancellation(partition)
  const k = left + both,
    m = right + both
  const numerator = k * m
  return {
    total,
    k,
    m,
    both,
    changed,
    expectedOverlap: numerator / total,
    expectedChanged: ((k + m) * total - 2 * numerator) / total,
    excess: (both * total - numerator) / total,
  }
}

function compare(a, other) {
  // The verified family already fixes the input hashes, code, graph and
  // predicates. Require a single setting change and exact record alignment.
  const b = other.artifact
  const changes = new Map()
  for (const [i, node] of a.nodes.entries()) {
    const prior = b.nodes[i]
    if (node.op !== 'above' && node.op !== 'mean') continue
    const field = node.op === 'above' ? 'threshold' : 'zoom'
    if (node[field] === prior[field]) continue
    const label = (n) =>
      field === 'threshold' ? n.threshold + ' K' : 'z' + n.zoom
    changes.set(
      (field === 'zoom' ? 'Grid ' : 'Threshold ') +
        label(prior) +
        ' → ' +
        label(node),
      true,
    )
  }
  if (changes.size !== 1 || b.rows.length !== a.rows.length) return
  const entered = [],
    exited = []
  let shared = 0
  for (const [i, r] of a.rows.entries()) {
    const prev = b.rows[i]
    if (r.date !== prev.date || r.record !== prev.record) return
    if (r.selected && prev.selected) shared++
    if (r.selected === prev.selected) continue
    const metric = a.test.filter?.name ?? a.test.target.name
    ;(r.selected ? entered : exited).push({
      date: r.date,
      before: prev.trace[metric],
      after: r.trace[metric],
    })
  }
  if (
    entered.length - exited.length !==
    a.metrics.selected - b.metrics.selected
  )
    throw Error('Selection counts do not reconcile')
  return {
    study: other.id,
    output: b.digest,
    change: [...changes.keys()][0],
    before: b.metrics.selected,
    after: a.metrics.selected,
    shared,
    entered,
    exited,
  }
}

export function familyReviews(history, family) {
  const outputs = new Map(family.members.map((m) => [m.study, m.output]))
  return activeAssessments(history).filter(
    (e) => e.family === family.key && outputs.get(e.study) === e.output,
  )
}

export function interpret(db, s, family, history) {
  const a = s.artifact
  const { target, filter } = a.test
  const metric = filter || target
  const unit = a.nodes.find((n) => n.name === metric.name).unit
  const nearest = a.rows.reduce((best, row) =>
    Math.abs(row.trace[metric.name] - metric.limit) <
    Math.abs(best.trace[metric.name] - metric.limit)
      ? row
      : best,
  )
  const members = new Map(family.members.map((m) => [m.study, m.output]))
  const comparisons = []
  for (const t of [...db.turns].reverse()) {
    const other = t.study
    if (
      !other?.artifact ||
      other.artifact.digest === a.digest ||
      members.get(other.id) !== other.artifact.digest
    )
      continue
    const matched = compare(a, other)
    if (matched) comparisons.push(matched)
  }
  const reviews = familyReviews(history, family)
  if (s.replayOf)
    reviews.push(
      ...activeAssessments(history).filter(
        (e) => e.study === s.id && e.output === a.digest,
      ),
    )
  const methods = methodsFor(a)
  const lines = a.program.split('\n')
  const nodes = a.nodes.map((n, i) => ({
    name: n.name,
    op: n.op,
    inputs: n.args,
    expression: lines[i],
    type: typeName(n),
    equation: equations[n.op] ?? null,
    role:
      n.name === target.name
        ? 'Test'
        : n.name === filter?.name
          ? 'Selection'
          : 'Input',
    value: nearest.trace[n.name] ?? null,
    methods: methods.filter((m) => m.nodes.includes(n.name)).map((m) => m.id),
  }))
  const { selected, passes, records } = a.metrics
  const tested = a.nodes.find((n) => n.name === metric.name)
  let mask
  if (tested.op === 'area_gap') {
    const { left, right, total } = nearest.trace[tested.args[0]]
    const gap = Math.abs(left - right)
    const allowed = Array.from({ length: total + 1 }, (_, n) => n).filter(
      (n) =>
        metric.op === '<='
          ? (100 * n) / total <= metric.limit
          : metric.op === '<' && (100 * n) / total < metric.limit,
    )
    mask = {
      left,
      right,
      total,
      gap,
      changed: left + right,
      maxAllowed: allowed.at(-1) ?? null,
    }
  }
  const references = a.nodes
    .filter((n) => n.op === 'compare')
    .map((n) => ({
      binding: n.name,
      plan: hash(['indra.uniform-overlap/1', a.digest, n.name]),
      equation: 'E[overlap] = K × M / N',
      scope:
        'Uniform placement of M hot cells among N cells, holding the first mask fixed. All dates before selection. No inference about forecast skill.',
      rows: a.rows.map((r) => ({
        date: r.date,
        selected: r.selected,
        ...randomOverlap(r.trace[n.name]),
      })),
    }))
  const result = {
    references,
    study: s.id,
    output: a.digest,
    version: family.id,
    conclusion: !selected
      ? 'None of the ' +
        records +
        ' records passed the selection rule. The test is inconclusive.'
      : passes +
        ' of ' +
        selected +
        ' selected records met ' +
        target.text +
        '. ' +
        (filter
          ? records -
            selected +
            ' of ' +
            records +
            ' records were excluded by ' +
            filter.text +
            '.'
          : 'All records were included.'),
    metric: metric.text,
    measurement: metric.name,
    unit,
    mask,
    nearest: {
      date: nearest.date,
      value: nearest.trace[metric.name],
      selected: nearest.selected,
      pass: nearest.pass,
    },
    nodes,
    methods,
    reviews,
    comparisons,
    conflicts: [
      ...new Set(
        reviews
          .filter(
            (e) =>
              e.action === 'supports' &&
              reviews.some(
                (x) => x.action === 'challenges' && x.binding === e.binding,
              ),
          )
          .map((e) => e.binding ?? 'Whole study'),
      ),
    ],
  }
  return { ...result, digest: hash(result) }
}

// A fixed-size projection for specialists. Never embed a fetched title,
// researcher prose or the personal agenda in the forecasting instructions.
export function reviewContext(history, family, artifact) {
  const reviews = familyReviews(history, family)
  const links = reviews.slice(-8).map((e) => ({
    study: e.study,
    doi: e.paper.id,
    binding: e.binding ?? null,
    operation: e.operation ?? null,
    assessment: e.action,
    receipt: e.digest,
  }))
  const excluded = new Set(
    history
      .filter(
        (e) => e.family === family.key && e.paper && e.action === 'exclude',
      )
      .map((e) => e.paper.id),
  )
  const guides = methodsFor(artifact)
    .filter(
      (m) => !excluded.has(m.id) || reviews.some((e) => e.paper.id === m.id),
    )
    .map(({ id, method, question, limit, nodes }) => ({
      doi: id,
      method,
      question,
      limit,
      nodes,
    }))
  return {
    guides,
    links,
    revision: hash([guides, reviews.map((e) => e.digest)]),
    scope:
      'Method leads and human assessments on earlier settings. They provide no measured counts. Check transfer limits and competing explanations.',
  }
}

// Build a small, reproducible answer for a named study, including the
// limits on any analogy. A title alone is never a finding.
export function interpretationDocuments(db, question, index, history) {
  const ids = [
    ...new Set(question.toUpperCase().match(/\bS\d+\b/g) ?? []),
  ].slice(0, 6)
  const docs = []
  for (const id of ids) {
    const family = index.byStudy.get(id)
    if (
      !family ||
      history.findLast((e) => e.family === family.key && !e.paper)?.action ===
        'hold'
    )
      continue
    const s = db.turns.find((t) => t.study?.id === id).study
    const map = interpret(db, s, family, history)
    const add = (key, title, quote, url) =>
      docs.push({
        id: 'interpret:' + id + ':' + key,
        title: id + ' · ' + title,
        studyId: id,
        agent: 'librarian',
        sourceHash: map.digest,
        digest: hash([map.digest, key, quote]),
        quote,
        ...(url ? { url } : {}),
      })
    const m = map.mask
    const comp =
      map.comparisons.find((c) => ids.includes(c.study)) ?? map.comparisons[0]
    add(
      'result',
      'Interpretation of the selection and test',
      [
        map.conclusion,
        'Nearest to ' +
          map.metric +
          ' on ' +
          map.nearest.date +
          ' at ' +
          map.nearest.value +
          ' ' +
          map.unit +
          '.',
        m
          ? 'Difference in hot area ' +
            m.gap +
            ' of ' +
            m.total +
            ' cells. Spatial disagreement ' +
            m.changed +
            ' cells.'
          : '',
        comp
          ? comp.study +
            ' to ' +
            id +
            ' · ' +
            comp.change +
            '. ' +
            comp.exited.length +
            ' dates left selection and ' +
            comp.entered.length +
            ' entered.'
          : '',
        'Same archive. No physical cause established.',
      ]
        .filter(Boolean)
        .join(' '),
    )
    for (const guide of reviewContext(history, family, s.artifact).guides) {
      const info = map.methods.find((x) => x.id === guide.doi)
      add(
        guide.doi,
        'Literature method · ' + info.title,
        'Method lead, ' +
          info.locator +
          '. ' +
          info.scope +
          ' Related steps ' +
          info.nodes.join(', ') +
          '. ' +
          info.limit +
          ' ' +
          info.question,
        'https://doi.org/' + info.id,
      )
    }
  }
  return docs
}
