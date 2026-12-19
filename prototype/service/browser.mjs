// Only these packaged study assets are anonymous. All other browser traffic
// must go through the signed Access application and workspace permissions.
const gallery = new Map([
  ['/', 'discover-public.html'],
  ['/discover.html', 'discover-public.html'],
  ['/discover.js', 'discover.js'],
  ['/discover-offline.txt', 'discover-offline.txt'],
  ['/discover-geist.woff2', 'discover-geist.woff2'],
  ['/discover-geist-mono.woff2', 'discover-geist-mono.woff2'],
  ['/discover-newsreader.woff2', 'discover-newsreader.woff2'],
  ['/indra.svg', 'indra.svg'],
])

export function browserListener({
  web,
  registry,
  syncProjects,
  initializeProfile,
  serve,
  asset,
  seats,
}) {
  return async (req, res) => {
    const reply = (status, body, type = 'text/plain', headers = {}) => {
      res.writeHead(status, {
        'Content-Type': type,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'same-origin',
        'Content-Security-Policy':
          "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; frame-src 'self' https://huggingface.co/datasets/tdiggelm/climate_fever/embed/ https://major-tom-climate-globe.static.hf.space; base-uri 'none'; form-action 'self'",
        'Cross-Origin-Resource-Policy': 'same-origin',
        ...headers,
      })
      res.end(req.method === 'HEAD' ? undefined : body)
    }
    const redirect = (location) =>
      reply(303, '', 'text/plain', { Location: location })
    const page = (file, status = 200) => {
      const { data, type } = asset(file)
      return reply(status, data, type)
    }
    try {
      const url = new URL(req.url, web.origin)
      if (url.origin !== web.origin || req.headers.host !== url.host)
        return reply(403, 'Invalid host')
      const path = url.pathname
      if (['GET', 'HEAD'].includes(req.method)) {
        if (path === '/app') return redirect('/app/' + url.search)
        // Preserve existing invitation links, including browser-side hashes.
        if (
          (path === '/' || path === '/discover.html') &&
          (url.searchParams.has('project') || url.searchParams.has('study'))
        )
          return redirect('/app' + path + url.search)
        if (gallery.has(path)) return page(gallery.get(path))
      }
      if (!path.startsWith('/app/') || path.startsWith('/app//'))
        return reply(404, 'Not found')
      const guest = await web.authenticate(req)
      if (!guest) return reply(403, 'Sign in to Indra to continue.')
      if (path === '/app/signup' && req.method === 'POST') {
        if (
          !seats ||
          req.headers.origin !== web.origin ||
          req.headers['content-type'] !== 'application/x-www-form-urlencoded'
        )
          return reply(403, 'Use the demo registration page.')
        let body = ''
        for await (const part of req) {
          body += part
          if (body.length > 256) return reply(413, 'Form too large')
        }
        const form = new URLSearchParams(body)
        const focus = form.get('focus') ?? 'auto',
          purpose = form.get('purpose') ?? 'plot'
        if (
          form.get('accept') !== 'demo' ||
          [...form.keys()].some(
            (k) =>
              !['accept', 'focus', 'purpose', 'orcid'].includes(k) ||
              form.getAll(k).length !== 1,
          ) ||
          !['auto', 'rain', 'map', 'icon', 'gems'].includes(focus) ||
          !['plot', 'paper'].includes(purpose) ||
          guest.expires <= Date.now() / 1000
        )
          return reply(403, 'Please sign in again.')
        if (!registry.view(guest.login, undefined, guest.workspace)) {
          if (!registry.registerDemo(guest.login, guest.workspace, seats))
            return page('unavailable.html', 403)
          syncProjects()
          const project = registry.view(
            guest.login,
            undefined,
            guest.workspace,
          ).active
          await initializeProfile?.(guest.login, project, {
            focus,
            purpose,
            orcid: form.get('orcid')?.trim() || '',
          })
        }
        return redirect('/app/')
      }
      if (
        seats &&
        req.method === 'GET' &&
        ['/app/', '/app/discover.html'].includes(path) &&
        !registry.view(guest.login, undefined, guest.workspace)
      ) {
        if (!registry.canRegister(guest.login, guest.workspace, seats))
          return page('unavailable.html', 403)
        return page('signup.html')
      }
      req.url = path.slice('/app'.length) + url.search
      return serve(req, res, false, guest)
    } catch {
      return reply(500, 'Indra could not open this page. Please try again.')
    }
  }
}
