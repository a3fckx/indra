// The sandbox accepts a fixed protocol name only. No member content or model
// output is interpreted as code, file names, queries or numerical parameters.
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const read = (name) => readFileSync(new URL(name, import.meta.url))
const sha = (value) => createHash('sha256').update(value).digest('hex')
const plan = read('discovery-plan.json')
const protocols = JSON.parse(plan)
const inputs = {
  'dkrz.json':
    'd6ff5830a994bed90549d210a3f25c19e17824aa66e17bb5440a70f8cb1f638a',
  'icon.f32':
    '9a4f88c051dbcca948b0466c37ae95d30dca844b6438d537a621327f1815d808',
  '../../research/icon/daily.csv':
    '1cb608901007f27bdb48c2ccd559acbaace03b5edab8fdc0c581bc2776b0cd38',
}
export function register(kind) {
  if (!['eerie', 'icon'].includes(kind)) throw Error('Unknown climate protocol')
  const files =
    kind === 'eerie'
      ? ['dkrz.json']
      : ['icon.f32', '../../research/icon/daily.csv']
  const spec = {
    kind,
    protocol: protocols.version,
    scope: protocols.scope,
    rules: protocols[kind],
    protocolHash: sha(plan),
    codeHash: sha(read('experiment.mjs')),
    inputs: files.map((file) => ({ file, sha256: inputs[file] })),
  }
  return { ...spec, plan: sha(JSON.stringify(spec)) }
}
function checked(name) {
  const bytes = read(name)
  if (sha(bytes) !== inputs[name]) throw Error('Snapshot hash mismatch')
  return bytes
}
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length
const median = (xs) => {
  const a = xs.slice().sort((x, y) => x - y),
    i = Math.floor(a.length / 2)
  return a.length % 2 ? a[i] : (a[i - 1] + a[i]) / 2
}
const fmt = (n) => Number(n.toFixed(5))
const abs = Math.abs
export function paired(series) {
  const [a, b] = series.map(
    (s) => new Map(s.rows.map(([d, v]) => [d.slice(0, 7), v])),
  )
  if (
    series.length !== 2 ||
    a.size !== series[0].rows.length ||
    b.size !== series[1].rows.length
  )
    throw Error('Duplicate month or member')
  const points = [...a]
    .filter(([d]) => b.has(d))
    .map(([d, v]) => [d, v, b.get(d)])
  let last
  for (const [date, x, y] of points) {
    const [year, m] = date.split('-').map(Number)
    const month = year * 12 + m
    if (
      !Number.isInteger(month) ||
      m < 1 ||
      m > 12 ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      (last && month !== last + 1)
    )
      throw Error('Expected consecutive finite monthly pairs')
    last = month
  }
  return points
}
export function forecast(points, p = protocols.eerie) {
  const n = p.calibration
  if (points.length < n + p.minimumTest) throw Error('Insufficient test months')
  const gaps = points.map(([, x, y]) => y - x),
    train = gaps.slice(0, n)
  const center = median(train),
    spread = 1.4826 * median(train.map((x) => abs(x - center)))
  if (!(spread > 0)) throw Error('No robust calibration scale')
  const rows = points.map(([date, r2, r3], i) => {
    const value = gaps[i],
      z = (value - center) / spread
    return {
      date,
      r2,
      r3,
      value,
      split: i < n ? 'calibration' : 'test',
      z,
      flag: abs(z) > p.cutoff,
      baselineError: abs(value - center),
      error: i ? abs(value - gaps[i - 1]) : null,
    }
  })
  const test = rows.slice(n)
  const metric = (a) => ({
    mae: mean(a.map((r) => r.error)),
    baseline: mean(a.map((r) => r.baselineError)),
  })
  const blocks = []
  for (let i = 0; i < test.length; i += p.block) {
    const part = test.slice(i, i + p.block)
    blocks.push({
      start: part[0].date,
      end: part.at(-1).date,
      count: part.length,
      ...metric(part),
    })
  }
  const full = blocks.filter((b) => b.count === p.block)
  const wins = full.filter((b) => b.mae < b.baseline).length
  const { mae, baseline } = metric(test)
  const skill = baseline ? 1 - mae / baseline : null
  const flagged = test.filter((r) => r.flag)
  const strongest = test.reduce((a, b) => (abs(b.z) > abs(a.z) ? b : a))
  const supported =
    skill !== null && skill >= p.minimumSkill && wins > full.length / 2
  return {
    title: 'EERIE · Can one month predict the next?',
    unit: 'K',
    ylabel: 'Member 3 minus member 2',
    rows,
    metrics: {
      center,
      spread,
      blocks,
      wins,
      mae,
      baseline,
      skill,
      flagged: flagged.length,
      strongest,
    },
    supported,
    hypothesis: p.hypothesis,
    finding:
      'Across ' +
      test.length +
      ' later months, persistence MAE was ' +
      fmt(mae) +
      ' K versus ' +
      fmt(baseline) +
      ' K for the fixed median. Persistence won ' +
      wins +
      ' of ' +
      full.length +
      ' full blocks. ' +
      flagged.length +
      ' months crossed the screening threshold. Largest standardized departure: ' +
      strongest.date +
      ' (' +
      fmt(strongest.value) +
      ' K, robust score ' +
      fmt(strongest.z) +
      ').',
    caveat:
      'Model spread in two members, not observed weather. Months are serially dependent. A flagged difference alone is not a discovery or a significance test.',
  }
}

