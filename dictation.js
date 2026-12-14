// Batch samples on the audio thread. Resample once, after recording stops.
class Capture extends AudioWorkletProcessor {
  buffer = new Float32Array(2048)
  offset = 0
  process(inputs) {
    const samples = inputs[0]?.[0]
    if (!samples) return true
    for (const sample of samples) {
      this.buffer[this.offset++] = sample
      if (this.offset === this.buffer.length) {
        this.port.postMessage(this.buffer)
        this.offset = 0
      }
    }
    return true
  }
}
registerProcessor('indra-capture', Capture)
