import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { workspace } from '../service/workspace.mjs'
import { hash } from '../service/science.mjs'
import { examples } from '../service/dsl/language.mjs'
import { registerStudy, runStudy } from '../service/dsl/study.mjs'
import { checkForecast } from '../service/dsl/work.mjs'
import { randomOverlap } from '../service/dsl/interpret.mjs'
import { outcomes } from '../service/dsl/hypotheses.mjs'
import { induction } from '../service/dsl/induction.mjs'
import {
  researchLibrary,
  acceptProposal,
  templateDocuments,
} from '../service/dsl/library.mjs'
import {
  ledger,
  recentPapers,
  reviewDocuments,
} from '../service/dsl/literature.mjs'
import { cancellation, laws } from '../service/dsl/laws.mjs'
import { studyPlan } from '../service/discovery.mjs'
import { packet, tasksFor } from '../service/specialists.mjs'

const program = (z = 2, k = 300) =>
  examples.overlap.replace('z2', 'z' + z).replaceAll('300K', k + 'K')
function insert(db, source, extra = {}) {
  const { program, plan } = registerStudy(source)
  const artifact = runStudy(program, plan)
  const study = {
    id: 'S' + (db.turns.length + 1),
    kind: 'dsl',
    program,
    plan,
    artifact,
    ...extra,
  }
  db.turns.push({ state: 'COMPLETE', study })
  return study
}
function history() {
  const db = { turns: [] }
  for (const p of [program(), program(2, 299), program(1, 299)]) insert(db, p)
  return db
}
test('Induced types share subexpressions, split tied parameters and reject drift, replays and different tests', () => {
  const db = history()
  const view = () => researchLibrary(() => db).view({ id: 'S1' })
  const f = view().family
  assert.deepEqual(
    f.versions.map((x) => x.arity),
    [0, 1, 2],
  )
  assert.equal(f.versions[2].previous, f.versions[1].id)
  assert.equal(f.types.filter((t) => t.op === 'compare').length, 1)
  assert.deepEqual(f.parameters[1].bindings, ['hot', 'hot2'])
  insert(db, program(), { replayOf: 'S1' })
  insert(db, program().replace('1pp', '0pp'))
  assert.equal(view().family.id, f.id)
  const changed = insert(db, program().replace('300K', '301K'))
  assert.equal(view().family.parameters.length, 3)
  const { digest, ...payload } = changed.artifact
  payload.rows[0].value++
  changed.artifact = { ...payload, digest: hash(payload) }
  assert.deepEqual(induction(db).excluded, [changed.id])
  assert.equal(view().family.id, f.id)
  assert.throws(
    () => researchLibrary(() => ({ turns: [] })).view({ id: 'S1' }),
    /completed/,
  )
})

