import { readFileSync } from 'node:fs'
import { examples } from './language.mjs'
import { registerStudy, runStudy } from './study.mjs'
import { auditStudy } from './work.mjs'
import { workflow } from '../workflow.mjs'

export function studyCommand([action, file, pin, ...rest]) {
  if (action === 'team' && file && !rest.length) {
    const first = pin ? studyCommand(['run', file]) : null
    const a = studyCommand(['run', pin || file])
    return (async () => {
      const previous = first
        ? [{ id: 'input', artifact: first, work: await auditStudy(first) }]
        : []
      return {
        study: a.plan,
        finding: a.finding,
        work: await auditStudy(a, previous, {
          replayOf: first?.digest === a.digest ? 'input' : null,
        }),
      }
    })()
  }
  if (action === 'examples' && !file) return examples
  if (!['check', 'run', 'workflow'].includes(action) || !file || rest.length)
    throw Error(
      'Use dsl team <study> [next study], dsl examples or dsl check|run|workflow <example, file or -> [plan digest]',
    )
  const source = Object.hasOwn(examples, file)
    ? examples[file]
    : readFileSync(file === '-' ? 0 : file, 'utf8')
  const spec = registerStudy(source)
  if (pin !== undefined && pin !== spec.plan) throw Error('Study plan changed')
  if (action === 'check') return spec
  const result = runStudy(spec.program, spec.plan)
  if (action === 'run') return result
  const { kind, program, plan, digest } = result
  return workflow([{ kind, program, plan, digest }])
}
