const project =
  typeof window === 'undefined'
    ? process.env.INDRA_PROJECT
    : new URLSearchParams(location.search).get('project')
const mount =
  typeof window !== 'undefined' && location.pathname.startsWith('/app/')
    ? '/app'
    : ''
export const scoped = (path) =>
  (path.startsWith('/') ? mount : '') +
  path +
  (project ? '?project=' + encodeURIComponent(project) : '')
export async function directory(input) {
  const response = await fetch(
    scoped('/directory'),
    input
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        }
      : {},
  )
  const result = await response.json()
  if (!response.ok) throw Error(result.error || result)
  return result
}
