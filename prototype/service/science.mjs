import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import Ajv from 'ajv/dist/2020.js'

export const read = (name) => readFileSync(new URL(name, import.meta.url))
export const hash = (data) =>
  createHash('sha256')
    .update(Buffer.isBuffer(data) ? data : JSON.stringify(data))
    .digest('hex')
const schema = (name) =>
  new Ajv({ strict: false }).compile(
    JSON.parse(read('../../schema/' + name + '.schema.json')),
  )
const validRecord = schema('evidence'),
  validProfile = schema('capability-profile')
export function checkProfile(p) {
  if (!validProfile(p))
    throw Error(
      'Capability profile failed validation: ' +
        JSON.stringify(validProfile.errors),
    )
  return p
}

const raw = read('icon.f32')
export const source = hash(raw),
  version = hash(read('science.mjs'))
if (
  source !== '9a4f88c051dbcca948b0466c37ae95d30dca844b6438d537a621327f1815d808'
)
  throw Error('Wrong ICON snapshot')
export const archive = read('../../research/icon/daily.csv')
if (
  hash(archive) !==
  '1cb608901007f27bdb48c2ccd559acbaace03b5edab8fdc0c581bc2776b0cd38'
)
  throw Error('Wrong reference series')
const rows = archive
  .toString()
  .trim()
  .split('\n')
  .slice(1)
  .map((line) => line.split(','))
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length
const values = (n, start) =>
  Array.from({ length: n }, (_, i) => raw.readFloatLE(4 * (start + i)))
const aggregate = (a, step) =>
  Array.from({ length: a.length / step }, (_, i) =>
    mean(a.slice(i * step, (i + 1) * step)),
  )

export function validate({ metric, zoom, threshold, window, tolerance }) {
  if (
    !['mean', 'area', 'first'].includes(metric) ||
    ![0, 1, 2].includes(zoom) ||
    !['both', 'winter', 'summer'].includes(window) ||
    !(threshold >= 200 && threshold <= 340) ||
    !(tolerance > 0 && tolerance <= 100)
  )
    throw Error('Unsupported ICON test settings')
}
export function evaluate(p) {
  validate(p)
  const { metric, zoom, threshold, window, tolerance } = p
  const result = []
  for (let i = 0; i < 64; i++) {
    if ((window === 'winter' && i >= 32) || (window === 'summer' && i < 32))
      continue
    const fine = values(768, 12 * 64 + 768 * i),
      coarse =
        zoom === 0 ? values(12, i * 12) : aggregate(fine, 4 ** (3 - zoom))
    const indicator = (a) => a.map((x) => (x > threshold ? 100 : 0))
    const reference = mean(metric === 'mean' ? fine : indicator(fine))
    const measured = mean(
      metric === 'mean'
        ? coarse
        : metric === 'first'
          ? aggregate(indicator(fine), 4 ** (3 - zoom))
          : indicator(coarse),
    )
    const gap = Math.abs(reference - measured)
    result.push({
      record: +rows[i][1],
      date: rows[i][2].slice(0, 10),
      measured,
      reference,
      gap,
      pass: gap <= tolerance,
    })
  }
  const passed = result.filter((r) => r.pass).length
  return {
    passed,
    total: result.length,
    maxAbsDifference: Math.max(...result.map((r) => r.gap)),
    verdict:
      passed === result.length ? 'WITHIN_TOLERANCE' : 'OUTSIDE_TOLERANCE',
    rows: result,
  }
}

export const now = () => new Date().toISOString()
export function execute(run) {
  const started = now()
  const result = evaluate(run.parameters)
  const receipt = {
    evidence_version: 'kce/0.1',
    capability: {
      id: 'local.indra.healpix',
      version: '1.0.0',
      validation_status: 'experimental',
    },
    invocation_id: run.id,
    tool: 'compare',
    timing: { started, ended: now() },
    inputs: [
      { id: 'icon.f32', role: 'temperature', sha256: source },
      { id: 'daily.csv', role: 'archive', sha256: hash(archive) },
    ],
    parameters: run.parameters,
    outputs: [
      { id: run.id + '.json', sha256: hash(result), kind: 'comparison' },
    ],
    execution: { location: 'local', node: 'CPU' },
    software: { code_sha256: version, node: process.version },
    ...(run.decision
      ? {
          approvals: [
            {
              approver: 'local user',
              request_hash: run.planDigest,
              at: run.decision.at,
            },
          ],
        }
      : {}),
    citations: [
      'ICON d3hp003 · MPI-M · Digital Earths · CC BY 4.0 · 10.1186/s40645-024-00668-1',
    ],
  }
  if (!validRecord(receipt))
    throw Error('Invalid evidence record ' + JSON.stringify(validRecord.errors))
  return { ...result, receipt }
}
