import { deflateSync } from 'node:zlib'
import { read, hash } from './science.mjs'
const input = read('icon.f32')
const data = deflateSync(input).toString('base64')
const replay = read('replay.py').toString()
export function portable(run) {
  const {
    id,
    receipt,
    parameters,
    passed,
    total,
    maxAbsDifference,
    verdict,
    rows,
  } = run
  const result = Buffer.from(
    JSON.stringify({ passed, total, maxAbsDifference, verdict, rows }),
  )
  if (
    !receipt ||
    receipt.inputs[0].sha256 !== hash(input) ||
    receipt.outputs[0].sha256 !== hash(result)
  )
    throw Error('A matching completed result is required')
  const payload = {
    id,
    parameters,
    input: hash(input),
    output: hash(result),
    data,
    result: result.toString('base64'),
  }
  return Buffer.from(
    replay.replace(
      'INDRA_PACKAGE',
      Buffer.from(JSON.stringify(payload)).toString('base64'),
    ),
  )
}
