import React, { useRef, useEffect, useState } from 'react'
import { Mic, Square, LoaderCircle } from 'lucide-react'
import { CloseButton } from './Widgets.jsx'
import { scoped } from '../scope.mjs'
import { pcm16 } from './voice.mjs'

function release(r) {
  clearTimeout(r.timer)
  r.mic?.getTracks().forEach((t) => t.stop())
  r.node?.disconnect()
  if (r.audio?.state && r.audio.state !== 'closed')
    r.audio.close().catch(() => {})
}

export function useDictation(key, type, field) {
  const current = useRef(null)
  const [phase, set] = useState('')
  const [error, fail] = useState('')
  const cancel = () => {
    const r = current.current
    if (r) {
      current.current = null
      r.abort.abort()
      release(r)
    }
    set('')
    fail('')
  }
  useEffect(() => {
    const hide = () => {
      if (document.hidden) cancel()
    }
    const keydown = (e) => {
      if (e.key === 'Escape') cancel()
    }
    document.addEventListener('visibilitychange', hide)
    document.addEventListener('keydown', keydown)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      document.removeEventListener('keydown', keydown)
      cancel()
    }
  }, [key])
  async function finish(r) {
    if (!r || current.current !== r || r.sent) return
    r.sent = true
    release(r)
    set('Transcribing on the Mac…')
    try {
      const pcm = pcm16(r.chunks, r.audio.sampleRate)
      if (pcm.byteLength < 8000) throw Error('Record a longer phrase.')
      const response = await fetch(scoped('/dictate'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: pcm,
        signal: r.abort.signal,
      })
      if (!response.ok)
        throw Error('Dictation is unavailable. Try again shortly.')
      const { text } = await response.json()
      if (current.current !== r) return
      if (!text) throw Error('No speech detected. Try again.')
      if ((field.current?.value.length || 0) + text.length + 1 > 1200)
        throw Error('Message too long. Try a shorter phrase.')
      type((old) => [old.trimEnd(), text].filter(Boolean).join(' '))
      field.current?.focus()
    } catch (e) {
      if (current.current === r) fail(e.message)
    } finally {
      if (current.current === r) {
        current.current = null
        set('')
      }
    }
  }
  async function start() {
    if (current.current) return
    fail('')
    const r = { abort: new AbortController(), chunks: [] }
    current.current = r
    set('Connecting microphone…')
    try {
      if (
        !navigator.mediaDevices?.getUserMedia ||
        !window.AudioContext ||
        !window.AudioWorkletNode
      )
        throw Error('unsupported')
      r.audio = new AudioContext()
      await r.audio.resume()
      if (current.current !== r) return
      r.mic = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1 },
      })
      if (current.current !== r) return release(r)
      await r.audio.audioWorklet.addModule('./dictation.js')
      if (current.current !== r) return
      r.node = new AudioWorkletNode(r.audio, 'indra-capture')
      r.node.port.onmessage = (e) => {
        if (!r.sent && current.current === r) r.chunks.push(e.data)
      }
      r.audio.createMediaStreamSource(r.mic).connect(r.node)
      // The worklet writes no samples to its output, so the mic never echoes.
      r.node.connect(r.audio.destination)
      r.timer = setTimeout(() => finish(r), 30000)
      set('Listening · up to 30 seconds')
    } catch (e) {
      if (current.current !== r) return
      cancel()
      fail(
        e.name === 'NotAllowedError'
          ? 'Allow microphone access to dictate.'
          : 'Microphone unavailable. Try keyboard dictation.',
      )
    }
  }
  const listening = phase.startsWith('Listening')
  const label = listening ? 'Stop dictation' : 'Dictate message'
  return {
    active: !!phase,
    notice: (phase || error) && (
      <div className="dk-recording" role="status">
        <span>{phase || error}</span>
        <CloseButton
          aria-label={phase ? 'Cancel dictation' : 'Dismiss dictation error'}
          onClick={cancel}
        />
      </div>
    ),
    button: (
      <button
        type="button"
        className="dk-icon dk-mic"
        aria-label={label}
        aria-pressed={listening}
        title={listening ? label : 'Dictate on the Mac, then review and send'}
        disabled={!!phase && !listening}
        onClick={() => (listening ? finish(current.current) : start())}
      >
        {listening ? (
          <Square fill="currentColor" />
        ) : phase ? (
          <LoaderCircle />
        ) : (
          <Mic />
        )}
      </button>
    ),
  }
}
