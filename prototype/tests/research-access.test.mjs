import { test } from 'node:test'
import assert from 'node:assert/strict'
import { publicIntent } from '../service/public-intent.mjs'
import { publicResults, publicSearch } from '../service/public-search.mjs'
import { workspace } from '../service/workspace.mjs'
import { reviewPacket } from '../service/python-review.mjs'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'

const user = { user: 'Ada' }
const project = (t, options = {}) => {
  const path = mkdtempSync(tmpdir() + '/indra-access-')
  t.after(() => rmSync(path, { recursive: true, force: true }))
  const models = [],
    calls = [],
    requests = []
  const execute = async (job) => {
    if (job.tools?.RUN_SEARCH && !job.search) return { text: 'RUN_SEARCH' }
    if (
      !job.pythonPlan &&
      !job.search &&
      !job.figureProposal &&
      job.tools?.RUN_PYTHON &&
      !job.request.startsWith('Explain')
    )
      return { text: 'RUN_PYTHON' }
    models.push(job)
    if (job.figureProposal?.plan) return { text: 'RUN_FIGURE' }
    if (job.search?.pythonReview) {
      if (options.unavailable) throw Error('Unavailable')
      return {
        delegation: {
          children: [
            {
              agent: 'scientist',
              session: 'new',
              review: '```python\nprint(5)\n```',
            },
            {
              agent: 'skeptic',
              session: 'other',
              review: 'Check the denominator.',
            },
          ],
        },
      }
    }
    if (job.search?.publicQuery)
      return { delegation: { children: [{ agent: 'librarian', selected: 1 }] } }
    return { text: '```python\nprint(data.x.sum())\n```' }
  }
  const kernel = async (cell) => {
    calls.push(cell)
    return {
      session: cell.key,
      output: cell.disposable ? '5' : 'sum = 5',
      images: [],
      error: '',
    }
  }
  const publicFetch = async (url, request) => {
    requests.push({ url, request })
    return Response.json(
      url.hostname === 'api.crossref.org'
        ? {
            message: {
              items: [{ title: ['Rainfall data'], DOI: '10.1234/example' }],
            },
          }
        : {
            data: [
              {
                id: '10.1234/rain',
                attributes: {
                  types: { resourceTypeGeneral: 'Dataset' },
                  titles: [{ title: 'Rainfall gauge measurements' }],
                },
              },
            ],
          },
    )
  }
  const db = workspace(path + '/study', execute, {
    kernel,
    publicFetch,
    ...options,
  })
  const post = (name, data, ctx = user) =>
    db.root[name]({ ...data, key: crypto.randomUUID() }, ctx)
  const ask = async (text, id, ctx) => {
    const j = post('askDesk', { text, id }, ctx)
    await db.pump()
    const turn = db.root.turns().find((t) => t.id === j.turn)
    assert.equal(turn.state, 'COMPLETE', turn.error)
    return turn
  }
  return { requests, calls, models, db, ask, post }
}

test('public discovery sends only the explicit topic and returns scoped DOI records', async (t) => {
  const a = project(t)
  a.post('addSource', { title: 'fieldnotes', body: 'project private text' })
  const j = await a.ask('Find papers and datasets on rainfall')
  assert.equal(a.requests.length, 2)
  const [first, second] = a.requests
  assert.equal(first.url.origin, 'https://api.crossref.org')
  assert.equal(second.url.origin, 'https://api.datacite.org')
  assert.equal(first.url.searchParams.get('query.bibliographic'), 'rainfall')
  assert.equal(second.url.searchParams.get('query'), 'rainfall')
  assert.equal(first.request.redirect, 'error')
  assert.equal(first.request.body, undefined)
  assert.equal(j.report.citations[0].url, 'https://doi.org/10.1234/example')
  assert.equal(j.report.citations[0].selected, true)
  assert.equal(j.report.citations[1].kind, 'Dataset')
  assert.match(j.report.text, /Catalogue records only/)
  assert.equal(a.calls.length, 0)
  assert.doesNotMatch(JSON.stringify(j.search), /project private text/)
})

