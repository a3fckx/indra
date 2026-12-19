import { registerStudy, runStudy } from '../../service/dsl/study.mjs'
import { examples } from '../../service/dsl/language.mjs'
import { readFileSync } from 'node:fs'
import { experiment } from '../../service/experiment.mjs'
import { workflow } from '../../service/workflow.mjs'
const read = (path, enc = 'utf8') =>
  readFileSync(new URL(path, import.meta.url), enc)
const root = '../../../'
const { catalog, plan, guide, at, catalogueHash } = JSON.parse(
  read('../../service/dkrz.json'),
)
const assets = {
  comparisons: [299, 299.25, 299.5].map((k) => {
    const source = examples.overlap
      .replace('z2', 'z1')
      .replaceAll('300K', k + 'K')
    const { plan } = registerStudy(source)
    const { metrics } = runStudy(source, plan)
    return { k, plan, source, ...metrics }
  }),
  catalog,
  provider: plan.provider,
  loaded: plan.ids,
  guide,
  at,
  catalogueHash,
}
for (const kind of ['icon', 'eerie']) {
  const result = experiment(kind)
  const { plan, digest } = result
  assets[kind] = {
    result,
    workflow: workflow([{ kind, plan, digest }], kind + '.md'),
  }
}
// experiment('icon') verifies both hashes before we include either input.
assets.cells = read('../../service/icon.f32', 'base64')
const csv = read(root + 'research/icon/daily.csv')
assets.daily = csv
  .trim()
  .split('\n')
  .slice(1)
  .map((line, i) => {
    const [, record, date, coarse, fine, error] = line.split(',')
    if (
      assets.icon.result.rows[i].date !== date.slice(0, 10) ||
      +record !== assets.icon.result.rows[i].record
    )
      throw Error('Date mismatch')
    return {
      date: date.slice(0, 10),
      coarse: +coarse,
      fine: +fine,
      error: +error,
    }
  })
const fontFiles = {}
const fonts = ['Geist', 'Geist Mono', 'Newsreader']
  .map((name) => {
    const slug = name.toLowerCase().replace(' ', '-')
    const file = read(
      root +
        'prototype/node_modules/@fontsource-variable/' +
        slug +
        '/files/' +
        slug +
        '-latin-wght-normal.woff2',
      'base64',
    )
    fontFiles[slug] = file
    return (
      '@font-face{font-family:"' +
      name +
      '";src:url(data:font/woff2;base64,' +
      file +
      ');font-weight:100 900}'
    )
  })
  .join('\n')
const components = read(root + 'design/components.css').replace(
  /^@import.*\n/,
  '',
)
const logo = read(root + 'prototype/public/indra.svg').replaceAll(
  '#264F6E',
  'currentColor',
)
const art = read(root + 'design/illustrations/garden-hero.svg', 'base64')
const licenses = ['geist', 'geist-mono', 'newsreader']
  .map((n) =>
    read(
      root + 'prototype/node_modules/@fontsource-variable/' + n + '/LICENSE',
    ),
  )
  .join('\n')
const js = ['navigation', 'commons', 'climate', 'gallery']
  .map((name) => read(name + '.js'))
  .join('\n')
