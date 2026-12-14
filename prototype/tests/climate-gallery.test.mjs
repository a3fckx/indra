import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { experiment } from '../service/experiment.mjs'
const icon = experiment('icon')
const ctx = vm.createContext({
  atob,
  data: {
    cells: readFileSync(
      new URL('../service/icon.f32', import.meta.url),
      'base64',
    ),
    loaded: [],
  },
})
vm.runInContext(
  readFileSync(new URL('../src/discover/climate.js', import.meta.url), 'utf8'),
  ctx,
)
test('all displayed grids recover the pinned 300 K area series', () => {
  for (const [i, r] of icon.rows.entries()) {
    for (const [zoom, n] of [12, 48, 192, 768].entries()) {
      const values = ctx.temperatures(i, n)
      assert.equal(values.length, n)
      assert.equal(
        (values.filter((t) => t > 300).length * 100) / n,
        zoom === 3 ? r.reference : r.values[zoom],
      )
    }
  }
})
test('cell lookup wraps the date line and preserves nested parent indices', () => {
  for (const lat of [-89.75, -60, -10, 0, 12.9716, 40, 60, 89.75]) {
    for (const lon of [-180, -110, -1, 45, 77.5946, 135, 179.5]) {
      const fine = ctx.nestedCell(lon, lat, 8)
      assert.ok(fine >= 0 && fine < 768)
      for (const nside of [1, 2, 4])
        assert.equal(
          ctx.nestedCell(lon, lat, nside),
          Math.floor(fine / (8 / nside) ** 2),
        )
    }
    assert.equal(ctx.nestedCell(-180, lat, 8), ctx.nestedCell(180, lat, 8))
  }
})
test('catalog filters preserve unknown metadata and distinguish temporal resolution', () => {
  assert.equal(
    ctx.describeDataset('era5-dkrz.land_surface_analysis_hourly').period,
    'Subdaily',
  )
  assert.equal(ctx.describeDataset('nextgems.unlabelled').period, '')
  assert.equal(ctx.describeDataset('nextgems.unlabelled').component, '')
  assert.equal(
    ctx.describeDataset(
      'icon-esm-er.highres-future-ssp245.r3i1p1f1.atmos.native.mon',
    ).scenario,
    'SSP245',
  )
  assert.ok(ctx.containsAll('ICON SSP2-4.5', 'ssp245 icon'))
})

import { workspaceGallery } from '../service/discover-view.mjs'
test('gallery receives only its project and scoped local storage key', () => {
  const project = { id: 'selected', name: 'Climate </script> $&' }
  const context = {
    user: 'member@example.com',
    active: project.id,
    owner: false,
    workspaces: [
      {
        name: 'Group',
        members: ['other@example.com'],
        projects: [project, { id: 'other', name: 'Secret' }],
      },
    ],
  }
  const slot = '<script id="session" type="application/json">'
  const render = (opts) => {
    const page = workspaceGallery(slot + 'null</script>', {
      ...context,
      ...opts,
    })
    assert.doesNotMatch(page, /@|Secret|<\/script>.*<\/script>/)
    return JSON.parse(page.slice(slot.length, -9))
  }
  const view = render()
  assert.equal(view.name, project.name)
  assert.equal(view.canInvite, false)
  assert.notEqual(view.storageId, render({ user: 'two@example.com' }).storageId)
  assert.notEqual(
    view.storageId,
    render({
      active: 'other',
      workspaces: [
        { name: 'Space', projects: [{ id: 'other', name: 'other' }] },
      ],
    }).storageId,
  )
  assert.equal(render({ owner: true }).canInvite, true)
  const demo = render({ owner: true, demo: { remaining: 0 } })
  assert.equal(demo.remaining, 0)
  assert.equal(demo.canInvite, false)
})