test('Registered comparison pins the baseline, records a loss and proposes a same-grid midpoint after restart', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'shelf-'))
  const open = () =>
    workspace(join(dir, 'state'), () => {
      throw Error('No model requested')
    })
  let w = open()
  t.after(() => {
    w.stop()
    rmSync(dir, { recursive: true, force: true })
  })
  const call = (name, args) =>
    w.root[name]({ ...args, key: crypto.randomUUID() }, { user: 'Researcher' })
  const start = async (source, more = {}) => {
    const { study } = call('studyProgram', {
      program: source,
      review: false,
      ...more,
    })
    await w.pump()
    return study
  }
  const first = await start(program())
  await start(program(2, 299))
  const parent = await start(program(1, 299))
  const view = () => w.root.studyLibrary({ id: first })
  const v = view(),
    p = v.family.proposal
  assert.equal(p.program, registerStudy(program(1, 300)).program)
  assert.equal(p.prediction.selected, 18)
  assert.equal(p.prediction.baseline, 15)
  const pin = { parent, proposal: p.digest }
  assert.throws(
    () => call('studyProgram', { ...pin, program: program(), review: false }),
    /changed/,
  )
  const last = await start(p.program, pin)
  assert.throws(
    () => call('studyProgram', { ...pin, program: p.program, review: false }),
    /changed/,
  )
  w.stop()
  w = open()
  const next = view()
  assert.equal(next.family.transferBlocked, true)
  assert.deepEqual(
    next.scores.map((x) => [x.study, x.error, x.baselineError]),
    [[last, 18, 15]],
  )
  assert.deepEqual(next.family.proposal.prediction.contrasts, [])
  assert.equal(
    next.family.proposal.program,
    registerStudy(program(1, 299.5)).program,
  )
  assert.equal(next.family.proposal.prediction.selected, 7.5)
  const results = w.root.searchSources({
    question: 'prediction check baseline error',
  })
  assert.ok(
    results.hits.some(
      (h) => h.id.startsWith('template:') && h.quote.includes('18 days'),
    ),
  )
  const { digest, program: source } = next.family.proposal
  await start(source, { proposal: digest, parent: last })
  assert.deepEqual(
    view().scores.map((x) => [x.actual, x.error, x.baselineError]),
    [
      [0, 18, 15],
      [4, 3.5, 4],
    ],
  )
  const proposed = view().family.proposal
  const { challenge } = proposed.prediction
  assert.equal(proposed.prediction.contrasts.length, 0)
  assert.equal(proposed.program, registerStudy(program(2, 299.5)).program)
  assert.equal(challenge.rule, 'shared-offset')
  assert.deepEqual(
    challenge.models.map((m) => m.days),
    [4.5, 1],
  )
  assert.deepEqual(
    challenge.inputs.map((m) => m.selected),
    [3, 6, 15, 4, 0],
  )
  for (const n of [4, 5]) assert.equal(outcomes(challenge, n)[0].within, true)
  assert.equal(outcomes(challenge, 3)[0].within, false)
  assert.equal(challenge.tolerance, 0.5)
  const original = {
    induction: proposed,
    plan: proposed.plan,
    program: proposed.program,
  }
  await assert.rejects(
    () => checkForecast({ ...original, plan: 'changed' }),
    /registration/,
  )
  const local = await checkForecast(original, undefined, '')
  assert.deepEqual(local.predictions, [4.5, 1])
  const learned = proposed.prediction.policy
  assert.match(learned.program, /x0:float x1:float/)
  assert.notEqual(learned.weight, 0.5)
  assert.equal(local.policyDays, learned.days)
  assert.equal(local.revision, undefined)
  const id = await start(proposed.program, {
    parent: last,
    proposal: proposed.digest,
  })
  const finished = w.root.turns().find((t) => t.study.id === id).study
  assert.equal(finished.forecast.policyDays, learned.days)
  assert.equal(view().forecastPolicy.forward.count, 3)
  const steps = finished.log.map((l) => l.step)
  const check = process.env.INDRA_SHUNYA_ROOT
    ? 'Shunya predictions verified'
    : 'Predictions registered'
  assert.ok(
    steps.includes(check) &&
      steps.indexOf(check) < steps.indexOf('Measurements verified'),
  )
  if (process.env.INDRA_SHUNYA_ROOT)
    assert.match(finished.forecast.revision, /^[0-9a-f]{64}$/)
  const plan = studyPlan(
    { study: finished, request: 'test' },
    finished.artifact,
    { model: null, hits: [] },
  )
  for (const task of tasksFor(plan))
    assert.equal(packet(task, plan).comparison.selected, 0)
  const result = view()
  assert.deepEqual(
    result.scores.at(-1).outcomes.map((o) => [o.error, o.within]),
    [
      [4.5, false],
      [1, false],
    ],
  )
  assert.equal(result.scores.at(-1).baselineError, 4)
  assert.equal(finished.artifact.supported, null)
  assert.deepEqual(
    result.family.turningPoints[0].points.map((p) => p.days),
    [3, 0, 6],
  )
  assert.equal(result.family.proposal.prediction.challenge.separation, 5.5)
  assert.equal(
    result.family.proposal.program,
    registerStudy(program(1, 299.25)).program,
  )
})

test('Review gate checks membership context, scope, stale versions, pause, exclusion and ledger integrity', () => {
  const db = history(),
    shelf = researchLibrary(() => db)
  const user = { user: 'Researcher' }
  const view = () => shelf.view({ id: 'S3' })
  const v = view(),
    p = v.family.proposal
  const base = {
    id: 'S3',
    head: v.head,
    version: v.family.id,
    note: 'Assess the method only.',
  }
  const review = {
    ...base,
    action: 'challenges',
    paper: v.papers[0].digest,
    locator: 'Methods, paragraph 2',
  }
  assert.throws(() => shelf.review(review), /Sign in/)
  assert.throws(
    () => shelf.review({ ...review, paper: 'invented' }, user),
    /paper/,
  )
  assert.throws(() => shelf.review({ ...review, locator: '' }, user), /section/)
  shelf.review(review, user)
  assert.equal(reviewDocuments(db).length, 1)
  assert.match(reviewDocuments(db)[0].quote, /challenges/)
  assert.throws(() => shelf.review(review, user), /changed/)
  shelf.review({ ...review, action: 'exclude', head: view().head }, user)
  assert.deepEqual(reviewDocuments(db), [])
  shelf.review({ ...base, action: 'hold', head: view().head }, user)
  assert.equal(view().family.proposal, undefined)
  assert.deepEqual(templateDocuments(db, 'templates'), [])
  assert.throws(() => acceptProposal(db, 'S3', p.program, p.digest), /paused/)
  shelf.review({ ...base, action: 'resume', head: view().head }, user)
  assert.equal(view().family.proposal.digest, p.digest)
  assert.equal(ledger(db).length, 4)
  db.scienceReviews[0].note = 'edited'
  assert.throws(() => ledger(db), /verification/)
})