export function discoverPage(mode = 'offline') {
  const offline = mode === 'offline'
  let typefaces = fonts
  if (!offline)
    for (const [name, file] of Object.entries(fontFiles))
      typefaces = typefaces.replace(
        'data:font/woff2;base64,' + file,
        './discover-' + name + '.woff2',
      )
  return `<!doctype html>
<html lang="en" data-theme="paper"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Discover · Indra</title>
<style>${typefaces}\n${read(root + 'design/tokens.css')}\n${components}\n${read('gallery.css')}\n.hero{--art:url(data:image/svg+xml;base64,${art})}</style></head>
<body class="in-root" data-mode="${mode}"><header><div class="iv-bar"><a href="#discover" class="brand">${logo}Indra</a><nav class="iv-tabs primary-tabs" id="sections" aria-label="Indra"></nav>
<button type="button" class="ix-plain" id="theme">Night</button>
<a class="ix-ghost" id="workspace" href="https://indra.phi9.space/app/" target="_blank" rel="noopener noreferrer">Sign in ↗</a>
</div></header>
<main id="app" class="iv-body"></main><dialog id="share"></dialog>
<script id="snapshot" type="application/json">${JSON.stringify(assets).replaceAll('<', '\\u003c')}</script>
<script id="session" type="application/json">null</script>
<script id="start" type="application/json">null</script>
${offline ? '<script>' + js + '</script>' : '<script src="./discover.js"></script>'}
<!-- Buzz navigation license\n${read('licenses/buzz-app.txt')} -->\n<!-- Font licenses\n${licenses} -->
</body></html>`
}
function accessPage(hasProject) {
  const title = hasProject
    ? 'This project is unavailable'
    : 'You need an invitation'
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Indra</title>
<style>${read(root + 'design/tokens.css')}
${components}
${read('gallery.css')}</style></head>
<body class="in-root"><main class="iv-body entry stack">
<span class="brand">${logo}Indra</span><span class="kicker">Signed in</span>
<h1 class="iv-h1">${title}</h1>
<p>${hasProject ? 'Choose a project you can access, or ask the person who shared this link to check your invitation.' : 'Ask a workspace member to invite the email you signed in with. Once they add you, try again.'}</p>
<div class="actions">${hasProject ? '<a class="ix-primary" href="/app/">Open my workspace</a>' : '<a class="ix-primary" href="">Try again</a>'}
<a class="ix-plain" href="https://a3fckx.github.io/indra/">Explore public examples ↗</a></div>
<hr><small>Using a different email? <a href="/cdn-cgi/access/logout">Sign out</a> of all apps in this Cloudflare Access account, then reopen your invitation.</small>
</main></body></html>`
}
function registrationPage(available) {
  const title = available
    ? 'Start your personal demo'
    : 'Demo access is unavailable'
  return `<!doctype html>
<html lang="en" data-theme="paper"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Indra</title>
<style>${read(root + 'design/tokens.css')}
${components}
${read('gallery.css')}</style></head>
<body class="in-root"><main class="iv-body entry stack">
<a class="brand" href="/">${logo}Indra</a><span class="kicker">Email verified</span>
<h1 class="iv-h1">${title}</h1>
${
  available
    ? `<p>Explore the ICON example, ask questions about past runs and save your own projects. You can make up to 10 research requests a day while shared capacity lasts.</p>
<p>Other visitors cannot see your work. The host and their AI assistant can review chats and feedback. Model providers process requests. Keep sensitive data out of this demo.</p>
<form method="post" class="stack" action="/app/signup">
<label>Research interest
<select name="focus"><option value="auto">Explore the examples</option><option value="rain">Rainfall by latitude</option><option value="icon">ICON simulations</option><option value="map">ERA5 temperature maps</option><option value="gems">NextGEMS daily temperature</option></select></label>
<label>First output
<select name="purpose"><option value="plot">A figure</option><option value="paper">A figure and paper draft</option></select></label>
<label>ORCID iD (optional)
<input name="orcid" placeholder="0000-0000-0000-000X" maxlength="100" autocomplete="off"></label>
<small>Enter an iD to fetch up to three public works from ORCID for review. Only confirmed papers are saved. You can link GEMS separately after signup.</small>
<button type="submit" class="ix-primary" name="accept" value="demo">Create my demo →</button></form>`
    : '<p>New places may be full or your demo may be paused. Contact the host for access.</p>'
}
<a href="/">Explore public studies</a>
<hr><small>Expecting a shared project? Use the email on your invitation. <a href="/cdn-cgi/access/logout">Sign out</a> of all apps in this Cloudflare Access account to switch email.</small>
</main></body></html>`
}
export function discoverBuild() {
  let preview = false
  return {
    name: 'indra-climate-discovery',
    apply: 'build',
    configResolved(config) {
      preview = config.build.outDir === 'dist-preview'
    },
    generateBundle() {
      const emit = (fileName, source) =>
        this.emitFile({ type: 'asset', fileName, source })
      emit('discover.html', discoverPage(preview ? 'preview' : 'workspace'))
      if (!preview) {
        emit('discover-public.html', discoverPage('public'))
        emit('signup.html', registrationPage(true))
        emit('unavailable.html', registrationPage(false))
        emit('invite.html', accessPage(false))
        emit('choose-project.html', accessPage(true))
      }
      emit('discover.js', js)
      emit('discover-offline.txt', discoverPage())
      for (const [name, file] of Object.entries(fontFiles))
        emit('discover-' + name + '.woff2', Buffer.from(file, 'base64'))
    },
  }
}
