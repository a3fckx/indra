import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  researchProfiles,
  seed,
  orcidId,
} from '../service/research-profile.mjs'
import { figureIntent } from '../service/figure-intent.mjs'
import { inspectCsv } from '../src/desk/local-csv.mjs'

const ada = 'ada@example.org',
  bob = 'bob@example.org'
const orcid = '0000-0002-1825-0097'
function setup(t, options = {}) {
  const tmp = mkdtempSync(join(tmpdir(), 'indra-profiles-'))
  t.after(() => rmSync(tmp, { recursive: true, force: true }))
  const file = join(tmp, 'profile.json')
  let now = 1000000
  const calls = []
  const counters = [...(options.tokens || [])]
  const entries = options.entries || ['tester', 4]
  const request = async (url, init) => {
    calls.push({ url, init })
    assert.equal(init.redirect, 'error')
    if (url.endsWith('/device'))
      return Response.json({
        verification_uri:
          options.uri || 'https://keycloak.dkrz.de/realms/freva/device',
        device_code: 'device-private',
        user_code: 'ABCD-EFGH',
        expires_in: 600,
        interval: 5,
      })
    if (url.endsWith('/token')) {
      const pending = counters.shift()
      if (pending) return Response.json({ detail: pending }, { status: 400 })
      return Response.json({
        access_token: 'access-private',
        refresh_token: 'refresh-private',
        expires: now / 1000 + 90,
      })
    }
    if (url.endsWith('/userinfo')) {
      assert.equal(init.headers.authorization, 'Bearer access-private')
      await options.pause?.()
      return Response.json({
        sub: 'private-sub',
        name: 'Ada Researcher',
        preferred_username: 'tester',
        email: 'omitted@example.org',
      })
    }
    if (url.includes('metadata-search/user/uri?')) {
      assert.equal(new URL(url).searchParams.get('user'), 'tester')
      return Response.json({
        total_count: 4,
        facets: {
          user: entries,
          model: ['ICON', 4],
          variable: ['tas', 4],
          project: ['EERIE', 4],
          filename: ['private-file', 1],
        },
      })
    }
    assert.equal(url, 'https://pub.orcid.org/v3.0/' + orcid + '/works')
    assert.equal(init.headers.authorization, undefined)
    return Response.json({
      group: ['2020', '2012', '2024', '2023'].map((year) => ({
        'work-summary': [
          {
            title: { title: { value: 'ERA5 temperature · ' + year } },
            'publication-date': { year: { value: year } },
          },
        ],
      })),
    })
  }
  const p = researchProfiles(file, request, () => now)
  return { file, p, calls, advance: (n) => (now += n) }
}

test('GEMS approval, review, separate users, expiration, persistence and removal', async (t) => {
  const { p, file, calls, advance } = setup(t, {
    tokens: ['HTTP 400 authorization_pending', 'slow_down'],
  })
  const init = await p.update(ada, { action: 'connect', includeCatalog: true })
  assert.equal(init.wait, 5000)
  assert.equal(JSON.stringify(init).includes('device-private'), false)
  assert.equal(calls[0].init.body.get('code_challenge_method'), 'S256')
  const poll = { action: 'poll', id: init.id }
  await assert.rejects(p.update(bob, poll))
  await p.update(ada, poll)
  assert.equal(calls.length, 1)
  advance(5000)
  assert.equal((await p.update(ada, poll)).wait, 5000)
  advance(5000)
  assert.equal((await p.update(ada, poll)).wait, 10000)
  advance(10000)
  const view = await p.update(ada, poll)
  assert.equal(view.review.catalog.count, 4)
  assert.equal(p.status(ada).gems, null)
  const save = { action: 'confirm', id: init.id }
  await assert.rejects(p.update(bob, save))
  const result = await p.update(ada, save)
  assert.equal(p.seed(ada).kind, 'icon')
  assert.equal(p.status(bob).gems, null)
  assert.ok(result.profile.gems.activeUntil)
  await p.update(ada, { action: 'refresh' })
  const stored = readFileSync(file, 'utf8')
  assert.doesNotMatch(
    stored + JSON.stringify([view, result]),
    /access-private|device-private|refresh-private|private-sub|private-file|omitted@example/,
  )
  const restarted = researchProfiles(file)
  assert.equal(restarted.status(ada).gems.activeUntil, null)
  assert.equal(restarted.status(ada).gems.name, 'Ada Researcher')
  advance(91000)
  await assert.rejects(p.update(ada, { action: 'refresh' }))
  await p.update(ada, { action: 'disconnect' })
  assert.equal(researchProfiles(file).status(ada).gems, null)
  assert.doesNotMatch(readFileSync(file, 'utf8'), /Ada Researcher/)
})

