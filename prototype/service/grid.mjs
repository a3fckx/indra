import { hash, read } from './science.mjs'
import { boxName, gridIntent } from './grid-intent.mjs'

const sources = {
  prate: [
    'ncep-annual.f64',
    'f2025ca6e1b8997cf718600e8f22113d290aaac8d2f4301eaa7a64987ee9af9a',
  ],
  tas: [
    'era5.json',
    '4f194e45a8b3679ffe15e81e7c5466c33fcbedd7519ec55822ae7bf148be4fc1',
  ],
}
const revision = hash(read('grid.mjs'))
const ref = '79d4c644f5583e51f504286a5e426726311d2f283635480a816eb0b62294ac20'
const issue = (message) => ({ issue: message })
export function registerGrid(spec) {
  if (!spec || spec.issue) return spec
  const { field, view, unit, box, paper = false } = spec
  let { years } = spec
  if (
    !Array.isArray(box) ||
    box.length !== 4 ||
    !box.every(Number.isFinite) ||
    box[0] < -180 ||
    box[1] > 180 ||
    box[0] >= box[1] ||
    box[2] < -90 ||
    box[3] > 90 ||
    box[2] >= box[3]
  )
    return issue(
      'Give west, east, south and north limits in degrees, without crossing the date line.',
    )
  if (
    !Array.isArray(years) ||
    !years.every(Number.isInteger) ||
    !['prate', 'tas'].includes(field)
  )
    return issue('I need a field and whole calendar years.')
  if (field === 'tas') {
    if (
      view !== 'map' ||
      !['K', '°C'].includes(unit) ||
      years.length !== 1 ||
      years[0] !== 2023
    )
      return issue(
        'The ERA5 temperature grid covers 2023 only. I can map that year.',
      )
  } else {
    if (
      unit !== 'mm/day' ||
      !['profile', 'series', 'section', 'map'].includes(view)
    )
      return issue('This precipitation grid supports annual rates in mm/day.')
    if (years.length === 1) years = [years[0], years[0]]
    if (
      ![2, 4].includes(years.length) ||
      years.some((v, i) => v < 1961 || v > 2020 || (i && v < years[i - 1])) ||
      years[1] === years[2]
    )
      return issue(
        'Annual precipitation covers 1961–2020. Use one interval or two ordered, non-overlapping intervals.',
      )
    if (years.length === 4 && !['profile', 'map'].includes(view))
      return issue(
        'Use one continuous interval for a timeline or a latitude–time plot.',
      )
  }
  const [file, source] = sources[field]
  const plan = {
    protocol: 'indra.grid/1',
    revision,
    kind: 'grid',
    field,
    years,
    box,
    view,
    unit,
    file,
    source,
    ...(field === 'prate' ? { coordinates: ref } : {}),
    weighting:
      field === 'tas'
        ? 'equal area'
        : 'Gregorian days and Gaussian latitude weights',
    tolerance: 1e-10,
  }
  return { plan, digest: hash(plan), paper: !!paper }
}
export function sessionGrid(q, prior) {
  return registerGrid(gridIntent(q, prior))
}

