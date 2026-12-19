import { DataIssue } from '../climate/acquire.mjs'
import { hash } from '../science.mjs'

export function requireData(
  test,
  message = 'The provider returned an unsupported data layout. No values were substituted.',
) {
  if (!test) throw new DataIssue(message)
}

export function identifier(value) {
  requireData(
    typeof value === 'string' &&
      /^[A-Za-z0-9][A-Za-z0-9._-]{0,249}$/.test(value),
  )
  return value
}

// Created for one foreground request. URLs are constructed only by the adapters.
// Track every response that contributed to a selection, including the index.
export function transport(fetcher, signal, check) {
  let bytes = 0,
    requests = 0
  const sources = []
  async function get(url, limit = 2_000_000) {
    check()
    requireData(
      ++requests <= 30,
      'Narrow the selection to fewer remote chunks.',
    )
    const abort = AbortSignal.any([signal, AbortSignal.timeout(25000)])
    try {
      const res = await fetcher(new URL(url), {
        signal: abort,
        credentials: 'omit',
        redirect: 'error',
      })
      if (res.status !== 200 || res.redirected) {
        await res.body?.cancel()
        throw new DataIssue(
          new URL(url).hostname +
            ' did not return this public selection (HTTP ' +
            res.status +
            ').',
        )
      }
      const parts = []
      let n = 0
      for await (const part of res.body) {
        check()
        n += part.byteLength
        bytes += part.byteLength
        requireData(
          n <= limit && bytes <= 32_000_000,
          'The selection exceeds the remote data budget. Narrow the scope.',
        )
        parts.push(part)
      }
      check()
      const data = Buffer.concat(parts)
      sources.push({ url, bytes: n, sha256: hash(data) })
      return data
    } catch (e) {
      signal.throwIfAborted()
      check()
      if (e instanceof DataIssue) throw e
      throw new DataIssue(
        'Could not read a complete public response from ' +
          new URL(url).hostname +
          '.',
      )
    }
  }
  async function json(url, limit) {
    const raw = await get(url, limit)
    try {
      return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw))
    } catch {
      throw new DataIssue('The public service did not return readable JSON.')
    }
  }
  return { get, json, sources }
}
