import { read } from '../science.mjs'

const recipe = read('climate/plot_download.py').toString()
// Only choose a prepared chart for a complete matching request. A specialized
// statistic, interval or comparison always reaches the general Python agent.
export function prepared(request, spec) {
  if (spec.loadOnly) return 'inspect'
  if (spec.kind === 'csv') return
  const q = request.toLowerCase().replace(/[–—]/g, '-')
  if (spec.kind === 'climate') {
    if (spec.variables.length !== 1 || !/\bannual\b/.test(q)) return
    const stripped = spec.models.reduce(
      (s, name) => s.replace(name.toLowerCase(), ''),
      q,
    )
    if (
      /^plot annual (rainfall|precipitation|mean temperature) from open-meteo for -?\d+(?:\.\d+)?,\s*-?\d+(?:\.\d+)? from \d{4} to \d{4} (using|comparing) *(?:and *)?[.?!]?$/.test(
        stripped,
      )
    )
      return 'chart'
    return
  }
  if (
    /^(?:plot|chart|show|graph) (?:the )?(?:noaa )?(?:oni|oceanic ni[nñ]o index|soi|southern oscillation index|mauna loa co[2₂])(?: (?:from )?\d{4}(?:(?:-| to )\d{4})?)?[.?!]?$/.test(
      q,
    )
  )
    return 'chart'
}
export function inspectCode(message = '') {
  return (
    (message ? 'print(' + JSON.stringify(message) + ')\n' : '') +
    `import pandas as pd
data = pd.read_csv("dataset.csv")
print(f"Loaded {len(data):,} rows and {len(data.columns)} columns.")
print("Fields include " + ", ".join(str(c)[:45] for c in data.columns[:6]) + ".")
print(f"{int(data.isna().sum().sum()):,} missing values under pandas defaults.")`
  )
}
export function prepareCode(mode, d) {
  if (mode === 'inspect') return inspectCode()
  if (mode !== 'chart') return
  const climate = d.spec.kind === 'climate'
  const variable = climate
    ? d.spec.variables[0] === 'precipitation_sum'
      ? 'precipitation'
      : 'temperature'
    : d.spec.kind
  const label = {
    precipitation: 'mm/year',
    temperature: '°C',
    oni: '°C anomaly',
    soi: 'Index (dimensionless)',
    co2: 'CO₂ (ppm)',
  }[variable]
  const source = climate
    ? 'Open-Meteo · CMIP6 HighResMIP · Bias-corrected simulations at ' +
      d.latitude.toFixed(3) +
      '°, ' +
      d.longitude.toFixed(3) +
      '°'
    : d.note
  return recipe
    .replace('__VARIABLE__', variable)
    .replace('__LABEL__', label)
    .replace('__SOURCE__', source)
    .replace('annual = False', climate ? 'annual = True' : 'annual = False')
}