const sum = (xs) => xs.reduce((a, b) => a + b, 0)
const mean = (xs, ws) => sum(xs.map((v, i) => v * ws[i])) / sum(ws)
const fmt = (v) => v.toFixed(3)
const lon = (x) => ((x + 540) % 360) - 180
const interval = (a, b) => (a === b ? String(a) : a + '–' + b)
export function calculateGrid({ plan: p, digest }) {
  if (hash(p) !== digest || registerGrid(p)?.digest !== digest)
    throw Error('Grid plan changed')
  const raw = read(p.file)
  if (hash(raw) !== p.source) throw Error('Grid snapshot changed')
  const [west, east, south, north] = p.box
  const area = boxName(p.box),
    scope = area === 'India region' ? 'India region (8–37°N, 68–97°E)' : area
  const temp = p.field === 'tas'
  const data = temp ? JSON.parse(raw) : read('ncep.json')
  if (!temp && hash(data) !== ref) throw Error('Grid coordinates changed')
  const source = temp ? data : JSON.parse(data)
  const cells = [],
    weights = [],
    bands = new Map()
  let index = 0
  source.lat.forEach((lat, i) => {
    const n = temp ? source.count[i] : 192
    for (let j = 0; j < n; j++, index++) {
      const x = lon((temp ? source.west[i] : 0) + (360 * j) / n)
      if (lat < south || lat > north || x < west || x > east) continue
      if (!bands.has(lat)) bands.set(lat, [])
      bands.get(lat).push(cells.length)
      cells.push([lat, x, index])
      weights.push(temp ? 1 : source.weights[i])
    }
  })
  if (!cells.length)
    return issue('No grid centres fall inside those bounds. Widen the area.')
  const [a, b = a, c, d] = p.years
  const range = (start, end) =>
    Array.from({ length: end - start + 1 }, (_, i) => start + i)
  const years = range(a, b).concat(c ? range(c, d) : [])
  const days = years.map((y) => (temp ? 365 : source.pr[y - 1961][1]))
  const grids = years.map((y) =>
    cells.map(([, , i]) =>
      temp
        ? source.tas[i] - (p.unit === 'K' ? 0 : 273.15)
        : raw.readDoubleLE(8 * ((y - 1961) * 94 * 192 + i)),
    ),
  )
  const spatial = grids.map((g) => mean(g, weights))
  const profile = (g) =>
    Array.from(bands, ([lat, ids]) => [
      lat,
      sum(ids.map((i) => g[i])) / ids.length,
    ])
  const periods = c
    ? [
        [0, b - a + 1],
        [b - a + 1, years.length],
      ]
    : [[0, years.length]]
  const fields = periods.map(([i, j]) => {
    const ws = days.slice(i, j),
      selected = grids.slice(i, j)
    const field = cells.map((_, k) =>
      mean(
        selected.map((g) => g[k]),
        ws,
      ),
    )
    const check = mean(spatial.slice(i, j), ws)
    if (
      !Number.isFinite(check) ||
      Math.abs(check - mean(field, weights)) > p.tolerance
    )
      throw Error('Grid reductions disagree')
    return field
  })
  const means = fields.map((g) => mean(g, weights))
  const labels = [interval(a, b), ...(c ? [interval(c, d)] : [])]
  const value = temp
    ? p.unit === 'K'
      ? 'temperature_K'
      : 'temperature_degC'
    : 'precipitation_mm_day'
  const unit = p.unit
  let rows, columns
  if (p.view === 'map') {
    rows = cells
      .map(([lat, x], i) => [
        lat,
        x,
        c ? fields[1][i] - fields[0][i] : fields[0][i],
      ])
      .sort((u, v) => u[0] - v[0] || u[1] - v[1])
    columns = [
      'latitude_deg_north',
      'longitude_deg_east',
      c ? 'change_mm_day' : value,
    ]
  } else if (p.view === 'series') {
    rows = years.map((y, i) => [y, spatial[i]])
    columns = ['year', value]
  } else if (p.view === 'section') {
    rows = years.flatMap((y, i) =>
      profile(grids[i]).map(([lat, v]) => [lat, y, v]),
    )
    columns = ['latitude_deg_north', 'year', value]
  } else {
    const [left, right] = fields.map(profile)
    rows = left.map(([lat, v], i) =>
      c ? [lat, v, right[i][1], right[i][1] - v] : [lat, v],
    )
    columns = c
      ? [
          'latitude_deg_north',
          'earlier_mm_day',
          'later_mm_day',
          'change_mm_day',
        ]
      : ['latitude_deg_north', value]
  }
  if (!rows.every((r) => r.every(Number.isFinite)))
    throw Error('Non-finite grid value')
  const title =
    area +
    ' · ' +
    (temp ? '2 m temperature' : 'Precipitation') +
    (c && p.view === 'map' ? ' change' : '') +
    ' · ' +
    labels.join(' vs ')
  const finding =
    (area === 'Global'
      ? 'Global ' + (temp ? 'temperature' : 'precipitation')
      : (temp ? 'Temperature' : 'Precipitation') + ' in the ' + scope) +
    ' averaged ' +
    fmt(means[0]) +
    ' ' +
    unit +
    ' in ' +
    labels[0] +
    (c
      ? ' and ' +
        fmt(means[1]) +
        ' ' +
        unit +
        ' in ' +
        labels[1] +
        ' (' +
        (means[1] >= means[0] ? '+' : '') +
        fmt(means[1] - means[0]) +
        ' ' +
        unit +
        ')'
      : '') +
    '.'
  const methods =
    'Selected grid centres inside the stated bounds. ' +
    (temp
      ? 'Day-weighted ERA5 annual means, with equal weight per HEALPix cell.'
      : 'Converted monthly surface prate to mm/day, weighted by calendar days, then used Gaussian latitude weights and equal weights along longitude. Verified by reversing the order of averaging.')
  const limit =
    (area === 'Global'
      ? ''
      : 'The box includes ocean and neighbouring land wherever they fall inside its bounds. ') +
    (temp
      ? 'One year cannot establish a trend.'
      : 'NCEP/NCAR reanalysis estimates precipitation using a model.')
  const provenance = {
    source: temp ? 'Copernicus ERA5' : 'NCEP/NCAR Reanalysis 1 · NOAA PSL',
    url: temp
      ? 'https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels-monthly-means'
      : 'https://psl.noaa.gov/data/gridded/data.ncep.reanalysis.html',
    ids: [source.plan.source],
    hashes: source.hashes,
    importPlan: source.planDigest,
  }
  // The export carries selected annual cells (before spatial or period reduction).
  const inputs = Buffer.alloc((3 + grids.length) * cells.length * 8)
  const stride = cells.length
  for (let i = 0; i < stride; i++) {
    inputs.writeDoubleLE(cells[i][0], 8 * i)
    inputs.writeDoubleLE(cells[i][1], 8 * (i + stride))
    inputs.writeDoubleLE(weights[i], 8 * (i + 2 * stride))
    grids.forEach((g, k) =>
      inputs.writeDoubleLE(g[i], 8 * (i + (3 + k) * stride)),
    )
  }
  return {
    rows,
    inputs,
    fields: {
      inputDigest: hash(inputs),
      output: hash([digest, columns, rows]),
      columns,
      labels,
      means,
      title,
      finding,
      methods,
      limit,
      provenance,
      coverage:
        years.length +
        (years.length === 1 ? ' year · ' : ' years · ') +
        cells.length +
        ' cells',
      caption:
        scope +
        ' · ' +
        {
          map: c ? 'Later minus earlier' : 'Annual field',
          series: 'Annual area mean',
          profile: 'Mean by latitude',
          section: 'Latitude by year',
        }[p.view] +
        ' (' +
        unit +
        ').',
    },
  }
}

