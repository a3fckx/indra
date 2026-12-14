// The ledger is the accepted turns in each personal project. Reservations
// and the workspace save run synchronously, including across browser tabs.
// Count failed or cancelled requests too. Reusing a request key costs nothing.
export function demoLimit(
  sessions,
  login,
  day = new Date().toISOString().slice(0, 10),
) {
  const limit = 10
  let used = 0,
    total = 0
  for (const { db, demo } of sessions.values()) {
    if (!demo) continue
    for (const turn of db.root.turns()) {
      if (turn.demoDay !== day) continue
      total++
      if (demo === login) used++
    }
  }
  return {
    day,
    limit,
    remaining: Math.max(0, Math.min(limit - used, 100 - total)),
  }
}
export function reserveTurn(sessions, login) {
  const { day, remaining } = demoLimit(sessions, login)
  if (!remaining)
    throw Error('Daily demo limit reached. Try again after midnight UTC.')
  return day
}
