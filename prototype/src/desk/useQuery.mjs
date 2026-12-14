import { useEffect, useState } from 'react'
import { gql } from '../client.mjs'
import { scoped } from '../scope.mjs'

// Read-only panels can pass null to pause. A different project, search or
// revision immediately drops the preceding result, even during a debounce.
export function useQuery(query, variables = {}, { delay = 0, revision } = {}) {
  const [result, set] = useState(null)
  const params = JSON.stringify(variables)
  const key = JSON.stringify([scoped('/graphql'), query, params, revision])
  useEffect(() => {
    if (!query) {
      set(null)
      return
    }
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      try {
        const data = await gql(query, JSON.parse(params), signal)
        if (!signal.aborted) set({ key, data })
      } catch (e) {
        if (!signal.aborted) set({ key, error: e.message })
      }
    }
    const timer = setTimeout(load, delay)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [key, query, params, delay])
  return result?.key === key ? result : {}
}
