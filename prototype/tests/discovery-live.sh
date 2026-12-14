#!/bin/sh
# Explicit opt-in. Uses OpenCode provider calls and an in-memory project.
set -eu
cd "$(dirname "$0")/../.."
docker compose exec -T app node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { workspace } from './service/workspace.mjs'
import { runAgent } from './service/opencode.mjs'
const key = 'indra-discovery-smoke-' + crypto.randomUUID()
const db = workspace(undefined, (job, _, signal, roles, progress) =>
  runAgent(job, key, signal, roles, progress),
)
const ctx = { user: 'Study check' }
async function ask(text) {
  db.root.askDesk({ text, key: crypto.randomUUID() }, ctx)
  let prev = ''
  await db.pump((f) => {
    if (f?.stage && prev !== f.stage) {
      prev = f.stage
      console.log(prev)
    }
  })
  const job = db.root.turns().at(-1)
  console.log(
    job.state,
    job.model,
    job.error || '',
    job.report?.citations.map((c) => c.id),
  )
  assert.equal(job.state, 'COMPLETE')
  return job
}
try {
  await ask('Discover EERIE temperature anomalies')
  const s = db.root.studies({}, ctx)[0]
  console.log(
    s?.map?.model,
    s?.reviews?.map((x) => x.agent),
    s?.assessment,
    s?.finding,
  )
  assert.notEqual(s.assessment.reason, 'incomplete')
  assert.ok(s.map.model)
  assert.equal(s.task, undefined)
  assert.ok(s.reviews.every(r => r.claim && r.check && r.stakes))
  const r = await db.root.researchMap({ question: s.id }, ctx)
  assert.equal(r.hits[0].id, s.id)
  console.log(r.embedded, 'passages')
  const f = await ask(
    'What was the signed difference in ' +
      s.id +
      ' in 2028-02? Use the measurement and report the unit.',
  )
  const reply = db.root
    .threads()
    .find((t) => t.id === f.threadId)
    .messages.at(-1).text
  console.log(reply.slice(0, 430))
  assert.ok(
    f.report.citations.some(
      (c) => c.id.includes(':rows:') && c.quote.includes('2028-02'),
    ),
  )
  assert.match(reply, /0\.445/)
  console.log('Verified sandbox, OpenCode, index and follow-up')
} finally {
  db.stop()
}
JS
