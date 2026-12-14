// Adapted for Indra from block/buzz-app efadeb8b3a2801eb5f9b9287d622a73d2b49ec4e
// src/shared/design-system/ui/{Tabs.tsx,useScrollEdges.ts}
// Copyright 2026 Block, Inc. Apache-2.0 (licenses/buzz-app.txt).
// Changed to persistent native links, hash routes and horizontal scrolling
// without React. Reselecting the active tab opens its root.
function trackScrollEdges(scroller) {
  let frame = 0
  const update = () => {
    if (frame) {
      cancelAnimationFrame(frame)
      frame = 0
    }
    const scrolled = Math.abs(scroller.scrollLeft)
    const hidden = scroller.scrollWidth - scroller.clientWidth
    scroller.toggleAttribute('data-overflow-start', scrolled > 1)
    scroller.toggleAttribute('data-overflow-end', hidden - scrolled > 1)
  }
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update)
  }
  scroller.addEventListener('scroll', update, { passive: true })
  const content = new MutationObserver(schedule)
  content.observe(scroller, {
    childList: true,
    subtree: true,
    characterData: true,
  })
  const size =
    typeof ResizeObserver === 'undefined'
      ? undefined
      : new ResizeObserver(update)
  for (const box of [scroller, ...scroller.children]) size?.observe(box)
  update()
}

function createNavigation(list) {
  const items = [
    { value: 'discover', label: 'Studies' },
    { value: 'communities', label: 'Communities' },
    { value: 'data', label: 'Datasets' },
    { value: 'forks', label: 'My forks' },
    { value: 'profile', label: 'Interests' },
  ]
  const last = new Map()
  const tabs = items.map((item) => {
    const tab = document.createElement('a')
    tab.id = item.value
    tab.dataset.tabValue = item.value
    tab.textContent = item.label
    list.append(tab)
    return tab
  })
  trackScrollEdges(list)
  list.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const i = tabs.indexOf(event.target)
    const target = {
      Home: 0,
      End: tabs.length - 1,
      ArrowRight: (i + 1) % tabs.length,
      ArrowLeft: (i + tabs.length - 1) % tabs.length,
    }[event.key]
    if (i >= 0 && Number.isInteger(target)) {
      event.preventDefault()
      tabs[target].focus()
    }
  })
  return (value, route) => {
    last.set(value, route)
    items.forEach((item, i) => {
      const tab = tabs[i],
        selected = item.value === value
      tab.toggleAttribute('data-selected', selected)
      if (selected) tab.setAttribute('aria-current', 'page')
      else tab.removeAttribute('aria-current')
      const destination = selected
        ? item.value
        : last.get(item.value) || item.value
      tab.href = '#' + destination
      tab.title =
        selected && route !== value
          ? 'All ' + item.label.toLowerCase()
          : item.label
      if (item.value === 'forks')
        tab.textContent =
          'My forks' + (forks.length ? ' (' + forks.length + ')' : '')
      if (selected) {
        const bounds = tab.getBoundingClientRect(),
          viewport = list.getBoundingClientRect()
        if (bounds.left < viewport.left + 8)
          list.scrollLeft += bounds.left - viewport.left - 12
        else if (bounds.right > viewport.right - 8)
          list.scrollLeft += bounds.right - viewport.right + 12
      }
    })
  }
}

// Example communities are browser-only.
const networks = {
  climate: {
    name: 'Climate Commons',
    type: 'Climate science · Demo',
    intro:
      'Find out which climate measurements survive a change of scale. Compare a claim with its evidence and propose the next test.',
    channels: {
      mean: 'extremes',
      grid: 'grid-resolution',
      forecast: 'ensembles',
    },
  },
  methods: {
    name: 'Forecast Methods',
    type: 'Forecasting · Demo',
    intro:
      'Stress-test forecast skill, compare baselines and bring methods from statistics into climate research.',
    channels: { forecast: 'baselines', grid: 'spatial-errors' },
  },
}
const topics = {
  mean: ['Heat extremes', 'Spatial analysis'],
  grid: ['Spatial analysis', 'Uncertainty'],
  forecast: ['Time series', 'Uncertainty'],
}
const keywords = {
  'Heat extremes': /heat|extreme|exceedance|temperature/i,
  'Spatial analysis':
    /spatial|grid|geograph|satellite|resolution|remote sensing/i,
  Uncertainty: /uncertaint|ensemble|variance|bayes/i,
  'Time series': /forecast|temporal|time series|predict/i,
}
const sessionInfo = JSON.parse(document.getElementById('session').textContent)
const storageScope = sessionInfo ? '.' + sessionInfo.storageId : ''
const communityKey = 'indra.commons.demo.1' + storageScope
let commonsState = { joined: [], interests: [], events: [], hidden: [] },
  savedLocally = true
