// The composer and queue use the same explicit request. No previous model text,
// links in retrieved content or background jobs can request a public download.
export const onlineExamples = [
  {
    kind: 'climate',
    label: 'Open-Meteo · Climate models',
    detail: 'Daily values at a coordinate · 1950–2049',
    question:
      'Plot annual rainfall from Open-Meteo for 28.61, 77.21 from 1990 to 2020 comparing MPI_ESM1_2_XR and EC_Earth3P_HR',
  },
  {
    kind: 'oni',
    label: 'NOAA · Oceanic Niño Index',
    detail: 'Three-month anomalies by centre month',
    question: 'Plot the NOAA Oceanic Niño Index from 1990 to 2020',
  },
  {
    kind: 'soi',
    label: 'NOAA · Southern Oscillation Index',
    detail: 'Monthly index',
    question: 'Plot the NOAA Southern Oscillation Index from 1990 to 2020',
  },
  {
    kind: 'co2',
    label: 'NOAA · Mauna Loa CO₂',
    detail: 'Monthly mean atmospheric CO₂',
    question: 'Plot NOAA Mauna Loa CO2 from 1980 to 2020',
  },
]
export const climateModels = [
  'MPI_ESM1_2_XR',
  'EC_Earth3P_HR',
  'MRI_AGCM3_2_S',
  'CMCC_CM2_VHR4',
  'FGOALS_f3_H',
  'HiRAM_SIT_HR',
  'NICAM16_8S',
]
const points = {
  'new delhi': [28.61, 77.21],
  delhi: [28.61, 77.21],
  mumbai: [19.08, 72.88],
  bengaluru: [12.97, 77.59],
  chennai: [13.08, 80.27],
  kolkata: [22.57, 88.36],
}
export const csvHosts = [
  'raw.githubusercontent.com',
  'zenodo.org',
  'data.nasa.gov',
  'gml.noaa.gov',
  'psl.noaa.gov',
  'www.ncei.noaa.gov',
  'ourworldindata.org',
  'datahub.io',
]
export const untrusted =
  /\b(?:don't|don’t|do not|never|without|no|offline|private|internal|secret|token|password|credential|example only|code only)\b|[`\n]/i
const invalidCSV =
  'Use a direct public HTTPS CSV from raw.githubusercontent.com, Zenodo records, NOAA, data.nasa.gov, Our World in Data or DataHub, without credentials or query parameters. You can also add a local CSV under Project sources.'
export function datasetIntent(value) {
  const q = value.trim().replace(/^(?:(?:can|could|would) you |please )+/i, '')
  if (
    untrusted.test(q) ||
    !/^(?:load|import|fetch|download|get|plot|chart|graph|compare|analy[sz]e|use|map|calculate|draw|show)\b/i.test(
      q,
    )
  )
    return
  const loadOnly =
    /^(?:load|import|fetch|download|get)\b/i.test(q) &&
    !/\b(?:plot|draw|compare|analy[sz]e|chart|calculate|graph|map|show|visuali[sz]e)\b/i.test(
      q,
    )
  const links = q.match(/https?:\/\/[^\s<>]+/gi) || []
  if (links.length) {
    if (!/\.csv\b/i.test(q)) return
    try {
      const url = new URL(links[0].replace(/[.,)]*$/, ''))
      if (
        links.length !== 1 ||
        url.protocol !== 'https:' ||
        url.port ||
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        !csvHosts.includes(url.hostname) ||
        !/^\/[a-zA-Z0-9_./~%-]+\.csv$/i.test(url.pathname) ||
        /%(?!20)/i.test(url.pathname) ||
        (url.hostname === 'zenodo.org' &&
          !/^\/records\/\d+\/files\/[^/]+$/.test(url.pathname))
      )
        return { issue: invalidCSV }
      return {
        kind: 'csv',
        url: url.href,
        label: url.pathname
          .split('/')
          .at(-1)
          .replaceAll('%20', ' ')
          .slice(0, 130),
        preview: url.href,
        loadOnly,
      }
    } catch {
      return { issue: invalidCSV }
    }
  }
  const climate = /\bopen[ -]?meteo\b/i.test(q)
  const indexes = [
    /\b(?:oni|oceanic ni[nñ]o index)\b/i,
    /\b(?:soi|southern oscillation index)\b/i,
    /\bmauna loa\b.*\b(?:co2|co₂|carbon dioxide)|(?:co2|co₂|carbon dioxide).*\bmauna loa\b/i,
  ].flatMap((pattern, i) => (pattern.test(q) ? [onlineExamples[i + 1]] : []))
  if (!climate && !indexes.length) return
  if (indexes.length + Number(climate) > 1)
    return { issue: 'Start with one public source per import.' }
  const years = (q.match(/\b(?:1[89]|20|21)\d\d\b/g) || []).map(Number)
  if (
    years.length > 2 ||
    years[0] > years[1] ||
    /\b\d{4}-\d{2}-\d{2}\b/.test(q)
  )
    return {
      issue: 'Choose one whole calendar year or a continuous range of years.',
    }
  if (
    years.length === 1 &&
    /\b(since|from|through|until|latest|before|after|present|now)\b/i.test(q)
  )
    return {
      issue:
        'Please give both endpoints for a range, or use “in” for one calendar year.',
    }
  const range = years.length ? [years[0], years.at(-1)] : null
  if (!climate) {
    const { kind, label } = indexes[0]
    return { kind, label, range, loadOnly, preview: label + ' · public series' }
  }
  const coords = q.match(
    /(?:\bat\s+|\bfor\s+|\bnear\s+|\bin\s+|\()(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)(?![\d.])/i,
  )
  const city = Object.keys(points).find((name) =>
    new RegExp('\\b' + name + '\\b', 'i').test(q),
  )
  const point = coords ? [Number(coords[1]), Number(coords[2])] : points[city]
  if (!point || Math.abs(point[0]) > 90 || Math.abs(point[1]) > 180)
    return {
      issue:
        'Give one location as signed latitude, longitude in degrees, for example “at 28.61, 77.21”.',
    }
  if (
    !range ||
    range[0] < 1950 ||
    range[1] > 2049 ||
    /\b(now|latest|present|today|since)\b/i.test(q)
  )
    return {
      issue:
        'Open-Meteo climate simulations need a start and end year between 1950 and 2049.',
    }
  const normalized = q.replace(/([a-z0-9])[.-](?=[a-z0-9])/gi, '$1_').toLowerCase()
  const models = climateModels.filter((name) =>
    new RegExp('(?<![a-z0-9_])' + name.toLowerCase() + '(?![a-z0-9_])').test(
      normalized,
    ),
  )
  const extras =
    normalized.match(/\b[a-z0-9]+(?:_[a-z0-9]+){2,}(?=\b|_$)/g) || []
  if (
    extras.some(
      (token) => !climateModels.some((model) => model.toLowerCase() === token),
    ) ||
    !models.length ||
    models.length > 3 ||
    /\b(?:ssp\w*|rcp\w*|era5|observations?|stations?|historical only)\b/i.test(
      q,
    )
  )
    return {
      issue:
        'Choose one to three Open-Meteo HighResMIP simulations. ' +
        climateModels.join(', ') +
        '. The source provides one projection pathway.',
    }
  const variables = []
  if (/\b(?:rainfall|precipitation|precip|pr)\b/i.test(q))
    variables.push('precipitation_sum')
  if (/\b(?:temperature|temperatures|tas|temp)\b/i.test(q))
    variables.push('temperature_2m_mean')
  if (
    !variables.length ||
    /\b(?:wind|humidity|maximum|minimum|max|min|snow|solar|pressure)\b/i.test(q)
  )
    return {
      issue: 'Choose daily mean temperature, total precipitation, or both.',
    }
  return {
    kind: 'climate',
    label: 'Open-Meteo · ' + models.join(' / '),
    models,
    variables,
    range,
    point,
    loadOnly,
    preview:
      'Open-Meteo · ' +
      point.join(', ') +
      ' · ' +
      range.join('–') +
      ' · ' +
      models.join(', ') +
      ' · ' +
      variables.join(', '),
  }
}
