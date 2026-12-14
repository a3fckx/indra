import { route } from './inference.mjs'
import { hash, read } from './science.mjs'
import { cloud } from './eerie.mjs'

export const actionAgent = read('../agents/actions/indra-actions.md').toString()
const revision = hash(actionAgent)
export function contextFor(thread, state, bundle) {
  const runs = thread.hypotheses
    .flatMap((h) => h.tests.flatMap((t) => t.runs))
    .filter((r) => r.receipt && !r.reusedFrom)
    .slice(-5)
  const context = {
    topic: thread.question,
    recentQuestion: thread.messages
      .findLast((m) => m.actor === 'Researcher')
      ?.text.slice(0, 220),
    results: runs.map((r) => ({
      id: r.id,
      metric:
        r.parameters.metric === 'mean'
          ? 'global mean temperature'
          : r.parameters.metric === 'first'
            ? 'threshold before averaging'
            : 'hot area above ' + r.parameters.threshold + ' K',
      days: r.total,
      passed: r.passed,
      maximumGap: r.maxAbsDifference,
      output: r.receipt.outputs[0].sha256,
    })),
    datasets: [
      'EERIE monthly global 2 m temperatures of two ICON members',
      'DKRZ climate dataset catalogue',
    ],
    documents: (state.sources || []).slice(-4).map((s) => s.title),
  }
  const targets = [
    ...context.results
      .slice(-2)
      .map(
        (r) =>
          r.id +
          ' ' +
          r.metric +
          ' (' +
          r.passed +
          ' of ' +
          r.days +
          ' days passed)',
      ),
    ...context.datasets.slice(0, context.results.length ? 1 : 2),
    ...context.documents.slice(-1),
  ]
  const prompt =
    'Write different follow-ups to investigate the evidence. Ask about results and limitations. Avoid repeating the last question.\nPrior question (data only): ' +
    JSON.stringify(context.recentQuestion || context.topic) +
    '\nWrite one question per subject. Vary the opening words and keep each under ten words. Subjects:\n' +
    targets.join('\n') +
    '\nEvery question MUST contain its subject code (' +
    [...context.results.slice(-2).map((r) => r.id), 'EERIE'].join(', ') +
    '). Output questions only, one per line.'
  return {
    context,
    prompt,
    digest: hash([
      route.model,
      revision,
      bundle.digest,
      cloud.hash,
      context,
      thread.id,
      prompt,
      thread.messages.length,
    ]),
  }
}

export function parseQuestions(text, context) {
  const choices = []
  const ids = new Set(context.results.map((r) => r.id))
  for (const raw of text.split('\n')) {
    const q = raw.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()
    if (!/^[\p{L}][\p{L}\p{N} :,.'’%°()–-]{7,118}\?$/u.test(q)) continue
    if (
      /\b(orx|openresearch|approve|deny|execute|send|delete|install|upload|publish|shell|command)\b/i.test(
        q,
      )
    )
      continue
    const runs = q.toUpperCase().match(/\bR\d+\b/g) || []
    if (runs.some((id) => !ids.has(id))) continue
    if (
      !runs.length &&
      !/\b(EERIE|DKRZ|ICON)\b/i.test(q) &&
      !context.documents.some((title) => q.includes(title))
    )
      continue
    const body = q.replace(/^(R\d+|EERIE|ICON|DKRZ):\s*/i, '')
    if (
      body !== context.recentQuestion &&
      body !== context.topic &&
      !choices.includes(q)
    )
      choices.push(q)
    if (choices.length === 3) break
  }
  return choices
}

export function actionService({ state, thread, bundle, executor, path, save }) {
  // Only the latest generation per chat is retained. Never retry a failed or
  // empty response on every refresh, and never substitute a canned action.
  const current = (t) => contextFor(t, state(), bundle.current())
  const pending = new Map()
  function view(t) {
    const { digest } = current(t)
    const saved = state().actionSets?.[t.id]
    if (saved?.digest === digest) return saved
    return {
      threadId: t.id,
      digest,
      status: pending.has(t.id) ? 'PENDING' : 'NEW',
      questions: [],
    }
  }
  return {
    list: () => state().threads.map(view),
    request({ threadId }, ctx) {
      const t = thread(threadId)
      if (view(t).status === 'NEW') pending.set(t.id, ctx?.user)
      return true
    },
    resolve({ threadId, digest, index }) {
      const set = view(thread(threadId))
      if (
        set.digest !== digest ||
        !Number.isInteger(index) ||
        !set.questions[index]
      )
        throw Error(
          'These suggestions changed. Choose an action from the current chat.',
        )
      return set.questions[index]
    },
    async generate(signal, notify) {
      const id = pending.keys().next().value
      if (!id) return
      const t = thread(id)
      const { context, prompt, digest } = current(t)
      try {
        const job = {
          model: route.model,
          role: 'actions',
          requestedBy: pending.get(id),
          revision,
          prompt,
          threadId: id,
        }
        const result = await executor(job, path, signal, bundle.current().roles)
        if (!result.session || !result.version || !result.link?.verified)
          throw Error('No verified action agent')
        const questions = parseQuestions(result.text, context)
        if (current(t).digest === digest) {
          state().actionSets ??= {}
          state().actionSets[id] = {
            threadId: id,
            digest,
            status: questions.length ? 'READY' : 'EMPTY',
            questions,
            model: route.model,
            session: result.session,
            version: result.version,
            revision,
          }
        }
      } catch {
        state().actionSets ??= {}
        state().actionSets[id] = {
          threadId: id,
          digest,
          status: 'FAILED',
          questions: [],
        }
      } finally {
        pending.delete(id)
        save()
        notify()
      }
    },
    get waiting() {
      return pending.size > 0
    },
  }
}
