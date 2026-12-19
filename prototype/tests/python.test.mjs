import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { workspace } from '../service/workspace.mjs'
import { closeKernels, executeCell } from '../service/kernel-host.mjs'
import { hash } from '../service/science.mjs'

function project(t, model, options = {}) {
  const dir = mkdtempSync(tmpdir() + '/indra-test-')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = dir + '/test.json'
  const calls = []
  const kernel = async (cell) => {
    calls.push(cell)
    return {
      output: '5',
      error: cell.code === 'bad' ? 'NameError: bad' : '',
      images: [],
      session: cell.key,
      image: 'test',
    }
  }
  const open = () =>
    workspace(
      path,
      model &&
        (async (job) =>
          job.tools?.RUN_PYTHON && !job.pythonPlan
            ? { text: 'RUN_PYTHON' }
            : model(job)),
      { kernel, ...options },
    )
  const db = open()
  const submit = (name, args, user = 'Ada') =>
    db.root[name]({ ...args, key: crypto.randomUUID() }, { user })
  const run = async (...args) => {
    const made = submit(...args)
    await db.pump()
    const turn = db.root.turns().find((j) => j.id === made.turn)
    assert.equal(turn.state, 'COMPLETE', turn.error)
    return turn
  }
  return { path, open, db, calls, run, submit }
}

test('Python reuses only a single user, project and thread and saves checked artifacts', async (t) => {
  const a = project(t),
    b = project(t)
  const cell = { code: 'print(5)' }
  const first = await a.run('runPython', cell)
  const same = { ...cell, id: first.threadId }
  assert.equal((await a.run('runPython', same)).python.resumed, true)
  await a.run('runPython', same, 'Lin')
  await a.run('runPython', cell)
  await b.run('runPython', cell)
  assert.equal(new Set([...a.calls, ...b.calls].map((x) => x.key)).size, 4)
  const read = () => a.open().root.pythonArtifact({ id: first.id })
  assert.equal(read().code, cell.code)
  assert.equal(read().output, '5')
  writeFileSync(a.path + '.python/' + first.python.digest + '.json', '{}')
  assert.throws(read, /changed/)
  assert.equal(b.db.root.pythonArtifact({ id: first.id }).code, cell.code)
})

test('only selected project files are sent to Python, error repair is bounded and recorded', async (t) => {
  let n = 0
  const a = project(t, async (job) => {
    if (n++) assert.match(job.prompt, /NameError: bad/)
    return {
      text: '```python\n' + (n === 1 ? 'bad' : 'print(data.x.sum())') + '\n```',
      session: 'python-only',
      usage: { input: 3 },
    }
  })
  const body = 'x,y\n2,4\n3,9'
  const file = a.submit('addSource', { title: 'samples.csv', body })
  const j = await a.run('askDesk', {
    text: 'Use Python to calculate the sum of x in samples.csv',
  })
  assert.equal(j.inputFile, file)
  assert.equal(j.session, null)
  assert.equal(j.python.attempts, 2)
  assert.equal(j.usage.input, 6)
  assert.equal(a.calls[0].files['project.csv'], body)
  const saved = a.db.root.pythonArtifact({ id: j.id })
  assert.match(saved.attempts[0].error, /NameError/)
  assert.equal(saved.code, 'print(data.x.sum())')
  assert.throws(
    () => a.submit('runPython', { code: 'pass', file: 'other' }),
    /project CSV/,
  )
  assert.throws(
    () => a.submit('runPython', { code: 'pass', source: j.id, id: j.threadId }),
    /plot/,
  )
})

test('unavailable to demos and disabled users, no Python for prose or declined execution', async (t) => {
  for (const opts of [
    { demo: 'Ada' },
    { canPython: () => false },
    { kernel: null },
  ]) {
    const a = project(t, undefined, opts)
    assert.throws(() => a.submit('runPython', { code: 'pass' }), /unavailable/)
  }
  const a = project(t, async () => ({ text: 'No execution.' }))
  await a.run('askDesk', {
    text: 'Please do not run Python. Explain how to plot a histogram.',
  })
  await a.run('askDesk', { text: 'Use Python to plot a histogram of rainfall' })
  assert.equal(a.calls.length, 0)
})

test(
  'Docker worker isolates files, user and network, resumes, resets and stops on cancellation',
  { skip: process.env.INDRA_TEST_KERNEL !== '1' },
  async (t) => {
    t.after(closeKernels)
    const key = hash(crypto.randomUUID())
    const call = (code, opts = {}) => executeCell({ key, code, ...opts })
    const one = await call(`import os
import errno, socket
assert os.getuid()==65534
with socket.socket() as sock:
    sock.settimeout(1)
    assert sock.connect_ex(('192.0.2.1', 80)) == errno.ENETUNREACH
assert not any(os.path.exists(p) for p in ['/work','/run/secrets','/var/run/docker.sock'])
a=rain().sel(lat=slice(8,37), lon=slice(68,97))
s=a.weighted(a.weight).mean(('lat','lon'))
print(s.sel(year=[1990,2020]).values.round(3))
s.plot()`)
    assert.equal(one.error, '')
    assert.match(one.output, /3.654\s+3.639/)
    assert.match(one.images[0], /^iVBOR/)
    assert.equal((await call('print(s.size)')).output, '60\n')
    assert.match(
      (await call('print(s)', { key: hash(crypto.randomUUID()) })).error,
      /NameError/,
    )
    assert.match((await call('print(s)', { reset: true })).error, /NameError/)
    const abort = new AbortController()
    setTimeout(() => abort.abort(), 500)
    await assert.rejects(
      executeCell(
        { key, code: 'import time; secret=1; time.sleep(25)' },
        abort.signal,
      ),
      /cancelled/,
    )
    assert.match((await call('print(secret)')).error, /NameError/)
    await assert.rejects(call('while True: pass'), /20 second/)
  },
)

test('ignore a repeated closing fence without joining separate model programs', async (t) => {
  const a = project(t, async () => ({ text: '```python\nprint(5)\n```\n```' }))
  await a.run('askDesk', { text: 'Use Python to calculate 5' })
  assert.equal(a.calls[0].code, 'print(5)')
  const b = project(t, async () => ({
    text: '```python\nprint(5)\n```\n```python\nprint(6)\n```',
  }))
  await b.run('askDesk', { text: 'Use Python to calculate 5' })
  assert.equal(b.calls.length, 0)
})
