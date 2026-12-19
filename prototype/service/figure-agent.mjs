// Language belongs to the agent. Only server-selected plans can be executed
// with RUN_FIGURE. A proposed alternative is never an executable candidate.
import { figureExamples } from './figure-intent.mjs'
import { registerGrid } from './grid.mjs'
import { boxName } from './grid-intent.mjs'

function selection({ kind, field, view, years, box, unit }) {
  const preset = figureExamples.find((item) => item.kind === kind)
  const source =
    preset?.label || (field === 'prate' ? 'NCEP/NCAR Reanalysis 1' : 'ERA5')
  return {
    source,
    outputs: preset?.outputs,
    kind,
    field,
    view,
    periods:
      years?.length === 4 ? [years.slice(0, 2), years.slice(2)] : undefined,
    years: years?.length === 4 ? undefined : years,
    box,
    area: box && boxName(box),
    unit,
  }
}

export function toolGuide(selection) {
  return [
    'Preconfigured figure (read-only description):',
    JSON.stringify(selection),
    'Output only the single word RUN_FIGURE when it supplies the requested values. Never append JSON, arguments or a resume marker. Extra comparison panels and default units are fine unless explicitly excluded. If a requested data source, date, area or statistic would change, skip this tool. No calculation has run yet.',
  ].join('\n')
}

export function figureGuide(proposal) {
  if (proposal.plan)
    return toolGuide({
      ...selection(proposal.plan),
      manuscript: proposal.paper,
      coverage: proposal.coverageNote,
    })
  if (proposal.inventory)
    return 'Answer the question from the checked inventory supplied below. Distinguish available fields from metadata.'
  const { alternative, issue } = proposal
  return [
    'Explain what prevents this calculation and what the researcher can do next. Use two short conversational sentences without headings, labels or bullet points. Omit audit statistics unless asked. Do not quote a validator or claim a new check or calculation.',
    JSON.stringify({ validation: issue }),
    alternative &&
      'Offer this alternative only if it is useful. Ask permission in one visible question naming the source, operation and exact dates. Do not ask the researcher for the dates again. ' +
        JSON.stringify(selection(alternative)),
    'Keep any other constraints intact. Never ask for a repeated prompt or silently substitute another dataset. Omit resume instructions.',
  ]
    .filter(Boolean)
    .join('\n')
}

// The agent writes the question. Only bind a short acceptance to a
// compatible offer. Plan fields come from the original selection, never prose.
export function offeredSelection(proposal, text) {
  const { alternative } = proposal
  if (!alternative) return
  const ask = text
    .trim()
    .replace(/[*_`]/g, '')
    .split(/(?:\n|[.!]\s+)/)
    .at(-1)
  if (
    !ask.endsWith('?') ||
    /\b(?:or|either)\b/i.test(ask) ||
    (text.match(/\?/g) || []).length !== 1
  )
    return
  const years = (ask.match(/\b[12]\d{3}\b/g) || []).map(Number)
  if (
    (alternative.field === 'tas' && /\bncep\b/i.test(ask)) ||
    (alternative.field === 'prate' && /\bera[ -]?5\b/i.test(ask))
  )
    return
  if (alternative.view !== 'map' && /\bmap\b/i.test(ask)) return
  if (boxName(alternative.box) !== 'India region' && /\bindia\b/i.test(ask))
    return
  if (years.length && String(years) !== String([...new Set(alternative.years)]))
    return
  if (!registerGrid(alternative)?.plan) return
  return { alternative }
}
