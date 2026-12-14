// Shared by the notebook and the researcher. No I/O or host-language expressions.
// Each binding refers only to earlier values. Canonical names make cosmetic edits
// and alpha-renaming immaterial to plan identity and replay detection.
export const examples = {
  overlap: `tas = icon
coarse = mean tas z2
blocks = above coarse 300K
mapped = expand blocks z3
fine = above tas 300K
cells = compare mapped fine
gap = area_gap cells
changed = disagreement cells
test changed > 1% where gap <= 1pp`,
  mean: `tas = icon
coarse = icon.z0
a = global coarse
b = global tas
difference = abs_gap a b
test difference <= 0.001K`,
  members: `a = eerie.r3
b = eerie.r2
difference = abs_gap a b
test difference <= 0.3K`,
}

const sources = {
  'icon.z0': { type: 'Field', zoom: 0, unit: 'K', dataset: 'icon' },
  icon: { type: 'Field', zoom: 3, unit: 'K', dataset: 'icon' },
  'eerie.r2': { type: 'Series', unit: 'K', dataset: 'eerie' },
  'eerie.r3': { type: 'Series', unit: 'K', dataset: 'eerie' },
}
const arities = {
  mean: 2,
  above: 2,
  expand: 2,
  compare: 2,
  area_gap: 1,
  disagreement: 1,
  area: 1,
  global: 1,
  abs_gap: 2,
}
const aliases = {
  icon: 'tas',
  'icon.z0': 'stored',
  mean: 'coarse',
  above: 'hot',
  expand: 'mapped',
  compare: 'cells',
  area_gap: 'gap',
  disagreement: 'changed',
  global: 'average',
  area: 'share',
  abs_gap: 'difference',
}
const labels = {
  global: 'Global mean temperature',
  'eerie.r2': 'Member 2 temperature',
  'eerie.r3': 'Member 3 temperature',
  area: 'Area above threshold',
  area_gap: 'Absolute area gap',
  disagreement: 'Spatial disagreement',
  abs_gap: 'Absolute difference',
}
export function typeName(n) {
  return [
    n.type,
    n.zoom != null && 'z' + n.zoom,
    n.unit,
    n.dataset === 'icon' ? 'daily' : 'monthly',
  ]
    .filter(Boolean)
    .join(' · ')
}
export function compile(source) {
  if (typeof source !== 'string' || !source.trim() || source.length > 1100)
    throw Error('Enter a study of 1–1100 characters')
  const nodes = [],
    names = new Map(),
    lines = []
  let dataset, test, line
  function check(ok, msg) {
    if (!ok) throw Error('Line ' + line + ' · ' + msg)
  }
  function ref(name, type) {
    const n = names.get(name)
    check(n, 'Unknown binding ' + name)
    check(n.type === type, 'Expected ' + type + ', got ' + typeName(n))
    return n
  }
  function quantity(token, unit) {
    const match = /^(-?\d{1,6}(?:\.\d{1,6})?)(K|pp|%)$/.exec(token)
    check(match && match[2] === unit, 'Expected a number followed by ' + unit)
    const value = Number(match[1])
    check(
      Math.abs(value) <= (unit === 'K' ? 1000 : 100),
      'Quantity out of range',
    )
    return value
  }
  function predicate([name, op, token]) {
    const n = ref(name, 'Series')
    check(['<=', '>=', '<', '>'].includes(op), 'Use <, <=, > or >=')
    const limit = quantity(token, n.unit)
    return {
      name: n.name,
      op,
      limit,
      text: n.name + ' ' + op + ' ' + limit + n.unit,
    }
  }
  for (const [i, raw] of source.split('\n').entries()) {
    line = i + 1
    const code = raw.split('#')[0].trim()
    if (!code) continue
    check(!test, 'The test must be last')
    const tokens = code.split(/\s+/)
    if (tokens[0] === 'test') {
      check(
        tokens.length === 4 || (tokens.length === 8 && tokens[4] === 'where'),
        'Use test value <= limit [where value <= limit]',
      )
      const target = predicate(tokens.slice(1))
      const filter = tokens.length === 8 ? predicate(tokens.slice(5)) : null
      check(
        target.name !== filter?.name,
        'Use a different quantity for selection',
      )
      test = { target, filter }
      lines.push(
        'test ' + target.text + (filter ? ' where ' + filter.text : ''),
      )
      continue
    }
    const [id, equals, op, x, y] = tokens
    check(
      /^[a-z][a-z0-9_]{0,23}$/.test(id) && equals === '=',
      'Use name = operator arguments',
    )
    check(!names.has(id), 'Duplicate binding ' + id)
    check(nodes.length < 24, 'At most 24 operations')
    const input = Object.hasOwn(sources, op)
    check(input || Object.hasOwn(arities, op), 'Unknown operation ' + op)
    check(
      tokens.length === 3 + (input ? 0 : arities[op]),
      'Wrong argument count for ' + op,
    )
    const base = aliases[op] || op.replace('eerie.', '')
    const count = nodes.filter((n) => n.op === op).length
    const name = base + (count ? count + 1 : '')
    const n = { name, op, args: [], dataset, type: 'Series' }
    if (input) {
      Object.assign(n, sources[op])
      check(
        !dataset || dataset === n.dataset,
        'Cannot mix daily ICON and monthly EERIE',
      )
      dataset = n.dataset
    } else {
      const expected = {
        mean: 'Field',
        above: 'Field',
        global: 'Field',
        expand: 'Mask',
        area: 'Mask',
        compare: 'Mask',
        abs_gap: 'Series',
      }
      const a = ref(x, expected[op] || 'Comparison')
      n.args.push(a.name)
      if (op === 'mean' || op === 'expand') {
        check(/^z[0-3]$/.test(y), 'Choose z0 through z3')
        n.zoom = Number(y[1])
        check(
          op === 'mean' ? n.zoom < a.zoom : n.zoom > a.zoom,
          'Expected a ' + (op === 'mean' ? 'coarser' : 'finer') + ' grid',
        )
        n.type = a.type
        if (a.unit) n.unit = a.unit
        n.width = 4 ** Math.abs(n.zoom - a.zoom)
      } else if (op === 'above') {
        n.type = 'Mask'
        n.zoom = a.zoom
        n.threshold = quantity(y, a.unit)
      } else if (op === 'compare' || op === 'abs_gap') {
        const b = ref(y, a.type)
        check(
          a.zoom === b.zoom && a.unit === b.unit,
          'Align grids and units first',
        )
        check(a !== b, 'Use two different bindings')
        n.args.push(b.name)
        if (op === 'compare') {
          n.type = 'Comparison'
          n.zoom = a.zoom
        } else n.unit = a.unit === '%' ? 'pp' : a.unit
      } else n.unit = op === 'global' ? 'K' : op === 'area_gap' ? 'pp' : '%'
    }
    names.set(id, n)
    nodes.push(n)
    const literal = n.width
      ? ['z' + n.zoom]
      : n.threshold != null
        ? [n.threshold + 'K']
        : []
    lines.push([name, '=', op, ...n.args, ...literal].join(' '))
  }
  check(test, 'End with a test')
  const used = new Set([test.target.name, test.filter?.name])
  for (const n of [...nodes].reverse()) {
    check(used.has(n.name), 'Unused operation ' + n.op)
    n.args.forEach((k) => used.add(k))
  }
  const target = nodes.find((n) => n.name === test.target.name)
  const label = labels[target.op]
  const period = dataset === 'icon' ? '32 later days' : '72 later months'
  const selection = test.filter ? ' matching ' + test.filter.text : ''
  const rules = {
    observable:
      dataset === 'icon'
        ? 'ICON d3hp003 daily mean 2 m temperature, nested equal-area HEALPix cells.'
        : 'EERIE SSP2-4.5 monthly global mean temperature, members 2 and 3.',
    hypothesis:
      label +
      ' ' +
      test.target.op +
      ' ' +
      test.target.limit +
      target.unit +
      ' on every selected record.',
    decision:
      'Use the ' +
      period +
      selection +
      '. Require at least one selected record and every selected record to pass.',
  }
  const program = lines.join('\n')
  check(program.length <= 1100, 'Normalized study exceeds 1100 characters')
  return { program, dataset, nodes, test, rules, label, unit: target.unit }
}

// Turn a test of totals into a proposed test of location on the same masks.
// This is a deterministic rewrite. The investigator chooses whether to run it.
export function spatialFollowUp(study) {
  if (
    study.kind === 'icon' &&
    study.metrics.selected === 2 &&
    study.metrics.passes &&
    study.rules.threshold === 300 &&
    study.rules.tolerance === 1
  )
    return examples.overlap
  if (study.kind !== 'dsl' || study.test.filter || !study.metrics.passes) return
  const { target } = study.test
  const node = study.nodes.find((n) => n.name === target.name)
  if (
    node.op !== 'area_gap' ||
    !['<', '<='].includes(target.op) ||
    study.nodes.length >= 24
  )
    return
  const lines = study.program.split('\n').slice(0, -1)
  lines.push(
    'changed = disagreement ' + node.args[0],
    'test changed > ' + target.limit + '% where ' + target.text,
  )
  const source = lines.join('\n')
  if (source.length <= 1100) return compile(source).program
}
