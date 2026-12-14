import { homedir } from 'node:os'
import { route } from './inference.mjs'
import { fileURLToPath } from 'node:url'
// OpenCode owns child sessions. A one-turn, loopback OpenAI-compatible
// dispatcher schedules a fixed plan. Only the child models perform inference.
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from 'node:fs'
import { hash } from './science.mjs'

const agents = [
  'orx',
  'commons',
  'librarian',
  'evidence',
  'eerie',
  'lens',
  'scientist',
  'skeptic',
]
const rubric = readFileSync(
  new URL('../agents/study-review.md', import.meta.url),
  'utf8',
)
const files = new Map(
  agents.map((id) => {
    let body = readFileSync(
      new URL('../agents/specialists/indra-' + id + '.md', import.meta.url),
      'utf8',
    )
    if (id === 'scientist' || id === 'skeptic')
      body = body.replace('\n---\n', () => '\n---\n' + rubric + '\n')
    if (
      !/^---\ndescription: [^\n]+\nmode: subagent\npermissions:\n  - action: "\*"\n    resource: "\*"\n    effect: deny\n---\n/.test(
        body,
      ) ||
      /\{(?:env|file):/i.test(body)
    )
      throw Error('Invalid specialist ' + id)
    return [id, body]
  }),
)
export const specialistVersion = hash([...files])
export function tasksFor(search) {
  if (search.study)
    return ['scientist', 'skeptic'].map((agent) => ({
      agent,
      ids: search.hits.map((_, i) => i + 1),
    }))
  const tasks = [...new Set(search.hits.map((h) => h.agent))]
    .slice(0, 3)
    .map((agent) => ({
      agent,
      ids: search.hits
        .map((h, i) => (h.agent === agent ? i + 1 : null))
        .filter(Boolean),
    }))
  if (search.lens)
    tasks.push({ agent: 'lens', ids: search.hits.map((_, i) => i + 1) })
  return tasks
}
function taskCall(task, search, index) {
  const prompt = JSON.stringify({
    question: search.question,
    ...(search.study
      ? { observations: Object.fromEntries(search.observations.entries()) }
      : {}),
    ...(task.agent === 'lens' ? { preference: search.lens } : {}),
    passages: task.ids.map((n) => ({
      label: n,
      title: search.hits[n - 1].title,
      quote: search.hits[n - 1].quote,
    })),
  })
  return {
    index,
    id: 'call_indra_' + index,
    type: 'function',
    function: {
      name: 'subagent',
      arguments: JSON.stringify({
        agent: 'indra-' + task.agent,
        description: search.study
          ? 'Review the experiment as ' + task.agent
          : 'Rank ' + task.agent + ' evidence',
        prompt,
      }),
    },
  }
}
function completion(res, delta, reason) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-store',
  })
  for (const [part, finish_reason] of [
    [{ role: 'assistant' }, null],
    [delta, null],
    [{}, reason],
  ])
    res.write(
      'data: ' +
        JSON.stringify({
          id: 'indra-dispatch',
          object: 'chat.completion.chunk',
          created: Math.floor(Date.now() / 1000),
          model: 'auto',
          choices: [{ index: 0, delta: part, finish_reason }],
        }) +
        '\n\n',
    )
  res.end('data: [DONE]\n\n')
}
export async function delegate(
  search,
  config,
  opencode,
  key,
  signal,
  progress,
) {
  const { digest, ...plan } = search
  if (hash(plan) !== digest)
    throw Error('Source review plan changed. Ask again.')
  if (search.version !== specialistVersion)
    throw Error('Specialists changed. Ask again.')
  const tasks = tasksFor(search)
  const checks = [...new Set(search.hits.map((h) => h.check).filter(Boolean))]
  const toolsRun = new Map()
  let sent = false
  const home = mkdtempSync(join(tmpdir(), 'indra-specialists-'))
  const dir = join(home, 'config/opencode')
  const nonce = randomBytes(32).toString('hex')
  const reports = new Map(),
    sessions = new Map()
  let launched = false,
    parent
  const server = createServer(async (req, res) => {
    if (
      req.headers.authorization !== 'Bearer ' + nonce ||
      req.url !== '/v1/chat/completions' ||
      req.method !== 'POST'
    ) {
      res.writeHead(403).end()
      return
    }
    try {
      let body = ''
      for await (const chunk of req) {
        body += chunk
        if (body.length > 256000) throw Error('Oversized dispatch')
      }
      const { messages, tools } = JSON.parse(body)
      const last = messages.at(-1)
      if (checks.length && !sent) {
        if (
          !checks.every((name) =>
            tools?.some((t) => t.function.name === 'indra_' + name),
          )
        )
          throw Error('Missing check')
        sent = true
        const tool_calls = checks.map((check, index) => ({
          index,
          id: 'call_check_' + index,
          type: 'function',
          function: { name: 'indra_' + check, arguments: '{}' },
        }))
        completion(res, { tool_calls }, 'tool_calls')
        return
      }

      if (!launched && tools?.some((t) => t.function.name === 'subagent')) {
        launched = true
        completion(
          res,
          { tool_calls: tasks.map((task, i) => taskCall(task, search, i)) },
          'tool_calls',
        )
        return
      }
      if (last?.role === 'user' && typeof last.content === 'string') {
        const report = last.content.match(
          /^<background-result kind="subagent" sessionID="([^"]+)" state="completed"[^>]*>\s*([\s\S]*?)\s*<\/background-result>$/,
        )
        if (report) reports.set(report[1], report[2])
      }
      completion(res, { content: 'Indra source review' }, 'stop')
    } catch {
      res.writeHead(400).end()
    }
  })
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    mkdirSync(join(dir, 'agents'), { recursive: true })
    const model = config.model
    config.providers.dispatch = {
      name: 'Indra dispatcher',
      env: ['INDRA_DISPATCH'],
      package: '@opencode/ai/providers/openai-compatible',
      settings: {
        baseURL: 'http://127.0.0.1:' + server.address().port + '/v1',
      },
      models: { auto: { name: 'Auto' } },
    }
    if (checks.length)
      config.mcp = {
        servers: {
          indra: {
            type: 'local',
            environment: {
              INDRA_DOCKER: process.env.INDRA_DOCKER === '1' ? '1' : '',
            },
            command: [
              process.execPath,
              fileURLToPath(new URL('./research-tools.mjs', import.meta.url)),
            ],
          },
        },
      }
    config.model = 'dispatch/auto'
    config.agents = {
      'indra-auto': {
        mode: 'primary',
        system: 'Delegate the fixed evidence review.',
        permissions: [
          ...checks.map((name) => ({
            action: 'indra_' + name,
            resource: '*',
            effect: 'allow',
          })),
          ...tasks.map((t) => ({
            action: 'subagent',
            resource: 'indra-' + t.agent,
            effect: 'allow',
          })),
        ],
      },
    }
    for (const { agent } of tasks) {
      const id = 'indra-' + agent
      writeFileSync(join(dir, 'agents', id + '.md'), files.get(agent))
      config.agents[id] = { model }
    }
    writeFileSync(join(dir, 'opencode.json'), JSON.stringify(config), {
      mode: 0o600,
    })
    const child = spawn(
      opencode,
      [
        'run',
        '--standalone',
        '--agent',
        'indra-auto',
        '--format',
        'json',
        'Review the selected sources.',
      ],
      {
        cwd: home,
        signal,
        env: {
          HOME: home,
          ...(route.hosted
            ? {
                XDG_DATA_HOME: join(
                  homedir(),
                  '.local/share/opencode-clean/data',
                ),
              }
            : {}),
          PATH: '/opt/homebrew/bin:/usr/bin:/bin',
          XDG_CONFIG_HOME: join(home, 'config'),
          OPENCODE_CONFIG_DIR: dir,
          INDRA_DISPATCH: nonce,
          ...(key ? { INDRA_LOCAL: key } : {}),
        },
        stdio: ['ignore', 'pipe', 'ignore'],
      },
    )
    const lines = createInterface({ input: child.stdout })
    lines.on('line', (line) => {
      let event
      try {
        event = JSON.parse(line)
      } catch {
        return
      }
      const part = event.part
      if (
        event.type === 'tool_use' &&
        part?.state?.status === 'completed' &&
        checks.some((name) => part.tool === 'indra_' + name)
      ) {
        try {
          const computation = JSON.parse(part.state.output)
          const expected = search.hits.find(
            (h) => h.check === computation.id,
          )?.expected
          if (
            expected &&
            part.tool === 'indra_' + computation.id &&
            hash(expected) === hash(computation)
          )
            toolsRun.set(computation.id, {
              ...computation,
              session: event.sessionID,
              tool: part.tool,
            })
        } catch {
          /* fail closed below if the engine emitted malformed output */
        }
        return
      }
      if (
        event.type !== 'tool_use' ||
        part?.tool !== 'subagent' ||
        part.state?.status !== 'completed'
      )
        return
      const session = part.state.output?.match(
        /sessionID: (ses_[a-zA-Z0-9]+)/,
      )?.[1]
      if (session) {
        parent = event.sessionID
        sessions.set(part.state.input.agent, session)
        progress?.({
          stage: 'Reviewing sources',
          completed: tasks
            .filter((t) => sessions.has('indra-' + t.agent))
            .map((t) => t.agent),
        })
      }
    })
    const [exit] = await once(child, 'close')
    if (exit !== 0 || !parent)
      throw Error('OpenCode could not delegate the research turn')
    if (!checks.every((name) => toolsRun.get(name)?.session === parent))
      throw Error(
        'OpenCode could not verify this snapshot against the local calculation.',
      )
    return {
      parent,
      model,
      checks: [...toolsRun.values()],
      children: tasks.map(({ agent, ids }) => {
        const session = sessions.get('indra-' + agent)
        const report = reports.get(session)
        if (!session || !report)
          throw Error('Missing OpenCode report from ' + agent)
        const label = /^\d+$/.test(report.trim()) ? Number(report) : null
        return {
          agent,
          session,
          revision: hash(files.get(agent)),
          ...(search.study
            ? { review: report.length <= 2400 ? report.trim() : '' }
            : {}),
          selected: ids.includes(label) ? label : null,
          abstained: label === 0,
        }
      }),
    }
  } finally {
    server.close()
    server.closeAllConnections()
    rmSync(home, { recursive: true, force: true })
  }
}
