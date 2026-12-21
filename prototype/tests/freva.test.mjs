import test from 'node:test'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { earthSession } from '../service/earth/session.mjs'
import { domains, earthPluginHelp } from '../service/domain-plugins.mjs'
import { workspace } from '../service/workspace.mjs'
import { hash, read } from '../service/science.mjs'
import { Blosc } from 'numcodecs'

const filters = {
  project: 'waterpark',
  variable: 'tas',
  experiment: 'era5',
  time_frequency: 'mon',
}
const search = { search: 'freva', filters }
const url =
  'https://s3.waterpark.dkrz.de/reanalysis/healpix/era5/P1M/level_3.zarr'
const query =
  'Search live DKRZ Freva for project waterpark, variable tas, experiment era5, frequency mon. Inspect the matching public grids. If supported, plot monthly global means for 2023 using equal-area cells and report the source and units.'
const step = (fetcher) =>
  earthSession({
    fetcher,
    signal: AbortSignal.timeout(90000),
    check() {},
    provider: domains({}, null)[0].digest,
  })
function fixture({ count = 1, locations = [url], change = () => {} } = {}) {
  const calls = []
  async function fetcher(target, options) {
    assert.equal(options.redirect, 'error')
    assert.equal(options.credentials, 'omit')
    assert.equal(target.origin, 'https://freva.dkrz.de')
    calls.push(target.href)
    const facets = Object.fromEntries(
      Object.entries(filters).map(([key, value]) => [key, [value, count]]),
    )
    facets.user = ['private', count]
    if (!target.searchParams.has('project')) facets.project.push('user-Ada', 1)
    const data = { facets, total_count: count }
    if (target.pathname.includes('extended-search'))
      data.search_results = locations.map((uri) => ({ uri }))
    change(data, target)
    return Response.json(data)
  }
  return { fetcher, calls, run: step(fetcher) }
}

test('Public discovery keeps local terms and unpublished values out of Freva requests', async () => {
  const { run, calls } = fixture({ count: 500 })
  for (const wrong of [
    { collection: 'user' },
    { filters: { project: 'user-Ada' } },
    { filters: { user: 'Ada' } },
    { url: 'https://other.example' },
  ])
    await assert.rejects(run({ ...search, ...wrong }))
  assert.equal(calls.length, 0)
  const list = await run({ search: 'freva' })
  assert.deepEqual(list.info.items[0].fields.project, ['waterpark'])
  assert.doesNotMatch(JSON.stringify(list), /user-Ada|private/)
  const broad = await run(search)
  assert.equal(broad.info.items[0].matched, 500)
  assert.doesNotMatch(broad.info.actions, /"load"/)
  await run({ ...search, terms: 'my unpublished study' })
  await assert.rejects(
    run({ ...search, filters: { ...filters, model: 'personal' } }),
  )
  assert.ok(calls.every((u) => !/unpublished|personal|extended-search/.test(u)))
})

test('Freva rejects missing facets, partial pages, duplicate locations and stale result numbers', async () => {
  for (const args of [
    { count: 2 },
    { count: 2, locations: [url, url] },
    {
      change(data) {
        if (data.search_results) delete data.facets.variable
      },
    },
    { locations: [url + '?access=private'] },
    { locations: [url.replace('/era5/', '/../')] },
  ])
    await assert.rejects(fixture(args).run(search))
  const { run } = fixture()
  await run(search)
  await assert.rejects(run({ search: 'bad' }))
  await assert.rejects(run({ inspect: 1 }), /numbered/)
})
test('Archive paths and unrelated hosts stay metadata only', async () => {
  for (const uri of [
    'file:///archive/tas.nc',
    url.replace('dkrz.de', 'dkrz.de.example'),
    url.replace('P1M', 'P1D'),
  ]) {
    const { run, calls } = fixture({ locations: [uri] })
    const { info } = await run(search)
    assert.equal(info.items[0].loadable, false)
    assert.match(info.actions, /Inspect/)
    assert.doesNotMatch(info.actions, /"load"/)
    const inspected = await run({ inspect: 1 })
    assert.equal(inspected.info.details.uri, uri)
    await assert.rejects(run({ load: 1, field: 'tas' }), /metadata only/)
    assert.equal(calls.length, 3)
  }
  const { run, calls } = fixture()
  await run(search)
  await assert.rejects(run({ load: 1, field: 'psl' }), /variable/)
  assert.equal(calls.length, 3)
})

