import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { workspace } from '../service/workspace.mjs'
import { hash } from '../service/science.mjs'
import { manifest } from '../service/plugins.mjs'
import {
  domainIntent,
  domainPrompt,
  earthExample,
} from '../service/domain-intent.mjs'
import { checkDomain, offerDomain } from '../service/domain-plugins.mjs'
import { locate, distance, decode } from '../service/earth/source.mjs'

const user = 'Ada'
const starter = domainPrompt(earthExample)
const key = () => crypto.randomUUID()
function setup(
  t,
  extra = {},
  answer = (job) =>
    job.tools?.RUN_PLUGIN ? 'RUN_PLUGIN' : 'No download requested.',
) {
  const dir = mkdtempSync(tmpdir() + '/indra-domain-')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const urls = [],
    calls = []
  const db = workspace(
    dir + '/project',
    async (job) => {
      calls.push(job)
      return { text: answer(job), version: 'fixture' }
    },
    {
      probe: () => ({ verified: true }),
      kernel: async () => assert.fail('unexpected cell'),
      publicFetch: async (url, opts) => {
        urls.push([url, opts])
        return new Response('missing', { status: 404 })
      },
      ...extra,
    },
  )
  const act = (action, data = {}, actor = user) =>
    db.root[action]({ ...data, key: key() }, { user: actor })
  const domain = (actor) => act('plugins', {}, actor).domains[0]
  const review = (enabled, actor = user) => {
    const { id, digest } = domain(actor)
    return act('reviewPlugin', { id, digest, enabled }, actor)
  }
  const ask = async (text, actor) => {
    const { turn } = act('askDesk', { text }, actor)
    await db.pump()
    return db.root.turns().find((j) => j.id === turn)
  }
  return { act, domain, review, ask, calls, urls, db }
}

test('plugin inputs bind coordinates and years only on explicit public requests', () => {
  assert.deepEqual(domainIntent(starter).point, [11.607, 76.085])
  assert.deepEqual(
    domainIntent(
      'Please import AlphaEarth at -33.8688, 151.2093 in 2017 and 2024',
    ).years,
    [2017, 2024],
  )
  for (const text of [
    'Explain AlphaEarth',
    'Do not fetch AlphaEarth',
    'Quote "fetch AlphaEarth"',
    'yes',
  ])
    assert.equal(domainIntent(text), undefined)
  for (const text of [
    starter.replace('2018', '2016'),
    starter.replace('2018', '2025'),
    starter + ' and 2019',
    starter + ' and 1, 2',
    starter.replace('76.085', '190'),
    starter + ' https://another.com',
  ])
    assert.ok(domainIntent(text).issue)
})

test('only a reviewed server provider can run for the researcher and project that enabled it', async (t) => {
  const a = setup(t),
    b = setup(t)
  assert.equal(a.domain().status, 'DISABLED')
  assert.throws(() => manifest({ name: 'Earth Science' }), /reserved/)
  assert.throws(
    () =>
      a.act('reviewPlugin', {
        id: 'earth-science',
        digest: 'other',
        enabled: true,
      }),
    /changed/,
  )
  assert.equal(a.review(true).status, 'ENABLED')
  assert.equal(a.domain('Bob').status, 'DISABLED')
  assert.equal(b.domain().status, 'DISABLED')
  await a.ask(starter, 'Bob')
  assert.ok(!a.calls[0].tools.RUN_PLUGIN)
  assert.equal(a.urls.length, 0)
  const j = await a.ask(starter)
  assert.equal(j.selectedTool, 'RUN_PLUGIN')
  assert.ok(j.plugin.digest)
  assert.equal(j.python, undefined)
  assert.equal(a.urls.length, 4)
  assert.equal(j.state, 'COMPLETE', j.error)
  assert.match(a.calls.at(-1).prompt, /Source Cooperative/)
  for (const [url, opts] of a.urls) {
    assert.equal(url.origin, 'https://data.source.coop')
    assert.equal(url.search, '')
    assert.ok(!url.href.includes('11.607'))
    assert.equal(opts.redirect, 'error')
    assert.equal(opts.credentials, 'omit')
  }
  a.review(false)
  await a.ask(starter)
  assert.equal(a.urls.length, 4)
})

