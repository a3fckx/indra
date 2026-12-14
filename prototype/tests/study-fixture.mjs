// Synthetic reviewer choices for workflow tests. No claim about the measured data.
export function report(agent, overrides = {}) {
  return {
    agent,
    review: JSON.stringify({
      priority: 'critical',
      confidence: 'medium',
      decision: 'transfer',
      observation: 0,
      stakes: 'Choosing persistence now could overstate skill on a new member.',
      claim:
        agent === 'scientist'
          ? 'A slow drift could inflate persistence skill.'
          : 'A single member may confound drift and skill.',
      check:
        agent === 'scientist'
          ? 'Reject drift if the gain survives detrending on fresh data.'
          : 'Compare fixed baselines on another member and check for a reversal.',
      ...overrides,
    }),
  }
}
