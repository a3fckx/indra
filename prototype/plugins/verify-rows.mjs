// Cedar runs only this fixed Python comparison. It receives a local study package over stdin.
import { deflateSync } from 'node:zlib'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { read, source, hash } from '../service/science.mjs'
export function verifyRows(parameters, result) {
  const base = fileURLToPath(new URL('../service/', import.meta.url))
  const packet = {
    id: 'local',
    parameters,
    input: source,
    output: hash(result),
    data: deflateSync(read('icon.f32')).toString('base64'),
    result: Buffer.from(JSON.stringify(result)).toString('base64'),
  }
  return JSON.parse(
    execFileSync(
      'python3',
      [
        '-B',
        '-c',
        'import sys,json,replay;print(json.dumps(replay.verify(json.load(sys.stdin))))',
      ],
      {
        cwd: base,
        input: JSON.stringify(packet),
        encoding: 'utf8',
        timeout: 5000,
        maxBuffer: 4096,
      },
    ),
  )
}
