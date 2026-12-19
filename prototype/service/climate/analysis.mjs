import { read, hash } from '../science.mjs'

const scripts = {
  rain: read('climate/compare_rain.py').toString(),
  ifs: read('climate/ifs_temperature.py').toString(),
}
export const visualHash = hash(read('climate/figure_review.py'))
export const layoutHash = hash(read('climate/figure_layout.py'))
export const climateHash = hash([
  read('kernel/inputs.sha256').toString(),
  read('kernel/requirements.txt').toString(),
  read('climate/climate_data.py').toString(),
])
export const inventory =
  'Python has MPI-M MPI-ESM1-2-LR CMIP6 annual precipitation pr in mm/day for 1961–2020 on its native 96 × 192 grid. Member r1i1p1f1 uses historical through 2014 and SSP2-4.5 for 2015–2020. It can be compared with NCEP/NCAR reanalysis on separate grids. EERIE IFS-FESOM2-SR has monthly global 2 m temperature for 2023, members r2 and r3 under SSP2-4.5. No IFS precipitation or spatial IFS field is loaded.'

// Only use an exact scientific workflow when the complete selection is known.
// Custom model requests go to the coding agent with the actual input contract.
export function modelRequest(text, previous) {
  const q = text.toLowerCase().replace(/[–—]/g, '-')
  const ifs = /\bifs(?:[- ]?fesom\w*)?\b/.test(q)
  const model =
    /\b(?:cmip6?|mpi(?:-esm\w*)?|models?|simulation|simulated)\b/.test(q)
  const rain = /\b(?:precipitation|rain|rainfall|pr)\b/.test(q)
  // Keep other regions and variables attached to their verified plot in
  // the coding path. A short follow-up must not silently become a global one.
  const addToPlot =
    previous && /\b(?:add|include|overlay|compare|above|same)\b/.test(q)
  const zonal =
    previous?.kind === 'rain' ||
    (previous?.kind === 'grid' &&
      previous.view === 'profile' &&
      previous.field === 'prate' &&
      previous.box?.join(',') === '-180,180,-90,90')
  if (!ifs && !model) return
  if (
    !/\b(?:add|include|overlay|compare|plot|draw|graph|map|show|analy[sz]e|run|compute|calculate|chart|visuali[zs]e)\b/.test(
      q,
    ) ||
    /^(?:why|how|explain|what|which)\b/.test(q)
  )
    return
  if (!ifs && !(rain || addToPlot || /\b(?:cmip6|mpi)\b/.test(q))) return
  const years = (q.match(/\b\d{4}\b/g) || []).map(Number)
  const words =
    q
      .replace(/\b\d{4}\b/g, ' ')
      .replace(
        /\b(?:mpi-esm1[.\-]2-lr|ifs-fesom2-sr|cmip6|ifs-fesom2?|ncep\/ncar)\b/g,
        ' ',
      )
      .match(/[a-z0-9]+/g) || []
  const common =
    'could can you please make give me create draw plot graph chart show compare include overlay add the these that this my above last previous on in to from between and versus vs for both by of data too also with as well same using use a an global python year annual mean average simulated model simulation'
  const simple = (extra) =>
    words.every((word) => (common + ' ' + extra).split(' ').includes(word))
  if (
    ifs &&
    years.length === 1 &&
    years[0] === 2023 &&
    !/\b(?:cmip6|ncep|mpi)\b/.test(q) &&
    /temperature|mean2t/.test(q) &&
    simple(
      'ifs eerie fesom fesom2 errie monthly air temperature temperatures mean2t 2 m members two 2m celsius',
    )
  )
    return {
      title: 'IFS-FESOM2-SR · Global temperature in 2023',
      selection: {
        years,
        outputs: 'Monthly global mean 2 m temperature, r2 and r3',
      },
      code: scripts.ifs,
    }
  const dates = years.length ? years : zonal ? previous.years || [] : []
  if (
    !ifs &&
    (rain || zonal) &&
    (zonal || /\bzonal\b/.test(q)) &&
    (!addToPlot ||
      zonal ||
      (rain &&
        /\bzonal\b/.test(q) &&
        years.length === 4 &&
        !/\b(above|same|previous)\b/.test(q))) &&
    /\b(add|include|overlay|compare|vs|versus|ncep|reanalysis)\b/.test(q) &&
    simple(
      'reanalysis ncep ncar precipitation rainfall rain pr zonal latitude profile profiles mpi periods period output change spatially',
    ) &&
    dates.length === 4 &&
    dates.every(
      (y, i) =>
        Number.isInteger(y) &&
        y >= 1961 &&
        y <= 2020 &&
        (!i || y >= dates[i - 1]),
    ) &&
    dates[1] < dates[2]
  ) {
    const [a, b, c, d] = dates
    return {
      title: 'Zonal precipitation · NCEP/NCAR and MPI-ESM1-2-LR',
      selection: {
        years: dates,
        outputs: 'Both profiles for each period, plus their changes',
      },
      code: scripts.rain.replace(
        /^periods = .*$/m,
        `periods = [(${a}, ${b}), (${c}, ${d})]`,
      ),
    }
  }
  return { custom: true }
}
