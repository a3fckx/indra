// Shared with the composer so researchers can see precisely what leaves Indra.
export function publicIntent(value) {
  const query = value
    .trim()
    .replace(/^(?:(?:can|could|would) you |please )+/i, '')
  const m = query.match(
    /^(?:find|search(?: for)?|look up|show(?: me)?|list)\s+(?:(?:public|published|research|scientific|journal|academic|available|open)\s+)*((?:papers?|literature|articles?|datasets?|data sets?)(?:\s+(?:and|&)\s+(?:papers?|literature|articles?|datasets?|data sets?))?)\s+(?:on|for|about|related to|covering|matching)\s+(.+?)\s*[?.!]?$/i,
  )
  if (!m) return
  const terms = m[2].trim()
  if (
    terms.length < 2 ||
    terms.length > 180 ||
    /[@/\\:=;]|\b(?:my|our|private|project|uploaded|attached|internal|secret|credential|password|token|A\d+|I\d+|source-\w+)\b|\.(?:csv|nc|json|txt|pdf|xlsx)\b/i.test(
      terms,
    )
  )
    return
  const indexes = []
  if (/paper|literature|article/i.test(m[1])) indexes.push('Crossref')
  if (/data/i.test(m[1])) indexes.push('DataCite')
  return { terms, indexes }
}
