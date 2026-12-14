// The Cloudflare listener has no fallback to the local or Tailscale identity.
import { createRemoteJWKSet, jwtVerify } from 'jose'

export function browserAccess(env, resolveKeys = createRemoteJWKSet) {
  const host = env.INDRA_WEB_HOST
  const team = env.INDRA_ACCESS_TEAM
  const audience = env.INDRA_ACCESS_AUD
  const workspace = env.INDRA_WEB_WORKSPACE
  if (!host && !team && !audience && !workspace) return null
  if (
    !/^[a-z0-9.-]+\.[a-z]+$/.test(host || '') ||
    !/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(team || '') ||
    !/^[a-f0-9]{64}$/.test(audience || '') ||
    !/^[a-f0-9-]{36}$/.test(workspace || '') ||
    !env.INDRA_OWNER
  )
    throw Error('Incomplete Indra browser access configuration')
  const issuer = 'https://' + team
  const origin = 'https://' + host
  const keys = resolveKeys(new URL('/cdn-cgi/access/certs', issuer))
  return {
    workspace,
    origin,
    async authenticate({ method, headers }) {
      if (
        headers.host !== host ||
        !['GET', 'POST'].includes(method) ||
        ((method === 'POST' || headers.origin !== undefined) &&
          headers.origin !== origin)
      )
        return null
      const token = headers['cf-access-jwt-assertion']
      if (typeof token !== 'string') return null
      try {
        const { payload } = await jwtVerify(token, keys, {
          issuer,
          audience,
          algorithms: ['RS256'],
          requiredClaims: ['exp', 'email', 'sub'],
        })
        if (
          typeof payload.email !== 'string' ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)
        )
          return null
        const login = payload.email.toLowerCase()
        if (login === env.INDRA_OWNER.toLowerCase()) return null
        return { login, workspace, expires: payload.exp }
      } catch {
        return null
      }
    },
  }
}
