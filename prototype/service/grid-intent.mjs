// A session carries the last verified selection, never numbers extracted from a reply.
const india = [68, 97, 8, 37]
const world = [-180, 180, -90, 90]
export const boxName = (box) =>
  box.every((v, i) => v === world[i])
    ? 'Global'
    : box.every((v, i) => v === india[i])
      ? 'India region'
      : box
          .map(
            (v, i) =>
              Math.abs(v) +
              '°' +
              (i < 2 ? (v < 0 ? 'W' : 'E') : v < 0 ? 'S' : 'N'),
          )
          .join(' / ')

// Only accept a scoped alternative created by the queue. An earlier model
// reply (including JSON in the transcript) is never a source of plan fields.
export const acceptsGrid = (text) =>
  /^(?:(?:yes|yeah|yep|sure|ok(?:ay)?)(?:[, ]+(?:please|do it|go ahead))?|go ahead|do (?:that|it)|(?:(?:yes[, ]+(?:to )?|use |plot |show )?(?:the )?latest(?: one| year| available)?))[.!]?$/i.test(
    text.trim(),
  )

export function gridDirective(text) {
  return (
    /\bGRID\s*\{\s*(?:["}]|$)/.test(text) ||
    /^\s*(?:```(?:json)?\s*)?grid\s*\{/i.test(text)
  )
}

const rainEnd = 2020

// Older chats may have displayed a planner command as a reply. Offer a new,
// explicit request only if a verified plot already anchors the exact selection.
export function retryMap(text, prior) {
  if (
    !gridDirective(text) ||
    prior?.kind !== 'grid' ||
    prior.field !== 'prate' ||
    prior.years.length !== 2 ||
    (boxName(prior.box) !== 'India region' && boxName(prior.box) !== 'Global')
  )
    return
  const [year] = prior.years
  if (year >= rainEnd) return
  let spec
  try {
    spec = JSON.parse(text.trim().slice(4))
  } catch {
    return
  }
  if (
    spec?.view !== 'map' ||
    spec.field !== prior.field ||
    spec.unit !== prior.unit ||
    JSON.stringify(spec.box) !== JSON.stringify(prior.box) ||
    JSON.stringify(spec.years) !==
      JSON.stringify([year, year, rainEnd, rainEnd])
  )
    return
  return (
    'Map precipitation change for ' +
    boxName(prior.box) +
    ' from ' +
    year +
    ' to ' +
    rainEnd
  )
}
function limitedGrid(spec) {
  const [start] = spec.years
  if (start < 1961 || start >= rainEnd)
    return {
      issue:
        'The NCEP/NCAR precipitation grid covers 1961–2020. Choose a start year within that interval.',
    }
  const alternative = {
    ...spec,
    years: spec.years.map((y) => Math.min(y, rainEnd)),
  }
  const action =
    spec.years.length === 4
      ? 'map the change from ' + start + ' to ' + rainEnd
      : 'plot ' + start + '–' + rainEnd
  return {
    alternative,
    issue:
      'The NCEP/NCAR precipitation snapshot ends in 2020. Should I ' +
      action +
      ' for ' +
      (boxName(spec.box) === 'India region'
        ? 'the India region'
        : boxName(spec.box) === 'Global'
          ? 'the global grid'
          : boxName(spec.box)) +
      '?',
  }
}

export function gridIntent(input, previous) {
  const q = input.trim().toLowerCase()
  if (/^(why|explain|how|what is|don't|do not|\/)/.test(q)) return
  const prior =
    previous?.kind === 'grid'
      ? previous
      : previous?.kind === 'rain'
        ? { field: 'prate', view: 'profile', years: previous.years, box: world }
        : previous?.kind === 'map'
          ? { field: 'tas', view: 'map', years: [2023], box: world }
          : null
  // Preserve the area on terse follow-ups, including a correction to an
  // open-ended interval. A malformed end date requires confirmation.
  if (prior?.field === 'prate' && prior.years?.length === 2) {
    const correction = q.match(
      /^(?:from )?(\d{4})\s*(?:to|through|until|[–-])\s*(?:(?:now|today|present) (?:means |is )?)?(\d{4,5})[.!]?$/,
    )
    if (
      correction &&
      +correction[1] === prior.years[0] &&
      +correction[2] > rainEnd
    ) {
      const start = prior.years[0]
      return limitedGrid({
        field: 'prate',
        unit: 'mm/day',
        box: prior.box,
        view: prior.view,
        years:
          prior.view === 'map'
            ? [start, start, +correction[2], +correction[2]]
            : [start, +correction[2]],
      })
    }
  }
  const region = /\bindia(?:n)?\b/.test(q),
    global = /\b(global|world|worldwide)\b/.test(q)
  const rain = /\b(precipitation|rain|rainfall|prate)\b/.test(q)
  const temp = /\b(temperature|temperatures|era5|tas)\b/.test(q)
  const yrs = [...q.matchAll(/\b[12]\d{3}\b/g)].map((m) => Number(m[0]))
  const draw =
    /\b(plot|map|heatmap|graph|chart|draw|visuali[sz]e|show|create|render|make|timeline|calculate)\b/.test(
      q,
    )
  const edit =
    prior &&
    /^(for |from |now |same |what about |instead |and |use |in |change |switch |india|global|\d{4}\b|do that|yes|draft )/.test(
      q,
    )
  if (!draw && !edit) return
  if (
    !draw &&
    !region &&
    !global &&
    !yrs.length &&
    !/\b(?:draft|kelvin|celsius|timeline|series|profile|heatmap|map|do that)\b/.test(
      q,
    )
  )
    return
  if (/\b(?:what|which)\b/.test(q) && !q.startsWith('what about ')) return
  if (
    /\b(icon|gems|nextgems|eerie|ngc\d+|ssp\d+|cmip\d*|trmm|gpm|gpcp|chirps|ncep[ -]?2|gpcc|era5-land|forecast|wind|snow|humidity|observations?|stations?|sst)\b/.test(
      q,
    ) ||
    (rain && temp)
  )
    return
  if (!region && !global && !rain && !temp && !prior) return
  if (!region && !prior && !rain) return
  if (!rain && !temp && !prior && yrs.length === 1 && yrs[0] === 2023 && region)
    return {
      alternative: {
        field: 'tas',
        view: 'map',
        box: india,
        years: [2023],
        unit: '°C',
      },
      issue:
        'For 2023 I have ERA5 temperature only. Should I map that field for the India region?',
    }
  const field = rain ? 'prate' : temp ? 'tas' : (prior?.field ?? 'prate')
  const base = prior?.field === field ? prior : null
  const latest =
    /(?:\bto|\bthrough|\buntil|–|-)\s*(?:now|today|present|(?:the )?latest(?: available)?(?: year)?)\b/.test(
      q,
    )
  if (latest && field === 'tas')
    return {
      issue:
        'The ERA5 temperature grid covers 2023 only. A timeline needs multiple years.',
    }
  if (latest && yrs.length !== 1)
    return {
      issue:
        'For a timeline to the latest available year, choose one precipitation start year in 1961–2020.',
    }
  let years = latest ? [yrs[0], rainEnd] : yrs.length ? yrs : base?.years || []
  if (!region && !global && !base && years.length === 4 && !/\bmap\b/.test(q))
    return
  if (!region && !global && !base && !years.length) return
  if (
    !region &&
    !global &&
    base?.view === 'profile' &&
    base.box === world &&
    !yrs.length &&
    !/\b(map|timeline)\b/.test(q)
  )
    return
  if (
    !region &&
    !global &&
    base?.field === 'tas' &&
    base.box === world &&
    !yrs.length
  )
    return
  // Unsupported selections go to the planner or a clarification, never a wider field.
  if (
    /\b(season\w*|winter|summer|monsoon|monthly|daily|hourly|anomal\w*|trend|forecast|fahrenheit|confidence|significance|median|total|land|ocean|national|country|states?|district|city|mask|observed|monthly|compare with|jan\w*|feb\w*|mar\w*|apr\w*|may|jun\w*|jul\w*|aug\w*|sep\w*|oct\w*|nov\w*|dec\w*)\b|\d{4}-\d\d\b/.test(
      q,
    )
  )
    return {
      issue:
        'This grid contains annual means. Seasonal, local boundary and statistical tests need a different selection or data source.',
    }
  if (region && global)
    return {
      issue:
        'Which area should I use first, the global grid or the India region?',
    }
  if (
    !/^(?:[\s,.?!–—-]|\d{4}\b|(?:can|could|you|please|plot|map|graph|chart|draw|visualize|visualise|show|create|render|make|timeline|calculate|this|it|the|me|for|from|of|as|a|an|and|to|in|between|through|until|on|over|data|by|mm|day|mean|average|year|annual|yearly|rain|rainfall|precipitation|prate|ncep|ncar|global|world|worldwide|india|indian|region|box|temperature|temperatures|era5|tas|time|series|zonal|latitude|profile|change|difference|versus|vs|compare|heat|now|today|present|latest|available|same|instead|what|about|switch|use|do|that|yes|using|with|draft|methods|results|section|paper|caption|again|dude|heatmap|hovmoller|hovmöller|kelvin|celsius)\b)+$/u.test(
      q,
    )
  )
    return
  if (!base && !years.length && !rain && !temp) return
  if (!years.length)
    return {
      issue:
        field === 'tas'
          ? 'I have a 2023 ERA5 temperature map. Use that year?'
          : 'Which year or period in 1961–2020 should I use for precipitation?',
    }
  if (
    !rain &&
    !temp &&
    !base &&
    years.at(-1) > rainEnd &&
    (!region || years.length !== 2)
  )
    return {
      issue:
        'Annual precipitation covers 1961–2020. The only available regional temperature field is ERA5 for 2023. A regional timeline for ' +
        years.join('–') +
        ' needs another dataset.',
    }
  if (field === 'prate' && /\b(kelvin|celsius)\b/.test(q))
    return {
      issue:
        'Precipitation rates use mm/day. Temperature units require a temperature field.',
    }
  if (years.length === 4 && /\b(series|timeline)\b/.test(q))
    return {
      issue: 'Choose one continuous interval for a precipitation timeline.',
    }
  if (
    !region &&
    !global &&
    !base &&
    years.length === 4 &&
    /\btime series\b/.test(q)
  )
    return
  const box = region ? india : global ? world : base?.box || world
  const view =
    field === 'tas'
      ? 'map'
      : base && /^heatmap[.!]?$/.test(q)
        ? 'map'
        : /\b(heatmap|hovm[oö]ller)\b/.test(q)
          ? 'section'
          : /\bmap\b/.test(q)
            ? 'map'
            : years.length === 4 || /\b(zonal|profile)\b/.test(q)
              ? 'profile'
              : yrs.length || /\b(series|timeline)\b/.test(q)
                ? 'series'
                : base?.view || 'series'
  if (field === 'tas' && /\b(series|timeline|profile|zonal)\b/.test(q))
    return {
      issue:
        'ERA5 here covers one annual temperature map for 2023. A timeline needs multiple dates.',
    }
  if (
    field === 'prate' &&
    view === 'map' &&
    years.length === 2 &&
    /\b(change|difference|versus|vs|compare)\b/.test(q)
  )
    years = [years[0], years[0], years[1], years[1]]
  const spec = {
    field,
    years,
    box,
    view,
    paper: /\b(draft|paper|caption|methods)\b/.test(q),
    unit:
      field === 'prate'
        ? 'mm/day'
        : /kelvin/.test(q)
          ? 'K'
          : /celsius/.test(q)
            ? '°C'
            : base?.unit || '°C',
  }

  if (
    field === 'prate' &&
    years.at(-1) > rainEnd &&
    (years.length === 2 ||
      (years.length === 4 && years[0] === years[1] && years[2] === years[3]))
  )
    return limitedGrid(spec)
  return spec
}
