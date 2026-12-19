import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { unzipSync, strFromU8 } from 'fflate'
import { workspace } from '../service/workspace.mjs'
import { executeCell, closeKernels } from '../service/kernel-host.mjs'
import { examples, modelExamples } from '../service/figure-intent.mjs'
import { checkSource } from '../service/figure-sources.mjs'
import { modelRequest } from '../service/climate/analysis.mjs'
import { pythonBundle } from '../service/climate/bundle.mjs'
import { printPython } from '../src/desk/figure-export.mjs'

const addModel = 'can you add model data in the above plot'
test('only complete selections can use the registered zonal comparison', () => {
  const prior = { kind: 'rain', years: [1971, 1980, 1991, 2000] }
  assert.match(
    modelRequest(addModel, prior).code,
    /periods = \[\(1971, 1980\), \(1991, 2000\)\]/,
  )
  for (const q of [
    'Add GFDL model data for rainfall',
    'Plot MPI rainfall for India',
    'Compare MPI and NCEP zonal rainfall for 1961–1990 and 1991–2025',
    'Compare CMIP6 and NCEP zonal precipitation for 1970-1995 and 1980-2000',
    'Plot IFS-FESOM2-SR rainfall in 2023',
    'Plot monthly MPI zonal precipitation vs NCEP for 1961-1990 and 1991-2020',
  ])
    assert.equal(modelRequest(q, prior)?.code, undefined, q)
  assert.equal(
    modelRequest(addModel, {
      kind: 'grid',
      view: 'profile',
      field: 'prate',
      box: [68, 97, 8, 37],
      years: prior.years,
    })?.code,
    undefined,
  )
  assert.match(checkSource('ifs', true).text, /monthly global/)
  assert.equal(checkSource('ifs', true).example, modelExamples[1].question)
  assert.match(checkSource('ifs').text, /Only catalogue metadata/)
  assert.match(checkSource('rain', true).text, /MPI-ESM1-2-LR/)
})

function fixture(t, kernel) {
  const dir = mkdtempSync(tmpdir() + '/indra-plot-')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const db = workspace(
    dir + '/store.json',
    async (job) => {
      assert.ok(job.figureProposal?.plan || job.pythonProposal)
      return { text: 'RUN_FIGURE' }
    },
    { kernel },
  )
  let id
  return async (text) => {
    const j = db.root.askDesk(
      { text, id, key: crypto.randomUUID() },
      { user: 'Researcher' },
    )
    id = j.threadId
    await db.pump()
    const turn = db.root.turns().at(-1)
    assert.equal(turn.state, 'COMPLETE', turn.error)
    return { turn, artifact: () => db.root.pythonArtifact({ id: j.turn }) }
  }
}
test('offline renderer failures keep the verified interactive plot', async (t) => {
  const ask = fixture(t, async () => {
    throw Error('offline')
  })
  const { turn } = await ask(examples.rain)
  assert.equal(turn.figure.plan.kind, 'rain')
  assert.equal(turn.figure.render, undefined)
})
test(
  'registered plots use the exact displayed Python, then support a model follow-up',
  { skip: process.env.INDRA_TEST_KERNEL !== '1' },
  async (t) => {
    t.after(closeKernels)
    const ask = fixture(t, executeCell)
    const a = await ask(examples.rain)
    assert.equal(a.turn.figure.render.plots, 1)
    assert.equal(a.artifact().code, printPython(a.turn.figure))
    const b = await ask(addModel)
    const r = b.artifact()
    assert.equal(b.turn.python.plots, 1)
    assert.match(r.output, /2\.749 then 2\.818/)
    assert.match(r.output, /2\.820 then 2\.841/)
    assert.match(r.output, /SSP2-4.5/)
    assert.throws(() => pythonBundle({ ...r, climateHash: 'different' }))
    assert.throws(() => pythonBundle({ ...r, files: { '../bad.csv': 'bad' } }))
    const files = unzipSync(pythonBundle(r))
    assert.equal(strFromU8(files['analysis.py']), r.code)
    assert.equal(files['inputs/mpi-annual.f64'].length, 60 * 96 * 192 * 8)
    assert.equal(
      Buffer.from(files['original-1.png']).toString('base64'),
      r.images[0],
    )
    const c = await ask(modelExamples[1].question)
    assert.match(c.artifact().output, /15\.020 .*15\.329/)
    assert.equal((await ask(examples.icon)).turn.figure.render.plots, 1)
    const d = await ask('Map precipitation change for India from 1990 to 2020')
    assert.equal(d.turn.figure.render.plots, 1)
    assert.ok(d.artifact().files['coast.json'])
  },
)

test(
  'automatic Python keeps oversized source notes below the labelled plot',
  { skip: process.env.INDRA_TEST_KERNEL !== '1' },
  async (t) => {
    const dir = mkdtempSync(tmpdir() + '/indra-labels-')
    t.after(() => {
      closeKernels()
      rmSync(dir, { recursive: true, force: true })
    })
    const code = `import matplotlib.pyplot as plt
fig, ax = plt.subplots(figsize=(8,4), layout='constrained')
ax.plot([2000,2001], [1,2])
ax.set_xlabel("Year")
fig.text(.03, .02, "A long source note " * 18)
plt.show()`
    const db = workspace(
      dir + '/store.json',
      async (job) => ({
        text: job.tools?.RUN_PYTHON
          ? 'RUN_PYTHON'
          : '\x60\x60\x60python\n' + code + '\n\x60\x60\x60',
      }),
      { kernel: executeCell },
    )
    const j = db.root.askDesk(
      {
        text: 'Use Python to plot a custom line with source notes',
        key: crypto.randomUUID(),
      },
      { user: 'Researcher' },
    )
    await db.pump()
    const r = db.root.pythonArtifact({ id: j.turn })
    assert.equal(r.error, '')
    assert.match(r.code, /from figure_review import refine_figures/)
    assert.ok(Buffer.from(r.images[0], 'base64').readUInt32BE(16) < 1050)
    const check = db.root.runPython(
      {
        id: j.threadId,
        key: crypto.randomUUID(),
        code: `import matplotlib.pyplot as plt
fig, ax = plt.subplots(figsize=(8,4), layout='constrained')
ax.plot([2000,2001],[1,2])
ax.set_xlabel("Year")
note = fig.text(.03, .02, "A long source note " * 18)
from figure_layout import fit_captions
fit_captions()
fig.canvas.draw()
assert note.get_window_extent().y1 < ax.xaxis.label.get_window_extent().y0
assert note.get_window_extent().x1 < fig.bbox.width
print("clear")`,
      },
      { user: 'Researcher' },
    )
    await db.pump()
    const manual = db.root.pythonArtifact({ id: check.turn })
    assert.equal(manual.error, '')
    assert.equal(manual.output, 'clear\n')
  },
)
