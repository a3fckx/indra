import { LocalData } from './ResearchProfile.jsx'
import React, { useEffect, useState } from 'react'
import { Laptop, Download } from 'lucide-react'
import { locationOf } from './Project.jsx'

let offer
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    offer = e
    window.dispatchEvent(new Event('indra-install'))
  })
  window.addEventListener('appinstalled', () => {
    offer = null
    window.dispatchEvent(new Event('indra-install'))
  })
}
export function Device({ ctx }) {
  const { data } = ctx
  const [ready, set] = useState(!!offer)
  const [installed, installedNow] = useState(
    matchMedia('(display-mode: standalone)').matches || !!navigator.standalone,
  )
  useEffect(() => {
    const update = () => set(!!offer)
    const installed = () => installedNow(true)
    window.addEventListener('indra-install', update)
    window.addEventListener('appinstalled', installed)
    return () => {
      window.removeEventListener('indra-install', update)
      window.removeEventListener('appinstalled', installed)
    }
  }, [])
  const stream = ctx.stream
  const live = data.turns.some(
    (t) => t.id === stream?.id && t.state === 'RUNNING',
  )
  return (
    <section className="dk-box">
      <div className="dk-device">
        <h2>This device</h2>
        <Laptop />
      </div>
      <small>
        {data.myProfile.displayName || data.scope.user} ·{' '}
        {locationOf(data).label}
      </small>
      <div className="dk-device">
        <strong>{installed ? 'Indra app' : 'Browser client'}</strong>
        <span>{ctx.connected ? 'Connected' : 'Reconnecting'}</span>
      </div>
      <p>
        {ctx.connected
          ? 'Listening for chat, task and run updates.'
          : 'Waiting for the project connection.'}{' '}
        The Mac continues scheduled work when this window closes.
      </p>
      <LocalData />
      {live && (
        <div>
          <strong>Indra · {stream.stage}</strong>
          {stream.agents?.map((id) => (
            <div className="dk-device" key={id}>
              <span>{id}</span>
              <small>
                {stream.completed?.includes(id) ? 'Finished' : 'Working'}
              </small>
            </div>
          ))}
        </div>
      )}
      {!installed &&
        (ready ? (
          <button
            className="dk-link"
            onClick={async () => {
              const current = offer
              if (!current) return
              offer = null
              set(false)
              await current.prompt()
            }}
          >
            <Download />
            Install Indra
          </button>
        ) : (
          <details>
            <summary>Add Indra to this device</summary>
            <p>
              Use your browser’s Install app, Add to Home Screen or Add to Dock
              option when available. Sign in with your usual account.
            </p>
          </details>
        ))}
    </section>
  )
}
