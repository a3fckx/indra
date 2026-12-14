// Trusted local OpenCode plugin. Reads only the staged definition files.
// The parent checks a fresh nonce and all three digests before sending a prompt.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export default {
  id: 'indra.link',
  async setup(ctx) {
    const root = process.env.OPENCODE_CONFIG_DIR
    const nonce = process.env.INDRA_LINK_NONCE
    if (!root || !nonce) return
    const hashes = {}
    for (const id of ['reviewer', 'planner', 'explainer']) {
      const bytes = readFileSync(join(root, 'agents', 'indra-' + id + '.md'))
      hashes[id] = createHash('sha256').update(bytes).digest('hex')
    }
    writeFileSync(
      join(root, 'indra-link.json'),
      JSON.stringify({
        plugin: 'indra.link',
        version: ctx.app.version,
        nonce,
        hashes,
      }),
      { mode: 0o600 },
    )
  },
}
