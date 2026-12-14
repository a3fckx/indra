import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { hash } from '../service/science.mjs'
import { workspace } from '../service/workspace.mjs'
import { report } from './study-fixture.mjs'
import { auditStudy, decompose } from '../service/dsl/work.mjs'
import { examples } from '../service/dsl/language.mjs'
import { variation } from '../service/dsl/frontier.mjs'
import { studyCommand } from '../service/dsl/cli.mjs'
import {
  assignments,
  planTeam,
  validSelections,
  primaryWork,
  roleNames,
  handoff,
} from '../service/team.mjs'
import { packet } from '../service/specialists.mjs'

const run = (name) => studyCommand(['run', name])
const sign = (body) => ({ ...body, digest: hash(body) })
const hit = (agent, id) => ({
  agent,
  id,
  digest: hash(id),
  title: id,
  quote: 'body of ' + id,
})

test('Within-agent steps and cross-role permissions cover every specialist and coordinator', () => {
  const covered = new Set()
  for (const role of ['planner', 'reviewer', 'explainer', 'actions', 'chat']) {
    const job = primaryWork({ role, evidence: ['R1', 'R1'] })
    assert.equal(job.steps.length, 3)
    assert.deepEqual(job.inputs, ['R1'])
  }
  for (const group of [
    ['evidence', 'commons', 'librarian'],
    ['orx', 'eerie'],
  ]) {
    const search = {
      question: 'sources',
      hits: group.map((agent) => hit(agent, agent)),
      lens: 'only break ties',
    }
    for (const task of assignments(search)) {
      covered.add(task.agent)
      const msg = packet(task, search)
      assert.equal(msg.steps.length, 3)
      if (task.agent === 'lens') {
        assert.equal(msg.preference, search.lens)
        assert.equal(msg.passages.length, group.length)
      } else {
        assert.equal(msg.preference, undefined)
        assert.deepEqual(
          msg.passages.map((p) => p.title),
          [task.agent],
        )
      }
    }
    assert.deepEqual(
      validSelections(search, [{ agent: group[0], selected: 2 }]),
      [],
    )
    assert.deepEqual(
      validSelections(search, [
        { agent: group[0], selected: 1 },
        { agent: group[0], selected: 1 },
      ]),
      [],
    )
    assert.throws(
      () => assignments({ ...search, work: [{ agent: group[0], order: [2] }] }),
      /scope/,
    )
  }
  const study = {
    study: 'S1',
    observations: ['one', 'two'],
    program: examples.overlap,
    hits: [hit('evidence', '1'), hit('evidence', '2')],
  }
  for (const task of assignments(study)) {
    covered.add(task.agent)
    const msg = packet(task, study)
    assert.deepEqual(msg.inspectInOrder, [0, 1])
    assert.equal(msg.editable, task.agent === 'scientist' ? 'above' : 'mean')
  }
  assert.deepEqual(covered, new Set(roleNames))
  assert.deepEqual(
    handoff(study, [{ agent: 'scientist', abstained: true }]).tasks.map(
      (t) => t.state,
    ),
    ['abstained', 'missing'],
  )
})

test('Only distinct in-scope human feedback reorders a role. Recall, user, archive and withdrawals are respected', () => {
  const hits = [
    hit('evidence', 'item'),
    { ...hit('evidence', 'run'), runId: 'R2' },
    hit('commons', 'catalog'),
  ]
  const search = sign({ question: 'compare', hits })
  const turns = [1, 2].map((i) => ({
    id: 'A' + i,
    threadId: 'I' + i,
    state: 'COMPLETE',
    requestedBy: 'Alice',
    request: 'question ' + i,
    search,
    report: {
      citations: hits,
      delegation: { children: [{ agent: 'evidence', selected: 2 }] },
    },
  }))
  const votes = turns.map((t) => ({
    turn: t.id,
    digest: hits[1].digest,
    useful: true,
  }))
  const db = { turns, sourceVotes: votes }
  const order = (requestedBy = 'Alice') =>
    planTeam(db, { requestedBy }, search).work.map((w) => w.order)
  assert.deepEqual(order(), [[2, 1], [3]])
  assert.deepEqual(order('Bob'), [[1, 2], [3]])
  db.archives = { [hash('Alice')]: ['I2'] }
  assert.deepEqual(order(), [[1, 2], [3]])
  db.archives = {}
  db.personal = { [hash('Alice')]: { recall: false } }
  assert.deepEqual(order(), [[1, 2], [3]])
  db.personal = {}
  db.sourceVotes.pop()
  assert.deepEqual(order(), [[1, 2], [3]])
  assert.throws(
    () => planTeam(db, {}, { ...search, question: 'changed' }),
    /changed/,
  )
})

