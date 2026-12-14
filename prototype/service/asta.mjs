// Explicit, user-triggered public paper title lookup. No project context leaves the client.
export async function lookup(title) {
  if (typeof title !== 'string' || !title.trim() || title.length > 320)
    throw Error('Enter a paper title up to 320 characters.')
  const res = await fetch('https://asta-tools.allen.ai/mcp/v1', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    },
    signal: AbortSignal.timeout(30000),
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name: 'search_paper_by_title',
        arguments: { title: title.trim() },
      },
    }),
  })
  if (!res.ok) throw Error('Ai2 returned HTTP ' + res.status)
  const raw = await res.text()
  const reply = JSON.parse(
    raw
      .split('\n')
      .find((line) => line.startsWith('data: '))
      ?.slice(6) || raw,
  )
  const paper = reply.result?.structuredContent?.result
  if (!paper?.paperId || !paper.title)
    throw Error('No match returned. Check the title or try later.')
  return {
    title: paper.title,
    id: paper.paperId,
    url:
      'https://www.semanticscholar.org/paper/' +
      encodeURIComponent(paper.paperId),
  }
}
