// Language belongs to the agent. Only server-selected plans can be executed
// with RUN_FIGURE. A proposed alternative is never an executable candidate.
import {
  unavailableRain,
  requestsExcludedRain,
  figureExamples,
} from './figure-intent.mjs'
import { registerGrid, agentGrid } from './grid.mjs'
import { gridDirective, gridIntent, boxName } from './grid-intent.mjs'

export function unavailableInput(question, prior) {
  const switching =
    /\bera[ -]?5\b/i.test(question) &&
    /^(?:use|using|switch|instead|same|what about|now|with|try|era)/i.test(
      question,
    ) &&
    (prior?.kind === 'rain' || prior?.field === 'prate') &&
    !/\b(?:temperature|tas)\b/i.test(question)
  if (!requestsExcludedRain(question) && !switching) return
  // Try the same operation on the available grid. This is a proposal
  // only. The grid parser rejects unsupported geography and statistics.
  const candidate = question.replace(/\bera[ -]?5\b/gi, '')
  const spec =
    gridIntent(candidate) ||
    (/\bzonal\b/i.test(candidate) && gridIntent(candidate + ' global'))
  const alternative =
    spec?.field === 'prate' && registerGrid(spec)?.plan ? spec : undefined
  return { ...unavailableRain, alternative }
}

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
    years,
    box,
    area: box && boxName(box),
    unit,
  }
}

export function toolGuide(selection) {
  return [
    'Choose a tool for this request. Return only RUN_FIGURE to compute the requested plot. No prose, Markdown or resume line with a tool call.',
    JSON.stringify(selection),
    'Use the tool when it supplies the requested values. Extra comparison panels and default units are fine unless explicitly excluded. If a requested data source, date, area or statistic would change, explain the gap briefly instead. No calculation has run yet.',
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
  const { excluded, alternative, issue } = proposal
  return [
    'Explain what prevents this calculation and what the researcher can do next. Use two short conversational sentences without headings, labels or bullet points. Omit audit statistics unless asked. Do not quote a validator or claim a new check or calculation.',
    JSON.stringify(
      excluded ? { excludedImport: excluded } : { validation: issue },
    ),
    excluded &&
      'Start with why you cannot use the local copy. The earlier monthly and hourly comparison concerns only this conversion. Link the original field in the [Copernicus Climate Data Store](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels-monthly-means). Do not promise a download.',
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
    proposal.excluded &&
    (!/\bncep\b/i.test(ask) ||
      /\b(?:era[ -]?5|seasonal|monthly|regional|only|instead of|not|don't|avoid)\b/i.test(
        ask,
      ))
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

export function figureAction(job, text) {
  const p = job.figureProposal
  if (p?.plan && text.trim() === 'RUN_FIGURE') return p
  if (!p && job.gridPlanner && /^GRID\b/i.test(text.trim())) {
    const result = agentGrid(text, job.request, job.gridPrior)
    if (result?.plan) return result
    if (result?.issue) return result
  }
  if (gridDirective(text) || /\bRUN_FIGURE\b/i.test(text))
    return { issue: 'No matching tool call was authorized for this selection.' }
}
