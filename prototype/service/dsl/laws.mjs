import { hash } from '../science.mjs'

// Exact integer arithmetic on the contingency table. Normalization by N is
// postponed so floating-point tolerances cannot hide an impossible count.
export function cancellation({ left: L, right: R, both, total: N }) {
  if (
    ![L, R, both, N].every((x) => Number.isSafeInteger(x) && x >= 0) ||
    N < 1 ||
    N > 768 ||
    L + R + both > N
  )
    throw Error('Invalid mask partition')
  const gap = Math.abs(L - R),
    changed = L + R,
    hidden = 2 * Math.min(L, R)
  if (changed !== gap + hidden || gap > changed || changed > N)
    throw Error('Mask identity failed')
  return { gap, changed, hidden, total: N }
}
export const equations = {
  mean: 'T̄ = Σᵢ Tᵢ / n for n equal-area children',
  global: 'μ = Σᵢ Tᵢ / N across all equal-area cells',
  above: 'Mᵢ = 1[Tᵢ > τ] using daily means in kelvin',
  expand: 'Mᵢ = Mparent(i) on the nested grid',
  area: 'A = 100 Σᵢ Mᵢ / N in percent',
  compare: 'L and R count cells exclusive to the left and right masks',
  area_gap: 'G = 100 |L − R| / N in percentage points',
  disagreement: 'D = 100 (L + R) / N in percent',
  abs_gap: 'g = |x − y| for aligned series of the same unit',
}
export function laws(a) {
  const spatial = a.dataset === 'icon'
  const definitions = [
    ...new Set(a.nodes.map((n) => equations[n.op]).filter(Boolean)),
  ]
  const proofs = a.nodes
    .filter((n) => n.op === 'compare')
    .map((n) => {
      const rows = a.rows.map((r) => ({
        date: r.date,
        ...cancellation(r.trace[n.name]),
      }))
      const peak = rows.reduce((x, y) => (x.hidden >= y.hidden ? x : y))
      return {
        node: n.name,
        records: rows.length,
        peak,
        digest: hash(rows),
        identity: 'L + R − |L − R| = 2 min(L, R) ≥ 0',
        derivation:
          'For L ≥ R the left side reduces to 2R. For R ≥ L it reduces to 2L. Both counts are nonnegative. With the same positive denominator the area gap cannot exceed spatial disagreement.',
        scope:
          'Two binary masks on the same complete equal-area grid. Checked on all records before selection.',
      }
    })
  const boundary = spatial
    ? {
        equation: '∂ρ/∂t + ∇·(ρu) = 0',
        title: 'Mass continuity for source-free flow',
        limit:
          'Testing a mass budget requires density, velocity, flux boundaries and time support. Daily 2 m temperature alone cannot test this law or identify a physical cause.',
        url: 'https://docs.icon-model.org/2026.04/documentation/atmosphere/atmosphere.html',
        next: 'Repeat on an independent simulation window and compare with observations on matching spatial and time support.',
      }
    : {
        equation: 'Tₘ(t) = μ(t) + εₘ(t)',
        title: 'Ensemble decomposition under shared forcing',
        limit:
          'This is a statistical model. Two monthly member series alone cannot identify a forced trend or estimate the full distribution of internal variability.',
        url: 'https://doi.org/10.5194/esd-11-885-2020',
        next: 'Test on additional independent members and compare against a baseline fixed before inspecting those members.',
      }
  const data = {
    definitions,
    proofs,
    boundary,
    output: a.digest,
    scope: a.scope,
    replication: 'Pending',
  }
  return { ...data, digest: hash(data) }
}
