import assert from 'node:assert/strict'
import test from 'node:test'
import { workspace } from '../service/workspace.mjs'
import { continuation, visibleReply } from '../service/home.mjs'

const marker =
  '[[resume: Coastal warming | The seasonal cycle could mask a trend. | How does the trend change after detrending?]]'
const call = (db, name, args = {}, user = 'Ada') =>
  db.root[name]({ ...args, key: crypto.randomUUID() }, { user })
const run = async (job) => ({
  text:
    job.request === 'Thanks'
      ? 'Any time.'
      : '## Warming\n\nObserved a difference.\n' + marker,
  session: crypto.randomUUID(),
})
test('Only bounded text becomes a card, outside streamed and saved messages', () => {
  for (let i = 1; i <= marker.length; i++)
    assert.equal(visibleReply('Answer' + marker.slice(0, i)), 'Answer')
  assert.equal(continuation('Answer\n' + marker).card.title, 'Coastal warming')
  for (const input of [
    '[[resume: incomplete',
    '[[resume: title | where | /run R1?]]',
    '[[resume: title | https://example.com | What next?]]',
    '[[resume: topic | summary | What next? | I42]]',
  ])
    assert.deepEqual(continuation('Answer\n' + input), {
      text: 'Answer',
      card: null,
    })
})
test('Home resolves only visible project links and refreshes them after turns, saves and archives', async (t) => {
  const db = workspace(undefined, run),
    other = workspace(undefined, run)
  t.after(() => {
    db.stop()
    other.stop()
  })
  const first = call(db, 'askDesk', {
    text: 'Compare coastal warming across seasons',
  })
  await db.pump()
  const cards = (user) => call(db, 'homeCards', {}, user)
  assert.equal(cards().length, 1)
  assert.equal(
    cards()[0].question,
    'How does the trend change after detrending?',
  )
  assert.ok(!db.root.threads()[0].messages.at(-1).text.includes('[[resume'))
  assert.deepEqual(call(other, 'homeCards'), [])
  assert.deepEqual(db.root.homeCards({}, {}), [])
  const second = call(db, 'askDesk', {
    text: 'Compare seasonal coastal warming with ' + first.threadId,
  })
  await db.pump()
  const note = call(db, 'saveEntry', {
    threadId: second.threadId,
    turnId: second.turn,
  })
  assert.deepEqual(cards()[0].links, [
    { kind: 'notebook', id: note.id },
    { kind: 'chat', id: first.threadId },
  ])
  call(db, 'archiveChat', { threadId: first.threadId, archived: true })
  assert.equal(cards().length, 1)
  assert.equal(cards()[0].links.length, 1)
  assert.equal(cards('Other').length, 2)
  call(db, 'setPreferences', {
    depth: 'Auto',
    skill: '',
    version: 0,
    recall: false,
  })
  assert.deepEqual(cards(), [])
  assert.equal(cards('Other').length, 2)
})
test('Multiple turns replace a suggestion, with open tasks still directly reachable', async (t) => {
  const db = workspace(undefined, run)
  t.after(() => db.stop())
  const first = call(db, 'askDesk', { text: 'Compare temperature gaps.' })
  await db.pump()
  const second = call(db, 'askDesk', {
    id: first.threadId,
    text: 'Check another window.',
  })
  await db.pump()
  const cards = () => call(db, 'homeCards')
  assert.deepEqual(
    cards().map((c) => c.turn),
    [second.turn],
  )
  const task = call(db, 'trackReply', { turnId: first.turn })
  assert.deepEqual(
    cards().map((c) => c.turn),
    [first.turn, second.turn],
  )
  assert.equal(cards()[0].question, undefined)
  call(db, 'respond', { id: task.id, action: 'resolve' })
  assert.deepEqual(
    cards().map((c) => c.turn),
    [second.turn],
  )
  call(db, 'askDesk', { home: true, text: 'Thanks' })
  await db.pump()
  assert.equal(cards().length, 1)
  assert.equal(db.root.turns().length, 3)
})
test('Home keeps distinct topics and reattaches the selected reply after intervening turns', async (t) => {
  const db = workspace(undefined, async (job) => {
    if (job.request === 'Radiation')
      assert.match(
        job.prompt,
        /selected this earlier reply.*\n"Clouds answer."/,
      )
    return {
      text:
        job.request +
        ' answer.\n' +
        marker.replace('Coastal warming', job.request),
      session: crypto.randomUUID(),
    }
  })
  t.after(() => db.stop())
  const ask = async (text, resume) => {
    const ref = call(db, 'askDesk', { home: true, text, resume })
    await db.pump()
    return ref.turn
  }
  const a = await ask('Clouds')
  const b = await ask('Temperature')
  assert.deepEqual(
    call(db, 'homeCards').map((c) => c.turn),
    [b, a],
  )
  const c = await ask('Radiation', a)
  assert.deepEqual(
    call(db, 'homeCards').map((c) => c.turn),
    [c, b],
  )
  assert.equal(db.root.turns().at(-1).resumedFrom, a)
  const ref = call(db, 'askDesk', { text: 'Another chat' })
  await db.pump()
  assert.throws(
    () =>
      call(db, 'askDesk', {
        home: true,
        text: 'Wrong thread',
        resume: ref.turn,
      }),
    /this chat/,
  )
})
