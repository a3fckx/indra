import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { modelAccounts } from '../service/model-account.mjs'
import { profileEnv } from '../service/opencode-profile.mjs'
import { workspace } from '../service/workspace.mjs'
import { route } from '../service/inference.mjs'
import { examples } from '../service/dsl/language.mjs'

const alice = 'alice@example.test',
  bob = 'bob@example.test'
const key = 'oc_sk_synthetic_fixture'
const model = 'console-openai/alpha'
const connect = { action: 'connect', key, model, revision: 'default' }
const me = {
  permissions: 'restricted',
  scopes: ['models:read', 'models:request'],
  credential: {
    kind: 'personal_key',
    user: { id: 'user_fixture', email: alice },
  },
}
function chat(
  id,
  base_url = 'https://opencode.ai/inference/custom/conn_fixture',
  sdk = 'openai-compatible',
) {
  return {
    id,
    type: 'chat',
    name: id,
    api: {
      'chat-completions': {
        base_url,
        sdk: { opencodeai: '@opencode/ai/providers/' + sdk },
      },
    },
  }
}
const catalog = {
  'console-openai': {
    id: 'console-openai',
    models: {
      alpha: chat('alpha'),
      qwen3: chat('qwen3'),
      alias: { ...chat('alias'), name: 'Qwen' },
      beta: chat('beta'),
      other: chat('other', 'https://example.test'),
      embed: { ...chat('embed'), type: 'embedding' },
      bad: chat('bad', undefined, 'unverified'),
    },
  },
  opencode: {
    id: 'opencode',
    models: {
      delta: chat('delta', 'https://opencode.ai/inference/v1', 'anthropic'),
    },
  },
  'opencode-go': {
    id: 'opencode-go',
    models: {
      gamma: chat(
        'gamma',
        'https://opencode.ai/inference/go/v1',
        'openai/responses',
      ),
    },
  },
}
const mock = async (url, opts) => {
  assert.equal(opts.headers.authorization, 'Bearer ' + key)
  assert.equal(opts.redirect, 'error')
  if (url === 'https://opencode.ai/console/api/v2/me') return Response.json(me)
  assert.equal(url, 'https://opencode.ai/console/api/v1/models')
  return Response.json(catalog)
}
function files(t) {
  const dir = mkdtempSync(join(tmpdir(), 'indra-account-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return [join(dir, 'preference'), join(dir, 'project')]
}

test('Personal Console lists approved chats only and protects connection state on failure', async () => {
  const models = modelAccounts(null, mock)
  const choices = await models.update(alice, { action: 'check', key })
  assert.deepEqual(
    choices.models.map((x) => x.model),
    [model, 'console-openai/beta', 'opencode/delta', 'opencode-go/gamma'],
  )
  assert.equal(models.preference(alice), undefined)
  for (const other of [
    'console-openai/embed',
    'opencode/hallucinated',
    'unknown',
  ])
    await assert.rejects(
      models.update(alice, { ...connect, model: other }),
      /available/,
    )
  for (const change of [
    { permissions: 'all' },
    { scopes: ['models:read'] },
    { credential: { kind: 'service_key' } },
  ])
    await assert.rejects(
      modelAccounts(null, async () =>
        Response.json({ ...me, ...change }),
      ).update(alice, connect),
      /Models only/,
    )
  await assert.rejects(
    modelAccounts(null, async () => {
      throw Error(key)
    }).update(alice, connect),
    /Could not reach OpenCode Console/,
  )
  await assert.rejects(
    models.update(alice, { ...connect, key: 'vendor-key' }),
    /OpenCode Console API key/,
  )
  await assert.rejects(
    models.update(alice, connect, () => false),
    /access/,
  )
  assert.equal(models.preference(alice), undefined)
})

test('Console selections are scoped, cancellable and isolated from project files and the host login', async (t) => {
  const [file] = files(t)
  const models = modelAccounts(file, mock)
  const saved = await models.update(alice, connect)
  assert.equal(saved.choice.model, model)
  assert.equal(models.preference(bob), undefined)
  assert.equal(modelAccounts(null, mock).preference(alice), undefined)
  assert.ok(!JSON.stringify(saved).includes(key))
  assert.ok(!readFileSync(file, 'utf8').includes(key))
  const job = { requestedBy: alice, model, modelRevision: saved.revision }
  const signal = new AbortController().signal
  let temp
  await models.run(job, signal, async (personal, secret) => {
    temp = personal.home
    const config = personal.config()
    assert.ok(!JSON.stringify(config).includes(key))
    const env = profileEnv(temp, {
      personal: true,
      hosted: true,
      consoleKey: secret,
    })
    assert.equal(env.INDRA_CONSOLE_KEY, key)
    assert.equal(env.OPENCODE_API_KEY, undefined)
    assert.equal(env.XDG_DATA_HOME, join(temp, 'data'))
    assert.deepEqual(Object.keys(config.providers), ['indra-console'])
    assert.deepEqual(Object.keys(config.providers['indra-console'].models), [
      'alpha',
    ])
    assert.equal(config.model, 'indra-console/alpha')
    await models.update(alice, {
      action: 'select',
      model: 'opencode/delta',
      revision: saved.revision,
    })
    assert.equal(personal.signal.aborted, true)
  })
  assert.equal(existsSync(temp), false)
  await assert.rejects(models.run(job, signal, assert.fail), /changed/)
  await assert.rejects(
    models.run({ ...job, requestedBy: bob }, signal, assert.fail),
    /disconnected/,
  )
  await assert.rejects(
    models.update(alice, { action: 'disconnect', revision: saved.revision }),
    /changed/,
  )
  const reopened = modelAccounts(file, mock)
  assert.equal(reopened.preference(alice).connected, false)
  models.revokeMissing((user) => user === bob)
  assert.equal(models.preference(alice).connected, false)
  await models.update(alice, {
    action: 'disconnect',
    revision: models.status(alice).revision,
  })
  assert.equal(models.preference(alice), undefined)
})

test('Foreground chat pins the payer, rejects a stale turn and keeps measurements local', async (t) => {
  const [file, path] = files(t)
  const models = modelAccounts(file, mock)
  const saved = await models.update(alice, connect)
  const seen = []
  const db = workspace(
    path,
    async (job, _store, _signal, _roles, _progress, secret, personal) => {
      seen.push([job.requestedBy, job.model, secret === key, personal?.model])
      assert.equal(job.session, null)
      return {
        text: 'Fixture response',
        version: 'test',
        session: 'fixture-session',
      }
    },
    { models },
  )
  t.after(() => db.stop())
  const ask = (user, id) =>
    db.root.askDesk(
      { text: 'Explain rainfall.', id, key: crypto.randomUUID() },
      { user },
    )
  assert.equal(db.root.runtime({}, { user: alice }).personal, true)
  assert.equal(db.root.runtime({}, { user: bob }).model, route.label)
  const { threadId } = ask(alice)
  await db.pump()
  ask(bob, threadId)
  await db.pump()
  assert.deepEqual(seen, [
    [alice, model, true, model],
    [bob, route.model, false, undefined],
  ])
  ask(alice, threadId)
  await models.update(alice, {
    action: 'select',
    model: 'opencode/delta',
    revision: saved.revision,
  })
  await db.pump()
  assert.equal(db.root.turns().at(-1).state, 'FAILED')
  assert.equal(seen.length, 2)
  models.forget(alice)
  assert.throws(() => ask(alice), /Reconnect/)
  db.root.studyProgram(
    { program: examples.overlap, review: false, key: crypto.randomUUID() },
    { user: alice },
  )
  await db.pump()
  assert.equal(db.root.turns().at(-1).state, 'COMPLETE')
  assert.equal(seen.length, 2)
  assert.ok(!readFileSync(path, 'utf8').includes(key))
})
