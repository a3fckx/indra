import assert from 'node:assert/strict'
import test from 'node:test'
import { examples } from '../service/dsl/language.mjs'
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

test('Greetings route to chat without inherited measurements and leave open work resumable', async (t) => {
  const jobs = []
  const db = workspace(undefined, async (job) => {
    jobs.push(job)
    return {
      text: jobs.length === 1 ? 'Results.\n' + marker : 'Hello!',
      session: crypto.randomUUID(),
    }
  })
  t.after(() => db.stop())
  call(db, 'askDesk', { id: 'I1', text: 'Compare the two grids' })
  await db.pump()
  call(db, 'askAuto', { id: 'I1', text: 'Hi, Indra!' })
  await db.pump()
  assert.equal(jobs[1].role, 'chat')
  assert.equal(jobs[1].session, null)
  assert.doesNotMatch(jobs[1].prompt, /Earlier messages|ICON|threshold|grids/)
  assert.equal(jobs[1].search, undefined)
  assert.equal(call(db, 'homeCards')[0].turn, jobs[0].id)
  call(db, 'askDesk', { id: 'I1', text: 'Hi, compare the two grids again' })
  await db.pump()
  assert.match(jobs[2].prompt, /compare the two grids again/)
  assert.equal(jobs[2].session, db.root.turns()[0].session)
})

test('An explicit next question is editable, quiet on settled replies and never a tool command', async (t) => {
  let text
  const db = workspace(undefined, async () => ({
    text,
    session: crypto.randomUUID(),
  }))
  t.after(() => db.stop())
  const reply = async (output, question = 'Explain warming') => {
    text = output
    call(db, 'askDesk', { id: 'I1', text: question })
    await db.pump()
    return call(db, 'homeCards')[0]?.question
  }
  assert.equal(
    await reply(
      'The effect may be seasonal.\nHow does the trend change after detrending?',
    ),
    'How does the trend change after detrending?',
  )
  assert.equal(
    await reply('Result\n' + marker),
    'How does the trend change after detrending?',
  )
  assert.equal(
    await reply(
      'Result\n' + marker,
      'How does the trend change after detrending?',
    ),
    undefined,
  )
  assert.equal(await reply('Result\nWould you like help?'), undefined)
  assert.equal(await reply('Result\nCould you send the file?'), undefined)
  assert.equal(
    await reply('Result\n[[resume: Warming | Settled | -]]'),
    undefined,
  )
  assert.equal(
    await reply(
      'Result\n[[resume: Warming | Review | Should we publish this?]]',
    ),
    undefined,
  )
})

test('A general question in the pilot does not inherit sample thresholds', async (t) => {
  const db = workspace(undefined, run)
  t.after(() => db.stop())
  call(db, 'askDesk', {
    id: 'I1',
    text: 'Can two maps show equal hot areas but different hot cells?',
  })
  await db.pump()
  assert.doesNotMatch(db.root.turns()[0].prompt, /300 K|ICON|R1|R2/)
})

test('Continuing a local study gives the model separate descriptive statistics for excluded records', async (t) => {
  let prompt
  const db = workspace(undefined, async (job) => {
    prompt = job.prompt
    return run(job)
  })
  t.after(() => db.stop())
  const job = call(db, 'studyProgram', {
    program: examples.overlap,
    review: false,
  })
  await db.pump()
  const card = call(db, 'homeCards')[0]
  assert.match(card.question, /6 selected and 26 excluded/)
  call(db, 'askDesk', {
    id: job.threadId,
    resume: card.turn,
    text: card.question,
  })
  await db.pump()
  const stats = JSON.parse(
    prompt.split('\n').find((line) => line.startsWith('{"study":')),
  )
  assert.equal(stats.study, job.study)
  assert.deepEqual(
    stats.groups.map((g) => [g.selected, g.count]),
    [
      [true, 6],
      [false, 26],
    ],
  )
  assert.ok(stats.groups.every((g) => g.min <= g.mean && g.mean <= g.max))
})
