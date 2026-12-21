import { gemsMetadata } from './gems.mjs'
import { projectMetadata, publicProjects } from './earth/freva.mjs'

// Only public project and Waterpark queries. No account credentials or free-form
// user text can enter an upstream URL. Share concurrent calls and expire them.
export function publicRuns(load, now = Date.now) {
  const projectsApi = load ?? projectMetadata
  const simulationsApi = load ?? gemsMetadata
  const cache = new Map()
  function cached(key, query) {
    const prev = cache.get(key)
    if (prev && prev.until > now()) return prev.promise
    const promise = query().catch((e) => {
      cache.delete(key)
      throw e
    })
    cache.set(key, { promise, until: now() + 15 * 60 * 1000 })
    return promise
  }
  const facets = (a, limit = 500) =>
    (a || [])
      .filter(
        (e) =>
          typeof e.value === 'string' &&
          /^[\w.-]{1,96}$/.test(e.value) &&
          Number.isSafeInteger(e.count) &&
          e.count > 0,
      )
      .slice(0, limit)
  return async (run = '', projects = false) => {
    if (projects) {
      const index = await cached('projects/', async () => {
        const { facets: f } = await projectsApi(
          {},
          { flavour: 'freva', signal: AbortSignal.timeout(12000) },
        )
        const runs = facets(f.project).filter((p) =>
          publicProjects.includes(p.value),
        )
        if (!runs.length) throw Error('Invalid public project catalogue')
        return {
          runs,
          checked: now(),
          total: runs.reduce((sum, p) => sum + p.count, 0),
        }
      })
      if (!run) return index
      if (!index.runs.some((p) => p.value === run))
        throw Error('Unknown public project')
      return cached('projects/' + run, async () => {
        const { facets: f, total } = await projectsApi(
          { project: run },
          { flavour: 'freva', signal: AbortSignal.timeout(12000) },
        )
        if (!f.project?.some((p) => p.value === run && p.count === total))
          throw Error('Project filter unavailable')
        return {
          run,
          total,
          checked: now(),
          experiments: facets(f.experiment),
          models: facets(f.model, 1000),
          frequencies: facets(f.time_frequency),
          variables: facets(f.variable, 5000),
        }
      })
    }
    const index = await cached('', async () => {
      const { facets: f, total } = await simulationsApi(
        { project: 'waterpark' },
        { signal: AbortSignal.timeout(12000) },
      )
      if (
        !f.project?.some((e) => e.value === 'waterpark' && e.count === total) ||
        !f.simulation_id?.length
      )
        throw Error('Invalid public catalogue')
      return {
        total,
        checked: now(),
        runs: facets(f.simulation_id),
        experiments: facets(f.experiment_id),
      }
    })
    if (!run) return index
    if (!index.runs.some((e) => e.value === run))
      throw Error('Unknown public simulation')
    return cached(run, async () => {
      const { facets: f, total } = await simulationsApi(
        { project: 'waterpark', simulation_id: run },
        { signal: AbortSignal.timeout(12000) },
      )
      if (!f.simulation_id?.some((e) => e.value === run && e.count === total))
        throw Error('Simulation filter unavailable')
      return {
        run,
        total,
        checked: now(),
        experiments: facets(f.experiment_id),
        models: facets(f.source_id),
        frequencies: facets(f.frequency),
        variables: facets(f.variable_id),
      }
    })
  }
}