export function grid(raw, dates, p = protocols.icon) {
  if (raw.length !== 64 * (768 + 12) * 4 || dates.length !== 64)
    throw Error('Wrong ICON dimensions')
  const read = (offset, n) =>
    Array.from({ length: n }, (_, i) => raw.readFloatLE((offset + i) * 4))
  const group = (a, width) =>
    Array.from({ length: a.length / width }, (_, i) =>
      mean(a.slice(i * width, (i + 1) * width)),
    )
  const hot = (x) => (x > p.threshold ? 100 : 0)
  const area = (a) => mean(a.map(hot))
  function day(i) {
    const fine = read(64 * 12 + i * 768, 768),
      reference = area(fine)
    const values = p.candidates.map((z) =>
      area(z === 0 ? read(i * 12, 12) : group(fine, 4 ** (3 - z))),
    )
    const first = mean(group(fine.map(hot), 64))
    return {
      ...dates[i],
      reference,
      first,
      values,
      errors: values.map((x) => abs(x - reference)),
    }
  }
  const train = Array.from({ length: p.calibration }, (_, i) => day(i))
  const candidates = p.candidates.map((z) => ({
    zoom: z,
    mae: mean(train.map((r) => r.errors[z])),
    passed: train.filter((r) => r.errors[z] <= p.tolerance).length,
  }))
  const passing = candidates.find((c) => c.passed === train.length)
  const selected =
    passing || candidates.reduce((a, b) => (b.mae < a.mae ? b : a))
  const z = selected.zoom
  const test = Array.from({ length: 64 - train.length }, (_, i) =>
    day(train.length + i),
  )
  const rows = [...train, ...test].map((r, i) => ({
    ...r,
    split: i < train.length ? 'calibration' : 'test',
    value: r.errors[z],
    flag: r.errors[z] > p.tolerance,
  }))
  const passes = test.filter((r) => r.errors[z] <= p.tolerance).length
  const mae = mean(test.map((r) => r.errors[z])),
    baseline = mean(test.map((r) => r.errors[0]))
  const control = mean(test.map((r) => abs(r.first - r.reference)))
  return {
    title: 'ICON · Does a finer grid preserve hot area?',
    ylabel: 'Zoom ' + z + ' absolute area error',
    unit: 'pp',
    rows,
    hypothesis:
      'Zoom ' +
      z +
      ' after averaging stays within ' +
      p.tolerance +
      ' percentage point of zoom 3 hot area on every later day.',
    supported: passes === test.length,
    metrics: {
      candidates,
      selected: z,
      qualified: !!passing,
      passes,
      mae,
      baseline,
      control,
    },
    finding:
      (passing
        ? 'Coarsest qualifying grid'
        : 'No grid qualified. Lowest calibration mean error') +
      ' was zoom ' +
      z +
      '. ' +
      passes +
      ' of ' +
      test.length +
      ' later days passed. Mean absolute area error was ' +
      fmt(mae) +
      ' pp versus ' +
      fmt(baseline) +
      ' pp at zoom 0 and ' +
      fmt(control) +
      ' pp with thresholding first.',
    caveat:
      'Simulated area with daily mean temperature above 300 K. The two windows are disconnected and cannot establish a seasonal effect. Thresholding first uses the reference cells.',
  }
}

export function experiment(kind) {
  const spec = register(kind)
  let output, citations
  if (kind === 'eerie') {
    const d = JSON.parse(checked('dkrz.json'))
    output = forecast(paired(d.series))
    citations = [
      { title: 'EERIE · DKRZ access guide', url: d.guide },
      ...d.series.map((s) => ({
        title: s.id + ' · tas_gmean',
        url: d.plan.provider + '/' + s.id + '/kerchunk/.zmetadata',
      })),
    ]
  } else {
    const dates = checked('../../research/icon/daily.csv')
      .toString()
      .trim()
      .split('\n')
      .slice(1)
      .map((line) => {
        const [, record, date] = line.split(',')
        return { record: +record, date: date.slice(0, 10) }
      })
    output = grid(checked('icon.f32'), dates)
    citations = [
      {
        title: 'ICON d3hp003 · protocol and attribution',
        url: 'https://github.com/a3fckx/indra/tree/main/research/icon',
      },
      ...[0, 3].map((z) => ({
        title: 'DKRZ · zoom ' + z + ' metadata',
        url:
          'https://s3.waterpark.dkrz.de/misc/wcrp-hackathon/ICON/d3hp003.zarr/P1D_mean_z' +
          z +
          '_atm/.zmetadata',
      })),
    ]
  }
  const artifact = { ...spec, ...output, citations }
  return { ...artifact, digest: sha(JSON.stringify(artifact)) }
}