test('missing permissions, rejected choices and revocation prevent public requests', async (t) => {
  for (const options of [
    { kernel: null },
    { canPython: () => false },
    { publicFetch: null },
  ]) {
    const a = setup(t, options)
    a.review(true)
    await a.ask(starter)
    assert.deepEqual(a.calls[0].tools, {})
    assert.equal(a.urls.length, 0)
  }
  const decline = setup(t, {}, () => 'Please confirm the intended point.')
  decline.review(true)
  await decline.ask(starter)
  assert.equal(decline.urls.length, 0)
  const revoke = setup(t, {}, () => {
    revoke.review(false)
    return 'RUN_PLUGIN'
  })
  revoke.review(true)
  assert.equal((await revoke.ask(starter)).state, 'FAILED')
  assert.equal(revoke.urls.length, 0)
})

test('selection digest and original user message must agree at execution', (t) => {
  const a = setup(t)
  const { id, digest } = a.review(true)
  const state = { personal: { [hash(user)]: { domains: { [id]: digest } } } }
  const plugin = offerDomain(state, user, starter, true, true).tools.RUN_PLUGIN
  const job = { request: starter, requestedBy: user, plugin }
  assert.equal(checkDomain(state, job).id, id)
  assert.throws(() =>
    checkDomain(state, { ...job, request: starter.replace('2018', '2020') }),
  )
  plugin.spec.years[0] = 2017
  assert.throws(() => checkDomain(state, job))
})

test('tile locator handles both hemispheres, missing land and georeferencing failures', () => {
  const years = [2018, 2025]
  const g = locate({ point: [11.607, 76.085], years })
  assert.deepEqual(
    [g.crs, g.west, g.north, g.x, g.y],
    ['EPSG:32643', 581920, 1310720, 113, 85],
  )
  assert.match(g.files[0], /xn5hkltdjf0y4rmpg-0000008192-0000008192$/)
  assert.equal(locate({ point: [-33.8688, 151.2093], years }).crs, 'EPSG:32756')
  const equator = locate({ point: [0, 37], years })
  assert.equal(equator.y, equator.bottom - 1)
  assert.throws(() => locate({ point: [0, -140], years }), /no tile/)
  assert.throws(
    () =>
      decode(
        Buffer.alloc(10),
        '<GeoTransform>0,10,0,0,0,-10</GeoTransform>',
        g,
      ),
    /alignment/,
  )
})
test('quantized embeddings use signed square dequantization and cosine distance', () => {
  const v = (x, y) => [x, y, ...Array(62).fill(0)]
  assert.equal(distance(v(2, 1), v(4, 2)), 0)
  assert.equal(distance(v(2, 1), v(1, -2)), 1)
  assert.equal(distance(v(2, 1), v(-2, -1)), 2)
  assert.ok(
    Math.abs(distance(v(2, 1), v(1, 0)) - (1 - 4 / Math.sqrt(17))) < 1e-12,
  )
})
test(
  'public archive replay reproduces the independently checked Wayanad CSV',
  { skip: process.env.INDRA_TEST_ALPHAEARTH !== '1' },
  async (t) => {
    let cell
    const a = setup(t, {
      publicFetch: fetch,
      kernel: async (input) => {
        cell = input
        return {
          session: input.key,
          images: [],
          error: '',
          output: 'Checked inputs',
        }
      },
    })
    a.review(true)
    const turn = await a.ask(starter)
    assert.equal(turn.state, 'COMPLETE', turn.error)
    assert.equal(
      hash(Buffer.from(cell.files['dataset.csv'])),
      'f85058d64031a7ce20da58060335b7a8db6faff2cd636b16c2660aa3750e02ad',
    )
    const record = a.db.root.pythonArtifact({ id: turn.id })
    assert.equal(record.dataset.map.paired, 2304)
    assert.equal(record.dataset.sources.length, 2)
    assert.match(record.code, /assert_allclose/)
  },
)
