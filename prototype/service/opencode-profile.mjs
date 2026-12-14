import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const install = join(homedir(), '.local/share/opencode-clean')
export const opencode =
  process.env.INDRA_OPENCODE || join(install, 'bin/opencode')

// Only hosted inference shares OpenCode's login. Verification, MCP checks
// and local models always get a private data directory.
export function profileEnv(home, { hosted = false, consoleKey } = {}) {
  return {
    HOME: home,
    PATH: '/opt/homebrew/bin:/usr/bin:/bin',
    XDG_DATA_HOME: join(hosted && !consoleKey ? install : home, 'data'),
    ...(hosted && consoleKey ? { OPENCODE_API_KEY: consoleKey } : {}),
    XDG_CONFIG_HOME: join(home, 'config'),
    XDG_CACHE_HOME: join(home, 'cache'),
    XDG_STATE_HOME: join(home, 'state'),
    OPENCODE_CONFIG_DIR: join(home, 'config/opencode'),
  }
}

// Property order is part of the approved offline role digest.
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
