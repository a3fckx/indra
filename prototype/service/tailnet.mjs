// For Tailscale Serve only. Keep this listener separate from the local CLI.
export function tailnetAccess(env) {
  const host = env.INDRA_TAILNET_HOST
  const login = env.INDRA_TAILNET_LOGIN
  const port = Number(env.INDRA_TAILNET_PORT)
  if (!host && !login && !env.INDRA_TAILNET_PORT) return null
  if (
    !login?.trim() ||
    !host ||
    !/^[a-z0-9.-]+\.ts\.net(:[0-9]+)?$/.test(host) ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    env.INDRA_DOCKER === '1'
  )
    throw Error(
      'Expected a native Tailscale Serve host, login and loopback port',
    )
  function authenticated({ headers, method }) {
    return (
      headers.host === host &&
      headers['x-forwarded-proto'] === 'https' &&
      /^[^\s@]+@[^\s@]+$/.test(headers['tailscale-user-login']) &&
      ((method === 'GET' && headers.origin === undefined) ||
        headers.origin === 'https://' + host)
    )
  }
  return {
    port,
    allows(req) {
      return authenticated(req) && req.headers['tailscale-user-login'] === login
    },
    authenticated,
  }
}
