import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { register, paired } from '../experiment.mjs'
import { compile } from './language.mjs'

const read = (file) => readFileSync(new URL('../' + file, import.meta.url))
const hash = (value) =>
  createHash('sha256')
    .update(Buffer.isBuffer(value) ? value : JSON.stringify(value))
    .digest('hex')

export function registerStudy(source) {
  const { program, dataset, nodes, rules, test } = compile(source)
  const { inputs } = register(dataset)
  const spec = {
    kind: 'dsl',
    protocol: 'indra.dsl/1',
    dataset,
    program,
    nodes,
    test,
    rules,
    scope:
      'Exploratory analysis of previously inspected simulation output. The later window is not an independent replication.',
    protocolHash: hash({ program, rules }),
    codeHash: hash(
      ['dsl/language.mjs', 'dsl/study.mjs', 'experiment.mjs'].map((f) =>
        hash(read(f)),
      ),
    ),
    inputs,
  }
  return { ...spec, plan: hash(spec) }
}

function snapshot(spec) {
  const files = spec.inputs.map(({ file, sha256 }) => {
    const bytes = read(file)
    if (hash(bytes) !== sha256) throw Error('Snapshot hash mismatch')
    return bytes
  })
  if (spec.dataset === 'eerie') {
    const d = JSON.parse(files[0])
    const points = paired(d.series)
    if (points.length !== 192 || d.plan.units !== 'K')
      throw Error('Unexpected EERIE monthly series')
    return {
      records: points.slice(120).map(([date, r2, r3], i) => ({
        date,
        record: i + 120,
        values: { 'eerie.r2': r2, 'eerie.r3': r3 },
      })),
      citations: [
        { title: 'EERIE · DKRZ access guide', url: d.guide },
        ...d.series.map((s) => ({
          title: s.id + ' · tas_gmean',
          url: d.plan.provider + '/' + s.id + '/kerchunk/.zmetadata',
        })),
      ],
    }
  }
  const [raw, csv] = files
  const dates = csv.toString().trim().split('\n').slice(1)
  if (raw.length !== 64 * (12 + 768) * 4 || dates.length !== 64)
    throw Error('Unexpected ICON dimensions')
  return {
    records: dates.slice(32).map((line, i) => {
      const [, record, time] = line.split(',')
      const start = 64 * 12 + (32 + i) * 768
      const icon = Array.from({ length: 768 }, (_, j) =>
        raw.readFloatLE(4 * (start + j)),
      )
      if (!icon.every(Number.isFinite)) throw Error('Incomplete ICON field')
      return {
        record: Number(record),
        date: time.slice(0, 10),
        values: {
          icon,
          'icon.z0': Array.from({ length: 12 }, (_, j) =>
            raw.readFloatLE(4 * ((32 + i) * 12 + j)),
          ),
        },
      }
    }),
    citations: [
      {
        title: 'ICON d3hp003 · protocol and attribution',
        url: 'https://github.com/a3fckx/indra/tree/main/research/icon',
      },
      ...(spec.nodes.some((n) => n.op === 'icon.z0')
        ? [
            {
              title: 'DKRZ · zoom 0 metadata',
              url: 'https://s3.waterpark.dkrz.de/misc/wcrp-hackathon/ICON/d3hp003.zarr/P1D_mean_z0_atm/.zmetadata',
            },
          ]
        : []),
      {
        title: 'DKRZ · zoom 3 metadata',
        url: 'https://s3.waterpark.dkrz.de/misc/wcrp-hackathon/ICON/d3hp003.zarr/P1D_mean_z3_atm/.zmetadata',
      },
    ],
  }
}

