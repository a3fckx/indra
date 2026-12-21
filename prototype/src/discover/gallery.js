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
  `<a class="${style}" href="${href}"${href.includes('#desk/') ? ' target="_top"' : ''}>${text}</a>`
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
function frevaFeature() {
  const workspace = mode === 'workspace'
  const open = (path, label) =>
    link(workspace ? deskUrl(path) : signInUrl() + '#desk/' + path,
      (workspace ? '' : 'Sign in to ') + label + ' →', 'ix-tinted')
  return `<section class="freva-feature" aria-labelledby="freva-heading">
  <div class="pair"><div>
  <span class="kicker">Live data · DKRZ Freva</span>
  <h2 id="freva-heading">How did global temperature change month by month?</h2>
  </div>${open('datasets/freva/era5', workspace ? 'Try ERA5' : 'try ERA5')}</div>
  <p>Start with ERA5 air temperature at 2 m for 2023. Review the filters in Data, then ask Indra to plot the monthly global means.</p>
  <details><summary>What’s new in Indra</summary>
  <div class="stack">
  <p>Browse eight public Freva projects. Indra can read supported monthly Waterpark grids and show where other archive files are stored.</p>
  <p>For live requests in Chat, enable Earth Science under Plugins → Installed. Your project also needs Python and public imports. Ask “Which plugin do I need for Freva?” to check your setup.</p>
  <p>Prefer to work locally? Download the Copernicus CDS example in Data to inspect GRIB with Earthkit. Retrieval requires your own CDS account and acceptance of the dataset terms.</p>
  <div class="row">${open('plugins', workspace ? 'Review plugins' : 'review plugins')}${open('datasets/copernicus', workspace ? 'CDS and Earthkit' : 'explore CDS and Earthkit')}</div>
  </div></details></section>`
}
function gallery(tab) {
  if (tab === 'data') return catalogue()
  const local = tab === 'forks'
  document.title = (local ? 'My forks' : 'Discover') + ' · Indra'
  const intro = local
    ? `<section class="stack"><h1 class="iv-h1">My forks</h1><p class="muted">Your local copies and test settings.</p></section>`
    : `<section class="hero"><span class="kicker">${sessionInfo ? textOnly(sessionInfo.name) + ' · ' + textOnly(sessionInfo.workspace) : 'Public examples · No sign-in needed'}</span><h1>Find your next question in past climate runs</h1>
 <p>Indra compares archived simulations, finds surprising patterns and helps you test competing explanations. Work from saved output without running a new simulation.</p>
 <div class="actions">${link('#mean', 'Explore hot area →', 'ix-primary')}${link('#data', 'Search ' + data.catalog.length + ' datasets', 'ix-plain')}</div>
 ${sessionInfo ? '' : `<div class="join-demo">${link(signInUrl(), 'Start a personal demo →', 'ix-tinted')}<small>Verify your email to save work. Invited? Sign in with the same email.</small></div>`}
 </section>`
  app.innerHTML =
    intro +
    (local ? '' : frevaFeature() + workedExample() + projectSearch()) +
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
const requestedTheme = new URLSearchParams(location.search).get('theme')
try {
  theme(requestedTheme || localStorage.indraTheme)
} catch {
  theme(requestedTheme || 'paper')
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
