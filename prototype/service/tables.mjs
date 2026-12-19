// Only deployment-owned pairs can be selected. The model never supplies a path,
// URL, schema or digest. Validate the CSV once, then pin its bytes for replay.
import { readdirSync, readFileSync } from 'node:fs'
import { hash } from './science.mjs'
import { csv } from './climate/acquire.mjs'

export function tableCatalog(directory) {
  const files = new Set(
    readdirSync(directory, { withFileTypes: true })
      .filter((f) => f.isFile())
      .map((f) => f.name),
  )
  const entries = new Map()
  for (const file of [...files].sort()) {
    if (!file.endsWith('.json')) continue
    const id = file.slice(0, -5)
    if (!/^[a-z][a-z0-9-]{0,47}$/.test(id) || !files.has(id + '.csv'))
      throw Error('Invalid table pair: ' + file)
    const meta = JSON.parse(readFileSync(new URL(file, directory), 'utf8'))
    const { label, start, end, note, unit, sha256, rows, url } = meta
    const bytes = readFileSync(new URL(id + '.csv', directory))
    const body = bytes.toString('utf8')
    if (
      ![label, note, unit, url].every(
        (v) => typeof v === 'string' && v.trim(),
      ) ||
      new URL(url).protocol !== 'https:' ||
      hash(bytes) !== sha256 ||
      !bytes.equals(Buffer.from(body)) ||
      JSON.stringify(body).length > 2250000
    )
      throw Error('Invalid table metadata or checksum: ' + id)
    const table = csv(body)
    if (table.rows.length !== rows)
      throw Error('Incorrect table row count: ' + id)
    const digest = hash(meta)
    const summary = Object.freeze({
      id,
      label,
      start,
      end,
      unit,
      note,
      url,
      digest,
    })
    const dataset = {
      ...meta,
      version: 'indra.table/1',
      spec: { kind: 'table', id, label },
      columns: table.columns,
      bytes: bytes.length,
      digest,
    }
    entries.set(id, { summary, dataset, body })
  }
  return {
    availableTables: () =>
      Array.from(entries.values(), (entry) => entry.summary),
    loadTable({ id, digest }) {
      const item = entries.get(id)
      if (!item || item.summary.digest !== digest)
        throw Error('The selected table has changed. Select it again.')
      return {
        dataset: {
          ...structuredClone(item.dataset),
          fetchedAt: new Date().toISOString(),
        },
        body: item.body,
      }
    },
  }
}

export const { availableTables, loadTable } = tableCatalog(
  new URL('./tables/', import.meta.url),
)
