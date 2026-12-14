// Local-only adapter for the fixed, public R2 replay. No request supplies code or a command.
import { execFileSync as exec, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  writeFileSync,
  renameSync,
  readFileSync,
} from 'node:fs'
import { fileURLToPath } from 'node:url'
import { setTimeout as wait } from 'node:timers/promises'
import { createServer } from 'node:net'
import { once } from 'node:events'
const root = fileURLToPath(new URL('../prototype/.indra/orx', import.meta.url))
const cwd = root + '/icon',
  home = root + '/home'
for (const p of [cwd, home, root + '/proof'])
  mkdirSync(p, { recursive: true, mode: 0o700 })
const env = {
  HOME: home,
  XDG_DATA_HOME: home + '/data',
  XDG_CONFIG_HOME: home + '/config',
  PATH: process.env.PATH,
  GIT_AUTHOR_NAME: 'Indra pilot',
  GIT_AUTHOR_EMAIL: 'pilot@localhost',
  GIT_COMMITTER_NAME: 'Indra pilot',
  GIT_COMMITTER_EMAIL: 'pilot@localhost',
}
const opts = {
  env,
  cwd,
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'pipe'],
  timeout: 90000,
}
const git = (...args) => exec('git', args, opts).trim()
const orx = (...args) => exec('orx', ['--no-telemetry', ...args], opts).trim()
const script =
  '5ad9e2c9f46234ac8eb88bde7b507aea1fb983c32b54e6db6a11f1591510cc34'
function verify(bytes) {
  if (createHash('sha256').update(bytes).digest('hex') !== script)
    throw Error('Unrecognised replay script')
}
if (!existsSync(cwd + '/.git')) {
  const { workspace } = await import('../prototype/service/workspace.mjs')
  const { portable } = await import('../prototype/service/portable.mjs')
  const bytes = portable(workspace().run('R2'))
  verify(bytes)
  writeFileSync(cwd + '/replay.py', bytes, { flag: 'wx' })
  git('init', '-b', 'main')
  git('add', 'replay.py')
  git('commit', '-m', 'Replay ICON R2 from fixed public inputs')
}
verify(readFileSync(cwd + '/replay.py'))
let project = JSON.parse(orx('projects', '--json')).find(
  (p) => p.path === cwd,
)?.id
if (!project) {
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const port = String(socket.address().port)
  socket.close()
  await once(socket, 'close')
  const base = 'http://127.0.0.1:' + port
  const daemon = spawn(
    'orx',
    ['--no-telemetry', 'up', '--port', port, '--no-agent', '--no-browser'],
    { cwd, env, stdio: 'ignore' },
  )
  try {
    for (let i = 0; i < 40; i++) {
      if (daemon.exitCode !== null) throw Error('ORX stopped')
      if ((await fetch(base + '/api/projects').catch(() => null))?.ok) break
      await wait(200)
    }
    const result = await fetch(base + '/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: base },
      body: JSON.stringify({
        name: 'Indra ICON replay',
        path: cwd,
        runCommand: 'python3 replay.py',
        createGithubRepo: false,
      }),
    })
    project = (await result.json()).project?.id
  } finally {
    daemon.kill()
  }
}
if (!project) throw Error('Unable to register ORX project')
const label = 'R2 hot area replay'
let view = orx('project', 'view', project)
if (!view.includes(label)) {
  orx(
    'create-experiment',
    project,
    '--title',
    label,
    '--description',
    'Match all 64 daily values against R2. Original tolerance 1 percentage point.',
    '--run-command',
    'python3 replay.py',
  )
  view = orx('project', 'view', project)
}
const experiment = view.match(/([0-9a-f-]{36})\s+R2 hot area replay/)?.[1]
if (!experiment) throw Error('Missing ORX experiment')
const branch = 'orx/r2-hot-area-replay'
const commit = git('rev-parse', branch)
verify(git('show', commit + ':replay.py') + '\n')
if (
  git('ls-tree', '-r', '--name-only', commit) !== 'replay.py' ||
  !orx('exp', 'status', experiment)
    .split('\n')
    .some((line) => /^\s*command:\s+python3 replay\.py\s*$/.test(line))
)
  throw Error('Expected a single portable replay')
function launch() {
  const status = () =>
    orx('exp', 'status', experiment).match(
      /^\s*last run:\s+([a-f0-9-]{36})/m,
    )?.[1]
  const previous = status()
  orx('exp', 'run', experiment, '--backend', 'local')
  orx('exp', 'wait', experiment)
  const current = status()
  if (!current || previous === current) throw Error('No new ORX execution')
  return current
}
const run = process.argv[2] === '--import' ? process.argv[3] : launch()
if (!/^[a-f0-9-]{36}$/.test(run)) throw Error('Missing local run')
const line = orx('runs', project, '--experiment', experiment)
  .split('\n')
  .find((l) => l.startsWith(run))
if (!line?.includes('done') || !line.includes(commit.slice(0, 7)))
  throw Error('Wrong or incomplete run')
const result = JSON.parse(
  orx('logs', run)
    .split('\n')
    .find((l) => l.startsWith('{')),
)
if (result.run !== 'R2' || result.matched !== 64 || result.passed !== 0)
  throw Error('Replay differs')
const record = {
  run,
  experiment,
  commit,
  script,
  matched: result.matched,
  passed: result.passed,
  worst: result.worst,
}
writeFileSync(root + '/proof/check.tmp', JSON.stringify(record))
renameSync(root + '/proof/check.tmp', root + '/proof/orx.json')
console.log(record)
