import { hash, version, source, now, evaluate } from './science.mjs'

const normalized = (p) => [
  p.metric,
  p.zoom,
  p.metric === 'mean' ? null : p.threshold,
  p.window,
  p.tolerance,
]
export const digest = (p) =>
  hash([
    'local.indra.healpix@1.0.0',
    source,
    version,
    process.version,
    normalized(p),
  ])
const listed = [
  ['ClimateClaw', 'ASSISTANT'],
  ['ClimSight', 'ASSISTANT'],
  ['ClimAgent', 'ASSISTANT'],
  ['HydroAgent', 'ASSISTANT'],
  ['ESGF / CMIP', 'DATASET'],
  ['PANGAEA', 'DATASET'],
  ['ESMValTool', 'DIAGNOSTIC'],
  ['Freva', 'DIAGNOSTIC'],
  ['easy.gems', 'KNOWLEDGE'],
  ['AIFS', 'MODEL'],
  ['Aurora', 'MODEL'],
  ['GraphCast', 'MODEL'],
  ['NeuralGCM', 'MODEL'],
  ['OlmoEarth', 'MODEL'],
  ['GenCast', 'MODEL'],
  ['FengWu', 'MODEL'],
  ['cBottle', 'MODEL'],
  ['Institutional HPC', 'COMPUTE'],
  ['BLABLADOR', 'MODEL'],
]
function finding(r) {
  const p = r.parameters,
    unit = p.metric === 'mean' ? 'K' : 'percentage points'
  const op =
    p.metric === 'mean'
      ? 'Global mean temperature'
      : (p.metric === 'first'
          ? 'Threshold before averaging'
          : 'Threshold after averaging') +
        ' above ' +
        p.threshold +
        ' K'
  return {
    id: 'F' + r.id.slice(1),
    revision: 1,
    claim:
      op +
      ' at zoom ' +
      p.zoom +
      ' met the ' +
      p.tolerance +
      ' ' +
      unit +
      ' tolerance on ' +
      r.passed +
      ' of ' +
      r.total +
      ' records.',
    scope:
      'ICON d3hp003 · ' +
      r.rows[0].date +
      ' to ' +
      r.rows.at(-1).date +
      (p.window === 'both' ? ' (two windows)' : ''),
    limits: r.evidence[0].limits,
    status: 'CURRENT',
    evidence: r.evidence,
    history: [],
    links: r.reusedFrom
      ? [{ relation: 'DERIVED_FROM', target: r.reusedFrom }]
      : r.replays
        ? [{ relation: 'REPLAYS', target: r.replays }]
        : [],
  }
}

