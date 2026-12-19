import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const install = join(homedir(), '.local/share/opencode-clean')
const pinned = fileURLToPath(
  new URL('../.indra/opencode-2.5.1', import.meta.url),
)
export const opencode =
  process.env.INDRA_OPENCODE ||
  (existsSync(pinned) ? pinned : join(install, 'bin/opencode'))

// Only hosted inference shares OpenCode's login. Verification and MCP checks always get a private data directory.
export function profileEnv(
  home,
  { hosted = false, consoleKey, personal = false } = {},
) {
  return {
    HOME: home,
    PATH: '/opt/homebrew/bin:/usr/bin:/bin',
    XDG_DATA_HOME: join(
      hosted && !consoleKey && !personal ? install : home,
      'data',
    ),
    ...(hosted && consoleKey
      ? personal
        ? { INDRA_CONSOLE_KEY: consoleKey }
        : { OPENCODE_API_KEY: consoleKey }
      : {}),
    XDG_CONFIG_HOME: join(home, 'config'),
    XDG_CACHE_HOME: join(home, 'cache'),
    XDG_STATE_HOME: join(home, 'state'),
    OPENCODE_CONFIG_DIR: join(home, 'config/opencode'),
  }
}

// Property order is part of the approved role digest.
export function profile(model) {
  return {
    share: 'disabled',
    model,
    permissions: [{ action: '*', resource: '*', effect: 'deny' }],
    providers: {},
  }
}

export function researchServer(docker = false) {
  return {
    type: 'local',
    command: [
      process.execPath,
      fileURLToPath(new URL('./research-tools.mjs', import.meta.url)),
    ],
    environment: { INDRA_DOCKER: docker ? '1' : '' },
  }
}
