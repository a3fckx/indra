import { readFileSync } from 'node:fs'
import { registerStudy, runStudy } from './dsl/study.mjs'
import { experiment, register } from './experiment.mjs'

// Only the delimited, versioned data block is executable. Ignore prose, links,
// agent text and filenames. Each step selects an existing pinned calculation.
export function workflow(steps, filename = 'workflow.md') {
  return [
    '# Indra study workflow',
    '',
    'Run from the prototype directory with Node 22.',
    '',
    '    node indra.mjs workflow ' + filename,
    '',
    'Each step replays a registered retrospective test on its original inputs. The plan pins the code, criteria and data. Review any proposed next experiment separately.',
    '',
    '~~~indra',
    JSON.stringify({ version: 1, steps }, null, 2),
    '~~~',
    '',
  ].join('\n')
}
export function example() {
  return workflow(
    ['eerie', 'icon'].map((kind) => ({ kind, plan: register(kind).plan })),
  )
}
export function replayWorkflow(input) {
  const blocks = [
    ...input.replaceAll('\r\n', '\n').matchAll(/^~~~indra\n([\s\S]*?)\n~~~$/gm),
  ]
  if (blocks.length !== 1) throw Error('Expected one Indra workflow block')
  const { version, steps } = JSON.parse(blocks[0][1])
  if (
    version !== 1 ||
    !Array.isArray(steps) ||
    !steps.length ||
    steps.length > 16
  )
    throw Error('Choose 1–16 steps in workflow version 1')
  const specs = steps.map((step) => {
    const dsl = step.kind === 'dsl'
    const spec = dsl ? registerStudy(step.program) : register(step.kind)
    if (
      step.plan !== spec.plan ||
      Object.keys(step).some(
        (k) =>
          !['kind', 'plan', 'digest'].includes(k) && !(dsl && k === 'program'),
      )
    )
      throw Error('Workflow plan or fields changed')
    return spec
  })
  return specs.map(({ kind, plan }, i) => {
    const result =
      kind === 'dsl' ? runStudy(steps[i].program, plan) : experiment(kind)
    if (
      result.plan !== plan ||
      (Object.hasOwn(steps[i], 'digest') && steps[i].digest !== result.digest)
    )
      throw Error('Result mismatch in step ' + (i + 1))
    return result
  })
}
export function runFile(path) {
  const input = readFileSync(path, 'utf8')
  if (input.length > 2000000) throw Error('Workflow file too large')
  return replayWorkflow(input)
}