test('GEMS ignores unscoped data and supports identity only, denial and cancellation', async (t) => {
  const { p, advance, calls } = setup(t, { entries: ['someone-else', 4] })
  for (const includeCatalog of [true, false]) {
    const { id } = await p.update(ada, { action: 'connect', includeCatalog })
    advance(6000)
    const { review } = await p.update(ada, { action: 'poll', id })
    assert.equal(review.catalog, null)
    await p.update(ada, { action: 'cancel', id })
    await assert.rejects(p.update(ada, { action: 'confirm', id }))
  }
  assert.equal(calls.filter((c) => c.url.includes('metadata-search')).length, 1)
  const bad = setup(t, { uri: 'https://example.org' }).p
  await assert.rejects(bad.update(ada, { action: 'connect' }))
  const denied = setup(t, { tokens: ['access_denied'] })
  const { id } = await denied.p.update(ada, { action: 'connect' })
  denied.advance(5000)
  await assert.rejects(denied.p.update(ada, { action: 'poll', id }), /declined/)
  assert.equal(denied.p.status(ada).gems, null)
})
test('disconnect while DKRZ responds cannot revive a connection', async (t) => {
  let release, started
  const ready = new Promise((r) => (started = r))
  const { p, advance } = setup(t, {
    pause: () =>
      new Promise((r) => {
        release = r
        started()
      }),
  })
  const { id } = await p.update(ada, { action: 'connect' })
  advance(5000)
  const pending = p.update(ada, { action: 'poll', id })
  await ready
  await p.update(ada, { action: 'disconnect' })
  release()
  await assert.rejects(pending, /cancelled/)
  await assert.rejects(p.update(ada, { action: 'confirm', id }))
  await assert.rejects(p.update(ada, { action: 'connect' }, () => false))
  assert.equal(p.status(ada).gems, null)
})
test('signup uses stated preferences and previews ORCID records before saving', async (t) => {
  const { p, file, calls } = setup(t)
  await p.initialize(ada, { purpose: 'paper', focus: 'auto', orcid })
  assert.equal(calls.length, 1)
  assert.equal(p.status(ada).orcid, null)
  const { id, record } = p.status(ada).pendingWorks
  assert.deepEqual(
    record.works.map((w) => w.year),
    ['2024', '2023', '2020'],
  )
  assert.equal(p.status(bob).pendingWorks, null)
  assert.equal(p.seed(ada).reviewWorks, true)
  assert.doesNotMatch(readFileSync(file, 'utf8'), /ERA5|1825/)
  await assert.rejects(p.update(bob, { action: 'saveWorks', id }))
  await p.update(ada, { action: 'saveWorks', id })
  assert.equal(p.seed(ada).kind, 'map')
  assert.equal(p.seed(ada).purpose, 'paper')
  assert.equal(p.seed(ada).reviewWorks, false)
  await p.initialize(ada, { purpose: 'plot', focus: 'icon' })
  assert.equal(p.seed(ada).kind, 'map')
  await p.update(ada, { action: 'removeWorks' })
  assert.doesNotMatch(readFileSync(file, 'utf8'), /ERA5|1825/)
  await p.initialize(bob, { focus: 'icon', orcid: 'wrong' })
  assert.ok(p.status(bob).worksError)
  assert.equal(p.seed(bob).kind, 'icon')
  assert.equal(calls.length, 1)
  assert.throws(() => orcidId('0000-0002-1825-0098'))
  await assert.rejects(
    p.update(bob, { action: 'preferences', focus: 'raw text' }),
  )
})
test('seed only uses personal visible figures and preserves year, unit and intent', () => {
  const turns = [ada, bob].map((user, i) => ({
    state: 'COMPLETE',
    requestedBy: user,
    threadId: 'I' + i,
    figure: { plan: { kind: i ? 'rain' : 'icon', years: [2028], unit: 'K' } },
  }))
  const s = seed(ada, {}, {}, turns)
  assert.deepEqual(figureIntent(s.paper), {
    kind: 'icon',
    years: [2028],
    unit: 'K',
    paper: true,
  })
  assert.equal(s.recent.chat, 'I0')
  assert.equal(seed(ada, {}, {}, turns, ['I0']).recent, null)
  assert.equal(seed(ada, {}, { recall: false }, turns).recent, null)
  assert.equal(seed(ada, { focus: 'map' }, {}, turns).kind, 'map')
})
test('CSV preview is local, bounded, and reports gaps without treating them as zero', async () => {
  const file = new File(
    ['year,temperature,source\n2000,2,a\n2001,,b\n2002,5,c'],
    'sample.csv',
  )
  const out = await inspectCsv(file)
  assert.deepEqual(out.columns[1], {
    label: 'temperature',
    min: 2,
    max: 5,
    missing: 1,
    count: 2,
  })
  assert.equal(out.topic, 'map')
  assert.equal(JSON.stringify(out).includes('sample.csv'), false)
  await assert.rejects(inspectCsv({ name: 'x.csv', size: 3000000 }))
  await assert.rejects(inspectCsv(new File(['a,b\n1,2,3'], 'x.csv')))
})

test('Sign-out and revoked access drop grants and pending approvals independently of stored profiles', async (t) => {
  const { p, advance } = setup(t)
  const { id } = await p.update(ada, { action: 'connect' })
  const pending = await p.update(bob, { action: 'connect' })
  advance(6000)
  await p.update(ada, { action: 'poll', id })
  await p.update(ada, { action: 'confirm', id })
  p.revokeMissing((name) => name === ada)
  await assert.rejects(p.update(bob, { action: 'poll', id: pending.id }))
  assert.ok(p.status(ada).gems.activeUntil)
  p.forget(ada)
  assert.equal(p.status(ada).gems.activeUntil, null)
  assert.equal(p.status(ada).gems.name, 'Ada Researcher')
})
