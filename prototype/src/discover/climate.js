// The catalogue is a snapshot of identifiers. Only label features present in the ID.
const projectMeta = {
  mean: 'ICON d3hp003 · Global 2 m air temperature · HEALPix 12 vs 768 cells · Daily · Jan–Feb and Jul–Aug 2020',
  grid: 'ICON d3hp003 · Area above 300 K · 12, 48 or 192 cells vs 768 · Daily · Two 32-day windows in 2020',
  forecast:
    'EERIE · ICON-ESM-ER · SSP2-4.5 · tas_gmean · r3i1p1f1 − r2i1p1f1 · Monthly · Feb 2015 – Jan 2031',
}
const searchTerms = {
  mean: 'extremes heat hot threshold tas coarsening spatial resolution',
  grid: 'heat extremes threshold coarsening spatial resolution sensitivity zoom tas HEALPix',
  forecast:
    'prediction ensemble persistence skill time series baseline temperature',
}
const projectFilters = { search: '', source: '' }
function projectSearch() {
  return `<section class="pair"><div><h2>Investigations</h2><small id="counts" role="status"></small></div>
 <div class="row filters study-search"><input id="search-project" aria-label="Search studies" type="search" placeholder="Variable, method or scenario">
 <select id="model" aria-label="Study collection"><option value="">All collections</option><option value="icon">ICON d3hp003</option><option value="eerie">EERIE</option></select></div></section>`
}
function containsAll(text, q) {
  const norm = (t) =>
    t.toLowerCase().replace(/ssp(\d)[-.]?(\d)[.]?(\d)/g, 'ssp$1$2$3')
  const indexed = norm(text)
  return norm(q)
    .trim()
    .split(/\s+/)
    .every((term) => indexed.includes(term))
}
function bindProjectSearch() {
  const search = $('search-project'),
    source = $('model')
  search.value = projectFilters.search
  source.value = projectFilters.source
  function show() {
    projectFilters.search = search.value
    projectFilters.source = source.value
    const ids = Object.keys(studies)
      .filter(
        (id) =>
          (!source.value || studies[id].source === source.value) &&
          containsAll(
            [
              studies[id].name,
              studies[id].description,
              projectMeta[id],
              searchTerms[id],
            ].join(' '),
            search.value,
          ),
      )
      .sort((a, b) => matches(b).length - matches(a).length)
    $('counts').textContent =
      ids.length +
      ' of 3 worked examples' +
      (commonsState.interests.length ? ' · Your topics first' : '')
    $('projects').innerHTML =
      ids.map((id) => card(id)).join('') ||
      '<p>No worked example matches. Try a broader search or browse the dataset catalogue.</p>'
  }
  search.oninput = source.onchange = show
  show()
}
function describeDataset(id) {
  const s = id.toLowerCase()
  const period = /(?:^|[._])(?:daily|day|24h|oday|aday)(?:[._]|$)/.test(s)
    ? 'Daily'
    : /(?:^|[._])(?:monthly|mon|amon|omon)(?:[._]|$)/.test(s)
      ? 'Monthly'
      : /hour|(?:^|[._])(?:1|3|6|12)h(?:r|rpt)?(?:[._]|$)/.test(s)
        ? 'Subdaily'
        : ''
  const component =
    /(?:^|[._])(atmos|ocean|land|wave)(?:[._]|$)/.exec(s)?.[1] || ''
  const scenario =
    s.match(/ssp\d{3}/)?.[0]?.toUpperCase() ||
    (/\.hist(?:orical|[-.])/.test(s)
      ? 'Historical'
      : s.includes('control')
        ? 'Control'
        : '')
  return {
    id,
    family: id.split('.')[0],
    period,
    component,
    scenario,
    loaded: data.loaded.includes(id),
  }
}
const catalogueState = {
  q: '',
  family: '',
  component: '',
  period: '',
  scenario: '',
  page: 0,
}
function catalogue() {
  const entries = data.catalog
    .map(describeDataset)
    .sort((a, b) => Number(b.loaded) - Number(a.loaded))
  const filters = {
    family: 'Collection',
    component: 'Component',
    period: 'Frequency',
    scenario: 'Experiment',
  }
  const options = (key) =>
    [...new Set(entries.map((e) => e[key]).filter(Boolean))]
      .sort()
      .map(
        (t) =>
          `<option value="${t}">${t === 'atmos' ? 'Atmosphere' : t}</option>`,
      )
      .join('')
  document.title = 'Climate datasets · Indra'
  app.innerHTML = `<div class="stack"><h1 class="iv-h1">Climate datasets</h1>
 ${frevaFeature()}
 <span class="kicker">Data in the examples</span>
 <div class="community-grid">${['icon', 'eerie']
   .map(
     (
       k,
     ) => `<article class="panel stack" data-id="${k}"><h3>${k === 'icon' ? 'Daily fields · ICON d3hp003' : 'Monthly means · EERIE'}</h3>
 <p>${k === 'icon' ? 'Compare global 2 m air temperature at two HEALPix resolutions over 64 simulated days.' : 'Compare 192 monthly pairs under SSP2-4.5. A global mean cannot recover the daily area above 300 K.'}</p>
 <details><summary>Sources and attribution</summary><div class="stack">${sources(k)}</div></details>
 <div class="row">${Object.keys(studies)
   .filter((id) => studies[id].source === k)
   .map((id) =>
     link(
       '#' + id,
       {
         mean: 'Hot area',
         grid: 'Grid sensitivity',
         forecast: 'Forecast skill',
       }[id] + ' →',
       'ix-tinted',
     ),
   )
   .join('')}</div></article>`,
   )
   .join('')}</div></div>
 <section class="stack"><div class="pair"><h2>DKRZ km-scale catalogue</h2><a href="${data.guide}" target="_blank" rel="noreferrer">Access guide ↗</a></div>
 <small>Snapshot · ${data.at.slice(0, 10)} · Filters use dataset identifiers. Check variables, calendar, grid and coverage in the provider metadata before analysis.</small>
 <div class="filters row"><input id="catalog-q" type="search" aria-label="Search catalogue" placeholder="ERA5, r3i1p1f1, HEALPix…">
 ${Object.entries(filters)
   .map(
     ([key, label]) =>
       `<select id="catalog-${key}" aria-label="${label}"><option value="">${label}</option>${options(key)}</select>`,
   )
   .join('')}
 ${btn('clear', 'Reset', 'ix-plain')}</div>
 <div class="pair"><small id="total" role="status"></small><div class="row">${btn('prev-page', 'Previous')}${btn('next-page', 'Next')}</div></div>
 <div id="results"></div></section>`
  const state = catalogueState
  function update() {
    const items = entries.filter(
      (e) =>
        Object.keys(filters).every((k) => !state[k] || state[k] === e[k]) &&
        containsAll(e.id + ' ' + e.period + ' ' + e.scenario, state.q),
    )
    const from = state.page * 12,
      end = Math.min(items.length, from + 12)
    $('total').textContent =
      (items.length
        ? from + 1 + '–' + end + ' of ' + items.length
        : 'No matches') +
      ' · ' +
      data.catalog.length +
      ' indexed'
    $('prev-page').disabled = from === 0
    $('next-page').disabled = end === items.length
    $('results').innerHTML =
      items
        .slice(from, end)
        .map(
          (e) => `<article class="pair result-row" data-id="${e.id}">
  <div class="catalog-id"><code>${e.id}</code><br><small>${[e.loaded ? 'tas_gmean available' : 'Catalogue only', e.component, e.period, e.scenario].filter(Boolean).join(' · ')}</small></div>
  <div class="row">${e.loaded ? link('#forecast', 'Inspect pairs', 'ix-tinted ix-sm') : ''}${mode === 'workspace' ? link(deskUrl('datasets/' + e.id), 'Open in workspace', 'ix-plain ix-sm') : ''}<a class="ix-plain ix-sm" href="${data.provider}/${e.id}/kerchunk/.zmetadata" target="_blank" rel="noreferrer">Metadata ↗</a></div></article>`,
        )
        .join('') ||
      '<p>No matching identifiers. Remove a filter or try a different collection.</p>'
  }
  for (const k of ['q', ...Object.keys(filters)]) {
    const node = $('catalog-' + k)
    node.value = state[k]
    node.oninput = () => {
      state[k] = node.value
      state.page = 0
      update()
    }
  }
  $('prev-page').onclick = () => {
    state.page--
    update()
  }
  $('next-page').onclick = () => {
    state.page++
    update()
  }
  $('clear').onclick = () => {
    for (const k of Object.keys(state)) state[k] = k === 'page' ? 0 : ''
    catalogue()
  }
  update()
}

