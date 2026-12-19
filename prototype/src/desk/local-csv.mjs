import { parse } from 'csv-parse/browser/esm/sync'

// Runs in the file picker's tab. No upload, persistence or network calls.
export async function inspectCsv(file) {
  if (!file || !/\.csv$/i.test(file.name) || file.size > 2 * 1024 ** 2)
    throw Error('Choose one CSV file up to 2 MB.')
  let records
  try {
    records = parse(await file.text(), {
      bom: true,
      skip_empty_lines: true,
      trim: true,
      max_record_size: 32768,
      to: 20001,
    })
  } catch {
    throw Error(
      'Use a comma-separated file with a header and consistent columns.',
    )
  }
  if (records.length < 2 || records[0].length > 100)
    throw Error('Use a header, at least one row and up to 100 columns.')
  const [headers, ...rows] = records
  const columns = []
  for (let i = 0; i < headers.length; i++) {
    let count = 0,
      missing = 0,
      other = 0,
      min = Infinity,
      max = -Infinity
    for (const row of rows) {
      const raw = row[i].trim()
      if (!raw || /^(na|n\/a|nan|null)$/i.test(raw)) {
        missing++
        continue
      }
      const value = Number(raw)
      if (
        !Number.isFinite(value) ||
        !/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw)
      ) {
        other++
        continue
      }
      count++
      min = Math.min(min, value)
      max = Math.max(max, value)
    }
    if (count && !other)
      columns.push({
        label: headers[i].slice(0, 70) || 'Column ' + (i + 1),
        count,
        missing,
        min,
        max,
      })
  }
  const text = headers.join(' ').toLowerCase().replaceAll('_', ' ')
  const topic = /\b(rainfall|rain|precipitation|pr|prate|mm day)\b/.test(text)
    ? 'rain'
    : /\b(icon|r2|r3|tas gmean)\b/.test(text)
      ? 'icon'
      : /\b(temperature|temp|tas|t2m|era5)\b/.test(text)
        ? 'map'
        : null
  return { rows: rows.length, columns: columns.slice(0, 6), topic }
}
