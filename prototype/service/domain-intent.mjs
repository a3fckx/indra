// Shared by the composer and the server. Only an explicit, single public
// request may select a network destination. The agent never supplies a URL.
export const earthExample = {
  template:
    'Fetch AlphaEarth at {0}, {1} for {2} and {3} and map embedding change.',
  fields: [
    {
      label: 'Latitude',
      value: '11.607',
      min: -80,
      max: 83.999999,
      step: 'any',
    },
    {
      label: 'Longitude',
      value: '76.085',
      min: -180,
      max: 179.999999,
      step: 'any',
    },
    { label: 'First year', value: '2018', min: 2017, max: 2024 },
    { label: 'Last year', value: '2025', min: 2018, max: 2025 },
  ],
}
export const domainPrompt = (
  { template, fields },
  values = fields.map((f) => f.value),
) => template.replace(/\{(\d+)\}/g, (_, i) => values[i])

export function domainIntent(text) {
  const value = text.trim().replace(/^(?:please |can you |could you )+/i, '')
  if (!/^(?:fetch|import|download)\s+(?:the\s+)?alphaearth\b/i.test(value))
    return
  const issue =
    'Give one latitude, longitude pair and two years in ascending order from 2017 to 2025 for an AlphaEarth change map.'
  const pairs = [
    ...value.matchAll(
      /(?<![\w.+-])([+-]?\d{1,3}(?:\.\d+)?)\s*,\s*([+-]?\d{1,3}(?:\.\d+)?)(?![\d\w])/g,
    ),
  ]
  const years = (
    value.replace(pairs[0]?.[0] ?? '', '').match(/\b\d{4}\b/g) || []
  ).map(Number)
  if (
    pairs.length !== 1 ||
    years.length !== 2 ||
    years.some((y) => y < 2017 || y > 2025) ||
    years[0] >= years[1] ||
    /[@/:;\\\n]|\b(?:private|secret|token|cancel|without|don't|never|not|except|instead|no)\b/i.test(
      value,
    )
  )
    return { issue }
  const point = pairs[0].slice(1).map(Number)
  if (point[0] < -80 || point[0] >= 84 || point[1] < -180 || point[1] >= 180)
    return {
      issue:
        'Choose a point within the UTM grid, latitude −80 to below 84 and longitude −180 to below 180.',
    }
  return {
    id: 'earth-science',
    point,
    years,
    label: 'AlphaEarth change · ' + years.join(' → '),
    preview:
      'AlphaEarth · ' +
      point.join(', ') +
      ' · ' +
      years.join(' and ') +
      ' · Source Cooperative receives public tile IDs',
  }
}