try {
  Object.assign(
    commonsState,
    JSON.parse(localStorage.getItem(communityKey) || '{}'),
  )
} catch {
  savedLocally = false
}
function persistCommons() {
  try {
    localStorage.setItem(communityKey, JSON.stringify(commonsState))
  } catch {
    savedLocally = false
  }
}
function textOnly(value) {
  const temp = document.createElement('span')
  temp.textContent = value
  return temp.innerHTML
}
function commonsRoute(slug) {
  const [section, k, id] = slug.split('/')
  if (!['communities', 'community', 'profile'].includes(section)) return false
  if (section === 'profile') researcher()
  else if (section === 'community' && Object.hasOwn(networks, k)) {
    const c = networks[k]
    const first =
      Object.keys(c.channels).find(
        (i) => !commonsState.hidden.includes(k + '/' + i),
      ) || Object.keys(c.channels)[0]
    channel(k, Object.hasOwn(c.channels, id) ? id : first)
  } else communities()
  return true
}
function demoNotice() {
  return `<footer>Local demo · ${savedLocally ? 'Changes stay in this browser.' : 'Storage unavailable. Changes last for this session.'} Analyst uses saved data. Skeptic uses prepared review notes.</footer>`
}
function matches(id) {
  return topics[id].filter((t) => commonsState.interests.includes(t))
}
function communities() {
  document.title = 'Communities · Indra'
  const { joined, interests } = commonsState
  const ids = Object.keys(topics).sort(
    (a, b) => matches(b).length - matches(a).length,
  )
  app.innerHTML =
    `<div class="stack"><span class="kicker">Local demo</span><h1 class="iv-h1">Research communities</h1>
 <p class="muted">Follow a question across labs. Each community keeps its own channels and discussion.</p></div>
 <div class="community-grid">${Object.entries(networks)
   .map(
     ([k, c]) => `<article class="panel stack" data-id="${k}">
 <div class="pair"><small>${c.type}</small>${joined.includes(k) ? '<span class="tag">Joined</span>' : ''}</div><h2>${c.name}</h2>
 <p>${c.intro}</p><small>${Object.values(c.channels)
   .map((t) => '#' + t)
   .join(' · ')}</small>
 <div class="actions">${link('#community/' + k, joined.includes(k) ? 'Open community →' : 'Preview channels →', 'ix-tinted')}${joined.includes(k) ? '' : btn('join-' + k, 'Join demo', 'ix-ghost')}</div></article>`,
   )
   .join('')}</div>
 <section class="stack"><div class="pair"><h2>${interests.length ? 'For your research' : 'Find a question'}</h2>${link('#profile', interests.length ? 'Edit interests' : 'Choose interests', 'ix-plain')}</div>
 <small>${interests.length ? 'Ordered by shared topics. All findings remain visible.' : 'Add interests or import titles from Google Scholar to personalize the order.'}</small>
 ${ids
   .map(
     (
       id,
     ) => `<div class="pair result-row" data-id="${id}"><div class="stack compact"><strong>${studies[id].name}</strong>
 <small>${matches(id).length ? 'Matches ' + matches(id).join(' · ') : topics[id].join(' · ')}</small></div><div class="row">${Object.entries(
   networks,
 )
   .filter(([, c]) => c.channels[id])
   .map(([k, c]) =>
     link('#community/' + k + '/' + id, c.name + ' →', 'ix-plain ix-sm'),
   )
   .join('')}</div></div>`,
   )
   .join('')}</section>` + demoNotice()
  for (const k in networks)
    if ($('join-' + k))
      $('join-' + k).onclick = () => {
        joined.push(k)
        persistCommons()
        location.hash = 'community/' + k
      }
}
let pendingInterests
function researcher() {
  document.title = 'Research interests · Indra'
  app.innerHTML =
    `<div class="stack"><span class="kicker">Local to this browser</span><h1 class="iv-h1">What are you working on?</h1><p class="muted">Choose your interests today. You can follow a new field even if you have never published in it.</p></div>
 <div class="split"><section class="panel stack"><h2>Research interests</h2>
 ${Object.keys(keywords)
   .map(
     (t, i) =>
       `<label class="row" data-id="topic-${i}"><input type="checkbox" name="topic" value="${t}" ${(pendingInterests ?? commonsState.interests).includes(t) ? 'checked' : ''}> ${t}</label>`,
   )
   .join('')}
 <div class="actions">${btn('save-interests', 'Save interests', 'ix-primary')}${btn('clear-interests', 'Clear selection', 'ix-plain')}</div></section>
 <aside class="panel stack"><h3>Start from your publications</h3><p>In Google Scholar, select articles and export a CSV with a Title column. Review the suggestions before saving.</p>
 <input id="papers" aria-label="Google Scholar CSV" type="file" accept=".csv,text/csv"><small>Simple keyword matching runs here. Only the interests you save are stored.</small>
 <div id="suggest" class="stack" aria-live="polite"></div></aside></div>` +
    demoNotice()
  const checks = [...app.querySelectorAll('[name=topic]')]
  const remember = () => {
    pendingInterests = checks.filter((el) => el.checked).map((el) => el.value)
  }
  for (const check of checks) check.onchange = remember
  $('save-interests').onclick = () => {
    remember()
    commonsState.interests = pendingInterests
    pendingInterests = undefined
    persistCommons()
    location.hash = 'communities'
  }
  $('clear-interests').onclick = () => {
    checks.forEach((el) => (el.checked = false))
    remember()
  }
  $('papers').onchange = async (e) => {
    const file = e.target.files[0],
      dest = $('suggest')
    if (!file) return
    if (file.size > 2000000) {
      dest.textContent = 'Choose a CSV under 2 MB.'
      return
    }
    try {
      const records = parseScholar(await file.text())
      const col = records
        .shift()
        ?.findIndex((v) => v.trim().toLowerCase() === 'title')
      if (!(col >= 0)) throw Error()
      const titles = records.map((r) => r[col]).filter(Boolean)
      const found = checks
        .map((el, i) => [
          i,
          titles.filter((title) => keywords[el.value].test(title)).length,
        ])
        .filter(([, n]) => n)
      dest.innerHTML =
        `<small>${titles.length} titles · ${found.length ? 'Select suggestions to add them.' : 'No matching terms found.'}</small>` +
        found
          .map(([i, n]) =>
            btn('add-' + i, checks[i].value + ' · ' + n, 'ix-tinted'),
          )
          .join('')
      for (const [i] of found)
        $('add-' + i).onclick = () => {
          checks[i].checked = true
          remember()
          $('add-' + i).disabled = true
        }
    } catch {
      dest.textContent = 'Choose a comma-separated file with a Title column.'
    }
  }
}
function parseScholar(s) {
  const records = [],
    row = []
  let value = '',
    quoted = false
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (ch === '"') {
      if (quoted && s[i + 1] === '"') {
        value += '"'
        i++
      } else quoted = !quoted
    } else if (!quoted && (ch === ',' || ch === '\n' || ch === '\r')) {
      row.push(value)
      value = ''
      if (ch !== ',') {
        records.push(row.splice(0))
        if (ch === '\r' && s[i + 1] === '\n') i++
      }
    } else value += ch
  }
  if (quoted) throw Error()
  if (value || row.length) records.push([...row, value])
  return records
}
const drafts = new Map()
const discussions = new Map()
function channel(k, id, activity = discussions.get(k + '/' + id) ?? false) {
  discussions.set(k + '/' + id, activity)
  const c = networks[k],
    s = studies[id],
    scope = k + '/' + id
  const { joined, events, hidden } = commonsState,
    member = joined.includes(k)
  const relevant = events.filter(
    (e) => e.scope === scope && e.digest === data[s.source].result.digest,
  )
  const checks = relevant.filter((e) => e.kind === 'check')
  const result = compute(id, s.options[0])
  const other = Object.keys(networks).find(
    (o) => o !== k && networks[o].channels[id],
  )
  const title = {
    mean: 'The smaller grid preserved the mean and missed the hot area.',
    grid: 'Even 192 cells missed the target on 26 of 32 later days.',
    forecast: 'The forecast missed both targets.',
  }[id]
  const refresh = () => channel(k, id, activity)
  const push = (event) => {
    if (event.kind === 'comment') drafts.delete(scope)
    events.push({ ...event, scope, digest: data[s.source].result.digest })
    persistCommons()
    channel(k, id, true)
    $('thread').scrollIntoView({ block: 'nearest' })
  }
  document.title = '#' + c.channels[id] + ' · ' + c.name
  app.innerHTML =
    `<div class="pair"><div class="stack compact"><small>${c.type}</small><h1 class="iv-h1">${c.name}</h1></div>
 ${btn('membership', member ? 'Leave demo' : 'Join demo', member ? 'ix-ghost' : 'ix-primary')}</div>
 <div class="commons-layout">
 <aside class="panel stack"><span class="kicker">Channels</span>
 <nav class="rail-links">${Object.entries(c.channels)
   .filter(([i]) => i === id || !hidden.includes(k + '/' + i))
   .map(
     ([i, t]) =>
       `<a data-id="${i}" href="#community/${k}/${i}" ${i === id ? 'aria-current="page"' : ''}># ${t}</a>`,
   )
   .join('')}</nav>
 <details><summary>Customize list</summary><div class="stack compact">${Object.entries(
   c.channels,
 )
   .map(
     ([i, t]) =>
       `<label class="row"><input type="checkbox" id="show-${i}" ${hidden.includes(k + '/' + i) ? '' : 'checked'}> ${t}</label>`,
   )
   .join('')}</div><small>The open channel stays visible.</small></details>
 <hr><span class="kicker">Agent team</span><small>Analyst compares settings.<br>Skeptic proposes a control.</small>
 ${other ? `<hr><small>Same study, separate discussion</small><a href="#community/${other}/${id}">${networks[other].name} →</a>` : ''}</aside>
 <div class="stack">
 <div class="pair"><h2># ${c.channels[id]}</h2><small>${s.label} · ${s.count} · Simulation</small></div>
 <nav class="iv-tabs" aria-label="Channel views">${btn('important', 'Findings', activity ? '' : 'on')}${btn('timeline', 'Discussion (' + relevant.length + ')', activity ? 'on' : '')}</nav>
 <article class="panel stack" data-id="${s.source}-${id}"><div class="pair"><span class="kicker">Original test</span><small>Retrospective · ${s.source.toUpperCase()}</small></div>
 <h2>${title}</h2><p>${result.summary}</p>
 <div class="agent"><b>Open question</b><p>${s.next}</p></div>
 <div class="row">${link('#' + id, 'Inspect evidence →', 'ix-tinted')}${btn('artifact', 'Share artifact', 'ix-plain')}</div>
 </article>
 ${
   activity
     ? `<section id="thread" class="stack">${relevant.map((e, i) => `<div class="message ${e.kind === 'comment' ? '' : 'agent'}" data-id="event-${i}"><b>${e.kind === 'comment' ? 'You' : e.kind === 'check' ? 'Analyst · Exploratory' : 'Skeptic · Review note'}</b><p>${textOnly(e.body)}</p></div>`).join('') || '<small>No discussion yet. Add a comment or ask for a comparison.</small>'}</section>`
     : `<section class="stack">${checks.map((e) => `<div class="message"><b>Exploratory comparison</b><p>${textOnly(e.body)}</p></div>`).join('')}<small>One entry per distinct comparison. Comments and review notes stay in Discussion. Repeating a run adds no independent evidence.</small></section>`
 }
 ${
   member
     ? `<section class="panel stack"><h3>Discuss this finding</h3><textarea id="comment" maxlength="1500" rows="2" placeholder="What would you test next?" aria-label="Comment on finding"></textarea>
 <div class="pair">${btn('post', 'Post locally', 'ix-primary')}${btn('skeptic', 'Ask Skeptic for a control', 'ix-plain')}</div>
 <hr><label class="row">${s.parameter} <select id="variant">${s.options
   .slice(1)
   .map((p) => `<option value="${p}">${labelParam(s, p)}</option>`)
   .join(
     '',
   )}</select>${btn('analyst', 'Ask Analyst to compare', 'ix-tinted')}</label>
 <small id="status" role="status">Local demo · No messages are sent.</small></section>`
     : '<p class="muted">Join this demo community to comment or ask the agent team for a check.</p>'
 }
 </div></div>` + demoNotice()
  $('important').setAttribute('aria-pressed', String(!activity))
  $('timeline').setAttribute('aria-pressed', String(activity))
  $('membership').onclick = () => {
    if (member) joined.splice(joined.indexOf(k), 1)
    else joined.push(k)
    persistCommons()
    refresh()
  }
  for (const i in c.channels)
    $('show-' + i).onchange = (e) => {
      const path = k + '/' + i
      if (!e.target.checked) hidden.push(path)
      else commonsState.hidden = hidden.filter((v) => v !== path)
      persistCommons()
      const el = app.querySelector('.rail-links [data-id="' + i + '"]')
      if (i !== id && el) el.hidden = !e.target.checked
      else if (!el) refresh()
    }
  $('important').onclick = () => channel(k, id, false)
  $('timeline').onclick = () => channel(k, id, true)
  $('artifact').onclick = () =>
    share({ id, param: s.options[0], index: boundary(id) })
  if (!member) return
  $('comment').value = drafts.get(scope) || ''
  $('comment').oninput = (e) => drafts.set(scope, e.target.value)
  $('post').onclick = () => {
    const body = $('comment').value.trim()
    if (body) push({ kind: 'comment', body })
    else $('status').textContent = 'Write a comment first.'
  }
  $('skeptic').onclick = () => {
    if (relevant.some((e) => e.kind === 'review')) {
      $('status').textContent = 'This control is already in Discussion.'
      return
    }
    push({
      kind: 'review',
      body: {
        mean: 'Keep the 768 fine cells fixed. Count cells above 300 K before aggregating. This recovers the reference by construction and isolates the effect of operation order.',
        grid: 'Compare cells with the same distance from 300 K but different internal variation. Use fresh simulation output and preserve spatial blocks.',
        forecast:
          'Set the forecast horizon and scoring criteria before testing a new member pair. Compare against a seasonal baseline using only past months.',
      }[id],
    })
  }
  $('analyst').onclick = () => {
    const param = +$('variant').value
    if (checks.some((e) => e.param === param)) {
      $('status').textContent =
        'Already compared. See Findings for the original comparison.'
      return
    }
    push({
      kind: 'check',
      param,
      body:
        s.parameter +
        ' · ' +
        labelParam(s, param) +
        '. ' +
        compute(id, param).summary +
        ' Same data, changed setting.',
    })
  }
}

// The catalogue is a snapshot of identifiers. Only label features present in the ID.
const projectMeta = {
  mean: 'ICON d3hp003 · Global 2 m air temperature · HEALPix 12 vs 768 cells · Daily · Jan–Feb and Jul–Aug 2020',
  grid: 'ICON d3hp003 · Area above 300 K · 12, 48 or 192 cells vs 768 · Daily · Two 32-day windows in 2020',
  forecast:
    'EERIE · ICON-ESM-ER · SSP2-4.5 · tas_gmean · r3i1p1f1 − r2i1p1f1 · Monthly · Feb 2015 – Jan 2031',
}
const searchTerms = {
  mean: 'extremes heat hot threshold tas coarsening spatial resolution',
  grid: 'heat extremes threshold coarsening spatial resolution sensitivity zoom tas HEALPix',
  forecast:
    'prediction ensemble persistence skill time series baseline temperature',
}
const projectFilters = { search: '', source: '' }
function projectSearch() {
  return `<section class="pair"><div><h2>Investigations</h2><small id="counts" role="status"></small></div>
 <div class="row filters study-search"><input id="search-project" aria-label="Search studies" type="search" placeholder="Variable, method or scenario">
 <select id="model" aria-label="Study collection"><option value="">All collections</option><option value="icon">ICON d3hp003</option><option value="eerie">EERIE</option></select></div></section>`
}
function containsAll(text, q) {
  const norm = (t) =>
    t.toLowerCase().replace(/ssp(\d)[-.]?(\d)[.]?(\d)/g, 'ssp$1$2$3')
  const indexed = norm(text)
  return norm(q)
    .trim()
    .split(/\s+/)
    .every((term) => indexed.includes(term))
}
function bindProjectSearch() {
  const search = $('search-project'),
    source = $('model')
  search.value = projectFilters.search
  source.value = projectFilters.source
  function show() {
    projectFilters.search = search.value
    projectFilters.source = source.value
    const ids = Object.keys(studies)
      .filter(
        (id) =>
          (!source.value || studies[id].source === source.value) &&
          containsAll(
            [
              studies[id].name,
              studies[id].description,
              projectMeta[id],
              searchTerms[id],
            ].join(' '),
            search.value,
          ),
      )
      .sort((a, b) => matches(b).length - matches(a).length)
    $('counts').textContent =
      ids.length +
      ' of 3 worked examples' +
      (commonsState.interests.length ? ' · Your topics first' : '')
    $('projects').innerHTML =
      ids.map((id) => card(id)).join('') ||
      '<p>No worked example matches. Try a broader search or browse the dataset catalogue.</p>'
  }
  search.oninput = source.onchange = show
  show()
}
function describeDataset(id) {
  const s = id.toLowerCase()
  const period = /(?:^|[._])(?:daily|day|24h|oday|aday)(?:[._]|$)/.test(s)
    ? 'Daily'
    : /(?:^|[._])(?:monthly|mon|amon|omon)(?:[._]|$)/.test(s)
      ? 'Monthly'
      : /hour|(?:^|[._])(?:1|3|6|12)h(?:r|rpt)?(?:[._]|$)/.test(s)
        ? 'Subdaily'
        : ''
  const component =
    /(?:^|[._])(atmos|ocean|land|wave)(?:[._]|$)/.exec(s)?.[1] || ''
  const scenario =
    s.match(/ssp\d{3}/)?.[0]?.toUpperCase() ||
    (/\.hist(?:orical|[-.])/.test(s)
      ? 'Historical'
      : s.includes('control')
        ? 'Control'
        : '')
  return {
    id,
    family: id.split('.')[0],
    period,
    component,
    scenario,
    loaded: data.loaded.includes(id),
  }
}
const catalogueState = {
  q: '',
  family: '',
  component: '',
  period: '',
  scenario: '',
  page: 0,
}
function catalogue() {
  const entries = data.catalog
    .map(describeDataset)
    .sort((a, b) => Number(b.loaded) - Number(a.loaded))
  const filters = {
    family: 'Collection',
    component: 'Component',
    period: 'Frequency',
    scenario: 'Experiment',
  }
  const options = (key) =>
    [...new Set(entries.map((e) => e[key]).filter(Boolean))]
      .sort()
      .map(
        (t) =>
          `<option value="${t}">${t === 'atmos' ? 'Atmosphere' : t}</option>`,
      )
      .join('')
  document.title = 'Climate datasets · Indra'
  app.innerHTML = `<div class="stack"><span class="kicker">Data in the examples</span><h1 class="iv-h1">Climate datasets</h1>
 <div class="community-grid">${['icon', 'eerie']
   .map(
     (
       k,
     ) => `<article class="panel stack" data-id="${k}"><h3>${k === 'icon' ? 'Daily fields · ICON d3hp003' : 'Monthly means · EERIE'}</h3>
 <p>${k === 'icon' ? 'Compare global 2 m air temperature at two HEALPix resolutions over 64 simulated days.' : 'Compare 192 monthly pairs under SSP2-4.5. A global mean cannot recover the daily area above 300 K.'}</p>
 <details><summary>Sources and attribution</summary><div class="stack">${sources(k)}</div></details>
 <div class="row">${Object.keys(studies)
   .filter((id) => studies[id].source === k)
   .map((id) =>
     link(
       '#' + id,
       {
         mean: 'Hot area',
         grid: 'Grid sensitivity',
         forecast: 'Forecast skill',
       }[id] + ' →',
       'ix-tinted',
     ),
   )
   .join('')}</div></article>`,
   )
   .join('')}</div></div>
 <section class="stack"><div class="pair"><h2>DKRZ km-scale catalogue</h2><a href="${data.guide}" target="_blank" rel="noreferrer">Access guide ↗</a></div>
 <small>Snapshot · ${data.at.slice(0, 10)} · Filters use dataset identifiers. Check variables, calendar, grid and coverage in the provider metadata before analysis.</small>
 <div class="filters row"><input id="catalog-q" type="search" aria-label="Search catalogue" placeholder="ERA5, r3i1p1f1, HEALPix…">
 ${Object.entries(filters)
   .map(
     ([key, label]) =>
       `<select id="catalog-${key}" aria-label="${label}"><option value="">${label}</option>${options(key)}</select>`,
   )
   .join('')}
 ${btn('clear', 'Reset', 'ix-plain')}</div>
 <div class="pair"><small id="total" role="status"></small><div class="row">${btn('prev-page', 'Previous')}${btn('next-page', 'Next')}</div></div>
 <div id="results"></div></section>`
  const state = catalogueState
  function update() {
    const items = entries.filter(
      (e) =>
        Object.keys(filters).every((k) => !state[k] || state[k] === e[k]) &&
        containsAll(e.id + ' ' + e.period + ' ' + e.scenario, state.q),
    )
    const from = state.page * 12,
      end = Math.min(items.length, from + 12)
    $('total').textContent =
      (items.length
        ? from + 1 + '–' + end + ' of ' + items.length
        : 'No matches') +
      ' · ' +
      data.catalog.length +
      ' indexed'
    $('prev-page').disabled = from === 0
    $('next-page').disabled = end === items.length
    $('results').innerHTML =
      items
        .slice(from, end)
        .map(
          (e) => `<article class="pair result-row" data-id="${e.id}">
  <div class="catalog-id"><code>${e.id}</code><br><small>${[e.loaded ? 'tas_gmean available' : 'Catalogue only', e.component, e.period, e.scenario].filter(Boolean).join(' · ')}</small></div>
  <div class="row">${e.loaded ? link('#forecast', 'Inspect pairs', 'ix-tinted ix-sm') : ''}${mode === 'workspace' ? link(deskUrl('datasets/' + e.id), 'Open in workspace', 'ix-plain ix-sm') : ''}<a class="ix-plain ix-sm" href="${data.provider}/${e.id}/kerchunk/.zmetadata" target="_blank" rel="noreferrer">Metadata ↗</a></div></article>`,
        )
        .join('') ||
      '<p>No matching identifiers. Remove a filter or try a different collection.</p>'
  }
  for (const k of ['q', ...Object.keys(filters)]) {
    const node = $('catalog-' + k)
    node.value = state[k]
    node.oninput = () => {
      state[k] = node.value
      state.page = 0
      update()
    }
  }
  $('prev-page').onclick = () => {
    state.page--
    update()
  }
  $('next-page').onclick = () => {
    state.page++
    update()
  }
  $('clear').onclick = () => {
    for (const k of Object.keys(state)) state[k] = k === 'page' ? 0 : ''
    catalogue()
  }
  update()
}

// Global HEALPix NESTED lookup, evaluated at the centres of display pixels.
// Statistics use the equal-area source cells directly, never the display pixels.
function nestedCell(lon, lat, nside) {
  const z = Math.sin((lat * Math.PI) / 180),
    az = Math.abs(z),
    t = ((lon + 360) % 360) / 90
  let face, x, y
  if (az <= 2 / 3) {
    const a = Math.floor(nside * (0.5 + t - 0.75 * z)),
      b = Math.floor(nside * (0.5 + t + 0.75 * z))
    const p = Math.floor(a / nside),
      m = Math.floor(b / nside)
    face = p === m ? p | 4 : p < m ? p : m + 8
    x = b % nside
    y = nside - 1 - (a % nside)
  } else {
    const sector = Math.floor(t),
      f = t - sector,
      r = nside * Math.sqrt(3 * (1 - az))
    const a = Math.min(nside - 1, Math.floor(f * r)),
      b = Math.min(nside - 1, Math.floor((1 - f) * r))
    face = z > 0 ? sector : sector + 8
    x = z > 0 ? nside - 1 - b : a
    y = z > 0 ? nside - 1 - a : b
  }
  let pixel = face * nside * nside
  for (let step = 1; step < nside; step *= 2)
    pixel += step * ((x & step) + 2 * (y & step))
  return pixel
}
let fieldBytes, lookupPixels
function temperatures(day, count) {
  fieldBytes ??= new DataView(
    Uint8Array.from(atob(data.cells), (ch) => ch.charCodeAt(0)).buffer,
  )
  const read = (i) => fieldBytes.getFloat32(4 * i, true)
  if (count === 12)
    return Array.from({ length: 12 }, (_, i) => read(day * 12 + i))
  const size = 768 / count
  return Array.from({ length: count }, (_, i) => {
    let sum = 0
    for (let j = 0; j < size; j++) sum += read(768 + day * 768 + i * size + j)
    return sum / size
  })
}
function fieldMap(day, count, small = false) {
  const values = temperatures(day, count)
  const canvas = document.createElement('canvas')
  canvas.width = 720
  canvas.height = 360
  const ctx = canvas.getContext('2d'),
    css = getComputedStyle(document.documentElement)
  const colors = [1, 2, 3, 4, 5, 6].map((n) =>
    css.getPropertyValue('--stripe-' + n).trim(),
  )
  if (!lookupPixels) {
    lookupPixels = new Uint16Array(720 * 360)
    for (let i = 0; i < lookupPixels.length; i++)
      lookupPixels[i] = nestedCell(
        (i % 720) / 2 - 179.75,
        89.75 - Math.floor(i / 720) / 2,
        8,
      )
  }
  for (let y = 0; y < 360; y++) {
    let start = 0,
      previous = -1
    for (let x = 0; x <= 720; x++) {
      const pixel = Math.floor(lookupPixels[720 * y + x] / (768 / count))
      if (previous !== pixel || x === 720) {
        if (x > start) {
          const t = values[previous]
          ctx.fillStyle =
            colors[
              t < 250
                ? 0
                : t < 270
                  ? 1
                  : t < 280
                    ? 2
                    : t < 290
                      ? 3
                      : t <= 300
                        ? 4
                        : 5
            ]
          ctx.fillRect(start, y, x - start, 1)
        }
        start = x
        previous = pixel
      }
    }
  }
  ctx.strokeStyle = css.getPropertyValue('--ink').trim()
  ctx.globalAlpha = 0.32
  for (let x = 120; x < 720; x += 120) ctx.fillRect(x, 0, 1, 360)
  for (let y = 60; y < 360; y += 60) ctx.fillRect(0, y, 720, 1)
  return `<img class="temp-map${small ? ' thumbnail' : ''}" alt="Global daily mean 2 m air temperature, ${count} HEALPix cells, ${data.daily[day].date}" src="${canvas.toDataURL()}">`
}
// Keep coordinates in memory, outside saved forks and shared artifacts.
const mapSelections = new WeakMap()
function renderDiagnostic(view, i, n) {
  const { id, param } = view
  const selected = mapSelections.get(view) ?? {}
  mapSelections.set(view, selected)
  const panel = $('spatial')
  if (id === 'forecast') {
    const m = data.eerie.result.metrics
    panel.innerHTML = `<small>${i < n ? 'Calibration interval · The baseline is fixed after month 120.' : 'Calibration median ' + fmt(m.center, 5) + ' K · ' + (Math.abs(rowsFor(id)[i].z) > 2.5 ? 'Flagged member difference' : 'Within the screening threshold')}</small>`
    return
  }
  const coarse = id === 'grid' ? param : 12
  panel.innerHTML = `<div class="stack"><div class="pair"><b>2 m air temperature</b><select id="resolution" aria-label="Map cells"><option value="768">768 cells</option><option value="${coarse}">${coarse} cells</option></select></div>
 <div id="world"></div><div class="row scale-key">${['<250', '250–270', '270–280', '280–290', '290–300', '>300 K'].map((t, j) => `<span><i style="background:var(--stripe-${j + 1})"></i>${t}</span>`).join('')}</div>
 <div id="pixel" class="values" aria-live="polite"></div>
 <form class="row coordinates" id="coordinates">
 <label>Latitude <input required type="number" step="any" min="-90" max="90" id="lat" placeholder="° N"></label>
 <label>Longitude <input required type="number" step="any" min="-180" max="180" id="lon" placeholder="° E"></label>
 <button class="ix-ghost" type="submit">Inspect</button>
 ${btn('cell-export', 'Cell CSV', 'ix-tinted')}</form>
 <small>Tap to inspect or enter signed coordinates. West and south are negative. Cell CSV contains all 64 dates. Areas use equal-weight HEALPix cells. The rectangular display stretches high latitudes. The 48- and 192-cell fields are nested averages.</small></div>`
  const select = $('resolution')
  if (selected.zoom === 'coarse') select.value = coarse
  function draw() {
    const count = +select.value,
      values = temperatures(i, count),
      hot = values.filter((t) => t > 300).length
    selected.zoom = count === 768 ? 'fine' : 'coarse'
    $('world').innerHTML = fieldMap(i, count)
    const world = $('world')
    function inspect(lon, lat) {
      const hasPoint = Number.isFinite(lon) && Number.isFinite(lat)
      $('cell-export').disabled = !hasPoint
      $('pixel').textContent =
        hot +
        ' of ' +
        count +
        ' cells above 300 K · ' +
        fmt((100 * hot) / count) +
        '%'
      if (!hasPoint) return
      selected.lon = lon
      selected.lat = lat
      $('lat').value = lat
      $('lon').value = lon
      const cell = nestedCell(lon, lat, Math.sqrt(count / 12))
      const marker = world.querySelector('i') || document.createElement('i')
      marker.style.left = ((lon + 180) / 360) * 100 + '%'
      marker.style.top = ((90 - lat) / 180) * 100 + '%'
      world.append(marker)
      $('pixel').textContent +=
        ' · Cell ' +
        cell +
        ' · ' +
        fmt(values[cell], 3) +
        ' K (' +
        fmt(values[cell] - 273.15, 2) +
        ' °C)'
      $('cell-export').onclick = () => {
        const rows = [
          [
            'simulation',
            'date',
            'record',
            'split',
            'latitude_deg_north',
            'longitude_deg_east',
            'nside',
            'nested_cell',
            'tas_daily_mean_K',
            'source',
            'input_sha256',
          ],
        ]
        const sha = data.icon.result.inputs.find(
          (v) => v.file === 'icon.f32',
        ).sha256
        for (const [day, r] of data.icon.result.rows.entries()) {
          rows.push([
            'ICON_d3hp003',
            r.date,
            r.record,
            r.split,
            lat,
            lon,
            Math.sqrt(count / 12),
            cell,
            temperatures(day, count)[cell],
            count === 48 || count === 192 ? 'nested_mean' : 'stored',
            sha,
          ])
        }
        download(
          'icon-d3hp003-' + count + '-cell-' + cell + '.csv',
          'text/csv',
          rows.map((row) => row.join(',')).join('\n') + '\n',
        )
      }
    }
    inspect(Number(selected.lon), Number(selected.lat))
    $('coordinates').onsubmit = (e) => {
      e.preventDefault()
      inspect($('lon').valueAsNumber, $('lat').valueAsNumber)
    }
    $('coordinates').oninput = () => {
      $('cell-export').disabled = true
    }
    $('world').onclick = (e) => {
      const box = $('world').getBoundingClientRect()
      inspect(
        +fmt(((e.clientX - box.left) / box.width) * 360 - 180, 4),
        +fmt(90 - ((e.clientY - box.top) / box.height) * 180, 4),
      )
    }
  }
  select.onchange = draw
  draw()
}

const $ = (id) => document.getElementById(id)
const data = JSON.parse($('snapshot').textContent)
const shared = JSON.parse($('start').textContent)
const app = $('app')
const studies = {
  mean: {
    source: 'icon',
    label: 'ICON · 01',
    name: 'Can a smaller grid hide heat?',
    description:
      'Compare 12 cells with 768. See what happens when you switch from average temperature to area above 300 K.',
    axis: 'Hot area at 768 cells (%)',
    count: '64 days',
    observation:
      'The first 32 days suggest that 12 cells can replace 768 for the global mean. The difference stayed below 0.001 K. Would you trust 12 cells to measure how much of the globe exceeded 300 K?',
    rule: 'Compare both grids on the next 32 sampled days. Require every daily mean to agree within 0.001 K and every hot-area estimate within one percentage point.',
    idea: 'For equally weighted cells, the global mean survives averaging. A hot patch can disappear when averaged with cooler neighbors. On 2 January, 82 of 768 finer cells exceeded 300 K. None of the 12 coarse cells did.',
    next: 'Test the same limits on an unopened simulation. Would counting hot cells before averaging preserve the area?',
    parameter: 'Hot-area tolerance',
    options: [1, 2, 5, 10, 15, 20],
    unit: 'pp',
    onward: 'grid',
    calls: ['Trust both measures', 'Trust only the mean', 'Trust neither'],
  },
  grid: {
    source: 'icon',
    label: 'ICON · 02',
    name: 'How fine is fine enough?',
    description:
      'Choose a grid using the first 32 days, then test its hot-area estimates in July and August.',
    axis: 'Area error (pp)',
    count: '64 days',
    observation:
      'None of the three smaller grids passed every early day. The 192-cell grid had the lowest average error. Will it stay within one percentage point on every later day?',
    rule: 'Compare area above 300 K with the 768-cell reference. Test each of the 32 later days separately.',
    idea: 'The 192-cell grid reduced the average error. Even that grid missed the target on most later days. The two disconnected windows cannot establish a seasonal effect.',
    next: 'Do errors cluster where neighboring temperatures vary widely around 300 K? Compare cells equally close to the threshold in a new simulation.',
    parameter: 'Cells in the test grid',
    options: [192, 48, 12],
    unit: 'cells',
    onward: 'forecast',
    calls: ['All days will pass', 'Some days will fail'],
  },
  forecast: {
    source: 'eerie',
    label: 'EERIE · 03',
    name: 'Can last month predict the next?',
    description:
      'Test whether the gap between two simulations predicts their next temperature difference.',
    axis: 'Member 3 − 2 (K)',
    count: '192 months',
    observation:
      'Two runs of the same scenario produce different monthly global temperatures. Use the first 120 months to set a typical gap. Can last month’s gap predict the next one more accurately?',
    rule: 'Compare last month’s gap with the fixed median. Require at least 10% lower mean absolute error and wins in a majority of six 12-month blocks.',
    idea: 'Last month’s gap edged out the median overall but won only half the blocks. In February 2028 the gap reached −0.44513 K. That is a difference between simulations, not a weather event.',
    next: 'Before examining another member pair, fix the same targets. Does the predictor still help when compared with a baseline for each calendar month?',
    parameter: 'Forecast lag',
    options: [1, 2, 3, 6, 12],
    unit: 'months',
    onward: 'mean',
    calls: ['Expect a reliable gain', 'Expect it to miss a target'],
  },
}
const key = 'indra.discover.local.v1' + storageScope
let forks = [],
  persistent = true
try {
  forks = JSON.parse(localStorage.getItem(key) || '[]').filter(
    (f) =>
      Object.hasOwn(studies, f.id) &&
      studies[f.id].options.includes(f.param) &&
      /^[a-z0-9-]+$/.test(f.uid),
  )
} catch {
  persistent = false
}
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(forks))
  } catch {
    persistent = false
  }
}
const link = (href, text, style = 'ix-ghost') =>
  `<a class="${style}" href="${href}">${text}</a>`
const btn = (id, text, style = 'ix-ghost') =>
  `<button type="button" id="${id}" class="${style}">${text}</button>`
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length
const fmt = (v, d = 2) => v.toFixed(d)
const rowsFor = (id) => data[studies[id].source].result.rows
const boundary = (id) => data[studies[id].source].result.rules.calibration
const series = (id, param) =>
  rowsFor(id).map((r) =>
    id === 'forecast'
      ? r.value
      : id === 'grid'
        ? r.errors[[12, 48, 192].indexOf(param)]
        : r.reference,
  )
const labelParam = (s, p) =>
  p + ' ' + (p === 1 && s.unit === 'months' ? 'month' : s.unit)
function plot(id, param, index = null, revealed = true) {
  const n = boundary(id),
    values = series(id, param).slice(0, revealed ? undefined : n)
  const low = Math.min(0, ...values),
    high = Math.max(...values, id === 'grid' ? 1 : 0)
  const step = 600 / values.length,
    x = (i) => (i + 0.5) * step,
    y = (v) => 166 - (152 * (v - low)) / (high - low)
  const line = (v, color, dashes = '') =>
    `<path d="M0 ${y(v)}H600" stroke="var(--${color})" stroke-dasharray="${dashes}" vector-effect="non-scaling-stroke"/>`
  const chart =
    id === 'forecast'
      ? `<polyline fill="none" stroke="var(--ai)" stroke-width="1.6" vector-effect="non-scaling-stroke" points="${values.map((v, i) => x(i) + ',' + y(v)).join(' ')}"/>`
      : values
          .map(
            (v, i) =>
              `<rect x="${i * step + 1}" y="${y(v)}" width="${step - 2}" height="${y(0) - y(v)}" fill="var(--${id === 'grid' ? 'ochre' : 'glacier'})" opacity="${i < n ? 0.72 : 1}"/>`,
          )
          .join('')
  const ticks = [high, (low + high) / 2, low]
    .map((v) => `<span>${fmt(v, id === 'forecast' ? 2 : 1)}</span>`)
    .join('')
  return (
    (index === null
      ? ''
      : '<div class="scale" aria-hidden="true">' + ticks + '</div>') +
    `<svg class="${index === null ? 'mini' : 'graph'}" viewBox="0 0 600 180" preserveAspectRatio="none" role="img" aria-label="${studies[id].axis} over ${values.length} dates">
 ${revealed ? `<rect x="${step * n}" width="${600 - step * n}" height="180" fill="var(--ai-wash)" opacity=".56"/>` : ''}
 ${line(0, 'line-strong')}${chart}${id === 'grid' ? line(1, 'heat', '4 3') : ''}
 ${index === null ? '' : `<path d="M${x(index)} 0v180" stroke="var(--fern)" stroke-width="2"/><circle cx="${x(index)}" cy="${y(values[index])}" r="6" fill="var(--fern)" stroke="var(--ground-1)" stroke-width="2"/>`}</svg>`
  )
}
function card(id, f) {
  const s = studies[id],
    param = f?.param ?? s.options[0]
  return `<a class="card" data-id="${f?.uid || id}" href="#${f ? 'fork/' + f.uid : id}">
 <div class="cover">${id === 'mean' ? fieldMap(0, 768, true) : plot(id, param, null, false)}<div class="row"><span>${id === 'mean' ? '2 m air temperature · K' : s.axis}</span><span>${id === 'mean' ? '2 Jan 2020' : 'First ' + boundary(id)}</span></div></div>
 <div class="cardtext"><span class="kicker">${s.label} · ${s.count}${f ? ' · Fork ' + (forks.indexOf(f) + 1) : ''}</span><h2>${s.name}</h2><p>${f ? s.parameter + ' · ' + labelParam(s, param) : s.description}</p><b>${f ? 'Continue fork' : 'Open study'} →</b></div></a>`
}
function workedExample() {
  const rows = data.comparisons
  return `<section class="comparison" aria-label="Worked example">
  <div class="comparison-copy"><span class="kicker">From the ICON archive · ${rows[0].records} days</span>
  <h2>When two grids agree on area, do they agree on where it’s hot?</h2>
  <p>The two grids agreed on the share of the globe above ${rows[1].k} K to within one percentage point on ${rows[1].selected} days. They disagreed on the location of heat on ${rows[1].passes} of those days. Would a finer grid help?</p>
  <details><summary>Inspect the test and next step</summary>
  <p>Indra averaged 768 cells into 48, applied each temperature threshold and compared the maps. At ${rows[1].k} K, ${rows[1].passes} of the ${rows[1].selected} qualifying days disagreed on more than 1% of the map. These dates were already examined.</p>
  <pre>${textOnly(rows[1].source)}</pre>
  <p>Change z1 to z2 to compare 192 cells with 768. In the live Notebook, agents can forecast the count before measuring it. Your feedback guides which questions come next.</p>
  ${mode === 'workspace' ? link(deskUrl('notebook'), 'Open Notebook →', 'ix-plain') : link(signInUrl('mean'), 'Open the live workspace →', 'ix-plain')}
  </details></div>
  <figure><figcaption>Days with similar hot area · out of ${rows[0].records}</figcaption>
  ${rows.map((r) => `<div class="comparison-row" data-plan="${r.plan}"><span>${r.k} K</span><span class="comparison-bar"><i style="width:${(100 * r.selected) / r.records}%"></i></span><strong>${r.selected}</strong></div>`).join('')}</figure>
  </section>`
}
function gallery(tab) {
  if (tab === 'data') return catalogue()
  const local = tab === 'forks'
  document.title = (local ? 'My forks' : 'Discover') + ' · Indra'
  const intro = local
    ? `<section class="stack"><h1 class="iv-h1">My forks</h1><p class="muted">Your local copies and test settings.</p></section>`
    : `<section class="hero"><span class="kicker">${sessionInfo ? textOnly(sessionInfo.name) + ' · ' + (sessionInfo.remaining == null ? textOnly(sessionInfo.workspace) : 'Personal demo · ' + sessionInfo.remaining + ' requests left today') : 'Public examples · No sign-in needed'}</span><h1>Find your next question in past climate runs</h1>
 <p>Indra compares archived simulations, finds surprising patterns and helps you test competing explanations. Work from saved output without running a new simulation.</p>
 <div class="actions">${link('#mean', 'Explore hot area →', 'ix-primary')}${link('#data', 'Search ' + data.catalog.length + ' datasets', 'ix-plain')}</div>
 ${sessionInfo ? '' : `<div class="join-demo">${link(signInUrl(), 'Start a personal demo →', 'ix-tinted')}<small>Verify your email to save work. Invited? Sign in with the same email.</small></div>`}
 </section>`
  app.innerHTML =
    intro +
    (local ? '' : workedExample() + projectSearch()) +
    `<div class="grid" id="projects"></div>
 <footer class="pair"><span>${local ? (persistent ? 'Forks live in this browser. Export a copy before moving the file.' : 'Storage unavailable. Export your fork before leaving.') : 'Worked examples · Forks stay in this browser'}</span>
 ${link(['offline','public'].includes(mode) ? 'https://a3fckx.github.io/indra/#desk/notebook' : deskUrl('notebook'), mode === 'workspace' ? 'Project notebook →' : 'Preview notebook →', 'ix-plain')}</footer>`
  if (local)
    $('projects').innerHTML =
      forks.map((f) => card(f.id, f)).join('') ||
      '<p>Choose Fork study in a study to save a local comparison.</p>'
  else bindProjectSearch()
}
function sources(kind) {
  return (
    `<small>${kind === 'icon' ? 'MPI-M · K. H. Wieners, M. Giorgietta and S. Tibrewal · CC BY 4.0 · Derived diagnostics' : 'Max Planck Institute for Meteorology and Deutscher Wetterdienst · ICON-ESM-ER'}</small>` +
    data[kind].result.citations
      .map(
        (c) =>
          `<a class="long" href="${c.url}" target="_blank" rel="noreferrer">${c.title} ↗</a>`,
      )
      .join('')
  )
}
function compute(id, p) {
  const rows = rowsFor(id),
    n = boundary(id),
    test = rows.slice(n)
  if (id === 'mean') {
    const means = data.daily.slice(n).filter((r) => r.error <= 0.001).length
    const areas = test.filter((r) => r.errors[0] <= p).length
    return {
      means,
      areas,
      tolerancePP: p,
      summary: `${means}/32 days passed for the mean. ${areas}/32 passed for area above 300 K at ${p} pp.`,
    }
  }
  if (id === 'grid') {
    const errors = test.map((r) => r.errors[[12, 48, 192].indexOf(p)])
    const passes = errors.filter((v) => v <= 1).length,
      mae = mean(errors)
    return {
      passes,
      mae,
      cells: p,
      summary: `${passes}/32 days passed at ${p} cells. The average absolute error was ${fmt(mae, 5)} pp.`,
    }
  }
  const errors = test.map((r, i) => Math.abs(r.value - rows[n + i - p].value)),
    base = test.map((r) => r.baselineError)
  const wins = Array.from({ length: 6 }, (_, i) => i * 12).filter(
    (i) => mean(errors.slice(i, i + 12)) < mean(base.slice(i, i + 12)),
  ).length
  const mae = mean(errors),
    baseline = mean(base),
    gain = 1 - mae / baseline
  return {
    mae,
    baseline,
    gain,
    wins,
    lag: p,
    summary: `Mean absolute error was ${fmt(mae, 5)} K versus ${fmt(baseline, 5)} K for the median. Error ${gain < 0 ? 'rose' : 'fell'} by ${fmt(Math.abs(100 * gain))}% with ${wins}/6 blocks won. ${gain >= 0.1 && wins > 3 ? 'Both targets met.' : 'The forecast missed the combined target.'}`,
  }
}
function study(v, fork = false) {
  const { id, param: p, call } = v,
    s = studies[id],
    rows = rowsFor(id),
    n = boundary(id)
  const revealed = call !== undefined,
    result = compute(id, p),
    custom = p !== s.options[0]
  const refresh = () => {
    if (fork) save()
    study(v, fork)
  }
  document.title = s.name + ' · Indra'
  app.innerHTML = `<div class="pair"><span class="kicker">${s.label} · ${s.count}${fork ? ' · Local fork' : v.imported ? ' · Shared copy' : ''}</span>
 <div class="row">${link('#community/climate/' + id, 'Demo discussion', 'ix-plain')}${btn('shareBtn', 'Share')}${btn('forkBtn', 'Fork study', 'ix-primary')}</div></div>
 <div class="pair"><h1 class="iv-h1">${s.name}</h1>
 ${mode === 'workspace' ? link(deskUrl('notebook/discover/' + s.source), 'Review ' + s.source.toUpperCase() + ' protocol →', 'ix-tinted') : ''}</div>
 <small>${projectMeta[id]}</small>
 <div class="split"><div class="stack">
 <section class="panel stack"><div class="pair"><h3>${s.axis}</h3><span class="tag">${revealed ? 'Later test included' : 'First ' + n + ' dates'}</span></div>
 <figure><div id="plot"></div>
 <input id="date" type="range" min="0" max="${(revealed ? rows.length : n) - 1}" value="${v.index}" aria-label="Inspect date">
 <figcaption class="pair"><span>${rows[0].date}</span><span>${revealed ? 'Shaded from ' + rows[n].date : 'Move to inspect'}</span><span>${rows[revealed ? rows.length - 1 : n - 1].date}</span></figcaption></figure>
 <div class="row">${btn('back', '←', 'ix-ghost ix-sm')}<select id="point" aria-label="Choose date">${rows
   .slice(0, revealed ? rows.length : n)
   .map((r, i) => `<option value="${i}">${r.date}</option>`)
   .join(
     '',
   )}</select>${btn('forward', '→', 'ix-ghost ix-sm')}${revealed ? btn('standout', 'Largest later gap', 'ix-plain ix-sm') : ''}</div>
 <div id="values" class="values" aria-live="polite"></div>
 <div id="spatial"></div>
 <small>${id === 'forecast' ? 'Monthly global 2 m temperature · SSP2-4.5 · 2 members' : 'Daily mean 2 m temperature · 2 separate windows · pp = percentage points'}${id === 'grid' ? ' · Dashed line at 1 pp' : ''}</small>
 </section>
 ${
   fork
     ? `<section class="panel stack"><h3>Your experiment</h3>
 <label class="pair">${s.parameter} <select id="param">${s.options.map((p0) => `<option value="${p0}">${labelParam(s, p0)}</option>`).join('')}</select></label>
 <label for="note">Your follow-up question</label><textarea id="note" rows="2" maxlength="1000" placeholder="What would change your mind?"></textarea>
 <small id="saved">${persistent ? 'Saved in this browser' : 'Session only'} · Notes stay local</small></section>`
     : ''
 }
 <details class="panel"><summary>Data sources and methods</summary><div class="stack">${sources(s.source)}
 ${s.source === 'icon' ? link('https://molab.marimo.io/github/a3fckx/indra/blob/main/notebooks/icon.py', 'Open the original 12 vs 768 notebook in molab ↗', 'long') : ''}</div></details>
 </div><aside class="panel stack">
 <div class="agent"><b>Indra · Worked example</b><p>${s.observation}</p></div>
 <b>Original test</b><p>${s.rule}</p>
 ${
   revealed
     ? `<small>${s.calls[call] ? 'Prediction · ' + s.calls[call] : 'Results revealed without a prediction'}</small><hr>
 <h3>${custom ? 'Your exploratory result' : 'What happened'}</h3><p>${result.summary}</p>
 ${custom ? `<small>Original result · ${compute(id, s.options[0]).summary}</small>` : ''}
 <div class="agent"><b>Indra · What the original test tells us</b><p>${s.idea}</p></div>
 <b>What would change this?</b><p>${s.next}</p>
 ${link('#' + s.onward, 'Next · ' + studies[s.onward].label + ' →', 'ix-tinted')}`
     : `<hr><h3>Your prediction</h3>${s.calls.map((c, i) => btn('call' + i, c, 'ix-tinted')).join('')}${btn('skip', 'Show later results', 'ix-plain')}`
 }
 </aside></div>
 <footer>These simulations have been examined before. The later dates illustrate a test within one snapshot. Independent replication remains open.</footer>`
  function inspect(i) {
    i = Math.max(0, Math.min(i, +$('date').max))
    v.index = i
    const r = rows[i],
      d = data.daily[i]
    $('point').value = $('date').value = i
    $('back').disabled = i === 0
    $('forward').disabled = i === +$('date').max
    renderDiagnostic(v, i, n)
    $('plot').innerHTML = plot(id, p, i, revealed)
    $('values').innerHTML =
      (i < n ? 'Calibration' : 'Later test') +
      ' · ' +
      r.date +
      '<br>' +
      (id === 'mean'
        ? `Mean · 12 cells ${fmt(d.coarse, 8)} K · 768 cells ${fmt(d.fine, 8)} K<br>Hot area · ${fmt(r.values[0])}% vs ${fmt(r.reference)}% · gap ${fmt(r.errors[0])} pp`
        : id === 'grid'
          ? `Hot area · ${p} cells ${fmt(r.values[[12, 48, 192].indexOf(p)])}% · 768 cells ${fmt(r.reference)}%<br>Gap ${fmt(series(id, p)[i])} pp · ${series(id, p)[i] <= 1 ? 'Within' : 'Outside'} 1 pp`
          : `Member 3 · ${fmt(r.r3, 5)} K · Member 2 · ${fmt(r.r2, 5)} K<br>Gap ${fmt(r.value, 5)} K${i >= n ? ' · Forecast ' + fmt(rows[i - p].value, 5) + ' K' : ''}`)
    if (fork) save()
  }
  inspect(v.index)
  $('plot').onclick = (e) => {
    const rect = $('plot').querySelector('svg').getBoundingClientRect()
    if (e.clientX < rect.left) return
    inspect(
      Math.floor(((e.clientX - rect.left) / rect.width) * (+$('date').max + 1)),
    )
  }
  $('point').onchange = $('date').oninput = (e) => inspect(+e.target.value)
  $('back').onclick = () => inspect(v.index - 1)
  $('forward').onclick = () => inspect(v.index + 1)
  if (!revealed) {
    const reveal = (call) => {
      v.call = call
      v.index = n
      refresh()
      $('app').querySelector('aside h3').scrollIntoView({ block: 'nearest' })
    }
    s.calls.forEach((_, i) => ($('call' + i).onclick = () => reveal(i)))
    $('skip').onclick = () => reveal(-1)
  } else
    $('standout').onclick = () => {
      const gaps = rows.map((r, i) =>
        id === 'mean'
          ? r.errors[0]
          : id === 'grid'
            ? r.errors[[12, 48, 192].indexOf(p)]
            : Math.abs(r.value),
      )
      inspect(gaps.indexOf(Math.max(...gaps.slice(n)), n))
    }
  if (fork) {
    $('param').value = p
    $('param').onchange = (e) => {
      v.param = +e.target.value
      v.call ??= -1
      refresh()
      $('param').focus({ preventScroll: true })
    }
    $('note').value = v.note || ''
    $('note').oninput = (e) => {
      v.note = e.target.value
      save()
      $('saved').textContent =
        (persistent ? 'Saved in this browser' : 'Session only') +
        ' · Notes stay local'
    }
  }
  $('forkBtn').onclick = () => {
    const f = {
      ...v,
      uid: crypto.randomUUID(),
      imported: false,
      call: call ?? -1,
    }
    forks.push(f)
    save()
    location.hash = 'fork/' + f.uid
  }
  $('shareBtn').onclick = () => share(v)
}
function download(name, type, content) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([content], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
function share(v) {
  const dialog = $('share')
  const s = v && studies[v.id]
  dialog.innerHTML = `<div class="stack"><div class="pair"><h2>${v ? 'Share this investigation' : 'Collaborate in Indra'}</h2>${btn('close', 'Close', 'ix-plain')}</div>
 ${
   v
     ? `<b>Send a copy</b><p>The HTML opens on this date and test setting. It includes the public gallery and results. Your notes, prediction and other forks stay here.</p>
 <div class="actions">${btn('copy', 'Download HTML', 'ix-tinted')}${btn('json', 'Evidence JSON')}</div>
 <hr><b>For another agent</b><p>Give your agent the JSON for your selected test. To verify the original ${s.source.toUpperCase()} study, download its workflow and run this in Indra’s prototype folder with Node 22.</p>
 <code>node indra.mjs workflow ${s.source}.md</code>
 <small>${v.id === 'mean' ? 'The ICON workflow verifies the grid study and daily file hash. The JSON includes the daily means for this comparison.' : 'The workflow replays the registered settings. Custom comparisons are separate.'}</small>
 <div class="row">${btn('md', 'Download workflow')}${link('https://github.com/a3fckx/indra', 'Source code ↗', 'ix-plain')}</div><hr>`
     : ''
 }
 ${
   sessionInfo
     ? (sessionInfo.canInvite
         ? '<b>Invite a collaborator</b><p>Open Workspaces and projects → Members and invites. New members can access the entire workspace. To share just this study, send a file instead.</p>'
         : '<small>Files include only this example. Your project and local notes stay separate.</small>') +
       link(deskUrl('chat'), 'Open workspace →', 'ix-tinted')
     : '<small>Sign in with your email to open a workspace or create a personal demo. Local forks stay in this browser.</small>' +
       link(signInUrl(v.id), 'Sign in to Indra →', 'ix-tinted')
 }</div>`
  $('close').onclick = () => dialog.close()
  if (v) {
    const { id, param, index } = v
    const artifact = data[s.source]
    $('json').onclick = () =>
      download(
        id + '.json',
        'application/json',
        JSON.stringify(
          {
            question: s.name,
            selectedDate: rowsFor(id)[index].date,
            parameter: s.parameter,
            value: param,
            unit: s.unit,
            originalRule: s.rule,
            exploratory: param !== s.options[0],
            comparison: compute(id, param),
            originalInterpretation: s.idea,
            proposedTest: s.next,
            registeredStudy: artifact.result,
            dailyMeansK: id === 'mean' ? data.daily : undefined,
            attribution:
              s.source === 'icon'
                ? 'MPI-M · K. H. Wieners, M. Giorgietta and S. Tibrewal · CC BY 4.0 · Derived diagnostics'
                : 'MPI-M and Deutscher Wetterdienst',
          },
          null,
          2,
        ),
      )
    $('md').onclick = () =>
      download(s.source + '.md', 'text/markdown', artifact.workflow)
    $('copy').onclick = async () => {
      let html
      try {
        if (mode === 'offline') html = document.documentElement.cloneNode(true)
        else {
          const res = await fetch('./discover-offline.txt')
          if (!res.ok) throw Error()
          html = new DOMParser().parseFromString(
            await res.text(),
            'text/html',
          ).documentElement
          if (!html.querySelector('#start')) throw Error()
        }
      } catch {
        $('copy').textContent = 'Offline copy unavailable · Retry'
        return
      }
      html.querySelector('main').replaceChildren()
      html.querySelector('#sections').replaceChildren()
      html.querySelector('#sections').removeAttribute('data-overflow-start')
      html.querySelector('#sections').removeAttribute('data-overflow-end')
      const modal = html.querySelector('dialog')
      modal.removeAttribute('open')
      modal.replaceChildren()
      html.querySelector('#start').textContent = JSON.stringify({
        id,
        param,
        index,
        call: -1,
        imported: true,
      })
      download(
        'indra-' + id + '.html',
        'text/html',
        '<!doctype html>\n' + html.outerHTML,
      )
    }
  }
  dialog.showModal()
}
function theme(value) {
  document.documentElement.dataset.theme = value === 'night' ? 'night' : 'paper'
  $('theme').textContent = value === 'night' ? 'Paper' : 'Night'
}
try {
  theme(localStorage.indraTheme)
} catch {
  theme('paper')
}
$('theme').onclick = () => {
  theme(document.documentElement.dataset.theme === 'night' ? 'paper' : 'night')
  try {
    localStorage.indraTheme = document.documentElement.dataset.theme
  } catch {}
}
const mode = document.body.dataset.mode
if (mode === 'public') $('workspace').removeAttribute('target')
const deskUrl = (path) => {
  const url = new URL('./', location.href)
  const project = sessionInfo?.project
  if (mode === 'workspace' && project) url.searchParams.set('project', project)
  url.hash = 'desk/' + path
  return url.href
}
const signInUrl = (study) =>
  Object.hasOwn(studies, study)
    ? 'https://indra.phi9.space/app/discover.html?study=' + study
    : 'https://indra.phi9.space/app/'
if (mode === 'workspace') {
  const url = new URL(location.href)
  const study = url.searchParams.get('study')
  if (Object.hasOwn(studies, study)) {
    url.searchParams.delete('study')
    url.hash = study
  }
  if (sessionInfo) {
    url.searchParams.set('project', sessionInfo.project)
    $('workspace').title = 'Open ' + sessionInfo.name
  }
  history.replaceState(null, '', url)
  $('workspace').href = deskUrl('chat')
  $('workspace').removeAttribute('target')
  $('workspace').textContent = 'Workspace'
}
const selectSection = createNavigation($('sections'))
const openStudies = new Map()
const sharedView = shared && { ...shared }
function navigate() {
  const route = location.hash.slice(1)
  const fork =
    route.startsWith('fork/') && forks.find((f) => f.uid === route.slice(5))
  if (mode !== 'workspace')
    $('workspace').href = signInUrl(fork?.id || route || sharedView?.id)
  let section = 'discover'
  if ((!route || route === 'shared') && sharedView) study(sharedView)
  else if (Object.hasOwn(studies, route)) {
    if (!openStudies.has(route))
      openStudies.set(route, {
        id: route,
        param: studies[route].options[0],
        index: 0,
      })
    study(openStudies.get(route))
  } else if (fork) {
    section = 'forks'
    study(fork, true)
  } else if (commonsRoute(route)) {
    section = route === 'profile' ? 'profile' : 'communities'
  } else {
    if (['forks', 'data'].includes(route)) section = route
    gallery(section)
  }
  selectSection(section, route || (sharedView ? 'shared' : 'discover'))
  window.scrollTo(0, 0)
}
window.addEventListener('hashchange', navigate)
navigate()
