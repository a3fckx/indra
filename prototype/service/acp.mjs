import { createInterface } from 'node:readline'

// One child handles one turn. During session/load, OpenCode may stream old
// messages. Collect text only after the selected role and model are verified.
export async function promptAgent(
  child,
  { job, cwd, verify, signal, progress, model },
) {
  let sent = 0
  const lines = createInterface({ input: child.stdout })
  let seq = 0,
    pending,
    collect = false,
    answer = ''
  function fail(error) {
    pending?.reject(error)
    pending = null
  }
  child.once('error', () => fail(Error('Could not start OpenCode')))
  child.once('exit', () => fail(Error('OpenCode stopped before finishing')))
  child.stdin.on('error', () => fail(Error('OpenCode input closed')))
  signal.addEventListener(
    'abort',
    () => fail(Error('Turn interrupted or timed out')),
    { once: true },
  )
  function send(data) {
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...data }) + '\n')
  }
  lines.on('line', (line) => {
    let m
    try {
      m = JSON.parse(line)
    } catch {
      return fail(Error('Invalid OpenCode response'))
    }
    if (m.method && m.id != null) {
      if (m.method === 'session/request_permission')
        send({ id: m.id, result: { outcome: { outcome: 'cancelled' } } })
      else
        send({
          id: m.id,
          error: { code: -32601, message: 'Unsupported client operation' },
        })
      return
    }
    if (m.method === 'session/update') {
      const u = m.params?.update
      if (
        collect &&
        u?.sessionUpdate === 'agent_message_chunk' &&
        u.content?.type === 'text'
      ) {
        answer += u.content.text
        if (progress && Date.now() - sent >= 90 && answer.length <= 12000) {
          sent = Date.now()
          progress({ stage: 'Writing', text: answer })
        }
      }
      return
    }
    if (!pending || pending.id !== m.id) return
    if (m.error?.data?.status === 429)
      return fail(
        Error(
          'OpenCode usage limit reached. Check the account or try again later.',
        ),
      )
    if (m.error)
      return fail(
        Error(
          'OpenCode rejected ' +
            pending.method +
            ' (' +
            m.error.code +
            '). Check the local profile or start a fresh session.',
        ),
      )
    pending.resolve(m.result)
    pending = null
  })
  function call(method, params) {
    if (signal.aborted || child.exitCode !== null)
      throw Error('OpenCode interrupted')
    return new Promise((resolve, reject) => {
      const id = ++seq
      pending = { id, method, resolve, reject }
      send({ id, method, params })
    })
  }
  const info = await call('initialize', {
    protocolVersion: 1,
    clientCapabilities: {},
  })
  const base = { cwd, mcpServers: [] }
  const session = job.session
    ? await call('session/load', { ...base, sessionId: job.session })
    : await call('session/new', base)
  const sessionId = job.session || session.sessionId
  const role = 'indra-' + job.role
  const opts = session.configOptions || []
  if (!opts.find((o) => o.id === 'mode')?.options.some((o) => o.value === role))
    throw Error('Research role missing from OpenCode')
  await call('session/set_mode', { sessionId, modeId: role })
  const selected = await call('session/set_config_option', {
    sessionId,
    configId: 'model',
    value: model,
  })
  if (
    selected.configOptions?.find((o) => o.id === 'model')?.currentValue !==
    model
  )
    throw Error('OpenCode could not select ' + model)
  const link = verify()
  collect = true
  const done = await call('session/prompt', {
    sessionId,
    prompt: [{ type: 'text', text: job.prompt }],
  })
  if (done.stopReason !== 'end_turn' || !answer.trim())
    throw Error(
      'Incomplete model response. Try a shorter question or a fresh session.',
    )
  return {
    link,
    session: sessionId,
    model,
    text: answer.trim(),
    version: info.agentInfo?.version,
    usage: done.usage,
  }
}