export function knowledge(state, runs, run) {
  const finished = () => runs().filter((r) => r.receipt && !r.reusedFrom)
  const prior = ({ planDigest }) => {
    const target = runs().find((r) => r.planDigest === planDigest)
    if (!target) return []
    return finished()
      .filter(
        (r) =>
          r.parameters.metric === target.parameters.metric &&
          r.receipt.software.code_sha256 === version &&
          r.receipt.inputs[0].sha256 === source,
      )
      .map((r) => {
        const differences = [
          'metric',
          'zoom',
          'threshold',
          'window',
          'tolerance',
        ].filter(
          (k, i) =>
            normalized(r.parameters)[i] !== normalized(target.parameters)[i],
        )
        if (digest(r.parameters) !== r.planDigest) differences.push('runtime')
        return { run: r, exact: !differences.length, differences }
      })
      .sort((a, b) => a.differences.length - b.differences.length)
  }
  const findings = ({ query = '', first = 20 }) =>
    finished()
      .map(finding)
      .filter((f) =>
        JSON.stringify(f).toLowerCase().includes(query.toLowerCase()),
      )
      .slice(-first)
      .reverse()
  const skills = ({ query = '', first = 50 } = {}) =>
    state()
      .skills.filter((s) =>
        s.description.toLowerCase().includes(query.toLowerCase()),
      )
      .slice(0, first)
  const connectors = ({ kind, status } = {}) =>
    [
      ...['DATASET', 'DIAGNOSTIC'].map((k, i) => ({
        id: i ? 'local.indra.healpix' : 'local.indra.icon',
        kind: k,
        transport: 'ADAPTER',
        status: 'CONNECTED',
        defaultPermission: i ? 'ask-before-write' : 'read',
        fiveAnswers: i
          ? [
              'Grid comparison',
              'Local GraphQL',
              'All inputs',
              'Hashed comparison',
              'Workspace permission',
            ]
          : [
              'Simulated temperature',
              'Local snapshot',
              'Original files',
              '38 input hashes',
              'CC BY 4.0',
            ],
      })),
      ...listed.map(([id, kind]) => ({
        id,
        kind,
        transport: kind === 'ASSISTANT' ? 'A2A' : 'ADAPTER',
        status: 'LISTED',
        fiveAnswers: Array(5).fill('[provider to fill]'),
        defaultPermission: 'none',
      })),
    ].filter(
      (c) => (!kind || c.kind === kind) && (!status || c.status === status),
    )
  const proposals = ({ state: filter } = {}) =>
    state().proposals.filter((p) => !filter || p.state === filter)
  const project = ({ id }) =>
    id !== 'pilot'
      ? null
      : {
          id,
          name: 'Indra pilot',
          instructions:
            'Compare the pinned ICON fields. Keep all computation local. Review each new plan.',
          knowledge: [],
          members: ['Researcher', 'ICON analyst'],
          connectors: connectors({ status: 'CONNECTED' }),
          skills: skills(),
          investigations: state().threads,
        }
  function review(id, approved, reason) {
    const item = state().proposals.find((p) => p.id === id)
    if (item?.state !== 'AWAITING_REVIEW')
      throw Error('A successful replay must precede review')
    const skill = state().skills.find((s) => s.id === item.skill)
    item.state = approved ? 'PROMOTED' : 'REJECTED'
    item.decidedBy = 'Local reviewer'
    item.reason = reason
    skill.autoLoad = approved
    return item
  }
  const mutations = {
    ask({ question, sources }) {
      const q = question.toLowerCase(),
        allowed = sources.includes('evidence')
      const hits = allowed
        ? finished().filter((r) =>
            /threshold|above|hot|area/.test(q)
              ? r.parameters.metric !== 'mean'
              : /temperature|mean|grid|icon/.test(q),
          )
        : []
      const wroteFindings = hits.slice(-6).map(finding)
      return {
        id: hash([question, sources, now()]),
        question,
        text:
          wroteFindings
            .map((f, i) => f.claim + ' [' + (i + 1) + ']')
            .join(' ') ||
          'No matching local evidence. Try “mean temperature” or “hot area”.',
        citations: hits.slice(-6).map((r) => r.id),
        wroteFindings,
        reused: hits
          .slice(-6)
          .map((run) => ({ run, exact: true, differences: [] })),
      }
    },
    saveSkillFromArtifact({ artifactId, name, trigger }) {
      const r = run(artifactId)
      if (!r.receipt || !name.trim() || !trigger.trim())
        throw Error('Choose a completed run, name and trigger')
      const id = 'S' + (state().skills.length + 1)
      const skill = {
        id,
        description: name,
        trigger,
        version: '1.0.0',
        files: r.outputs,
        reference: r.outputs[0],
        sharing: 'private',
        autoLoad: false,
        runId: r.id,
      }
      state().skills.push(skill)
      state().proposals.push({
        id: 'proposal-' + id,
        skill: id,
        kind: 'SKILL_VERSION',
        proposedBy: 'local user',
        summary: name,
        basedOn: [r.id],
        state: 'PROPOSED',
      })
      return skill
    },
    testSkill({ skillId }) {
      const skill = state().skills.find((s) => s.id === skillId)
      const item = state().proposals.find((p) => p.skill === skillId)
      if (!skill || !['PROPOSED', 'PARKED'].includes(item.state))
        throw Error('Only draft skills can be tested')
      const r = run(skill.runId),
        out = evaluate(r.parameters)
      const ok = hash(out) === skill.reference.sha256
      skill.lastTest = {
        id: 'check-' + skill.id,
        runId: r.id,
        verdict: ok ? 'WITHIN_TOLERANCE' : 'INVALID',
        scope: 'Replay of ' + out.total + ' rows',
        limits: 'Replay checks reproducibility only.',
        report: r.outputs[0],
      }
      item.test = skill.lastTest
      item.state = ok ? 'AWAITING_REVIEW' : 'PARKED'
      return skill.lastTest
    },
    promote: ({ proposalId }) => review(proposalId, true),
    reject: ({ proposalId, reason }) => review(proposalId, false, reason),
    connect() {
      throw Error(
        'Directory entries are references only. External connections are disabled.',
      )
    },
  }
  return {
    queries: { prior, findings, skills, connectors, project, proposals },
    mutations,
  }
}