test('private prompts, unsupported requests and unapproved visitors cannot trigger discovery', async (t) => {
  for (const q of [
    'Find papers on my rainfall study',
    'Search for papers on site@company.com',
    'Find datasets on secret.csv',
    'show my sources',
    'Find papers on project results',
    'Search for datasets on https://example.com',
    'What did we cite?',
  ])
    assert.equal(publicIntent(q), undefined)
  const a = project(t, { canPython: () => false })
  await a.ask('Find papers and datasets on rainfall')
  assert.equal(a.requests.length, 0)
})

test('partial failure retains matching metadata, rejects malformed DOIs and duplicate titles', async () => {
  const search = await publicSearch(
    publicIntent('Find papers and datasets on rainfall'),
    new AbortController().signal,
    async (url) => {
      if (url.hostname === 'api.crossref.org') throw Error('outage')
      return Response.json({
        data: ['javascript:bad', '10.1234/abc', '10.1234/def'].map((id) => ({
          id,
          attributes: {
            types: { resourceTypeGeneral: 'Dataset' },
            titles: [{ title: 'Rainfall' }],
          },
        })),
      })
    },
  )
  const result = publicResults(search, [])
  assert.equal(result.citations.length, 1)
  assert.match(result.text, /Crossref is unavailable/)
  assert.equal(result.citations[0].url, 'https://doi.org/10.1234/abc')
})

test('independent analyst gets the inputs, skeptic gets code and primary output, isolated cells use only named CSVs', async (t) => {
  const a = project(t)
  const file = a.post('addSource', { title: 'lake.csv', body: 'x\n2\n3' })
  a.post('addSource', { title: 'river.csv', body: 'x\n4\n5' })
  a.post('addSource', { title: 'other.csv', body: 'do not use' })
  const j = await a.ask(
    'Use Python and subagents to compare lake.csv and river.csv',
  )
  assert.equal(j.python.review, 'returned')
  assert.equal(a.calls.length, 2)
  const [main, check] = a.calls
  assert.notEqual(check.key, main.key)
  assert.equal(check.disposable, true)
  assert.deepEqual(check.files, {
    'project.csv': 'x\n2\n3',
    'table2.csv': 'x\n4\n5',
  })
  const plan = a.models[1].search
  assert.equal(reviewPacket('scientist', plan).output, undefined)
  assert.equal(reviewPacket('scientist', plan).code, undefined)
  assert.equal(reviewPacket('skeptic', plan).output, 'sum = 5')
  const r = a.db.root.pythonArtifact({ id: j.id })
  assert.equal(r.review.output, '5')
  assert.equal(r.review.comment, 'Check the denominator.')
  a.post('runPython', { file, code: 'pass', id: j.threadId, reuse: j.id })
  await a.db.pump()
  assert.deepEqual(a.calls[2].files, main.files)
  assert.equal(a.models.length, 2)
  assert.throws(
    () => a.post('runPython', { file, code: 'pass', id: 'I1', reuse: j.id }),
    /this chat/,
  )
})

test('failed review keeps primary output and code, shared users do not inherit saved cell context', async (t) => {
  const a = project(t, { unavailable: true })
  a.post('addSource', { title: 'lake.csv', body: 'x\n2\n3' })
  const j = await a.ask(
    'Use Python and subagents to calculate the sum in lake.csv',
  )
  const saved = a.db.root.pythonArtifact({ id: j.id })
  assert.equal(saved.output, 'sum = 5')
  assert.equal(saved.review.status, 'incomplete')
  assert.equal(a.calls.length, 1)
  await a.ask('Explain the code from ' + j.id, undefined, { user: 'Ben' })
  assert.doesNotMatch(a.models.at(-1).prompt, /data\.x\.sum/)
  await a.ask('Explain the code from ' + j.id)
  assert.match(a.models.at(-1).prompt, /data\.x\.sum/)
})

test('a saved regional grid can be checked by subagents on a short follow-up', async (t) => {
  const a = project(t)
  const plot = await a.ask('Plot precipitation for India from 1990 to 2020')
  assert.ok(plot.figure)
  const review = await a.ask(
    'Use subagents to check this result',
    plot.threadId,
  )
  assert.equal(review.inputTurn, plot.id)
  assert.ok(a.calls[1].files[a.calls[1].csv])
  assert.equal(review.python.review, 'returned')
})