const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length
function apply(n, values) {
  const [a, b] = n.args.map((id) => values[id])
  switch (n.op) {
    case 'icon.z0':
    case 'icon':
    case 'eerie.r2':
    case 'eerie.r3':
      return values[n.op]
    case 'mean':
      return Array.from({ length: a.length / n.width }, (_, i) =>
        mean(a.slice(i * n.width, (i + 1) * n.width)),
      )
    case 'global':
      return mean(a)
    case 'above':
      return a.map((t) => t > n.threshold)
    case 'expand':
      return Array.from(
        { length: a.length * n.width },
        (_, i) => a[Math.floor(i / n.width)],
      )
    case 'area':
      return 100 * mean(a)
    case 'abs_gap':
      return Math.abs(a - b)
    case 'compare': {
      let left = 0,
        right = 0,
        both = 0
      for (let i = 0; i < a.length; i++) {
        if (a[i] && b[i]) both++
        else if (a[i]) left++
        else if (b[i]) right++
      }
      return { left, right, both, total: a.length }
    }
    case 'area_gap':
      return (100 * Math.abs(a.left - a.right)) / a.total
    case 'disagreement':
      return (100 * (a.left + a.right)) / a.total
    default:
      throw Error('Unhandled study operation')
  }
}
function matches(values, { name, op, limit }) {
  const v = values[name]
  return { '<': v < limit, '<=': v <= limit, '>': v > limit, '>=': v >= limit }[
    op
  ]
}
const fmt = (x) => Number(x.toPrecision(7))
function measure({ nodes, test }, { record, date, values }) {
  const trace = {}
  for (const n of nodes) {
    const value = apply(n, values)
    if (n.type === 'Series' && !Number.isFinite(value))
      throw Error('Nonfinite measurement')
    values[n.name] = value
    if (!Array.isArray(value)) trace[n.name] = value
  }
  const selected = !test.filter || matches(values, test.filter)
  return {
    record,
    date,
    split: 'test',
    selected,
    value: values[test.target.name],
    pass: selected ? matches(values, test.target) : null,
    trace,
  }
}
export function runStudy(source, expectedPlan) {
  const spec = registerStudy(source)
  if (expectedPlan !== spec.plan)
    throw Error('Study plan changed before measurement')
  const { label, unit } = compile(spec.program)
  const { records, citations } = snapshot(spec)
  const rows = records.map((record) => measure(spec, record))
  const selected = rows.filter((r) => r.selected)
  const passes = selected.filter((r) => r.pass).length
  const peak = selected.reduce(
    (best, r) => (!best || r.value > best.value ? r : best),
    null,
  )
  const metrics = {
    selected: selected.length,
    passes,
    records: rows.length,
    peakDate: peak?.date ?? null,
  }
  const supported = selected.length ? passes === selected.length : null
  const filter = spec.test.filter
  const finding = [
    selected.length +
      ' of ' +
      rows.length +
      ' later records selected' +
      (filter ? ' by ' + filter.text : '') +
      '.',
    ...(peak
      ? [
          passes + ' of ' + selected.length + ' selected records met the test.',
          'Maximum ' +
            label.toLowerCase() +
            ' was ' +
            fmt(peak.value) +
            ' ' +
            unit +
            ' on ' +
            peak.date +
            '.',
        ]
      : ['No matching records. The test is inconclusive.']),
  ]
  const target = spec.nodes.find((n) => n.name === spec.test.target.name)
  if (peak && target.op === 'disagreement') {
    const { left, right, both, total } = peak.trace[target.args[0]]
    finding.push(
      'At that maximum, ' +
        left +
        ' cells were in the left mask only, ' +
        right +
        ' in the right only and ' +
        both +
        ' in both out of ' +
        total +
        ' cells.',
    )
  }
  const payload = {
    ...spec,
    title: spec.dataset.toUpperCase() + ' · ' + label,
    unit,
    ylabel: label,
    rows,
    metrics,
    supported,
    hypothesis: spec.rules.hypothesis,
    finding: finding.join(' '),
    caveat:
      spec.dataset === 'icon'
        ? 'These are representations of the same simulation. Grid agreement does not establish real-world accuracy.'
        : 'The two simulated members share a scenario. Monthly records can be correlated.',
    citations,
  }
  return { ...payload, digest: hash(payload) }
}
