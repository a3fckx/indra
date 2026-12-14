import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { hash } from './science.mjs'
export const grants = Object.freeze({
  delta: 'icon.compare',
  cedar: 'icon.replay',
})
export const blocks = ['verdict', 'lineage', 'series', 'receipt']
export const exact = (o, fields) =>
  !!o &&
  typeof o === 'object' &&
  !Array.isArray(o) &&
  Object.keys(o).sort().join(',') === fields.split(' ').sort().join(',')
export function checked(test, message = 'Invalid federation record') {
  if (!test) throw Error(message)
}
export function skill(text) {
  const parts = text.split(/^---\s*$/m)
  checked(
    parts.length === 3 &&
      parts[0] === '' &&
      text.length < 4096 &&
      parts[2].trim().length > 10,
    'Invalid SKILL.md',
  )
  return { ...JSON.parse(parts[1]), instructions: parts[2].trim() }
}
export function validateCard(card, id) {
  checked(
    Object.hasOwn(grants, id) &&
      exact(card, 'id name title blocks skill') &&
      card.id === id,
  )
  const s = card.skill
  checked(
    exact(s, 'name version agent instructions') &&
      s.name === grants[id] &&
      /^\d+\.\d+\.\d+$/.test(s.version),
  )
  checked(
    [card.name, card.title, s.agent, s.instructions].every(
      (x) => typeof x === 'string' && x.length > 1 && x.length < 2048,
    ),
  )
  checked(
    Array.isArray(card.blocks) &&
      card.blocks.length > 0 &&
      new Set(card.blocks).size === card.blocks.length &&
      card.blocks.every((x) => blocks.includes(x)),
    'Unsupported screen block',
  )
  return { ...card, revision: hash(card) }
}
export function channel(id, key = readFileSync('/run/secrets/' + id)) {
  const mac = (kind, body) =>
    createHmac('sha256', key)
      .update(JSON.stringify([id, kind, body]))
      .digest()
  function sign(kind, data, nonce = randomUUID()) {
    const body = { nonce, at: Date.now(), data }
    return { ...body, tag: mac(kind, body).toString('hex') }
  }
  function verify(kind, msg, nonce) {
    checked(
      exact(msg, 'nonce at data tag') &&
        typeof msg.nonce === 'string' &&
        /^[a-f0-9-]{36}$/.test(msg.nonce) &&
        (!nonce || msg.nonce === nonce) &&
        Math.abs(msg.at - Date.now()) < 30000 &&
        /^[a-f0-9]{64}$/.test(msg.tag),
      'Invalid peer message',
    )
    const { tag, ...body } = msg
    checked(
      timingSafeEqual(mac(kind, body), Buffer.from(tag, 'hex')),
      'Unauthenticated peer',
    )
    return body.data
  }
  return { sign, verify }
}
export const preset = (runId) => {
  checked(['R1', 'R2'].includes(runId), 'Only public R1 and R2 are available')
  return {
    metric: runId === 'R1' ? 'mean' : 'area',
    threshold: 300,
    zoom: 0,
    window: 'both',
    tolerance: runId === 'R1' ? 0.001 : 1,
  }
}