test('Literature lookup sends a fixed topic, filters unrelated or malformed entries and deduplicates DOIs', async () => {
  let calls = 0
  const fetch = async (url) => {
    calls++
    assert.equal(url.origin, 'https://api.crossref.org')
    assert.equal(
      url.searchParams.get('query.title'),
      'scale spatial verification fractions skill score precipitation',
    )
    return Response.json({
      message: {
        items: [
          {
            title: ['Fractions skill score for forecasts'],
            DOI: '10.1234/Test',
          },
          {
            title: ['Fractions skill score for forecasts'],
            DOI: '10.1234/test',
          },
          { title: ['Other skill score'], DOI: '10.1234/irrelevant' },
          { title: ['Fractions skill score'], DOI: 'file:///x' },
        ],
      },
    })
  }
  await assert.rejects(recentPapers('private prompt', fetch), /topic/)
  const papers = await recentPapers('masks', fetch)
  assert.equal(calls, 1)
  assert.deepEqual(
    papers.map((p) => p.url),
    ['https://doi.org/10.1234/test'],
  )
  await assert.rejects(
    recentPapers('members', async () => ({ ok: false })),
    /unavailable/,
  )
})

test('Mask theorem holds for every exclusive count pair on z3. Reviewers receive physical limits.', () => {
  for (let a = 0; a <= 768; a++)
    for (let b = 0; b <= 768 - a; b++) {
      const r = cancellation({ left: a, right: b, both: 0, total: 768 })
      assert.equal(r.hidden, 2 * Math.min(a, b))
    }
  assert.throws(
    () => cancellation({ left: 1, right: 2, both: 0, total: 2 }),
    /partition/,
  )
  const s = history().turns[0].study
  const q = studyPlan({ study: s, request: 'overlap' }, s.artifact, {
    model: null,
    hits: [],
  })
  assert.equal(q.science.proofs[0].records, 32)
  for (const task of tasksFor(q))
    assert.match(packet(task, q).limitation, /density/)
  const b = insert({ turns: [] }, examples.members)
  assert.match(laws(b.artifact).boundary.limit, /member/)
  assert.equal(laws(b.artifact).proofs.length, 0)
})

test('One archive study opens a grid control followed by a shared cutoff and a genuine transfer question', () => {
  const db = { turns: [] }
  insert(db, program())
  const view = () => researchLibrary(() => db).view({ id: 'S1' }).family
  assert.equal(view().proposal.program, registerStudy(program(1, 300)).program)
  insert(db, view().proposal.program)
  assert.equal(view().proposal.program, registerStudy(program(1, 299)).program)
  insert(db, view().proposal.program)
  assert.equal(view().proposal.program, registerStudy(program(2, 299)).program)
  assert.equal(view().proposal.prediction.challenge.rule, 'contrast')
  assert.ok(
    templateDocuments(db, 'new hypotheses').some(
      (d) =>
        d.id.endsWith(':question') && d.quote.includes('Untested proposal'),
    ),
  )
  db.turns.push({
    state: 'QUEUED',
    study: { kind: 'dsl', plan: view().proposal.plan },
  })
  assert.notEqual(view().proposal?.plan, db.turns.at(-1).study.plan)
})

test('A witness requires a common cutoff, matching filter and verified originals', () => {
  const db = history()
  const view = () => researchLibrary(() => db).view({ id: 'S1' }).family
  insert(db, program(2, 299.5).replace('1pp', '0pp'))
  assert.deepEqual(view().turningPoints, [])
  insert(db, program(2, 299.5))
  assert.equal(view().turningPoints.length, 1)
  assert.ok(
    templateDocuments(db, 'monotonicity').some((d) =>
      d.quote.includes('reverses direction'),
    ),
  )
  insert(db, program(2, 299.5).replace('299.5K', '300K'))
  assert.deepEqual(view().turningPoints, [])
})

