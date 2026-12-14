import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { workspace } from '../service/workspace.mjs'
import { chatIndex, searchableChats } from '../src/desk/search.mjs'

const context = { user: 'Rae' }
const apply = (db, name, args, user = context) =>
  db.root[name]({ ...args, key: crypto.randomUUID() }, user)
const prefs = {
  depth: 'Brief',
  specialist: true,
  skill: 'Prefer measured values.',
  version: 0,
}
const result = (text, session) => ({
  text,
  session: session || crypto.randomUUID(),
  version: 'fixture',
})
test('streamed text stays transient and a draft needs approval before it changes a session', async () => {
  const requests = [],
    frames = []
  const db = workspace(undefined, async (job, _, signal, roles, progress) => {
    requests.push(job)
    progress?.({ stage: 'Writing', text: 'partial' })
    return result(
      progress ? 'shared answer' : 'Prefer measurements with units.',
      job.session,
    )
  })
  const { turn, threadId: id } = apply(db, 'askDesk', {
    text: 'How do clouds form?',
  })
  await db.pump((f) => f && frames.push(f))
  assert.equal(frames[0].text, 'partial')
  const messages = db.root.threads().find((t) => t.id === id).messages
  assert.equal(messages.at(-1).text, 'shared answer')
  apply(db, 'learnReply', { turnId: turn, note: 'Include units.' })
  await db.pump((f) => f && frames.push(f))
  assert.equal(messages.length, 2)
  assert.equal(frames.length, 1)
  assert(!requests[1].session)
  const profile = db.root.myProfile({}, context)
  assert.equal(profile.skill, '')
  assert.equal(profile.coach.state, 'COMPLETE')
  const other = { user: 'Jae' }
  assert.equal(db.root.myProfile({}, other).coach, undefined)
  apply(db, 'setPreferences', { ...prefs, skill: profile.coach.draft })
  assert.throws(() => apply(db, 'setPreferences', prefs), /changed/)
  apply(db, 'askDesk', { id, text: 'Search sources for ICON d3hp003' })
  await db.pump()
  assert.equal(requests.at(-1).session, null)
  assert.equal(requests.at(-1).search.lens, 'Prefer measurements with units.')
  apply(db, 'askDesk', { id, text: 'Please continue.' })
  await db.pump()
  assert(requests.at(-1).session)
  apply(db, 'askDesk', { id, text: 'Please continue.' }, other)
  await db.pump()
  assert.equal(requests.at(-1).session, null)
  assert(!requests.at(-1).prompt.includes('Prefer measurements'))
  assert.equal(db.root.myProfile({}, other).skill, '')
})
test('a goal limits delegation to three steps, persists and stops when access ends', async (t) => {
  const dir = mkdtempSync(tmpdir() + '/indra-goals-')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  let time = 1234,
    access = true
  const load = () =>
    workspace(
      dir + '/state.json',
      async (job, _, signal, roles, progress) => {
        assert(job.search)
        progress({ stage: 'Writing', text: 'Summary\n[[next: search again]]' })
        return result('Summary\n[[next: search again]]')
      },
      { clock: () => time, canRun: () => access },
    )
  let db = load()
  const g = apply(db, 'startGoal', {
    text: 'Compare ICON temperatures',
    cadence: 'daily',
  })
  const frames = []
  for (let n = 0; n < 5; n++) await db.pump((f) => f && frames.push(f.text))
  assert.equal(g.status, 'Scheduled')
  assert.equal(db.root.turns().length, 3)
  assert.deepEqual(frames, ['Summary\n', 'Summary\n', 'Summary\n'])
  db.stop()
  db = load()
  time += 86400000
  await db.pump()
  assert.equal(db.root.turns().length, 5)
  assert.equal(db.root.goals()[0].step, 2)
  assert.throws(
    () =>
      apply(db, 'manageGoal', { id: g.id, action: 'pause' }, { user: 'Jae' }),
    /creator/,
  )
  access = false
  await db.pump()
  assert.equal(db.root.goals()[0].status, 'Paused')
  assert.equal(db.root.turns().at(-1).state, 'CANCELLED')
  assert(!JSON.stringify(db.root.threads()[0].messages).includes('[[next'))
  db.stop()
})
test('pause aborts an active goal and prevents future work', async () => {
  let wait
  const db = workspace(
    undefined,
    async (job, path, signal) =>
      new Promise((resolve) => {
        wait = signal
        signal.addEventListener('abort', () => resolve(result('too late')))
      }),
  )
  const { id } = apply(db, 'startGoal', {
    text: 'Find project evidence',
    cadence: 'weekly',
  })
  const running = db.pump()
  apply(db, 'manageGoal', { id, action: 'pause' })
  await running
  assert(wait.aborted)
  assert.equal(db.root.goals()[0].next, null)
  assert.equal(db.root.threads()[0].messages.length, 1)
  assert.equal(db.root.turns()[0].state, 'CANCELLED')
})
test('project search matches multiple prefixes, unicode and the exact reply', () => {
  const find = chatIndex([
    {
      question: 'Coastal data',
      id: 'I2',
      messages: [{ text: 'Monsoon over 東京', turn: 'A2' }],
    },
  ])
  assert.equal(find('mon 東')[0].target, 'A2')
  assert.equal(find('coast')[0].thread, 'I2')
  assert.deepEqual(find('wrong'), [])
})
test('a chat can propose a schedule but only explicit approval creates a goal', async () => {
  const db = workspace(undefined, async () =>
    result('Please review.\n[[goal: weekly | Compare EERIE temperatures]]'),
  )
  apply(db, 'askDesk', { text: 'Monitor EERIE every week' })
  await db.pump()
  assert.deepEqual(db.root.turns()[0].goalOffer, {
    cadence: 'weekly',
    text: 'Compare EERIE temperatures',
  })
  assert.equal(db.root.threads()[0].messages.at(-1).text, 'Please review.')
  assert.equal(db.root.goals().length, 0)
})

test('Quick search and chat mentions honor the same recall and archive options', () => {
  const data = {
    threads: [
      { id: 'I2', question: 'Rainfall', messages: [] },
      { id: 'I3', question: 'Winds', messages: [] },
    ],
    archivedChats: ['I2'],
  }
  const search = chatIndex(searchableChats(data))
  assert.equal(search('Winds')[0].thread, 'I3')
  assert.deepEqual(search('Rainfall'), [])
  assert.deepEqual(
    searchableChats({ ...data, myProfile: { recall: false } }),
    [],
  )
})
