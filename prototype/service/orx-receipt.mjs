import { readFileSync, existsSync } from 'node:fs'
import { checked, exact } from './federation-protocol.mjs'
export function readProof(r) {
  const file =
    process.env.INDRA_DOCKER === '1'
      ? '/proof/orx.json'
      : new URL('../.indra/orx/proof/orx.json', import.meta.url)
  if (!existsSync(file)) return null
  try {
    const f = JSON.parse(readFileSync(file, 'utf8'))
    checked(
      exact(f, 'run experiment commit passed matched worst script') &&
        [f.run, f.experiment].every((x) => /^[a-f0-9-]{36}$/.test(x)) &&
        /^[a-f0-9]{40}$/.test(f.commit) &&
        f.script ===
          '5ad9e2c9f46234ac8eb88bde7b507aea1fb983c32b54e6db6a11f1591510cc34' &&
        f.passed === r.passed &&
        f.matched === r.total &&
        Math.abs(f.worst - r.maxAbsDifference) < 1e-10,
    )
    return f
  } catch {
    return null
  }
}