test('Interpretation traces the filter to raw counts and matches only one-setting changes on identical dates', () => {
  const db = { turns: [] }
  insert(db, program(1, 299.25))
  insert(db, program(1, 299.5))
  insert(db, program(2, 299.25))
  insert(db, examples.members)
  insert(db, examples.mean)
  const shelf = researchLibrary(() => db)
  const v = shelf.view({ id: 'S3' })
  const m = v.interpretation
  assert.equal(m.output, v.validation.output)
  assert.match(m.conclusion, /inconclusive/)
  assert.equal(m.nearest.date, '2020-07-31')
  assert.equal(m.nearest.pass, null)
  assert.equal(m.mask.gap, 8)
  assert.equal(m.mask.maxAllowed, 7)
  assert.equal(m.mask.changed, 58)
  assert.equal(m.comparisons.length, 1)
  assert.equal(m.comparisons[0].study, 'S1')
  assert.equal(m.comparisons[0].exited.length, 19)
  assert.equal(m.comparisons[0].shared, 0)
  assert.equal(
    shelf
      .view({ id: 'S1' })
      .interpretation.comparisons.find((r) => r.study === 'S3').entered.length,
    19,
  )
  const gap = m.nodes.find((n) => n.name === 'gap')
  assert.deepEqual(gap.inputs, ['cells'])
  assert.match(gap.equation, /100/)
  assert.equal(gap.methods.length, 3)
  const reference = m.references[0]
  assert.equal(reference.rows.length, 32)
  assert.equal(
    reference.rows.find((x) => x.date === m.nearest.date).expectedOverlap,
    (172 * 180) / 768,
  )
  const docs = templateDocuments(db, 'Explain S3 with the literature')
  assert.ok(
    docs.some(
      (d) =>
        d.id === 'interpret:S3:result' && d.quote.includes('19 dates left'),
    ),
  )
  assert.ok(
    docs.some(
      (d) =>
        d.url?.includes('mwr-d-24-0120.1') && d.quote.includes('Method lead'),
    ),
  )
  assert.equal(
    shelf.view({ id: 'S4' }).interpretation.methods[0].method,
    'Ensemble size',
  )
  assert.equal(
    shelf.view({ id: 'S5' }).interpretation.methods[0].method,
    'Equal-area grids',
  )
  assert.deepEqual(shelf.view({ id: 'S4' }).interpretation.comparisons, [])
})

test('Literature maps preserve per-step notes, source studies, competing assessments and withdrawal', () => {
  const db = history(),
    shelf = researchLibrary(() => db)
  const view = (id = 'S3') => shelf.view({ id })
  const before = view()
  const review = (action, binding, id = 'S3') => {
    const v = view(id)
    shelf.review(
      {
        id,
        head: v.head,
        version: v.family.id,
        note: 'Check displacement between the two grids.',
        locator: 'Abstract',
        paper: v.papers[0].digest,
        action,
        binding,
      },
      { user: 'Reader' },
    )
  }
  assert.throws(() => review('supports', 'foreign'), /valid study step/)
  review('supports', 'gap')
  review('context', 'cells')
  review('challenges', 'gap', 'S2')
  assert.equal(reviewDocuments(db).length, 3)
  assert.match(reviewDocuments(db)[0].quote, /gap \(area_gap\)/)
  assert.deepEqual(view().interpretation.conflicts, ['gap'])
  assert.deepEqual(
    view().interpretation.reviews.map((e) => e.study),
    ['S3', 'S3', 'S2'],
  )
  assert.equal(view().family.proposal.digest, before.family.proposal.digest)
  review('context', 'gap')
  assert.deepEqual(view().interpretation.conflicts, [])
  assert.equal(reviewDocuments(db).length, 3)
  review('exclude')
  assert.deepEqual(
    view().interpretation.reviews.map((e) => e.study),
    ['S2'],
  )
  assert.equal(reviewDocuments(db).length, 1)
  assert.equal(ledger(db).length, 5)
})

test('The overlap reference matches all placements of one mask on small grids', () => {
  for (let total = 1; total <= 7; total++) {
    const pop = (x) => x.toString(2).split('1').length - 1
    for (let k = 0; k <= total; k++)
      for (let m = 0; m <= total; m++) {
        const first = (1 << k) - 1
        let count = 0,
          sum = 0,
          changed = 0
        for (let second = 0; second < 1 << total; second++) {
          if (pop(second) !== m) continue
          count++
          sum += pop(first & second)
          changed += pop(first ^ second)
        }
        const both = Math.min(k, m)
        const r = randomOverlap({
          left: k - both,
          right: m - both,
          both,
          total,
        })
        assert.equal(r.expectedOverlap, sum / count)
        assert.equal(r.expectedChanged, changed / count)
        assert.equal(r.excess, (both * count - sum) / count)
      }
  }
})
