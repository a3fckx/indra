// Average each input interval to 16 kHz. Cap both duration and amplitude.
export function pcm16(chunks, rate) {
  const count = chunks.reduce((n, c) => n + c.length, 0)
  const input = new Float32Array(count)
  let cursor = 0
  for (const c of chunks) {
    input.set(c, cursor)
    cursor += c.length
  }
  const step = rate / 16000
  const out = new DataView(
    new ArrayBuffer(Math.min(480000, Math.floor(count / step)) * 2),
  )
  for (let i = 0; i < out.byteLength / 2; i++) {
    const start = Math.floor(i * step),
      end = Math.max(start + 1, Math.floor((i + 1) * step))
    let sum = 0
    for (let j = start; j < end; j++) sum += input[j]
    out.setInt16(
      i * 2,
      Math.round(32767 * Math.max(-1, Math.min(1, sum / (end - start)))),
      true,
    )
  }
  return out.buffer
}
