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
