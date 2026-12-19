import { Blosc } from 'numcodecs'
import { identifier, requireData } from './transport.mjs'

// Read only reviewed scientific layouts: time series and equal-area cell
// fields. Unsupported transforms stay visible in inspection, never in Python.
const size = { '<f4': 4, '<f8': 8, '<i8': 8 }
const product = (a) => a.reduce((x, y) => x * y, 1)
function layout(m, name) {
  const a = m[name + '/.zarray'],
    v = m[name + '/.zattrs']
  if (
    !a ||
    !v ||
    !Object.hasOwn(size, a.dtype) ||
    a.zarr_format !== 2 ||
    a.order !== 'C' ||
    a.filters ||
    a.compressor?.id !== 'blosc' ||
    (a.dimension_separator ?? '.') !== '.' ||
    v.add_offset != null ||
    v.scale_factor != null ||
    v._FillValue != null ||
    (v.conversion != null && Number(v.conversion) !== 1) ||
    a.shape.length !== a.chunks.length ||
    !a.shape.length ||
    a.shape.length > 4 ||
    ![...a.shape, ...a.chunks].every((i) => Number.isSafeInteger(i) && i > 0) ||
    a.shape.slice(1).some((n, i) => a.chunks[i + 1] !== n) ||
    product(a.chunks) * size[a.dtype] > 18_000_000
  )
    return
  return a
}

async function slice(io, source, name, start, end) {
  const a = layout(source.meta, name)
  requireData(a && start >= 0 && end > start && end <= a.shape[0])
  const width = product(a.shape.slice(1)),
    step = a.chunks[0],
    bytes = size[a.dtype]
  const length = product(a.chunks) * bytes
  const out = []
  for (let j = Math.floor(start / step); j * step < end; j++) {
    const part = await io.get(
      source.url +
        '/' +
        identifier(name) +
        '/' +
        j +
        '.0'.repeat(a.shape.length - 1),
      18_000_000,
    )
    requireData(
      part.length >= 16 &&
        part.readUInt32LE(4) === length &&
        part.readUInt32LE(12) === part.length,
    )
    const buf = Buffer.from(await new Blosc().decode(part))
    requireData(buf.length === length)
    for (
      let k = Math.max(0, start - j * step) * width;
      k < Math.min(step, end - j * step) * width;
      k++
    ) {
      const v =
        a.dtype === '<i8'
          ? Number(buf.readBigInt64LE(k * bytes))
          : bytes === 4
            ? buf.readFloatLE(k * bytes)
            : buf.readDoubleLE(k * bytes)
      requireData(
        Number.isFinite(v) &&
          v !== a.fill_value &&
          v !== source.meta[name + '/.zattrs'].missing_value,
        'Missing or invalid samples in the selected data.',
      )
      out.push(v)
    }
  }
  requireData(out.length === (end - start) * width)
  return out
}

export async function inspectGrid(io, source) {
  const m = (source.meta ??= (
    await io.json(source.url + '/.zmetadata', 4_000_000)
  ).metadata)
  const time = m['time/.zattrs'],
    shape = layout(m, 'time')?.shape
  const nside = m['crs/.zattrs']?.healpix_nside
  const variables = []
  for (const key of Object.keys(m)) {
    if (!key.endsWith('/.zarray')) continue
    const name = key.split('/')[0],
      v = m[name + '/.zattrs'],
      dims = v?._ARRAY_DIMENSIONS
    if (dims?.[0] !== 'time' || name === 'time') continue
    const a = layout(m, name)
    const cells = a && product(a.shape.slice(1))
    const grid =
      Number.isInteger(nside) &&
      nside > 0 &&
      m['crs/.zattrs'].grid_mapping_name === 'healpix' &&
      cells === 12 * nside * nside &&
      dims.join(',') === 'time,cell' &&
      ['latitude', 'longitude'].every(
        (k) => layout(m, k)?.shape.join(',') === String(cells),
      )
    const readable = !!(
      shape?.length === 1 &&
      a?.dtype !== '<i8' &&
      a?.shape[0] === shape[0] &&
      v.units &&
      (cells === 1 || grid)
    )
    variables.push({
      name,
      label: v.long_name,
      original: v.orig_name,
      unit: v.units,
      dimensions: dims,
      shape: m[key].shape,
      readable,
    })
  }
  return { variables, calendar: time?.calendar, nside, units: time?.units }
}

const month = (d) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7))
export async function loadGrid(io, source, { field, start, end }) {
  const { variables, calendar, nside, units } = await inspectGrid(io, source)
  const v = variables.find((r) => r.name === field && r.readable)
  requireData(
    v,
    'Select a readable field with native units and no unresolved scaling or accumulation conversions.',
  )
  const origin = units?.match(
    /^(seconds|minutes|hours|days) since (\d{4}-\d\d-\d\d(?:[T ]\d\d:\d\d:\d\d)?)$/,
  )
  requireData(
    origin &&
      ['gregorian', 'proleptic_gregorian', 'standard'].includes(calendar) &&
      v.shape[0] <= 30000,
    'Unsupported time axis or calendar.',
  )
  const stride = {
    seconds: 1000,
    minutes: 60000,
    hours: 3600000,
    days: 86400000,
  }[origin[1]]
  const epoch = Date.parse(origin[2].replace(' ', 'T') + 'Z')
  const times = (await slice(io, source, 'time', 0, v.shape[0])).map((x) =>
    new Date(epoch + x * stride).toISOString().slice(0, 7),
  )
  requireData(
    times.every((d, i) => !i || month(d) === month(times[i - 1]) + 1),
    'This reader requires consecutive monthly timestamps.',
  )
  const first = times.indexOf(start ?? times[0]),
    last = times.indexOf(end ?? times.at(-1))
  requireData(
    first >= 0 && last >= first,
    'Choose complete months within ' + times[0] + ' to ' + times.at(-1) + '.',
  )
  const cells = product(v.shape.slice(1))
  requireData(
    (last - first + 1) * cells <= 30000,
    'Narrow the time range or use a coarser grid to stay below 30,000 samples.',
  )
  const values = await slice(io, source, field, first, last + 1)
  const lat = cells > 1 ? await slice(io, source, 'latitude', 0, cells) : []
  const lon = cells > 1 ? await slice(io, source, 'longitude', 0, cells) : []
  requireData(
    lat.every((x) => Math.abs(x) <= 90) &&
      lon.every((x) => x >= -180 && x <= 360) &&
      new Set(lat.map((x, i) => x + ',' + lon[i])).size === lat.length,
  )
  return {
    rows: values.map((value, i) => ({
      month: times[first + Math.floor(i / cells)],
      ...(cells > 1
        ? { latitude: lat[i % cells], longitude: lon[i % cells] }
        : {}),
      value,
    })),
    start: times[first],
    end: times[last],
    unit: v.unit,
    note: [
      field,
      v.label,
      'in',
      v.unit + '.',
      cells > 1
        ? 'HEALPix NSIDE ' +
          nside +
          ', ' +
          cells +
          ' equally weighted cell centres in degrees per month.'
        : 'Single series. No resolved spatial grid.',
      'Month labels follow published timestamps. Time bounds are not supplied. For calendar averages of monthly means weight by days.',
    ].join(' '),
  }
}
