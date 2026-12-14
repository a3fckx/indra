import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { example } from './workflow.mjs'
import { flash } from './inference.mjs'
import { hash } from './science.mjs'

const read = (name) =>
  readFileSync(new URL('../' + name, import.meta.url), 'utf8')
const sources = [
  'agents/chat/indra-chat.md',
  'agents/standalone/indra.md',
  'agents/actions/indra-actions.md',
  'agents/study-review.md',
  'agents/specialists/indra-scientist.md',
  'agents/specialists/indra-skeptic.md',
  'skills/route/SKILL.md',
]
export function setupFiles() {
  return sources.map((file) => {
    const source = read(file)
    return { file, source, revision: hash(source) }
  })
}

// A local ACP client gets a new directory and a read-only research server.
// No hosted chat history, member profiles or operator credentials are copied.
export function setup(folder) {
  if (!folder)
    throw Error('Choose a new directory for your local Indra profile')
  const dir = resolve(folder)
  const profile = join(dir, 'profile')
  mkdirSync(dir, { mode: 0o700 })
  const put = (file, body) =>
    writeFileSync(
      join(dir, file),
      typeof body === 'string' ? body : JSON.stringify(body, null, 2) + '\n',
      { flag: 'wx', mode: 0o600 },
    )
  mkdirSync(join(profile, 'agents'), { recursive: true })
  put('profile/agents/indra.md', read('agents/standalone/indra.md'))
  put('profile/opencode.json', {
    model: flash,
    share: 'disabled',
    permissions: [{ action: '*', resource: '*', effect: 'deny' }],
    mcp: {
      servers: {
        indra: {
          type: 'local',
          command: [
            process.execPath,
            fileURLToPath(new URL('./research-tools.mjs', import.meta.url)),
          ],
        },
      },
    },
  })
  const client = {
    agent_servers: {
      Indra: {
        command: process.env.INDRA_OPENCODE || 'opencode',
        args: ['acp'],
        env: { OPENCODE_CONFIG_DIR: profile },
      },
    },
  }
  put('client.json', client)
  put('workflow.md', example())
  put(
    'README.md',
    '# Indra local profile\n\nMerge the Indra entry in client.json into your ACP client settings and select the indra agent. Sign in to your own OpenCode provider before sending a prompt. This separate session uses the local research MCP server. The app and its hosted chats remain separate.\n\nEdit profile/agents/indra.md for instructions and profile/opencode.json for the model and local MCP connections. Regenerate this profile after moving the repository. The workflow runs with the Indra checkout.\n',
  )
  return { dir, client }
}