test('Freva setup answers reflect current per-user access without dispatching or importing', async (t) => {
  const dir = mkdtempSync(tmpdir() + '/indra-freva-help-')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const unexpected = async () => assert.fail('Setup must stay local')
  const db = workspace(dir + '/state.json', unexpected, {
    probe: () => ({ verified: true }),
    publicFetch: unexpected,
    kernel: unexpected,
  })
  const actor = { user: 'Ada' }
  const key = () => crypto.randomUUID()
  async function ask(text, id, who = actor) {
    db.root.askDesk({ key: key(), text, id }, who)
    await db.pump()
    const turn = db.root.turns().at(-1)
    assert.equal(turn.state, 'COMPLETE', turn.error)
    assert.equal(turn.selectedTool, undefined)
    const reply = db.root
      .threads()
      .find((t) => t.id === turn.threadId)
      .messages.at(-1).text
    assert.doesNotMatch(reply, /\[\[open:/)
    return { reply, id: turn.threadId, open: turn.openOffer }
  }
  const blocked = await ask(query)
  assert.match(blocked.reply, /Enable Earth Science/)
  assert.equal(blocked.open, 'plugins')
  const plugin = db.root.plugins({}, actor).domains[0]
  assert.equal(plugin.status, 'DISABLED')
  db.root.reviewPlugin(
    { id: plugin.id, digest: plugin.digest, enabled: true, key: key() },
    actor,
  )
  const ready = await ask('What plugin do I need for that?', blocked.id)
  assert.match(ready.reply, /enabled for you/)
  assert.equal(ready.open, 'datasets')
  const other = await ask('Which plugin do I need for Freva?', undefined, {
    user: 'Bob',
  })
  assert.match(other.reply, /disabled for you/)
  assert.equal(other.open, 'plugins')
  const cds = await ask('Do I need a plugin for the CDS and Earthkit example?')
  assert.match(cds.reply, /no Indra plugin/)
  assert.match(cds.reply, /CDS catalogue metadata/)
  assert.match(cds.reply, /dataset terms/)
  assert.equal(cds.open, 'datasets')
})

test('Freva guidance distinguishes project prerequisites and leaves unrelated requests alone', () => {
  const help = (request) =>
    earthPluginHelp(
      { turns: [] },
      { requestedBy: 'Ada', request },
      false,
      false,
    )
  assert.match(help(query).text, /Python and public imports/)
  assert.equal(help('Explain how to search Freva.'), undefined)
  assert.equal(help('What plugin do I need for my CSV?'), undefined)
  assert.equal(help('Plot my local Freva example offline.'), undefined)
})

test('Earth Science routes a Freva request through inspection into offline Python with source receipts', async (t) => {
  const a = {
    zarr_format: 2,
    dtype: '<f8',
    chunks: [2],
    shape: [2],
    order: 'C',
    filters: null,
    compressor: { id: 'blosc' },
  }
  const meta = {
    'crs/.zattrs': { healpix_nside: 8, grid_mapping_name: 'healpix' },
    'latitude/.zattrs': { _ARRAY_DIMENSIONS: ['cell'] },
    'longitude/.zattrs': { _ARRAY_DIMENSIONS: ['cell'] },
    'time/.zarray': a,
    'time/.zattrs': { units: 'days since 2023-01-01', calendar: 'gregorian' },
    'tas/.zarray': { ...a, shape: [2, 768], chunks: [2, 768] },
    'tas/.zattrs': {
      _ARRAY_DIMENSIONS: ['time', 'cell'],
      units: 'K',
      long_name: 'Temperature',
    },
  }
  for (const k of ['latitude', 'longitude'])
    meta[k + '/.zarray'] = { ...a, shape: [768], chunks: [768] }
  const { fetcher } = fixture()
  const publicFetch = async (target, options) => {
    if (target.hostname === 'freva.dkrz.de') return fetcher(target, options)
    assert.ok(target.href.startsWith(url + '/'))
    const key = target.href.slice(url.length + 1)
    if (key === '.zmetadata') return Response.json({ metadata: meta })
    const values = {
      'time/0': [0, 31],
      'latitude/0': Array(768).fill(0),
      'longitude/0': Array.from({ length: 768 }, (_, i) => i / 10),
      'tas/0.0': Array(1536).fill(280),
    }[key]
    assert.ok(values)
    return new Response(
      await new Blosc().encode(new Uint8Array(new Float64Array(values).buffer)),
    )
  }
  const answers = [
    search,
    { inspect: 1 },
    { load: 1, field: 'tas', start: '2023-01', end: '2023-02' },
  ]
  const actor = { user: 'Ada' }
  const key = () => crypto.randomUUID()
  let rows
  const dir = mkdtempSync(tmpdir() + '/indra-freva-')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const db = workspace(
    dir + '/state.json',
    async (job) => {
      if (answers.length)
        return {
          text: 'EARTH ' + JSON.stringify(answers.shift()),
          version: 'test',
        }
      return {
        text: '```python\nprint(data.value.mean())\n```',
        version: 'test',
      }
    },
    {
      probe: () => ({ verified: true }),
      publicFetch,
      kernel: async (input) => {
        rows = input.files['dataset.csv']
        return {
          session: input.key,
          image: 'fixture',
          output: '280',
          images: [],
          error: '',
        }
      },
    },
  )
  const p = db.root
    .plugins({}, actor)
    .domains.find((x) => x.id === 'earth-science')
  db.root.reviewPlugin(
    { id: p.id, digest: p.digest, enabled: true, key: key() },
    actor,
  )
  db.root.askDesk({ key: key(), text: query }, actor)
  await db.pump()
  const turn = db.root.turns().at(-1)
  assert.equal(turn.state, 'COMPLETE', turn.error)
  assert.equal(turn.selectedTool, 'EARTH')
  assert.equal(rows.trim().split('\n').length, 1537)
  assert.equal(turn.python.dataset, hash(Buffer.from(rows)))
  const artifact = JSON.parse(
    readFileSync(dir + '/state.json.python/' + turn.python.digest + '.json'),
  )
  assert.equal(hash(artifact), turn.python.digest)
  assert.equal(artifact.dataset.digest, turn.earth.digest)
  assert.equal(artifact.files['dataset.csv'], rows)
  assert.equal(artifact.dataset.url, url)
  assert.match(artifact.dataset.attribution, /Copernicus/)
  assert.equal(artifact.dataset.sources.length, 8)
})

test(
  'live Freva resolves archived locations and checks the public 2023 ERA5 grid against the annual snapshot',
  { skip: process.env.INDRA_TEST_FREVA !== '1' },
  async (t) => {
    const plan = { search, year: 2023, cells: 768, toleranceK: 0.001 }
    t.diagnostic('Annual global temperature check ' + hash(plan))
    const run = step(fetch)
    const files = await run({
      ...search,
      filters: { ...filters, project: 'reanalysis' },
    })
    assert.equal(files.info.items[0].loadable, false)
    assert.match((await run({ inspect: 1 })).info.details.uri, /^file:\/\//)
    const { info } = await run(search)
    const number = info.items.find((x) => x.url === url).number
    const { body, dataset } = await run({
      load: number,
      field: 'tas',
      start: '2023-01',
      end: '2023-12',
    })
    assert.equal(dataset.unit, 'K')
    assert.equal(dataset.rows, plan.cells * 12)
    const sum = body
      .trim()
      .split('\n')
      .slice(1)
      .reduce((acc, row) => {
        const [month, , , value] = row.split(',')
        const days = new Date(
          Date.UTC(plan.year, Number(JSON.parse(month).slice(5)), 0),
        ).getUTCDate()
        return acc + days * Number(value)
      }, 0)
    const { tas } = JSON.parse(read('era5.json'))
    assert.ok(
      Math.abs(
        sum / 365 / plan.cells - tas.reduce((a, b) => a + b, 0) / tas.length,
      ) < plan.toleranceK,
    )
  },
)
