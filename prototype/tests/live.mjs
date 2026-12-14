// Optional integration check. The fixture uses only public ICON summaries.
import { workspace } from '../service/workspace.mjs'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
const dir = mkdtempSync(tmpdir() + '/indra-live-')
try {
  const path = dir + '/db'
  let session
  for (const [role, text] of [
    [
      'reviewer',
      'Based on R1 and R2, should we use the smaller grid for both quantities? Cite both tests.',
    ],
    ['reviewer', 'Which test rejected the approximation? Refer to the run ID.'],
    [
      'explainer',
      'Explain in one sentence why hot cells disappear after averaging.',
    ],
    ['planner', 'Suggest one follow-up for the failed hot area test.'],
  ]) {
    const db = workspace(path)
    const job = db.root.askAgent({
      role,
      text,
      id: 'I1',
      key: crypto.randomUUID(),
    })
    const start = Date.now()
    await db.pump()
    assert.equal(job.state, 'COMPLETE', job.error)
    assert.ok(job.version)
    assert.ok(job.session)
    if (role === 'reviewer') {
      if (session) assert.equal(job.session, session)
      session = job.session
    } else assert.notEqual(job.session, session)
    const msg = db.root.investigation({ id: 'I1' }).messages.at(-1)
    assert.equal(msg.turn, job.id)
    if (role === 'reviewer') assert.match(msg.text, /R2 .*0 of 64 days passed/)
    if (role === 'planner')
      assert.ok(job.plan && ['mean', 'first', 'area'].includes(job.plan.metric))
    console.log(
      JSON.stringify({
        role,
        version: job.version,
        ms: Date.now() - start,
        usage: job.usage,
        reply: msg.text,
      }),
    )
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
