import { templateDocuments } from './dsl/library.mjs'
import { reviewDocuments } from './dsl/literature.mjs'
import { cloudDocs, cloudQuestion, datasets, cloud } from './eerie.mjs'
import { hash, read } from './science.mjs'
import { catalog } from './commons.mjs'
import { specialistVersion, tasksFor } from './specialists.mjs'

const stop = new Set(
  'a an and are as at be by can could did do does for from has have how i in is it me of on or our please show that the their this to us was we were what when where which why will with would you find search sources source cite tell about project evidence explain'.split(
    ' ',
  ),
)
const aliases = new Map([
  ['forecasts', 'forecast'],
  ['forecasting', 'forecast'],
  ['predictions', 'forecast'],
  ['prediction', 'forecast'],
  ['differences', 'difference'],
  ['anomalies', 'anomaly'],
  ['reproduced', 'replay'],
  ['reproduce', 'replay'],
  ['reproducibility', 'replay'],
  ['replicate', 'replay'],
  ['matched', 'match'],
  ['matching', 'match'],
  ['matches', 'match'],
  ['records', 'days'],
  ['day', 'days'],
  ['hottest', 'hot'],
  ['heat', 'hot'],
  ['hide', 'mask'],
  ['hides', 'mask'],
  ['hidden', 'mask'],
  ['discards', 'mask'],
  ['largest', 'maximum'],
  ['worst', 'maximum'],
  ['biggest', 'maximum'],
  ['start', 'starts'],
  ['tested', 'test'],
  ['assumptions', 'assumption'],
  ['temperatures', 'temperature'],
  ['failed', 'fail'],
  ['rejected', 'fail'],
  ['failure', 'fail'],
  ['fails', 'fail'],
  ['passed', 'pass'],
  ['coarser', 'coarse'],
  ['smaller', 'coarse'],
  ['coarsening', 'coarse'],
  ['averaged', 'average'],
  ['averaging', 'average'],
  ['cells', 'cell'],
  ['grids', 'grid'],
  ['experiments', 'experiment'],
  ['openresearch', 'orx'],
  ['references', 'reference'],
  ['readings', 'measurement'],
])
export const tokens = (text) =>
  (
    text
      .toLowerCase()
      .normalize('NFKC')
      .match(/\d{4}-\d{2}-\d{2}|\d+\.\d+|[\p{L}\p{N}]+/gu) || []
  )
    .filter((t) => !stop.has(t))
    .map((t) => aliases.get(t) ?? t)
const unique = (a) => [...new Set(a)]
const terms = (text) => unique(tokens(text))
const protocol = read('../../research/icon/README.md')
  .toString()
  .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