// The model supplies a data-only program. No executable text, filenames, network
// access or result numbers cross this boundary. Every call is a single read.
export const gridGuide = `For a request to draw or calculate a grid, submit a program for the app to execute in this turn. Output ONLY GRID followed by JSON, e.g. GRID {"field":"prate","view":"section","years":[1990,1995],"box":[-180,180,-90,90],"unit":"mm/day"}. prate supports series (area mean by year), section (latitude by year), profile (by latitude), map. Use one interval in 1961–2020 or two disjoint intervals [a,b,c,d] for a comparison profile or change map. tas supports ERA5 map only with years [2023] and unit °C or K. Box is [west,east,south,north] in degrees. Only use explicit numeric bounds, the global grid, or India region [68,97,8,37] including surrounding land and ocean. Preserve explicit area, variable, dates and statistic. Never approximate a national mask. Never invent a baseline. If unsupported, give the specific missing input in one sentence. Do not ask the user to retype commands. No multi-source maps or merging incompatible grids.`
export function agentGrid(text, request, prior) {
  if (!/^GRID\b/i.test(text.trim())) return
  const invalid = issue(
    'I couldn’t verify the requested field, dates and area together. No figure was saved.',
  )
  let spec
  try {
    spec = JSON.parse(text.trim().slice(4))
  } catch {
    return invalid
  }
  if (
    !spec ||
    Object.keys(spec).some(
      (k) => !['field', 'view', 'unit', 'years', 'box'].includes(k),
    )
  )
    return invalid
  const job = registerGrid(spec)
  if (!job?.plan) return job?.issue ? job : invalid
  const q = request.toLowerCase()
  const dates = [...q.matchAll(/\b[12]\d{3}\b/g)].map((m) => +m[0])
  if (
    JSON.stringify(dates.length ? dates : prior?.years) !==
    JSON.stringify(spec.years)
  )
    return invalid
  const name = boxName(spec.box)
  if (
    /\b(monthly|daily|season\w*|summer|winter|monsoon|trend|anomal\w*|forecast|mask|national|land|state|ocean|icon|cmip\d*|eerie|nextgems|wind|total|hourly|humidity|snow|station\w*|chirps|gpm|trmm)\b/.test(
      q,
    )
  )
    return invalid
  if (
    /\bindia\b/.test(q)
      ? name !== 'India region'
      : /\b(global|world)\b/.test(q)
        ? name !== 'Global'
        : !(
            q.replace(/\s/g, '').includes(JSON.stringify(spec.box)) ||
            JSON.stringify(prior?.box) === JSON.stringify(spec.box)
          )
  )
    return invalid
  if (
    /\b(rainfall|rain|prate|precipitation)\b/.test(q) &&
    spec.field !== 'prate'
  )
    return invalid
  if (/\b(temperature|tas|era5)\b/.test(q) && spec.field !== 'tas')
    return invalid
  return job
}
