import { report } from './study-fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { mkdtempSync, rmSync } from 'node:fs'
import { workspace } from '../service/workspace.mjs'
import { tasksFor } from '../src/desk/tasks.mjs'

const act = (db, name, args = {}, user = 'Alex') =>
  db.root[name]({ ...args, key: crypto.randomUUID() }, { user })
const model = async (job) => ({
  text: 'Review the forecast against an independent member.',
  session: crypto.randomUUID(),
  delegation: {
    children: job.search?.study
      ? [
          report('scientist', { priority: 'basic' }),
          report('skeptic', { priority: 'basic' }),
        ]
      : [],
  },
})
function setup(t, opts = {}) {
  const dir = mkdtempSync(tmpdir() + '/indra-inbox-')
  const connect = () =>
    workspace(dir + '/project.json', model, {
      encode: async (texts) => texts.map(() => new Float32Array(384)),
      ...opts,
    })
  t.after(() => rmSync(dir, { force: true, recursive: true }))
  return connect
}
test('Home is a persistent shared channel, normal chats and separate projects stay independent', async (t) => {
  const load = setup(t)
  const a = load()
  assert.equal(a.root.homeThread(), undefined)
  const { threadId } = act(a, 'askDesk', {
    home: true,
    text: 'What could explain the temperature gap?',
  })
  await a.pump()
  const first = a.root.turns().at(-1)
  a.stop()
  const b = load()
  assert.equal(b.root.homeThread(), threadId)
  const second = act(b, 'askDesk', { home: true, text: 'What else?' }, 'Jo')
  await b.pump()
  assert.equal(second.threadId, threadId)
  assert.notEqual(b.root.turns().at(-1).session, first.session)
  assert.notEqual(
    act(b, 'askDesk', { text: 'Separate analysis' }).threadId,
    threadId,
  )
  assert.throws(() =>
    act(b, 'askDesk', { home: true, id: 'I1', text: 'wrong channel' }),
  )
  assert.equal(workspace().root.homeThread(), undefined)
  b.stop()
})
test('Brief publishes once at local time, persists, catches up on restart and checks access', async (t) => {
  let now = Date.parse('2027-01-02T02:29:00Z'),
    access = true
  const load = setup(t, { clock: () => now, canRun: () => access })
  let db = load()
  const settings = { zone: 'Asia/Kolkata', time: '08:00', enabled: true }
  const read = (who) => act(db, 'dailyBrief', {}, who)
  act(db, 'configureBrief', settings)
  const note = act(db, 'saveEntry', { text: 'Ocean uptake' })
  note.at = new Date(now).toISOString()
  act(db, 'configureBrief', { ...settings, time: '05:00', initialize: true })
  assert.equal(read().time, '08:00')
  assert.equal(read().history.length, 0)
  assert.equal(read('Jo'), null)
  now += 60000
  await db.pump()
  const d = read().history[0]
  assert.deepEqual(
    d.items.map((i) => i.id),
    [note.id],
  )
  assert.equal(read().unread, true)
  act(db, 'readBrief', { date: d.date })
  await db.pump()
  assert.equal(read().unread, false)
  assert.equal(read().history.length, 1)
  db.stop()
  now += 86400000
  access = false
  db = load()
  await db.pump()
  assert.equal(read().history.length, 1)
  access = true
  now += 60000
  await db.pump()
  assert.equal(read().history.length, 2)
  assert.deepEqual(read().history[0].items, [])
  assert.equal(read().unread, false)
  act(db, 'configureBrief', { ...settings, enabled: false })
  now += 86400000
  await db.pump()
  assert.equal(read().history.length, 2)
  assert.equal(db.root.turns().length, 0)
  assert.throws(() => act(db, 'configureBrief', { ...settings, time: '25:30' }))
  assert.throws(() =>
    act(db, 'configureBrief', { ...settings, zone: 'not-a-zone' }),
  )
  db.stop()
})
test('A hypothesis can be tracked once without launching an experiment. Passing creates no task.', async (t) => {
  const db = setup(t)()
  for (const [kind, pursue] of [
    ['icon', true],
    ['eerie', false],
  ]) {
    const { threadId } = act(db, 'askDesk', { text: '/discover ' + kind })
    await db.pump()
    const study = act(db, 'studies')[0]
    const args = { id: study.id, digest: study.ideaDigest, pursue }
    assert.ok(args.digest)
    assert.equal(study.assessment.reason, 'routine')
    assert.equal(study.task, undefined)
    assert.throws(() => act(db, 'reviewIdea', { ...args, digest: 'wrong' }))
    const decision = act(db, 'reviewIdea', args)
    assert.throws(() => act(db, 'reviewIdea', args, 'Jo'), /already reviewed/)
    assert.equal(!!decision.task, pursue)
    const tasks = tasksFor({
      data: {
        studies: act(db, 'studies'),
        discussions: db.root.discussions(),
        threads: db.root.threads(),
        turns: [],
      },
      runs: [],
    })
    assert.ok(tasks.every((x) => !x.idea))
    assert.equal(tasks.length, 1)
    if (pursue) assert.ok(tasks[0].thread.startsWith(threadId + '/'))
    assert.equal(db.run('R3').state, 'NEEDS_APPROVAL')
    assert.equal(
      db.root.threads().find((t) => t.id === threadId).hypotheses.length,
      0,
    )
  }
  const settings = { time: '00:00', zone: 'UTC', enabled: true }
  const last = act(db, 'studies')[0]
  act(db, 'archiveChat', { threadId: last.threadId, archived: true })
  act(db, 'configureBrief', settings)
  act(db, 'configureBrief', settings, 'Jo')
  const studies = (who) =>
    act(db, 'dailyBrief', {}, who).history[0].items.filter(
      (i) => i.kind === 'study',
    )
  assert.equal(studies().length, 1)
  assert.equal(studies('Jo').length, 2)
  const date = act(db, 'dailyBrief').history[0].date
  assert.throws(() => act(db, 'discussBrief', { date }, 'Neil'))
  const brief = act(db, 'discussBrief', { date })
  assert.notEqual(brief.threadId, db.root.homeThread())
  assert.equal(
    db.root.threads().find((t) => t.id === brief.threadId).question,
    'Daily brief · ' + date,
  )
  assert.deepEqual(act(db, 'discussBrief', { date }), brief)
  const turn = db.root.turns().at(-1)
  assert.equal(turn.search, undefined)
  assert.equal(turn.briefDate, date)
  const prompt = turn.prompt
  assert.ok(prompt.includes(studies()[0].detail))
  assert.ok(!prompt.includes(last.finding))
  await db.pump()
  act(db, 'readBrief', { date: act(db, 'dailyBrief').history[0].date })
  assert.equal(act(db, 'dailyBrief', {}, 'Jo').unread, true)
  db.stop()
})
