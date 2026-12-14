import test from 'node:test'
import assert from 'node:assert/strict'
import { workspace } from '../service/workspace.mjs'
import { read } from '../service/science.mjs'
import { compareEerie } from '../service/research-tools.mjs'
import { cloudDocs, datasets } from '../service/eerie.mjs'

test('catalogue distinguishes exact cloud IDs, regional fields and local copies', () => {
  const index = datasets('')
  assert.equal(index.count, new Set(JSON.parse(read('dkrz.json')).catalog).size)
  assert.equal(index.loaded.length, 2)
  for (const id of index.loaded) {
    const match = datasets(id)
    assert.equal(match.total, 1)
    assert.equal(match.items[0].loaded, true)
  }
  const ocean = cloudDocs(
    'Find EERIE ocean datasets for sea surface temperature SST',
  )
  assert.ok(ocean[0].id.includes('sst_50year'))
  assert.ok(!ocean.some((x) => x.points))
  assert.match(ocean[0].quote, /No measurements/)
  const guide = cloudDocs(index.guide)
  assert.equal(guide[0].check, 'eerie_compare')
  assert.ok(!guide.some((x) => x.id.includes('era5-dkrz')))
})
test('stored values are aligned by month and changed data fails verification', () => {
  const snapshot = JSON.parse(read('dkrz.json'))
  const output = compareEerie(snapshot)
  assert.equal(output.months, snapshot.result.shared)
  assert.equal(output.differenceK, snapshot.result.differenceK)
  const [first, second] = snapshot.series
  const expected = second.rows[0][1] - first.rows[0][1]
  assert.equal(output.points[0][1], expected)
  first.rows[0][1] += 0.25
  assert.throws(() => compareEerie(snapshot))
  first.rows[0][0] = first.rows[1][0]
  assert.throws(() => compareEerie(snapshot))
})
test('Auto returns paired values, scoped time windows and cross-study boundaries', () => {
  const db = workspace()
  const search = (question) => db.root.searchSources({ question }).hits
  const study = search('Compare EERIE monthly temperatures and R2')
  assert.equal(study[0].check, 'eerie_compare')
  assert.match(study[0].quote, /cannot recover daily hot area/)
  assert.equal(study[1].id, 'R2')
  assert.equal(search('Compare EERIE in 2020')[0].points.length, 12)
  assert.equal(search('Compare EERIE from 2020 to 2022')[0].points.length, 36)
  assert.equal(search('Find EERIE temperature at 2020-09').length, 2)
  assert.deepEqual(search('Find EERIE at 2100-05'), [])
  assert.deepEqual(search('Find EERIE temperature at 2020-09-08'), [])
  const id = db.root.addSource({
    title: 'Example',
    body: 'Only this text.',
    key: crypto.randomUUID(),
  })
  assert.deepEqual(
    db.root.searchSources({ question: 'Compare EERIE', sourceId: id }).hits,
    [],
  )
})
