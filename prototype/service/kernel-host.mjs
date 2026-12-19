// Imported only by the trusted host bridge. No Docker socket, bind mounts,
// credentials, caller-selected arguments or network in a Python container.
import { randomBytes } from 'node:crypto'
import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'

const docker =
  process.platform === 'darwin' ? '/opt/homebrew/bin/docker' : 'docker'
const handles = new Map()
const token = () => randomBytes(16).toString('hex')
const fail = 'Python stopped. Run the cell again in a fresh session.'
const settings = [
  '--rm',
  '--init',
  '--network=none',
  '--read-only',
  '--cap-drop=ALL',
  '--security-opt=no-new-privileges',
  '--user=65534:65534',
  '--memory=512m',
  '--memory-swap=512m',
  '--pids-limit=32',
  '--cpus=1',
  '--ulimit=nofile=256:256',
  '--ulimit=fsize=16777216:16777216',
  '--tmpfs=/tmp:rw,noexec,nosuid,nodev,size=64m,mode=1777',
  '--log-driver=none',
]

function stop(s, message = fail) {
  if (handles.get(s.key) !== s) return
  handles.delete(s.key)
  clearTimeout(s.timer)
  s.child.stdin.destroy()
  s.pending?.reject(Error(message))
  s.child.kill('SIGKILL')
  execFile(docker, ['rm', '-f', s.name], { timeout: 6000 }, () => {})
}
export function closeKernels() {
  for (const s of handles.values()) stop(s)
}

function start(key, image) {
  if (handles.size >= 5) {
    const idle = [...handles.values()]
      .filter((s) => !s.pending)
      .sort((a, b) => a.last - b.last)[0]
    if (!idle) throw Error('Python is busy. Try again shortly.')
    stop(idle)
  }
  const name = 'indra-cell-' + token()
  const child = spawn(
    docker,
    ['run', ...settings, '--name', name, '-i', image],
    { stdio: ['pipe', 'pipe', 'ignore'] },
  )
  const s = { name, key, image, child, id: token() }
  handles.set(key, s)
  child.stdin.on('error', () => stop(s))
  child.once('error', () => stop(s))
  child.once('close', () => stop(s))
  child.stdout.setEncoding('utf8')
  child.stdout.on('data', (chunk) => {
    const p = s.pending
    if (!p || (p.line += chunk).length > 1600000) return stop(s)
    if (!p.line.includes('\n')) return
    try {
      const { nonce, images, error, output, visual } = JSON.parse(p.line)
      if (
        p.nonce !== nonce ||
        !Array.isArray(images) ||
        images.length > 3 ||
        typeof error !== 'string' ||
        typeof output !== 'string' ||
        output.length > 6000 ||
        error.length > 1600
      )
        throw Error()
      for (const v of images) {
        if (typeof v !== 'string' || !/^iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(v))
          throw Error()
        const png = Buffer.from(v, 'base64')
        if (
          png.length < 32 ||
          png.readUInt32BE(16) > 4096 ||
          png.readUInt32BE(20) > 4096
        )
          throw Error()
      }
      clearTimeout(s.timer)
      s.pending = null
      s.last = Date.now()
      s.timer = setTimeout(() => stop(s), 600000).unref()
      // A kernel can only return known issue codes to the UI or the model.
      const codes = new Set([
        'empty',
        'no_values',
        'labels',
        'wide',
        'x_ticks',
        'y_ticks',
        'blank',
        'unavailable',
      ])
      const valid = (v) =>
        Array.isArray(v) &&
        v.length <= codes.size &&
        v.every((x) => codes.has(x))
      const reviewed =
        Array.isArray(visual) &&
        visual.length === images.length &&
        visual.every((r) => valid(r?.issues) && valid(r?.corrected))
      p.resolve({
        images,
        error,
        output,
        session: s.id,
        image,
        ...(reviewed
          ? {
              visual: visual.map(({ issues, corrected }) => ({
                issues,
                corrected,
              })),
            }
          : {}),
      })
    } catch {
      stop(s)
    }
  })
  return s
}

export async function executeCell(
  { key, code, files = {}, csv, reset, disposable },
  signal,
) {
  if (
    typeof key !== 'string' ||
    !/^[0-9a-f]{64}$/.test(key) ||
    typeof code !== 'string' ||
    !code.trim() ||
    code.length > 24000 ||
    !files ||
    typeof files !== 'object' ||
    Array.isArray(files) ||
    Object.keys(files).length > 6 ||
    (csv !== undefined &&
      (typeof csv !== 'string' || !Object.hasOwn(files, csv))) ||
    Object.entries(files).some(
      ([n, v]) =>
        !/^([a-zA-Z0-9_-]+\.csv|coast\.json)$/.test(n) || typeof v !== 'string',
    ) ||
    JSON.stringify(files).length > 2400000
  )
    throw Error('Invalid Python input.')
  const { stdout } = await promisify(execFile)(
    docker,
    ['image', 'inspect', 'indra-kernel:local', '--format', '{{.Id}}'],
    { timeout: 5000 },
  )
  const image = stdout.trim()
  if (!/^sha256:[a-f0-9]{64}$/.test(image))
    throw Error('Build the Python image first.')
  signal?.throwIfAborted()
  let s = handles.get(key)
  if (s?.pending) throw Error('A Python cell is already running.')
  if (s && (reset || s.image !== image)) {
    stop(s)
    s = null
  }
  s ??= start(key, image)
  const cancel = () => stop(s, 'Python cancelled.')
  signal?.addEventListener('abort', cancel, { once: true })
  try {
    return await new Promise((resolve, reject) => {
      const nonce = token()
      s.pending = { resolve, reject, nonce, line: '' }
      clearTimeout(s.timer)
      s.timer = setTimeout(
        () =>
          stop(
            s,
            'Python reached the 20 second limit. The session was cleared.',
          ),
        20000,
      )
      s.child.stdin.write(JSON.stringify({ code, files, csv, nonce }) + '\n')
    })
  } finally {
    signal?.removeEventListener('abort', cancel)
    if (disposable) stop(s)
  }
}
