import test from 'node:test'
import assert from 'node:assert/strict'
import { workspace } from '../service/workspace.mjs'
import { shortcut } from '../src/desk/intent.mjs'
import { wave, readAudio, transcribe } from '../service/voice.mjs'
import { pcm16 } from '../src/desk/voice.mjs'
import { Readable } from 'node:stream'

const mutate = (db, name, args, user = 'Rae') =>
  db.root[name]({ ...args, key: crypto.randomUUID() }, { user })
const chat = async (db, text, id, user) => {
  const { turn } = mutate(db, 'askDesk', { text, id }, user)
  await db.pump()
  const job = db.root.turns().find((t) => t.id === turn)
  assert.equal(job.state, 'COMPLETE', job.error)
  return job
}
test('one project companion retrieves public excerpts, never hidden prompts or another project', async () => {
  const requests = []
  const run = async (j) => {
    requests.push(j)
    return {
      text: 'The observatory is on Gull Island.',
      session: j.session || crypto.randomUUID(),
    }
  }
  const db = workspace(undefined, run)
  const first = await chat(db, 'Call this observatory Snowberry')
  first.prompt += ' hidden test prompt'
  const next = await chat(db, 'Remember the Snowberry observatory?')
  assert.match(requests.at(-1).prompt, /Gull Island/)
  assert.doesNotMatch(requests.at(-1).prompt, /hidden test prompt/)
  assert.equal(next.recalled[0].id, first.threadId)
  assert.equal(next.recalled[0].target, first.id)
  const same = await chat(db, 'Continue', next.threadId)
  assert.equal(same.session, next.session)
  const other = await chat(db, 'Continue', next.threadId, 'Jae')
  assert.notEqual(same.session, other.session)
  mutate(db, 'archiveChat', { threadId: first.threadId, archived: true })
  const hidden = await chat(db, 'What was the Snowberry observatory?')
  assert(!hidden.recalled?.some((item) => item.id === first.threadId))
  const visible = await chat(
    db,
    'Remember the Snowberry observatory?',
    undefined,
    'Jae',
  )
  assert(visible.recalled.some((item) => item.id === first.threadId))
  mutate(db, 'setPreferences', {
    depth: 'Auto',
    skill: '',
    specialist: false,
    version: 0,
    recall: false,
  })
  const off = await chat(db, 'Summarize previous chats')
  assert(!off.recalled)
  assert.equal(db.root.myProfile({}, { user: 'Rae' }).recall, false)
  assert.notEqual(db.root.myProfile({}, { user: 'Jae' }).recall, false)
  const isolated = await chat(
    workspace(undefined, run),
    'What about Snowberry?',
  )
  assert(!isolated.recalled)
  assert(!requests.at(-1).prompt.includes('Gull Island'))
})
test('a project chat watch coalesces researcher questions and cannot wake itself', async () => {
  let now = 1000,
    allowed = true
  const requests = []
  const db = workspace(
    undefined,
    async (j) => {
      requests.push(j)
      return { text: 'Complete', session: crypto.randomUUID() }
    },
    { clock: () => now, canRun: () => allowed },
  )
  const g = mutate(db, 'startGoal', {
    text: 'What changed in our research?',
    cadence: 'chats',
  })
  await db.pump()
  assert.equal(g.status, 'Scheduled')
  now += 3600001
  await db.pump()
  assert.equal(requests.length, 1)
  await chat(db, 'Check station Marigold', undefined, 'Jae')
  await db.pump()
  assert.equal(requests.filter((r) => r.goalId).length, 2)
  assert.match(requests.at(-1).prompt, /Marigold/)
  await chat(db, 'Next station is Juniper')
  assert.equal(requests.filter((r) => r.goalId).length, 2)
  now += 3600001
  await db.pump()
  assert.equal(requests.filter((r) => r.goalId).length, 3)
  now += 3600001
  await db.pump()
  assert.equal(requests.filter((r) => r.goalId).length, 3)
  allowed = false
  await db.pump()
  assert.equal(g.status, 'Paused')
})
test('OpenCode progress retains real specialist completions and offers only reviewed controls', async () => {
  const db = workspace(undefined, async (j, p, s, r, notify) => {
    notify({
      stage: 'Reviewing sources',
      agents: ['eerie', 'evidence'],
      sourceCount: 3,
    })
    notify({ stage: 'Reviewing sources', completed: ['eerie'] })
    notify({ stage: 'Writing', text: 'Check your project.\n[[open: profi' })
    return {
      text: 'Check your project.\n[[open: profile]]',
      session: 'fixture',
    }
  })
  const frames = []
  const { threadId } = mutate(db, 'askDesk', {
    text: 'How do I change preferences?',
  })
  await db.pump((f) => f && frames.push(f))
  assert.deepEqual(frames.at(-1).completed, ['eerie'])
  assert.equal(frames.at(-1).sourceCount, 3)
  assert.equal(frames.at(-1).text.trim(), 'Check your project.')
  assert.equal(db.root.turns()[0].openOffer, 'profile')
  assert.equal(
    db.root
      .threads()
      .find((t) => t.id === threadId)
      .messages.at(-1).text,
    'Check your project.',
  )
  assert.equal(db.root.goals().length, 0)
})
test('spoken phrases and typed navigation share the same controls', () => {
  assert.deepEqual(
    shortcut('Hey Indra, please open my notebook.'),
    shortcut('/notebook'),
  )
  assert.deepEqual(
    shortcut('Search my chats for Gull Island.'),
    shortcut('/search Gull Island'),
  )
  assert.equal(shortcut('What can we tell from my notebook?'), null)
  assert.equal(shortcut('The report says open my profile'), null)
})
test('dictation is bounded, normalized PCM with no silent hallucinations', async () => {
  const chunks = [
    new Float32Array(48000).fill(0.5),
    new Float32Array(48000).fill(-2),
  ]
  const data = Buffer.from(pcm16(chunks, 48000))
  assert.equal(data.length, 64000)
  assert.equal(data.readInt16LE(0), 16384)
  assert.equal(data.readInt16LE(32000), -32767)
  const wav = wave(await readAudio(Readable.from([data])))
  assert.equal(wav.readUInt32LE(24), 16000)
  assert.equal(wav.readUInt32LE(40), 64000)
  assert.equal(await transcribe(Buffer.alloc(32000)), '')
  await assert.rejects(
    readAudio(Readable.from([Buffer.alloc(960002)])),
    /30 seconds/,
  )
  await assert.rejects(readAudio(Readable.from([Buffer.alloc(8101)])), /longer/)
})
