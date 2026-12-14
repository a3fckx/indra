// Host-only replay of a fixed, digest-checked public script. No request supplies a command.
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'

const script = fileURLToPath(
  new URL('../../scripts/orx-replay.mjs', import.meta.url),
)
export function harness(notify, paused) {
  const available = !process.env.INDRA_DOCKER && existsSync(script)
  let status = { available, state: 'idle' }
  return {
    status: () => status,
    start() {
      if (!available) throw Error('Run ORX on the host')
      if (paused()) throw Error('Resume the queue before starting a replay')
      if (status.state === 'running') throw Error('ORX is already running')
      status = {
        available,
        state: 'running',
        started: new Date().toISOString(),
      }
      execFile(process.execPath, [script], { timeout: 300000 }, (err) => {
        status = {
          ...status,
          state: err ? 'failed' : 'complete',
          ended: new Date().toISOString(),
        }
        notify()
      })
      notify()
      return status
    },
  }
}
