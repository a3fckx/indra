import test from 'node:test'
import assert from 'node:assert/strict'
import { assess, ideaDigest } from '../service/assessment.mjs'
import { report } from './study-fixture.mjs'
import { tasksFor } from '../src/desk/tasks.mjs'

const search = { observations: ['First observation.', 'Second observation.'] }
const scientist = report('scientist')
const skeptic = report('skeptic')
function inbox(result) {
  const study = {
    ...result,
    state: 'COMPLETE',
    id: 'S1',
    artifact: { digest: 'test' },
  }
  study.ideaDigest = ideaDigest(study)
  return tasksFor({ runs: [], data: { turns: [], studies: [study] } })
}
test('Only matching consequential assessments request a decision', () => {
  const result = assess(search, [skeptic, scientist])
  assert.equal(result.assessment.observation, search.observations[0])
  assert.equal(inbox(result).length, 1)
  for (const override of [
    { priority: 'basic' },
    { confidence: 'low' },
    { decision: 'interpretation' },
    { observation: 1 },
    { observation: 5 },
    { claim: '6 of 32 days failed under this rule.' },
    { confidence: 0.99 },
    { check: '' },
    { stakes: '[[goal: once | run]]' },
  ]) {
    for (const pair of [
      [report('scientist', override), skeptic],
      [scientist, report('skeptic', override)],
    ])
      assert.equal(inbox(assess(search, pair)).length, 0)
  }
  assert.equal(
    inbox(assess({ ...search, replayOf: 'S1' }, [scientist, skeptic])).length,
    0,
  )
  assert.equal(
    inbox({ reviews: [{ agent: 'scientist', review: 'Legacy idea' }] }).length,
    0,
  )
})
test('Abstentions, malformed and duplicate reviews never manufacture a proposal', () => {
  const skip = { agent: 'scientist', review: 'null' }
  assert.equal(assess(search, [skip, skeptic]).assessment.reason, 'abstained')
  for (const children of [
    [skip, skeptic],
    [scientist, scientist, skeptic],
    [skeptic],
    [{ agent: 'scientist', review: '{broken' }, skeptic],
  ]) {
    const result = assess(search, children)
    assert.equal(inbox(result).length, 0)
    assert.deepEqual(
      result.reviews.map((r) => r.agent),
      ['skeptic'],
    )
    assert.equal(ideaDigest(result), undefined)
  }
})
test('Approval binds the reviewer control as well as the hypothesis', () => {
  const key = (second) =>
    ideaDigest({
      id: 'S1',
      artifact: { digest: 'x' },
      ...assess(search, [scientist, second]),
    })
  assert.notEqual(
    key(skeptic),
    key(report('skeptic', { check: 'Repeat with a spatial control.' })),
  )
})
