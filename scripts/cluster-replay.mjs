// Host-only handoff. A browser or MCP request can never start this program.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync, renameSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const [mode, alias, ...extra] = process.argv.slice(2)
if (
  !['--preview', '--run'].includes(mode) ||
  extra.length ||
  !/^[a-zA-Z][a-zA-Z0-9_-]{0,62}$/.test(alias || '')
)
  throw Error('Use --preview or --run followed by a configured SSH alias.')
const script =
  '5ad9e2c9f46234ac8eb88bde7b507aea1fb983c32b54e6db6a11f1591510cc34'
const reply = await fetch('http://127.0.0.1:4327/replay/R2.py', {
  redirect: 'error',
  signal: AbortSignal.timeout(5000),
})
const input = Buffer.from(await reply.arrayBuffer())
if (!reply.ok || createHash('sha256').update(input).digest('hex') !== script)
  throw Error('Review the portable ICON package before sending.')
console.log({
  target: alias,
  run: 'R2',
  bytes: input.length,
  script,
  command: 'python3 -I -',
  mode,
})
if (mode === '--run') {
  const text = execFileSync(
    '/usr/bin/ssh',
    [
      '-T',
      '-o',
      'BatchMode=yes',
      '-o',
      'StrictHostKeyChecking=yes',
      '-o',
      'ForwardAgent=no',
      '-o',
      'ClearAllForwardings=yes',
      '-o',
      'ConnectTimeout=12',
      '--',
      alias,
      'python3 -I -',
    ],
    { input, timeout: 60000, encoding: 'utf8', maxBuffer: 8192 },
  )
  const r = JSON.parse(text)
  if (
    r.run !== 'R2' ||
    r.matched !== 64 ||
    r.passed !== 0 ||
    typeof r.worst !== 'number' ||
    Math.abs(r.worst - 18.098958333333332) > 1e-10
  )
    throw Error('Host result differs')
  const folder = fileURLToPath(
    new URL('../prototype/.indra/orx/proof/', import.meta.url),
  )
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  const proof = {
    script,
    run: 'R2',
    matched: r.matched,
    passed: r.passed,
    worst: r.worst,
    at: new Date().toISOString(),
  }
  writeFileSync(folder + 'ssh.tmp', JSON.stringify(proof), { mode: 0o600 })
  renameSync(folder + 'ssh.tmp', folder + 'ssh.json')
  console.log(proof)
}
