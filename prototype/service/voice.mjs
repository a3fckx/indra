// Only 16 kHz mono signed little-endian PCM crosses this interface. The Mac
// builds its own WAV header and pipes audio into Whisper without a recording file.
import { execFile } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const pcmType = 'application/octet-stream'
export async function readAudio(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 960000) throw Error('Dictation is limited to 30 seconds.')
    chunks.push(chunk)
  }
  if (size < 8000 || size % 2) throw Error('Record a longer phrase.')
  return Buffer.concat(chunks)
}

export function wave(pcm) {
  const h = Buffer.alloc(44)
  h.write('RIFF')
  h.writeUInt32LE(36 + pcm.length, 4)
  h.write('WAVEfmt ', 8)
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20)
  h.writeUInt16LE(1, 22)
  h.writeUInt32LE(16000, 24)
  h.writeUInt32LE(32000, 28)
  h.writeUInt16LE(2, 32)
  h.writeUInt16LE(16, 34)
  h.write('data', 36)
  h.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([h, pcm])
}

let working = false
export async function transcribe(pcm, signal) {
  if (working) throw Error('Dictation is busy. Try again shortly.')
  let peak = 0
  for (let i = 0; i < pcm.length; i += 2)
    peak = Math.max(peak, Math.abs(pcm.readInt16LE(i)))
  if (peak < 160) return ''
  working = true
  try {
    const model = join(homedir(), '.local/share/indra/flash/ggml-base.bin')
    return await new Promise((resolve, reject) => {
      const child = execFile(
        '/opt/homebrew/bin/whisper-cli',
        [
          '-m',
          model,
          '-l',
          'auto',
          '-np',
          '-nt',
          '-otxt',
          '-of',
          '-',
          '-f',
          '-',
        ],
        { timeout: 25000, signal, maxBuffer: 32000 },
        (err, out) =>
          err
            ? reject(Error('Local dictation is unavailable.'))
            : resolve(out.trim().replace(/\s+/g, ' ')),
      )
      child.stdin.on('error', () => reject(Error('Dictation stopped.')))
      child.stdin.end(wave(pcm))
    })
  } finally {
    working = false
  }
}

export async function dictate(pcm, signal) {
  if (process.env.INDRA_DOCKER !== '1') return transcribe(pcm, signal)
  const key = readFileSync('/run/secrets/flash', 'utf8').trim()
  const response = await fetch('http://host.docker.internal:4336/dictate', {
    method: 'POST',
    redirect: 'error',
    signal,
    headers: { authorization: 'Bearer ' + key, 'content-type': pcmType },
    body: pcm,
  })
  if (!response.ok)
    throw Error('Local dictation is unavailable. Try again shortly.')
  return (await response.json()).text
}
