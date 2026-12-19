import { parse } from 'csv-parse/sync'
import { datasetIntent } from '../dataset-intent.mjs'
import { hash } from '../science.mjs'

const maxSize = 1900000
const problem =
  'The source did not return a complete, supported table. No data were imported.'
const requireValue = (ok, message = problem) => {
  if (!ok) throw new DataIssue(message)
}
export class DataIssue extends Error {}
const urls = {
  oni: 'https://psl.noaa.gov/data/correlation/oni.data',
  soi: 'https://psl.noaa.gov/data/correlation/soi.data',
  co2: 'https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_mm_mlo.csv',
}
function endpoint(spec) {
  if (spec.kind === 'csv') return spec.url
  if (spec.kind !== 'climate') return urls[spec.kind]
  const [latitude, longitude] = spec.point
  const [a, b] = spec.range
  const query = new URLSearchParams({
    latitude,
    longitude,
    start_date: a + '-01-01',
    end_date: b + '-12-31',
    models: spec.models.join(','),
    daily: spec.variables.join(','),
  })
  return (
    'https://climate-api.open-meteo.com/v1/climate?' +
    query.toString().replaceAll('%2C', ',')
  )
}
async function download(url, signal, fetcher) {
  const stop = AbortSignal.any([signal, AbortSignal.timeout(22000)])
  try {
    const response = await fetcher(new URL(url), {
      redirect: 'error',
      credentials: 'omit',
      signal: stop,
      headers: {
        accept:
          'text/csv, text/plain, application/json, application/octet-stream',
      },
    })
    requireValue(
      response.ok && !response.redirected,
      'The dataset provider did not return this file. Check the public link and try again.',
    )
    const chunks = []
    let size = 0
    for await (const bytes of response.body) {
      size += bytes.length
      requireValue(
        size <= maxSize,
        'The download exceeds 1.9 MB. Choose fewer years, variables or models, or use a smaller CSV.',
      )
      chunks.push(bytes)
    }
    const raw = Buffer.concat(chunks)
    const text = new TextDecoder('utf-8', { fatal: true }).decode(raw)
    requireValue(
      text.trim() &&
        !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text) &&
        !/^\s*</.test(text),
    )
    return { text, bytes: size, rawHash: hash(raw) }
  } catch (e) {
    signal.throwIfAborted()
    if (e instanceof DataIssue) throw e
    throw new DataIssue(
      stop.aborted
        ? 'The public data service took too long. Try a smaller request.'
        : 'The source could not be read. Check access and use a direct UTF-8 link.',
    )
  }
}
const pad = (n) => String(n).padStart(2, '0')
function monthly(text, spec) {
  const co2 = spec.kind === 'co2',
    oni = spec.kind === 'oni'
  const column = co2 ? 'co2_ppm' : oni ? 'oni_C' : 'soi'
  const rows = []
  if (co2) {
    const lines = text
      .trim()
      .split(/\r?\n/)
      .filter((x) => x.trim() && !x.startsWith('#'))
    requireValue(lines.shift().startsWith('year,month,decimal date,average,'))
    for (const line of lines) {
      const [year, month, , average] = line.split(',')
      requireValue(
        /^\d{4}$/.test(year) &&
          +month >= 1 &&
          +month <= 12 &&
          average?.trim() &&
          Number.isFinite(+average),
      )
      requireValue(+average === -99.99 || (+average > 0 && +average < 2000))
      rows.push([
        year + '-' + pad(+month) + '-01',
        +average === -99.99 ? null : +average,
      ])
    }
  } else {
    const lines = text
      .trim()
      .split(/\r?\n/)
      .map((line) => line.trim().split(/\s+/).map(Number))
    const [first, last] = lines.shift()
    requireValue(
      Number.isInteger(first) &&
        Number.isInteger(last) &&
        first >= 1800 &&
        last >= first &&
        last < 2200,
    )
    const sentinel = lines[last - first + 1]?.[0]
    requireValue(sentinel === (oni ? -99.9 : -99.99))
    for (let y = first; y <= last; y++) {
      const [year, ...values] = lines[y - first] || []
      requireValue(year === y && values.length === 12)
      values.forEach((v, i) => {
        requireValue(Number.isFinite(v) && (v === sentinel || Math.abs(v) < 50))
        rows.push([y + '-' + pad(i + 1) + '-01', v === sentinel ? null : v])
      })
    }
  }
  while (rows.length && rows.at(-1)[1] === null) rows.pop()
  while (rows.length && rows[0][1] === null) rows.shift()
  requireValue(rows.length)
  const begin = new Date(rows[0][0])
  for (let i = 0; i < rows.length; i++) {
    requireValue(rows[i][0] === begin.toISOString().slice(0, 10))
    begin.setUTCMonth(begin.getUTCMonth() + 1)
  }
  const [a, b] = spec.range || [0, 9999]
  requireValue(
    !spec.range ||
      (a >= +rows[0][0].slice(0, 4) && b <= +rows.at(-1)[0].slice(0, 4)),
    'The available series runs from ' +
      rows[0][0].slice(0, 7) +
      ' to ' +
      rows.at(-1)[0].slice(0, 7) +
      '. Choose years within that range.',
  )
  const chosen = rows.filter(
    ([d]) => +d.slice(0, 4) >= a && +d.slice(0, 4) <= b,
  )
  requireValue(chosen.some((row) => row[1] !== null))
  return {
    columns: ['date', column],
    rows: chosen,
    missing: chosen.filter((row) => row[1] === null).length,
    note: co2
      ? 'NOAA GML monthly mean atmospheric CO₂ at Mauna Loa in ppm.'
      : oni
        ? 'NOAA PSL / CPC three-month Niño 3.4 sea-surface temperature anomaly in °C by centre month.'
        : 'NOAA PSL / CPC monthly Southern Oscillation Index, dimensionless.',
  }
}
function climate(text, spec) {
  const d = JSON.parse(text)
  const [a, b] = spec.range
  const start = Date.UTC(a, 0, 1),
    end = Date.UTC(b + 1, 0, 1),
    count = (end - start) / 86400000
  const { latitude, longitude, daily, daily_units: units } = d
  requireValue(
    d.utc_offset_seconds === 0 &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      Math.abs(latitude - spec.point[0]) <= 0.3 &&
      Math.abs(longitude - spec.point[1]) <= 0.3,
  )
  requireValue(daily?.time?.length === count && units?.time === 'iso8601')
  const columns = ['date'],
    series = []
  for (const variable of spec.variables)
    for (const model of spec.models) {
      const rain = variable === 'precipitation_sum'
      const key = variable + (spec.models.length > 1 ? '_' + model : '')
      const values = daily[key]
      requireValue(
        units[key] === (rain ? 'mm' : '°C') &&
          Array.isArray(values) &&
          values.length === count,
      )
      requireValue(
        values.every(
          (v) => Number.isFinite(v) && (rain ? v >= 0 : v >= -120 && v <= 80),
        ),
        'A model has missing or invalid daily values. Choose a shorter period or another model.',
      )
      columns.push(model + (rain ? '_precip_mm' : '_temperature_C'))
      series.push(values)
    }
  const rows = daily.time.map((date, i) => {
    requireValue(
      date === new Date(start + 86400000 * i).toISOString().slice(0, 10),
    )
    return [date, ...series.map((s) => s[i])]
  })
  return {
    columns,
    rows,
    missing: 0,
    latitude,
    longitude,
    note:
      'Open-Meteo / CMIP6 HighResMIP · downscaled, bias-corrected model grid point ' +
      latitude.toFixed(3) +
      ', ' +
      longitude.toFixed(3) +
      '. Daily precipitation totals in mm or daily mean 2 m temperature in °C. Simulations, including future projections, are not observations or area means.',
  }
}
export function csv(text) {
  const [columns, ...rows] = parse(text, {
    skip_empty_lines: true,
    max_record_size: 32768,
  })
  requireValue(
    columns?.length >= 2 &&
      columns.length <= 80 &&
      rows.length &&
      rows.length <= 60000 &&
      new Set(columns.map((x) => x.trim().toLowerCase())).size ===
        columns.length &&
      columns.every((x) => x.trim() && x.length <= 128 && !/[\r\n]/.test(x)),
    'Use a rectangular CSV with a unique header, 2–80 columns and 1–60,000 data rows.',
  )
  return {
    columns,
    rows,
    note: 'Public CSV. The file structure was checked. Units and field definitions come from the publisher.',
  }
}
export function datasetPlan(request) {
  const spec = datasetIntent(request)
  requireValue(spec && !spec.issue, spec?.issue)
  const plan = { version: 'indra.dataset/1', spec, url: endpoint(spec) }
  return { ...plan, digest: hash(plan) }
}

export async function acquire(request, signal, fetcher, register) {
  const plan = datasetPlan(request)
  register(plan.digest)
  const { spec, url } = plan
  const { text, bytes, rawHash } = await download(url, signal, fetcher)
  signal.throwIfAborted()
  const direct = spec.kind === 'csv'
  let table
  try {
    table = direct
      ? csv(text)
      : spec.kind === 'climate'
        ? climate(text, spec)
        : monthly(text, spec)
  } catch (e) {
    throw e instanceof DataIssue ? e : new DataIssue(problem)
  }
  const { rows, ...meta } = table
  const body = direct
    ? text
    : [table.columns, ...rows].map((row) => row.join(',')).join('\n') + '\n'
  requireValue(
    JSON.stringify(body).length <= 2250000,
    'The selected data are too large. Choose a smaller subset.',
  )
  const dataset = {
    ...plan,
    ...meta,
    rawHash,
    bytes,
    rows: rows.length,
    sha256: hash(Buffer.from(body)),
    fetchedAt: new Date().toISOString(),
    ...(direct ? {} : { start: rows[0][0], end: rows.at(-1)[0] }),
  }
  return { dataset, body }
}
