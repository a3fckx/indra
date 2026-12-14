import { execFile } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const model = 'all-MiniLM-L6-v2 · 384 dimensions'
let pending = Promise.resolve()
export function localVectors(texts, signal) {
  if (
    !Array.isArray(texts) ||
    !texts.length ||
    texts.length > 128 ||
    texts.some((x) => typeof x !== 'string' || x.length > 1500)
  )
    throw Error('Invalid embedding batch')
  const run = pending.then(
    () =>
      new Promise((resolve, reject) => {
        signal?.throwIfAborted()
        const proc = execFile(
          join(homedir(), '.local/share/indra/embeddings/.venv/bin/python'),
          ['-I', fileURLToPath(new URL('embed.py', import.meta.url))],
          {
            encoding: 'buffer',
            timeout: 30000,
            signal,
            env: { HOME: homedir(), TOKENIZERS_PARALLELISM: 'false' },
          },
          (err, raw) => {
            if (err || raw.length !== texts.length * 384 * 4)
              return reject(Error('Local encoder unavailable'))
            resolve(raw.toString('base64'))
          },
        )
        proc.stdin.on('error', () =>
          reject(Error('Could not send embedding batch')),
        )
        proc.stdin.end(JSON.stringify(texts))
      }),
  )
  pending = run.catch(() => {})
  return run
}

export async function vectors(texts, signal) {
  let data
  if (process.env.INDRA_DOCKER === '1') {
    const response = await fetch('http://host.docker.internal:4336/embed', {
      method: 'POST',
      redirect: 'error',
      signal,
      headers: {
        authorization:
          'Bearer ' + readFileSync('/run/secrets/flash', 'utf8').trim(),
        'content-type': 'application/json',
      },
      body: JSON.stringify({ texts }),
    })
    if (!response.ok) throw Error('Encoder unavailable')
    data = (await response.json()).data
  } else data = await localVectors(texts, signal)
  const raw = Buffer.from(data, 'base64')
  if (raw.length !== texts.length * 384 * 4)
    throw Error('Invalid vector output')
  return texts.map(
    (_, i) => new Float32Array(raw.buffer, raw.byteOffset + i * 384 * 4, 384),
  )
}
