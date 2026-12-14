import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { parse, validate } from 'graphql'
import { schema, workspace } from '../service/workspace.mjs'

const key = () => crypto.randomUUID()
const file = (path) =>
  readFileSync(new URL('../../research/' + path, import.meta.url), 'utf8')
test('shared operations validate and local knowledge links back to evidence', async () => {
  assert.deepEqual(validate(schema, parse(file('example.graphql'))), [])
  const db = workspace()
  const { data, errors } = await db.query(
    'mutation{ask(question:"hot area",sources:["evidence"],key:"example"){citations wroteFindings {evidence {runId}}}}',
  )
  assert.equal(errors, undefined)
  assert.deepEqual(data.ask.citations, ['R2'])
  assert.equal(data.ask.wroteFindings[0].evidence[0].runId, 'R2')
})
test('both ICON diagnostics match every record of the Python study', () => {
  const db = workspace()
  const csv = file('icon/daily.csv')
    .trim()
    .split('\n')
    .slice(1)
    .map((x) => x.split(','))
  assert.equal(csv.length, 64)
  for (const [id, offset, n] of [
    ['R1', 3, 64],
    ['R2', 6, 0],
  ]) {
    const r = db.run(id)
    assert.equal(r.passed, n)
    assert.equal(r.rows.length, 64)
    r.rows.forEach((row, i) => {
      assert.equal(row.record, +csv[i][1])
      assert.equal(row.date, csv[i][2].slice(0, 10))
      for (const [j, x] of [row.measured, row.reference, row.gap].entries())
        assert.ok(Math.abs(x - Number(csv[i][offset + j])) < 1e-11)
    })
  }
})
test('approval is bound to the plan, pause and restart retain the queue', (t) => {
  const dir = mkdtempSync(tmpdir() + '/indra-test-')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  let db = workspace(dir + '/state.json')
  const plan = { estimateId: 'P3', planDigest: db.run('R3').planDigest }
  db.tick()
  assert.equal(db.run('R3').state, 'NEEDS_APPROVAL')
  assert.throws(
    () => db.root.submit({ ...plan, decisionId: 'DR2', key: key() }),
    /approval/,
  )
  assert.throws(
    () =>
      db.root.decide({
        ...plan,
        planDigest: 'different',
        allow: true,
        key: key(),
      }),
    /changed/,
  )
  const request = { ...plan, allow: true, key: key() }
  const decision = db.root.decide(request)
  assert.deepEqual(db.root.decide(request), decision)
  assert.throws(
    () => db.root.decide({ ...request, allow: false }),
    /key already used/,
  )
  db.root.submit({ ...plan, decisionId: decision.id, key: key() })
  db.root.pause({ value: true, key: key() })
  db = workspace(dir + '/state.json')
  db.tick()
  assert.equal(db.run('R3').state, 'QUEUED')
  db.root.pause({ value: false, key: key() })
  db.tick()
  assert.equal(db.run('R3').state, 'RUNNING')
  db.tick()
  assert.equal(db.run('R3').passed, 64)
  assert.equal(db.run('R3').maxAbsDifference, 0)
  assert.ok(workspace(dir + '/state.json').run('R3').receipt)
})
test('exact reuse, new replay and cancellation retain different histories', () => {
  const db = workspace()
  const estimate = db.root.plan({
    testId: 'T2',
    providerId: 'local',
    key: key(),
  })
  assert.equal(estimate.approvalRequired, false)
  assert.equal(db.run(estimate.runId).reusedFrom, 'R2')
  const replay = db.root.replay({ runId: 'R2', key: key() })
  assert.equal(replay.state, 'NEEDS_APPROVAL')
  db.root.cancel({ runId: replay.id, key: key() })
  db.tick()
  assert.equal(db.run(replay.id).state, 'CANCELLED')
  assert.equal(db.run(replay.id).receipt, undefined)
})
test('a negative finding can yield a reproducible procedure after review', () => {
  const { root } = workspace()
  const s = root.saveSkillFromArtifact({
    artifactId: 'R2',
    name: 'Area comparison',
    trigger: 'hot area',
    key: key(),
  })
  const proposalId = root.proposals()[0].id
  assert.throws(() => root.promote({ proposalId, key: key() }), /replay/)
  assert.equal(
    root.testSkill({ skillId: s.id, key: key() }).verdict,
    'WITHIN_TOLERANCE',
  )
  assert.equal(root.promote({ proposalId, key: key() }).state, 'PROMOTED')
  assert.equal(root.skills({})[0].autoLoad, true)
})