function chunks(body) {
  const sections = []
  for (const paragraph of body.trim().split(/\n\s*\n/)) {
    let rest = paragraph.trim()
    while (rest) {
      let end = rest.length
      if (end > 660) {
        const cut = rest.lastIndexOf(' ', 640)
        end = cut >= 340 ? cut : 640
      }
      sections.push(rest.slice(0, end))
      rest = rest.slice(end).trimStart()
    }
  }
  return sections
}
const isoDay = /^\d{4}-\d{2}-\d{2}$/
export function documents(state, runs, network, question = '') {
  const dates = new Set(terms(question).filter((t) => isoDay.test(t)))
  const docs = []
  const add = (id, agent, title, quote, metadata = {}) =>
    docs.push({
      id,
      agent,
      title,
      quote,
      digest: hash([id, quote]),
      ...metadata,
    })
  for (const r of runs.filter((r) => r.receipt && !r.reusedFrom)) {
    const p = r.parameters,
      mean = p.metric === 'mean'
    const unit = mean ? 'K' : 'percentage points'
    const worst = r.rows.reduce((a, b) => (a.gap >= b.gap ? a : b))
    const title =
      r.id +
      ' · ' +
      (mean
        ? 'Global mean temperature'
        : 'Hot area above ' + p.threshold + ' K')
    const receipt = {
      runId: r.id,
      output: r.receipt.outputs[0].sha256,
      plan: r.planDigest,
    }
    if (dates.size) {
      for (const row of r.rows.filter((x) => dates.has(x.date))) {
        const scale = mean ? ' K' : '%'
        const quote =
          title +
          ' on ' +
          row.date +
          '. Zoom ' +
          p.zoom +
          ' measured ' +
          row.measured +
          scale +
          ', compared with ' +
          row.reference +
          scale +
          ' at zoom 3. Gap ' +
          row.gap +
          ' ' +
          unit +
          ' against a tolerance of ' +
          p.tolerance +
          ' ' +
          unit +
          '. ' +
          (row.pass ? 'Within tolerance.' : 'Outside tolerance.')
        add(
          r.id + ':' + row.date,
          'evidence',
          title + ' · ' + row.date,
          quote,
          receipt,
        )
      }
      continue
    }
    add(
      r.id,
      'evidence',
      title,
      title +
        '. ' +
        (p.metric === 'first'
          ? 'Threshold before averaging. '
          : mean
            ? ''
            : 'Average before thresholding. ') +
        'The coarse grid at zoom ' +
        p.zoom +
        ' was compared to zoom 3. ' +
        r.passed +
        ' of ' +
        r.total +
        ' days passed at a tolerance of ' +
        p.tolerance +
        ' ' +
        (p.tolerance === 1 && !mean ? 'percentage point' : unit) +
        '. Largest gap ' +
        r.maxAbsDifference +
        ' ' +
        unit +
        ' on ' +
        worst.date +
        '. ' +
        (r.passed === r.total
          ? 'Within tolerance.'
          : 'Rejected for this sample.'),
      receipt,
    )
  }
  if (network.proof) {
    const p = network.proof
    add(
      'orx:R2',
      'orx',
      'OpenResearch · ORX replay of R2',
      'The recorded ORX replay matched ' +
        p.matched +
        ' R2 records. ' +
        p.passed +
        ' days passed the hot area tolerance. Matching the record reproduces the result, including a failed approximation. Largest gap ' +
        p.worst +
        ' percentage points. Experiment ' +
        p.experiment +
        ', run ' +
        p.run +
        ', commit ' +
        p.commit +
        '.',
      {
        runId: 'R2',
        output: p.script,
        check: 'orx_check',
        expected: {
          id: 'orx_check',
          replay: p.run,
          commit: p.commit,
          output: runs.find((r) => r.id === 'R2')?.receipt?.outputs[0].sha256,
          matched: p.matched,
          passed: p.passed,
          worst: p.worst,
        },
      },
    )
  }
  if (network.climateClaw)
    add(
      'climateclaw',
      'commons',
      'ClimateClaw · Freva client check',
      'The ClimateClaw client retrieved R1 and R2 through the local adapter and verified both output hashes. The full Freva chat workflow is unverified. Client revision ' +
        network.climateClaw.revision +
        '.',
    )
  for (const c of catalog())
    add(
      'hub:' + c.id,
      'commons',
      c.title,
      c.summary + ' Catalogue reference ' + c.repo + ' at ' + c.revision + '.',
    )
  for (const item of state.skills.filter(
    (x) => x.autoLoad && x.lastTest?.verdict === 'WITHIN_TOLERANCE',
  ))
    add(
      item.id,
      'librarian',
      'Reviewed skill · ' + item.description,
      item.trigger + ' · ' + item.lastTest.scope + ' · ' + item.lastTest.limits,
      { runId: item.runId },
    )
  function index(id, title, body, agent = 'librarian') {
    const sourceHash = hash(body)
    chunks(body).forEach((quote, i) =>
      add(id + ':' + (i + 1), agent, title + ' · §' + (i + 1), quote, {
        sourceHash,
      }),
    )
  }
  index('method', 'ICON protocol', protocol, 'evidence')
  for (const d of state.drafts || []) {
    const v = d.versions.at(-1)
    if (v) index(d.id + '-v' + v.number, d.title, v.text)
  }
  for (const note of state.journal || [])
    index(
      note.id,
      'Notebook · ' + note.id + ' · ' + note.text.slice(0, 64),
      note.text,
    )
  for (const turn of state.turns || []) {
    const s = turn.study
    if (!s?.artifact) continue
    const a = s.artifact
    const meta = {
      studyId: s.id,
      plan: a.plan,
      output: a.digest,
      url: a.citations[0].url,
    }
    add(
      s.id,
      'evidence',
      s.id +
        ' · ' +
        a.title +
        (a.kind === 'dsl'
          ? ' · ' + a.dataset.toUpperCase() + ' study'
          : a.kind === 'eerie'
            ? ' · Monthly temperature difference forecast and anomaly test'
            : ' · Grid resolution and hot area test'),
      a.finding + ' ' + a.caveat,
      meta,
    )
    add(
      s.id + ':plan',
      'evidence',
      s.id + ' · ' + a.kind.toUpperCase() + ' methods',
      a.rules.observable +
        ' ' +
        a.hypothesis +
        ' ' +
        a.rules.decision +
        (a.program ? ' ' + a.program : ''),
      meta,
    )
    if (a.kind === 'eerie')
      for (const r of a.rows.filter((r) => r.split === 'test' && r.flag))
        add(
          s.id + ':' + r.date,
          'evidence',
          s.id + ' · EERIE anomaly screen ' + r.date,
          'Simulated global monthly 2 m temperature, member 3 minus member 2, ' +
            r.value +
            ' K, robust score ' +
            r.z +
            '. ' +
            a.caveat,
          meta,
        )
    // Link each block to its complete, immutable row set in the notebook.
    const width = a.kind === 'eerie' ? 6 : 4
    for (let offset = 0; offset < a.rows.length; offset += width) {
      const rows = a.rows.slice(offset, offset + width)
      const title =
        s.id +
        ' · ' +
        a.kind.toUpperCase() +
        ' · ' +
        rows[0].split +
        ' · ' +
        rows[0].date +
        ' – ' +
        rows.at(-1).date
      const lines = rows.map((r) =>
        a.kind === 'dsl'
          ? r.date +
            ' ' +
            a.ylabel +
            ' ' +
            r.value +
            ' ' +
            a.unit +
            ' ' +
            (r.selected
              ? r.pass
                ? 'passed'
                : 'failed'
              : 'outside selection') +
            ' ' +
            JSON.stringify(r.trace)
          : a.kind === 'eerie'
            ? r.date + ' member 3 minus 2 = ' + r.value + ' K, robust z ' + r.z
            : r.date +
              ' zoom ' +
              a.metrics.selected +
              ' area ' +
              r.values[a.metrics.selected] +
              '%, reference ' +
              r.reference +
              '%, error ' +
              r.value +
              ' pp',
      )
      add(s.id + ':rows:' + offset, 'evidence', title, lines.join('\n'), meta)
    }
    const task = state.discussions?.find((t) => t.id === s.task)
    if (task)
      add(
        s.id + ':task',
        'librarian',
        s.id +
          (task.studyId ? ' · Hypothesis follow-up ' : ' · Replication task ') +
          task.id +
          (task.resolved ? ' · Closed' : ' · Open'),
        task.text,
        { ...meta, url: undefined },
      )
    for (const review of s.reviews || [])
      add(
        s.id + ':' + review.agent,
        'librarian',
        s.id +
          (review.agent === 'scientist'
            ? ' · Untested scientist hypothesis' +
              (s.ideaDecision?.pursue === false ? ' · Set aside' : '')
            : ' · Reviewer proposal for replication'),
        review.review,
        { ...meta, url: undefined },
      )
  }
  docs.push(...reviewDocuments(state), ...templateDocuments(state, question))
  for (const doc of state.sources || []) index(doc.id, doc.title, doc.body)
  return docs
}