test('A shared comparison is reduced once and both independent consumers reach the decision', async () => {
  const a = run('overlap')
  const work = await auditStudy(a, [], { root: '' })
  assert.equal(work.learning, 'disabled')
  assert.deepEqual(work.graph, decompose(a))
  assert.equal(work.checks.length, work.graph.steps.length)
  assert.equal(work.checks.filter((c) => c.id === 'cells').length, 1)
  const users = work.graph.steps.filter((s) => s.needs.includes('cells'))
  assert.equal(users[0].level, users[1].level)
  assert.deepEqual(
    users.map((s) => s.agent),
    ['skeptic', 'scientist'],
  )
  const { digest, ...body } = structuredClone(a)
  body.rows[0].selected = !body.rows[0].selected
  await assert.rejects(auditStudy(sign(body)), /verdict/)
  body.rows[0] = structuredClone(a.rows[0])
  body.rows[0].trace.changed = 0
  await assert.rejects(auditStudy(sign(body)), /arithmetic/)
  await assert.rejects(auditStudy({ ...a, supported: false }), /receipt/)
  assert.equal(
    (await auditStudy(a, [], { root: '/missing' })).learning,
    'unavailable',
  )
  assert.equal((await auditStudy(a, [], { replayOf: 'S1' })).learning, 'replay')
  assert.equal(variation(a, 'librarian', 1), undefined)
  assert.equal(variation(a, 'skeptic', 1), undefined)
  assert.equal(variation(a, 'scientist', 20), undefined)
})

test('A checked proposal can branch, close and supply a role-local edit after restart', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'team-'))
  const dispatch = []
  const open = () =>
    workspace(
      join(dir, 'state'),
      async (job) => {
        dispatch.push(job)
        return {
          text: 'Summary [1].',
          version: 'fixture',
          delegation: {
            children: [
              report('scientist', { delta: -2 }),
              report('skeptic', { delta: 50 }),
            ],
          },
        }
      },
      { encode: async (texts) => texts.map(() => new Float32Array(384)) },
    )
  let db = open()
  t.after(() => {
    db.stop()
    rmSync(dir, { recursive: true, force: true })
  })
  const call = (name, args) =>
    db.root[name]({ ...args, key: crypto.randomUUID() }, { user: 'Test' })
  const get = (id) => call('study', { id })
  const start = async (program, review, parent) => {
    const { study } = call('studyProgram', { program, review, parent })
    await db.pump()
    const record = get(study)
    assert.equal(record.study.state, 'COMPLETE', db.root.turns().at(-1).error)
    return record
  }
  assert.throws(
    () =>
      call('studyProgram', {
        program: examples.overlap,
        review: false,
        parent: 'S42',
      }),
    /project/,
  )
  const one = await start(examples.overlap, true)
  assert.equal(dispatch.length, 1)
  assert.equal(dispatch[0].assignment.review, one.handoff.plan)
  assert.equal(one.handoff.tasks.length, 2)
  assert.ok(one.handoff.tasks.every((t) => t.state === 'returned'))
  assert.equal(one.work.graph.digest, one.study.graph)
  assert.equal(one.proposals[0].delta, -2)
  assert.equal(one.proposals[1].origin, 'Default sensitivity check')
  const two = await start(one.proposals[0].program, false, one.study.id)
  assert.equal(two.study.parent.agent, 'scientist')
  assert.equal(two.study.parent.digest, one.artifact.digest)
  db.stop()
  db = open()
  assert.equal(get(one.study.id).proposals[0].completed, two.study.id)
  assert.equal(
    get(two.study.id).proposals[0].origin,
    'Reused from ' + two.study.id,
  )
  assert.equal(
    get(two.study.id).proposals[1].origin,
    'Default sensitivity check',
  )
  assert.equal(get(one.study.id).branches.length, 1)
  assert.equal(dispatch.length, 1)
  assert.ok(
    call('timeline', {}).some((entry) =>
      entry.parents.includes(one.study.turn),
    ),
  )
})

test(
  'Shunya rejects a shortcut, learns symmetric arithmetic, and transfers a frozen expression between datasets',
  { skip: !process.env.INDRA_SHUNYA_ROOT },
  async () => {
    const a = run('members'),
      b = run('mean'),
      c = run('overlap')
    const first = await auditStudy(a)
    assert.equal(first.learning, 'checked')
    assert.equal(first.skills[0].status, 'matched')
    const next = await auditStudy(b, [{ id: 'S1', artifact: a, work: first }])
    const used = next.skills[0]
    assert.equal(used.from, 'S1')
    assert.equal(used.fit, 0)
    assert.equal(used.matches, 32)
    assert.equal(used.status, 'matched')
    assert.equal(used.program, first.skills[0].program)
    const counter = await auditStudy(c)
    const gap = counter.skills.find((s) => s.node === 'gap')
    assert.ok(gap.revisions.length > 0)
    assert.equal(gap.matches, 16)
    assert.equal(gap.probeMatches, 5)
    assert.equal(gap.status, 'matched')
    const { digest, ...wrong } = structuredClone(first)
    wrong.skills[0].program = '(lambda (x0:float x1:float) (add x0 x1))'
    const rejected = await auditStudy(b, [
      { id: 'S1', artifact: a, work: sign(wrong) },
    ])
    assert.equal(rejected.skills[0].status, 'rejected')
    assert.equal(rejected.skills[0].fit, 0)
  },
)
