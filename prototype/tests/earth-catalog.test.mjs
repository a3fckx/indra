import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { Blosc } from 'numcodecs'
import { unzipSync, strFromU8 } from 'fflate'
import { hash, read } from '../service/science.mjs'
import { workspace } from '../service/workspace.mjs'
import { workflowDownload } from '../service/project-workflow.mjs'
import { earthSession } from '../service/earth/session.mjs'

function session(fetcher, check = () => {}) {
  return earthSession({
    provider: 'test',
    check,
    signal: AbortSignal.timeout(90000),
    fetcher,
  })
}
const diag = {
  data: [
    {
      provider: { slug: 'bench' },
      slug: 'paired',
      name: 'Paired scores',
      has_scalar_values: true,
      groups: { successful: 1 },
    },
  ],
}
const scores = {
  data: [
    {
      id: 42,
      execution_id: 2,
      dimensions: { source_id: 'A', metric: 'test' },
      value: 7.5,
      kind: 'model',
    },
  ],
  total_count: 1,
}
test('Earth search and evaluation feed the normal offline Python, project-only workflow and replay path', async (t) => {
  const dir = mkdtempSync(tmpdir() + '/earth-')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = dir + '/state.json',
    calls = [],
    cells = []
  const actor = { user: 'Ada' }
  const answers = [
    'EARTH {"search":"ref","terms":"paired"}',
    'EARTH {"inspect":1}',
    '{"evaluate":1,"field":"scalar"}',
    '~~~',
    'PREPARE_WORKFLOW',
  ]
  const db = workspace(
    path,
    async (job) => {
      const next = answers.shift()
      if (next === '~~~') {
        assert.ok(job.pythonPlan)
        assert.match(job.prompt, /verification/)
        return {
          text: '\x60\x60\x60python\nprint(data.value.mean())\n\x60\x60\x60',
          version: 'test',
        }
      }
      return { text: next, version: 'test' }
    },
    {
      probe: () => ({ verified: true }),
      publicFetch: async (url, options) => {
        assert.equal(url.origin, 'https://api.climate-ref.org')
        assert.equal(options.redirect, 'error')
        assert.equal(options.credentials, 'omit')
        assert.doesNotMatch(url.href, /Ada|project|secret/)
        calls.push(url.pathname)
        return Response.json(url.pathname.endsWith('/values') ? scores : diag)
      },
      kernel: async (input) => {
        assert.match(input.files['dataset.csv'], /7\.5/)
        cells.push(input)
        return {
          session: input.key,
          image: 'fixture',
          output: '7.5',
          images: [],
          error: '',
        }
      },
    },
  )
  const p = db.root.plugins({}, actor).domains[0]
  db.root.reviewPlugin(
    { id: p.id, digest: p.digest, enabled: true, key: crypto.randomUUID() },
    actor,
  )
  async function ask(text, id) {
    db.root.askDesk({ id, key: crypto.randomUUID(), text }, actor)
    const frames = []
    await db.pump((f) => frames.push(f?.text))
    assert.doesNotMatch(frames.join(' '), /EARTH\s*\{/)
    const job = db.root.turns().at(-1)
    assert.equal(job.state, 'COMPLETE', job.error)
    return job
  }
  const first = await ask(
    'Evaluate the published paired scores from Climate REF',
  )
  assert.equal(first.selectedTool, 'EARTH')
  assert.ok(first.python.dataset)
  const share = await ask(
    'Package this result as a reproducible project workflow',
    first.threadId,
  )
  assert.equal(calls.length, 2)
  assert.equal(cells.length, 2)
  assert.ok(cells[1].disposable)
  const files = unzipSync(
    workflowDownload(db, path, share.id, share.workflow.digest),
  )
  const meta = JSON.parse(strFromU8(files['dataset.json']))
  assert.equal(meta.sha256, hash(Buffer.from(files['dataset.csv'])))
  assert.equal(meta.digest, first.earth.digest)
  assert.equal(meta.provider, p.digest)
  assert.deepEqual(meta.categories.metric, ['test'])
  assert.match(meta.unit, /No units supplied/)
  assert.equal(meta.sources.length, 2)
  assert.equal(
    meta.sources[1].sha256,
    hash(Buffer.from(JSON.stringify(scores))),
  )
})

test('selections cannot invent targets or use credentials, private query text or missing result IDs', async () => {
  const calls = []
  const step = session(async (url) => {
    calls.push(url.href)
    return Response.json({
      collections: [
        { id: 'CMIP7', summaries: { 'cmip7:variable_id': ['tas'] } },
      ],
    })
  })
  for (const bad of [
    { search: 'unknown' },
    { search: 'ref', url: 'https://example.com' },
    { search: 'cds', filters: { url: 'a' } },
    { search: '__proto__' },
    { search: 'ref', collection: 'private' },
  ])
    await assert.rejects(step(bad))
  assert.equal(calls.length, 0)
  await assert.rejects(
    step({
      search: 'esgf',
      collection: 'CMIP7',
      filters: { variable_id: 'private' },
    }),
  )
  assert.deepEqual(calls, ['https://search.east.esgf.io/collections'])
  const cds = session(async () =>
    Response.json({
      collections: [{ id: 'observations', title: 'Station observations' }],
    }),
  )
  await cds({ search: 'cds' })
  await assert.rejects(cds({ load: 1, field: 'temperature' }), /metadata/)
  await assert.rejects(cds({ inspect: '../file' }))
  await assert.rejects(
    session(async () => new Response('', { status: 302 }))({ search: 'cds' }),
    /302/,
  )
})

test('monthly loader checks time coverage, transformed variables, sampled rows and source bytes', async () => {
  const a = {
    zarr_format: 2,
    dtype: '<f8',
    order: 'C',
    chunks: [3],
    shape: [3],
    compressor: { id: 'blosc' },
    filters: null,
  }
  const attr = { _ARRAY_DIMENSIONS: ['time'], units: 'K' }
  const meta = {
    'time/.zattrs': {
      ...attr,
      units: 'days since 2000-01-01',
      calendar: 'gregorian',
    },
    'time/.zarray': a,
    'temp/.zarray': a,
    'temp/.zattrs': attr,
    'unresolved/.zarray': a,
    'unresolved/.zattrs': { ...attr, conversion: '1/24' },
  }
  let days = [0, 31, 60],
    values = [270, 274, 279]
  const step = session(async (url) => {
    if (url.pathname === '/datasets') return Response.json(['source.mon'])
    if (url.pathname.endsWith('.zmetadata'))
      return Response.json({ metadata: meta })
    const data = url.pathname.endsWith('time/0') ? days : values
    return new Response(
      await new Blosc().encode(new Uint8Array(new Float64Array(data).buffer)),
    )
  })
  await step({ search: 'dkrz' })
  const info = (await step({ inspect: 1 })).info
  assert.deepEqual(
    info.details.variables.map((v) => v.readable),
    [true, false],
  )
  await assert.rejects(step({ load: 1, field: 'unresolved' }))
  await assert.rejects(step({ load: 1, field: 'temp', end: '2000-04' }))
  const result = await step({
    load: 1,
    field: 'temp',
    start: '2000-02',
    end: '2000-03',
  })
  assert.equal(result.dataset.rows, 2)
  assert.match(result.body, /"2000-02",274/)
  days = [0, 31, 91]
  await assert.rejects(step({ load: 1, field: 'temp' }), /consecutive/)
  days = [0, 31, 60]
  values[1] = NaN
  await assert.rejects(step({ load: 1, field: 'temp' }), /invalid samples/)
})

test('incomplete diagnostics and revoked access stop before analysis', async () => {
  let enabled = true
  const step = session(
    async (url) =>
      Response.json(
        url.pathname.endsWith('values') ? { ...scores, total_count: 5 } : diag,
      ),
    () => {
      if (!enabled) throw Error('revoked')
    },
  )
  await step({ search: 'ref' })
  await assert.rejects(step({ evaluate: 1, field: 'scalar' }))
  enabled = false
  await assert.rejects(step({ inspect: 1 }), /revoked/)
})

test(
  'public monthly grid matches independent annual ERA5 resolution within 0.001 K',
  { skip: process.env.INDRA_TEST_EARTH !== '1' },
  async () => {
    const step = session(fetch)
    const { info } = await step({ search: 'era5' })
    const number = info.items.find((x) => x.cells === 192).number
    const result = await step({
      load: number,
      field: 'tas',
      start: '2023-01',
      end: '2023-12',
    })
    const rows = result.body.trim().split('\n').slice(1)
    assert.equal(rows.length, 192 * 12)
    const sum = rows.reduce((s, r) => {
      const [month, , , value] = r.split(',')
      return (
        s +
        Number(value) *
          new Date(
            Date.UTC(2023, Number(JSON.parse(month).slice(5)), 0),
          ).getUTCDate()
      )
    }, 0)
    const { tas } = JSON.parse(read('era5.json'))
    assert.ok(
      Math.abs(sum / 365 / 192 - tas.reduce((a, b) => a + b, 0) / tas.length) <
        0.001,
    )
  },
)
