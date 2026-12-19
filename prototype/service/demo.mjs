// Personal demos have no request quota. Turns still record the UTC day so
// usage can be reviewed later without blocking research.
export function demoLimit(
  sessions,
  login,
  day = new Date().toISOString().slice(0, 10),
) {
  return { day, limit: null, remaining: null }
}
export function reserveTurn(sessions, login) {
  return demoLimit(sessions, login).day
}
