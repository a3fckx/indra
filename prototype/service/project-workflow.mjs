import { randomUUID } from 'node:crypto'
import { hash } from './science.mjs'
import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { pythonFiles, zipFiles } from './climate/bundle.mjs'

// Keep the exact replay scripts and snapshots even across app upgrades.
// Identical files occupy space only once per project, under its Python limit.
function part(path, digest) {
  if (!/^[a-f0-9]{64}$/.test(digest)) throw Error('Invalid workflow file')
  return path + '.python/' + digest + '.part'
}
function loadPart(path, digest) {
  const bytes = readFileSync(part(path, digest))
  if (hash(bytes) !== digest) throw Error('Workflow file changed')
  return bytes
}
function saveParts(path, files) {
  const folder = path + '.python'
  const pending = new Map()
  let used = readdirSync(folder).reduce(
    (n, name) => n + statSync(folder + '/' + name).size,
    0,
  )
  for (const data of Object.values(files)) {
    const bytes = Buffer.from(data)
    const digest = hash(bytes)
    const file = part(path, digest)
    if (existsSync(file)) loadPart(path, digest)
    else if (!pending.has(file)) {
      used += bytes.length
      pending.set(file, bytes)
    }
  }
  if (used > 256 * 1024 * 1024)
    throw Error('The project has reached its Python storage limit.')
  for (const [file, bytes] of pending)
    writeFileSync(file, bytes, { flag: 'wx', mode: 0o600 })
  return hash(Buffer.from(files['workflow.json']))
}

// The agent can choose to package one result. The researcher, conversation
// and immutable run are resolved here, never from model-supplied arguments.
export function workflowSource(turns, thread, user, request) {
  const ids = [...new Set(request.toUpperCase().match(/\bA\d+\b/g) || [])]
  if (!user || ids.length > 1) return
  const source = turns.findLast(
    (t) =>
      t.threadId === thread &&
      (ids.length ? t.id === ids[0] : t.python || t.figure),
  )
  const run = source?.python ?? source?.figure?.render
  if (
    !run?.digest ||
    run.failed ||
    source.state !== 'COMPLETE' ||
    source.requestedBy !== user
  )
    return
  return { id: source.id, digest: run.digest }
}

export async function prepareWorkflow({
  path,
  job,
  input,
  turns,
  artifact,
  kernel,
  signal,
  check,
}) {
  const verify = () => {
    check()
    const selected = workflowSource(
      turns(),
      job.threadId,
      job.requestedBy,
      job.request,
    )
    if (input.id !== selected?.id || input.digest !== selected.digest)
      throw Error('The source changed. Choose a completed result in this chat.')
  }
  verify()
  const source = turns().find((t) => t.id === input.id)
  const record = artifact(input.id)
  if (record.error || hash(record) !== input.digest)
    throw Error('The saved run changed.')
  const { code, csv, files, output, images, dataset } = record
  const version = 'indra.workflow/1'
  const stop = (text) => ({ version, text })
  if (!output.trim() && !images.length)
    return stop(
      'This cell has no output to compare. Print the result or add a figure and run it again.',
    )
  const replay = await kernel(
    {
      key: hash([version, randomUUID()]),
      reset: true,
      disposable: true,
      code,
      files,
      csv: csv || undefined,
    },
    signal,
  )
  verify()
  if (replay.error)
    return stop(
      'The saved cell failed in a fresh session. Include any earlier setup and inputs in the cell, then run it again. No workflow was shared.',
    )
  if (replay.output !== output || hash(replay.images) !== hash(images))
    return stop(
      'The replay produced different text or figures. Check random seeds and dependencies on earlier cells. No workflow was shared.',
    )
  const workflow = {
    version,
    source: input.id,
    artifact: input.digest,
    plan: (source.python ?? source.figure.render).plan,
    title:
      source.python?.title ||
      source.figure?.title ||
      'Python analysis · ' + source.id,
    plots: images.length,
    files: Object.keys(files),
    image: replay.image,
    ...(record.domain &&
      dataset?.spec && {
        domain: record.domain,
        provider: dataset.provider,
        parameters: [...dataset.spec.point, ...dataset.spec.years],
      }),
  }
  const parts = pythonFiles(record, workflow)
  const digest = hash(Buffer.from(zipFiles(parts)))
  const manifest = saveParts(path, parts)
  return {
    version,
    workflow: { ...workflow, digest, manifest },
    text:
      'I replayed ' +
      source.id +
      ' in a fresh Python session and the saved output matched. Project members can now download it from Plugins → Shared. The link only works for people who already have access.',
  }
}

export function workflowDownload(db, path, id, digest) {
  const job = db.root.turns().find((t) => t.id === id && t.state === 'COMPLETE')
  if (!digest || job?.workflow?.digest !== digest)
    throw Error('Workflow unavailable')
  const manifest = loadPart(path, job.workflow.manifest)
  const { checksums } = JSON.parse(manifest)
  const files = Object.fromEntries(
    Object.entries(checksums).map(([name, sha]) => [name, loadPart(path, sha)]),
  )
  files['workflow.json'] = manifest
  const zip = Buffer.from(zipFiles(files))
  if (hash(zip) !== digest) throw Error('Workflow version changed')
  return zip
}
