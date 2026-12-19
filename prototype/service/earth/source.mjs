import proj4 from 'proj4'
import { gunzipSync, zstdDecompressSync } from 'node:zlib'
import { hash, read } from '../science.mjs'
import { DataIssue } from '../climate/acquire.mjs'

const base = 'https://data.source.coop/tge-labs/aef/v1/annual/'
const locatorHash =
  'cf3aef07d70bdab6ad59dc7ff43fe76e4b9146792c3f0ddf3a7683bf319322eb'
let locator
const step = 320,
  side = 256,
  radius = 24
const invalid = () => {
  throw new DataIssue(
    'The AlphaEarth tile failed its format or alignment check. No map was saved.',
  )
}

export function locate({ point: [lat, lon], years }) {
  if (!locator) {
    const bytes = gunzipSync(read('earth/tiles.json.gz'))
    if (hash(bytes) !== locatorHash) invalid()
    locator = JSON.parse(bytes)
  }
  const zone = Math.floor((lon + 180) / 6) + 1
  const utm = zone + (lat < 0 ? 'S' : 'N')
  const crs = 'EPSG:' + ((lat < 0 ? 32700 : 32600) + zone)
  const projection = proj4(
    'EPSG:4326',
    '+proj=utm +zone=' +
      zone +
      (lat < 0 ? ' +south' : '') +
      ' +datum=WGS84 +units=m',
  )
  const [e, n] = projection.forward([lon, lat])
  const zero = lat < 0 ? 10000000 : 0
  const tx = Math.floor((e - 500000) / 81920),
    ty = Math.floor((n - zero) / 81920)
  const west = 500000 + tx * 81920,
    north = zero + (ty + 1) * 81920
  const x = Math.floor((e - west) / step),
    // A point on the south edge belongs to this tile's last row.
    y = Math.min(side - 1, Math.floor((north - n) / step))
  const files = years.map((year) => {
    const dir = year + '/' + utm + '/'
    const entry = locator[dir + Math.floor(tx / 2) + '/' + Math.floor(ty / 2)]
    if (!entry || !(entry[1] & (1 << ((ty & 1) * 2 + (tx & 1)))))
      throw new DataIssue(
        'The public AlphaEarth index has no tile here for ' +
          year +
          '. Choose another location or year.',
      )
    const offset = (i) => (i & 1 ? '0000008192' : '0000000000')
    return base + dir + entry[0] + '-' + offset(ty) + '-' + offset(tx)
  })
  return {
    crs,
    west,
    north,
    projection,
    x,
    y,
    files,
    left: Math.max(0, x - radius),
    right: Math.min(side, x + radius),
    top: Math.max(0, y - radius),
    bottom: Math.min(side, y + radius),
  }
}

// Only the published 64-band, signed int8, band-separate Zstd BigTIFF
// overview is accepted. Never follow links or read user-supplied paths.
export function decode(bytes, vrt, grid) {
  const { west, north } = grid
  const transform = vrt
    .match(/<GeoTransform>([^<]+)<\/GeoTransform>/)?.[1]
    .split(',')
    .map(Number)
  if (!transform || String(transform) !== String([west, 10, 0, north, 0, -10]))
    invalid()
  const u16 = (i) => bytes.readUInt16LE(i)
  const u64 = (i) => Number(bytes.readBigUInt64LE(i))
  if (bytes.toString('ascii', 0, 2) !== 'II' || u16(2) !== 43 || u16(4) !== 8)
    invalid()
  let pos = u64(8)
  for (let level = 0; level < 8 && pos; level++) {
    const count = u64(pos)
    if (count > 64) invalid()
    const values = {},
      counts = {}
    for (let i = 0; i < count; i++) {
      const t = pos + 8 + i * 20,
        k = u16(t)
      values[k] = u64(t + 12)
      counts[k] = u64(t + 4)
    }
    if (!level) {
      const affine = values[34264]
      if (
        counts[34264] !== 16 ||
        bytes.readDoubleLE(affine) !== 10 ||
        bytes.readDoubleLE(affine + 40) !== 10 ||
        bytes.readDoubleLE(affine + 24) !== west ||
        bytes.readDoubleLE(affine + 56) !== north - 81920
      )
        invalid()
    }
    if (values[256] === side && values[257] === side) {
      if (
        values[259] !== 50000 ||
        values[277] !== 64 ||
        values[284] !== 2 ||
        values[322] !== 1024 ||
        values[323] !== 1024 ||
        counts[324] !== 64 ||
        counts[325] !== 64 ||
        counts[258] !== 64 ||
        counts[339] !== 64
      )
        invalid()
      const bands = []
      for (let b = 0; b < 64; b++) {
        if (u16(values[258] + b * 2) !== 8 || u16(values[339] + b * 2) !== 2)
          invalid()
        const start = u64(values[324] + 8 * b),
          size = bytes.readUInt32LE(values[325] + 4 * b)
        if (!size || start + size > bytes.length) invalid()
        const block = zstdDecompressSync(bytes.subarray(start, start + size), {
          maxOutputLength: 1024 ** 2,
        })
        if (block.length !== 1024 ** 2) invalid()
        // The TIFF runs south to north. Use the north-up VRT grid.
        const channel = new Int8Array(side ** 2)
        for (let row = 0; row < side; row++) {
          const offset = (side - 1 - row) * 1024
          channel.set(block.subarray(offset, offset + side), row * side)
        }
        bands.push(channel)
      }
      return bands
    }
    pos = u64(pos + 8 + count * 20)
  }
  invalid()
}