// Global HEALPix NESTED lookup, evaluated at the centres of display pixels.
// Statistics use the equal-area source cells directly, never the display pixels.
function nestedCell(lon, lat, nside) {
  const z = Math.sin((lat * Math.PI) / 180),
    az = Math.abs(z),
    t = ((lon + 360) % 360) / 90
  let face, x, y
  if (az <= 2 / 3) {
    const a = Math.floor(nside * (0.5 + t - 0.75 * z)),
      b = Math.floor(nside * (0.5 + t + 0.75 * z))
    const p = Math.floor(a / nside),
      m = Math.floor(b / nside)
    face = p === m ? p | 4 : p < m ? p : m + 8
    x = b % nside
    y = nside - 1 - (a % nside)
  } else {
    const sector = Math.floor(t),
      f = t - sector,
      r = nside * Math.sqrt(3 * (1 - az))
    const a = Math.min(nside - 1, Math.floor(f * r)),
      b = Math.min(nside - 1, Math.floor((1 - f) * r))
    face = z > 0 ? sector : sector + 8
    x = z > 0 ? nside - 1 - b : a
    y = z > 0 ? nside - 1 - a : b
  }
  let pixel = face * nside * nside
  for (let step = 1; step < nside; step *= 2)
    pixel += step * ((x & step) + 2 * (y & step))
  return pixel
}
let fieldBytes, lookupPixels
function temperatures(day, count) {
  fieldBytes ??= new DataView(
    Uint8Array.from(atob(data.cells), (ch) => ch.charCodeAt(0)).buffer,
  )
  const read = (i) => fieldBytes.getFloat32(4 * i, true)
  if (count === 12)
    return Array.from({ length: 12 }, (_, i) => read(day * 12 + i))
  const size = 768 / count
  return Array.from({ length: count }, (_, i) => {
    let sum = 0
    for (let j = 0; j < size; j++) sum += read(768 + day * 768 + i * size + j)
    return sum / size
  })
}
function fieldMap(day, count, small = false) {
  const values = temperatures(day, count)
  const canvas = document.createElement('canvas')
  canvas.width = 720
  canvas.height = 360
  const ctx = canvas.getContext('2d'),
    css = getComputedStyle(document.documentElement)
  const colors = [1, 2, 3, 4, 5, 6].map((n) =>
    css.getPropertyValue('--stripe-' + n).trim(),
  )
  if (!lookupPixels) {
    lookupPixels = new Uint16Array(720 * 360)
    for (let i = 0; i < lookupPixels.length; i++)
      lookupPixels[i] = nestedCell(
        (i % 720) / 2 - 179.75,
        89.75 - Math.floor(i / 720) / 2,
        8,
      )
  }
  for (let y = 0; y < 360; y++) {
    let start = 0,
      previous = -1
    for (let x = 0; x <= 720; x++) {
      const pixel = Math.floor(lookupPixels[720 * y + x] / (768 / count))
      if (previous !== pixel || x === 720) {
        if (x > start) {
          const t = values[previous]
          ctx.fillStyle =
            colors[
              t < 250
                ? 0
                : t < 270
                  ? 1
                  : t < 280
                    ? 2
                    : t < 290
                      ? 3
                      : t <= 300
                        ? 4
                        : 5
            ]
          ctx.fillRect(start, y, x - start, 1)
        }
        start = x
        previous = pixel
      }
    }
  }
  ctx.strokeStyle = css.getPropertyValue('--ink').trim()
  ctx.globalAlpha = 0.32
  for (let x = 120; x < 720; x += 120) ctx.fillRect(x, 0, 1, 360)
  for (let y = 60; y < 360; y += 60) ctx.fillRect(0, y, 720, 1)
  return `<img class="temp-map${small ? ' thumbnail' : ''}" alt="Global daily mean 2 m air temperature, ${count} HEALPix cells, ${data.daily[day].date}" src="${canvas.toDataURL()}">`
}
// Keep coordinates in memory, outside saved forks and shared artifacts.
const mapSelections = new WeakMap()
function renderDiagnostic(view, i, n) {
  const { id, param } = view
  const selected = mapSelections.get(view) ?? {}
  mapSelections.set(view, selected)
  const panel = $('spatial')
  if (id === 'forecast') {
    const m = data.eerie.result.metrics
    panel.innerHTML = `<small>${i < n ? 'Calibration interval · The baseline is fixed after month 120.' : 'Calibration median ' + fmt(m.center, 5) + ' K · ' + (Math.abs(rowsFor(id)[i].z) > 2.5 ? 'Flagged member difference' : 'Within the screening threshold')}</small>`
    return
  }
  const coarse = id === 'grid' ? param : 12
  panel.innerHTML = `<div class="stack"><div class="pair"><b>2 m air temperature</b><select id="resolution" aria-label="Map cells"><option value="768">768 cells</option><option value="${coarse}">${coarse} cells</option></select></div>
 <div id="world"></div><div class="row scale-key">${['<250', '250–270', '270–280', '280–290', '290–300', '>300 K'].map((t, j) => `<span><i style="background:var(--stripe-${j + 1})"></i>${t}</span>`).join('')}</div>
 <div id="pixel" class="values" aria-live="polite"></div>
 <form class="row coordinates" id="coordinates">
 <label>Latitude <input required type="number" step="any" min="-90" max="90" id="lat" placeholder="° N"></label>
 <label>Longitude <input required type="number" step="any" min="-180" max="180" id="lon" placeholder="° E"></label>
 <button class="ix-ghost" type="submit">Inspect</button>
 ${btn('cell-export', 'Cell CSV', 'ix-tinted')}</form>
 <small>Tap to inspect or enter signed coordinates. West and south are negative. Cell CSV contains all 64 dates. Areas use equal-weight HEALPix cells. The rectangular display stretches high latitudes. The 48- and 192-cell fields are nested averages.</small></div>`
  const select = $('resolution')
  if (selected.zoom === 'coarse') select.value = coarse
  function draw() {
    const count = +select.value,
      values = temperatures(i, count),
      hot = values.filter((t) => t > 300).length
    selected.zoom = count === 768 ? 'fine' : 'coarse'
    $('world').innerHTML = fieldMap(i, count)
    const world = $('world')
    function inspect(lon, lat) {
      const hasPoint = Number.isFinite(lon) && Number.isFinite(lat)
      $('cell-export').disabled = !hasPoint
      $('pixel').textContent =
        hot +
        ' of ' +
        count +
        ' cells above 300 K · ' +
        fmt((100 * hot) / count) +
        '%'
      if (!hasPoint) return
      selected.lon = lon
      selected.lat = lat
      $('lat').value = lat
      $('lon').value = lon
      const cell = nestedCell(lon, lat, Math.sqrt(count / 12))
      const marker = world.querySelector('i') || document.createElement('i')
      marker.style.left = ((lon + 180) / 360) * 100 + '%'
      marker.style.top = ((90 - lat) / 180) * 100 + '%'
      world.append(marker)
      $('pixel').textContent +=
        ' · Cell ' +
        cell +
        ' · ' +
        fmt(values[cell], 3) +
        ' K (' +
        fmt(values[cell] - 273.15, 2) +
        ' °C)'
      $('cell-export').onclick = () => {
        const rows = [
          [
            'simulation',
            'date',
            'record',
            'split',
            'latitude_deg_north',
            'longitude_deg_east',
            'nside',
            'nested_cell',
            'tas_daily_mean_K',
            'source',
            'input_sha256',
          ],
        ]
        const sha = data.icon.result.inputs.find(
          (v) => v.file === 'icon.f32',
        ).sha256
        for (const [day, r] of data.icon.result.rows.entries()) {
          rows.push([
            'ICON_d3hp003',
            r.date,
            r.record,
            r.split,
            lat,
            lon,
            Math.sqrt(count / 12),
            cell,
            temperatures(day, count)[cell],
            count === 48 || count === 192 ? 'nested_mean' : 'stored',
            sha,
          ])
        }
        download(
          'icon-d3hp003-' + count + '-cell-' + cell + '.csv',
          'text/csv',
          rows.map((row) => row.join(',')).join('\n') + '\n',
        )
      }
    }
    inspect(Number(selected.lon), Number(selected.lat))
    $('coordinates').onsubmit = (e) => {
      e.preventDefault()
      inspect($('lon').valueAsNumber, $('lat').valueAsNumber)
    }
    $('coordinates').oninput = () => {
      $('cell-export').disabled = true
    }
    $('world').onclick = (e) => {
      const box = $('world').getBoundingClientRect()
      inspect(
        +fmt(((e.clientX - box.left) / box.width) * 360 - 180, 4),
        +fmt(90 - ((e.clientY - box.top) / box.height) * 180, 4),
      )
    }
  }
  select.onchange = draw
  draw()
}