// Learn a preference for a source family across distinct questions. One
// normalized question supplies at most one vote per family, even on retries.
export function preferences(votes = []) {
  const seen = new Map()
  for (const v of votes) seen.set(v.agent + ' ' + v.terms.join(' '), v)
  const stats = new Map()
  for (const { terms, agent, useful } of seen.values()) {
    for (const word of terms.filter((t) => t.length > 2 && !/\d/.test(t))) {
      const key = word + ' ' + agent
      const s = stats.get(key) ?? { word, agent, positive: 0, negative: 0 }
      s[useful ? 'positive' : 'negative']++
      stats.set(key, s)
    }
  }
  return [...stats.values()].filter(
    (x) => Math.abs(x.positive - x.negative) >= 2,
  )
}
export function rank(docs, question, votes = [], limit = 6) {
  const query = terms(question)
  if (!query.length || !docs.length) return []
  const rules = preferences(votes).filter((r) => query.includes(r.word))
  const index = docs.map((d) => tokens(d.title + ' ' + d.title + ' ' + d.quote))
  const avg = index.reduce((s, x) => s + x.length, 0) / docs.length
  const weights = query.map((q) =>
    Math.log(
      (docs.length + 1) / (index.filter((t) => t.includes(q)).length + 0.5),
    ),
  )
  const days = query.filter((t) => isoDay.test(t))
  const named = query.filter((q) => /^r\d+$/.test(q))
  const scored = docs
    .flatMap((doc, i) => {
      if (days.length && !days.some((day) => index[i].includes(day))) return []
      if (named.length && !named.some((id) => index[i].includes(id))) return []
      let score = 0
      const matched = []
      for (const [j, q] of query.entries()) {
        const freq = index[i].filter((t) => t === q).length
        if (!freq) continue
        matched.push(q)
        score +=
          (weights[j] * (freq * 2.2)) /
          (freq + 1.2 * (0.25 + (0.75 * index[i].length) / avg))
      }
      if (!matched.length) return []
      if (
        query.includes('orx') &&
        !index[i].includes('orx') &&
        !docs.some((d) => d.agent === 'orx') &&
        !query.includes('climateclaw')
      )
        return []
      if (
        query.includes('climateclaw') &&
        !index[i].includes('climateclaw') &&
        !docs.some((d) => d.id === 'climateclaw') &&
        !query.includes('orx')
      )
        return []
      if (doc.agent === 'orx' && !query.includes('orx')) return []
      if (named.includes(doc.id.toLowerCase())) score += 5
      if (query.includes('orx') && doc.agent === 'orx') score += 12
      if (query.includes('climateclaw') && doc.id === 'climateclaw') score += 12
      const applied = rules.filter((r) => r.agent === doc.agent)
      const bonus = applied.reduce(
        (s, r) => s + (r.positive - r.negative) / (r.positive + r.negative + 2),
        0,
      )
      const factor = 1 + Math.max(-0.35, Math.min(0.35, bonus * 0.6))
      return [
        { ...doc, matched, score: score * factor, adjusted: factor !== 1 },
      ]
    })
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
  const top = scored[0]?.score
  return scored
    .filter(
      (d) =>
        d.score >= top * 0.46 ||
        named.includes(d.id.toLowerCase()) ||
        (query.includes('climateclaw') && d.id === 'climateclaw'),
    )
    .slice(0, limit)
}
export function searchPlan(docs, question, votes, wholeProject = true) {
  let hits = rank(docs, question, votes)
  if (wholeProject && cloudQuestion(question)) {
    const extra = cloudDocs(question)
    const named = terms(question).filter((t) => /^r\d+$/.test(t))
    const context = hits.filter(
      (h) =>
        h.studyId ||
        named.includes(h.id.toLowerCase()) ||
        h.agent === 'librarian' ||
        h.agent === 'orx',
    )
    const primary = extra.map((d, i) => ({
      ...d,
      score: 25 - i * 4,
      matched: terms(question).filter((t) =>
        tokens(d.title + ' ' + d.quote).includes(t),
      ),
      adjusted: false,
    }))
    hits = [
      ...primary.slice(0, 1),
      ...context.slice(0, 2),
      ...primary.slice(1),
    ].slice(0, 6)
  }
  const plan = {
    question,
    orxRequest:
      wholeProject &&
      /\b(orx|openresearch)\b/i.test(question) &&
      !cloudQuestion(question) &&
      !terms(question).some((t) => /^r\d+$/.test(t) && t !== 'r2'),
    hits,
    version: specialistVersion,
    policy: hash(preferences(votes)),
  }
  const tasks = tasksFor(plan)
  plan.hits = hits.filter((h) => tasks.some((t) => t.agent === h.agent))
  return { ...plan, digest: hash(plan) }
}
function excerpt(hit, question) {
  if (hit.studyId) return hit.quote
  if (hit.agent === 'eerie')
    return hit.id.startsWith('dkrz:')
      ? hit.title + ' · ' + hit.quote
      : hit.quote
  if (hit.agent === 'orx') return hit.quote.split(' Experiment ')[0]
  if (hit.id === 'climateclaw') return hit.quote.split(' Client revision ')[0]
  if (hit.id.startsWith('hub:'))
    return hit.title + ' · ' + hit.quote.split(' Catalogue reference ')[0]
  if (hit.quote.length < 300) return hit.quote
  const words = terms(question)
  const sentences = hit.quote.split(/(?<=[.!?])\s+/)
  const scores = sentences.map(
    (t) => terms(t).filter((w) => words.includes(w)).length,
  )
  const start = scores.indexOf(Math.max(...scores))
  const extract = sentences.slice(start, start + 2).join(' ')
  return extract.length > 330 ? extract.slice(0, 310) + '…' : extract
}
export function answer(search, delegation) {
  const { hits } = search
  if (!hits.length)
    return {
      text: search.orxRequest
        ? 'No verified ORX replay is available for R2. A new local replay needs approval.'
        : 'I found no matching sources in this project. Add a source or try a different search.',
      orxRequest: search.orxRequest,
      citations: [],
    }
  const children = delegation?.children || []
  const selected = children
    .map((child) => hits[child.selected - 1])
    .filter(Boolean)
  // Numeric claims are rendered from verified records or exact document extracts.
  const chosen = unique([hits[0], ...selected, ...hits])
    .sort(
      (a, b) =>
        b.score * (selected.includes(b) ? 1.18 : 1) -
        a.score * (selected.includes(a) ? 1.18 : 1),
    )
    .slice(0, 3)
  const citations = chosen.map((h) => ({
    ...h,
    selected: selected.includes(h),
  }))
  const text = citations
    .map((h, i) => excerpt(h, search.question) + ' [' + (i + 1) + ']')
    .join('\n\n')
  const prefix =
    !search.study && children.length && !selected.length
      ? 'I found related passages, but no specialist selected a direct answer.\n\n'
      : ''
  return { text: prefix + text, citations }
}
export function library(state, runs, network) {
  const search = ({ question, sourceId }) => {
    if (!question.trim() || question.length > 1200)
      throw Error('Enter a question up to 1,200 characters.')
    const db = state()
    const docs = documents(db, runs(), network(), question)
    return searchPlan(
      sourceId ? docs.filter((d) => d.id.startsWith(sourceId + ':')) : docs,
      question,
      db.sourceVotes,
      !sourceId,
    )
  }
  const queries = {
    searchSources: search,
    datasets: ({ question }) => datasets(question.slice(0, 1200), 50),
    sourceLibrary: () => ({
      cloud,
      sources: (state().sources || []).map(({ id, title, digest }) => ({
        id,
        title,
        digest,
      })),
      rules: preferences(state().sourceVotes),
      reviews: state().sourceVotes?.length || 0,
    }),
  }
  const mutations = {
    addSource({ title, body }) {
      const db = state()
      db.sources ??= []
      if (
        !title.trim() ||
        title.length > 100 ||
        !body.trim() ||
        body.length > 40000 ||
        body.includes('\0')
      )
        throw Error('Use a title and up to 40,000 characters of text.')
      const digest = hash(body)
      const existing = db.sources.find((s) => s.digest === digest)
      if (existing) return existing.id
      const id = 'source-' + digest.slice(0, 16)
      db.sources.push({ id, title: title.trim(), body, digest })
      return id
    },
    rateSource({ turn, digest, useful }) {
      const db = state()
      const job = db.turns.find((j) => j.id === turn && j.state === 'COMPLETE')
      const hit = job?.report?.citations.find((h) => h.digest === digest)
      if (!hit) throw Error('Select a cited source')
      db.sourceVotes = (db.sourceVotes || []).filter(
        (v) => v.turn !== turn || v.agent !== hit.agent,
      )
      if (useful != null)
        db.sourceVotes.push({
          turn,
          digest,
          agent: hit.agent,
          terms: terms(job.request).sort(),
          useful,
        })
      for (const h of job.report.citations)
        if (h.agent === hit.agent) h.vote = h.digest === digest ? useful : null
      return preferences(db.sourceVotes)
    },
  }
  return { queries, mutations, search }
}