async function load(url, range, signal, fetcher) {
  const limit = range ? 6500000 : 80000
  const response = await fetcher(new URL(url), {
    redirect: 'error',
    credentials: 'omit',
    signal,
    headers: range ? { Range: 'bytes=0-' + (limit - 1) } : {},
  })
  if (
    response.status !== (range ? 206 : 200) ||
    response.redirected ||
    (range && !/^bytes 0-\d+\/\d+$/.test(response.headers.get('content-range')))
  ) {
    await response.body?.cancel()
    throw new DataIssue(
      'Source Cooperative could not serve this AlphaEarth tile. Try again or choose another location.',
    )
  }
  const parts = []
  let length = 0
  for await (const part of response.body) {
    length += part.byteLength
    if (length > limit) invalid()
    parts.push(part)
  }
  return Buffer.concat(parts)
}

// The viewer uses these values. The Python run recalculates from the raw
// bands and checks every cell before a result can be displayed.
export function distance(a, b) {
  let aa = 0,
    bb = 0,
    ab = 0
  for (let i = 0; i < 64; i++) {
    const x = a[i] * Math.abs(a[i]),
      y = b[i] * Math.abs(b[i])
    aa += x * x
    bb += y * y
    ab += x * y
  }
  return 1 - Math.max(-1, Math.min(1, ab / Math.sqrt(aa * bb)))
}

export async function acquireEarth(plan, signal, fetcher, check) {
  const { spec } = plan
  const grid = locate(spec)
  const { top, left, bottom, right, west, north, projection, crs } = grid
  const tile = async (url) => {
    const [bytes, vrt] = await Promise.all([
      load(url + '.tiff', true, stop, fetcher),
      load(url + '.vrt', false, stop, fetcher),
    ])
    check()
    return {
      bands: decode(bytes, vrt.toString(), grid),
      source: {
        url: url + '.tiff',
        prefixBytes: bytes.length,
        prefixHash: hash(bytes),
        vrtHash: hash(vrt),
      },
    }
  }
  const stop = AbortSignal.any([signal, AbortSignal.timeout(35000)])
  let images
  try {
    images = await Promise.all(grid.files.map(tile))
  } catch (err) {
    check()
    if (err instanceof DataIssue) throw err
    throw new DataIssue(
      'The AlphaEarth download or tile check failed. No result was inferred. Retry this selection.',
    )
  }
  const columns = [
    'year',
    'row',
    'column',
    'latitude',
    'longitude',
    'cosine_distance',
    ...Array.from({ length: 64 }, (_, i) => 'A' + String(i).padStart(2, '0')),
  ]
  const rows = []
  let paired = 0
  for (let r = top; r < bottom; r++)
    for (let c = left; c < right; c++) {
      const [lon, lat] = projection.inverse([
        west + (c + 0.5) * step,
        north - (r + 0.5) * step,
      ])
      const vectors = images.map(({ bands }) =>
        bands.map((channel) => channel[r * side + c]),
      )
      if (vectors.some((v) => v.includes(-128) || !v.some(Boolean))) continue
      paired++
      const score = distance(...vectors).toFixed(12)
      vectors.forEach((v, i) =>
        rows.push(
          [
            spec.years[i],
            r - top,
            c - left,
            lat.toFixed(6),
            lon.toFixed(6),
            score,
            ...v,
          ].join(','),
        ),
      )
    }
  if (!paired)
    throw new DataIssue(
      'No common valid AlphaEarth pixels in this window. Choose a different point.',
    )
  const body = [columns.join(','), ...rows, ''].join('\n')
  const map = {
    crs,
    step,
    width: right - left,
    height: bottom - top,
    row: grid.y - top,
    column: grid.x - left,
    paired,
    west: west + left * step,
    north: north - top * step,
  }
  return {
    body,
    dataset: {
      ...plan,
      columns,
      map,
      rows: rows.length,
      sha256: hash(Buffer.from(body)),
      sources: images.map((i) => i.source),
      locatorHash,
      fetchedAt: new Date().toISOString(),
      url: 'https://source.coop/tge-labs/aef',
      start: String(spec.years[0]),
      end: String(spec.years.at(-1)),
      note: 'The AlphaEarth Foundations Satellite Embedding dataset is produced by Google and Google DeepMind. CC BY 4.0 via Taylor Geospatial. Cropped, north-up 320 m overview, clipped at tile boundaries. A00–A63 are quantized. Decode as sign(q) × (q/127.5)² and normalize each vector. Masked cells are excluded.',
    },
  }
}
