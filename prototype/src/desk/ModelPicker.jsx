import React, { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { scoped } from '../scope.mjs'
import { PanelDialog } from './Widgets.jsx'

async function account(input, signal) {
  const response = await fetch(scoped('/model-account'), {
    signal,
    cache: 'no-store',
    redirect: 'error',
    ...(input
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        }
      : {}),
  })
  const result = await response.json()
  if (!response.ok) throw Error(result?.error || 'Model settings unavailable.')
  return result
}

export async function signOut() {
  try {
    await account({ action: 'signout' })
  } finally {
    location.assign('/cdn-cgi/access/logout')
  }
}

function Picker({ ctx, close }) {
  const dialog = useRef(null),
    secret = useRef(null)
  const [info, set] = useState(null)
  const [busy, lock] = useState(false)
  const [error, fail] = useState('')
  const [models, list] = useState([])
  const [id, select] = useState('')
  const [replace, change] = useState(false)
  const choice = info?.choice
  const connecting = replace || !choice?.connected
  useEffect(() => {
    const controller = new AbortController()
    account(null, controller.signal)
      .then((x) => {
        set(x)
        if (x.choice) {
          select(x.choice.model)
          list(x.models)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) fail('Could not load model settings.')
      })
    return () => controller.abort()
  }, [])
  function reset() {
    if (secret.current) secret.current.value = ''
    list([])
    select('')
    fail('')
    change(true)
  }
  async function submit(action) {
    if (busy) return
    lock(true)
    fail('')
    try {
      const x = await account({
        action,
        revision: info.revision,
        model: id,
        ...(['check', 'connect'].includes(action)
          ? { key: secret.current.value.trim() }
          : {}),
      })
      if (action === 'check') {
        list(x.models)
        select(
          x.models.some((m) => m.model === choice?.model)
            ? choice.model
            : x.models[0].model,
        )
      } else {
        if (secret.current) secret.current.value = ''
        await ctx.act(async () => {})
        close()
      }
    } catch (e) {
      fail(e.message)
    } finally {
      lock(false)
    }
  }
  return (
    <PanelDialog
      dialog={dialog}
      title="Choose a model"
      closeLabel="Close model settings"
      className="dk-models"
      onClose={close}
    >
      <p>{ctx.data.scope.user} · This project</p>
      {info && (
        <>
          <section>
            <small>Current model</small>
            <strong>{choice?.label || info.defaultLabel}</strong>
            {choice && !choice.connected && (
              <p role="status">
                Reconnect your key to continue with this model.
              </p>
            )}
            <p>
              {choice ? 'Personal account' : 'Project default'} · Background
              tasks and automatic suggestions use the project default.
            </p>
          </section>
          <section>
            <strong>
              {connecting ? 'Connect model account' : 'Model account'}
            </strong>
            <form
              autoComplete="off"
              onSubmit={(e) => {
                e.preventDefault()
                submit(
                  connecting ? (models.length ? 'connect' : 'check') : 'select',
                )
              }}
            >
              {connecting && (
                <>
                  <p>
                    Create a <strong>Models only</strong> personal key in your{' '}
                    <a
                      className="dk-link"
                      target="_blank"
                      rel="noreferrer"
                      href="https://opencode.ai/console"
                    >
                      model account ↗
                    </a>
                    . Add provider keys there under Providers.
                  </p>
                  <label>
                    Model account API key
                    <input
                      ref={secret}
                      type="password"
                      required
                      autoComplete="new-password"
                      spellCheck={false}
                      autoCapitalize="none"
                      disabled={busy}
                      maxLength={512}
                      placeholder="oc_sk_…"
                      onChange={() => {
                        list([])
                        select('')
                        fail('')
                      }}
                    />
                  </label>
                  <p>
                    Indra holds your Console key in memory until you disconnect,
                    sign out through Indra or the server restarts.
                  </p>
                </>
              )}
              {!!models.length && (
                <label>
                  Model
                  <select
                    value={id}
                    disabled={busy}
                    onChange={(e) => select(e.target.value)}
                  >
                    {models.map((m) => (
                      <option value={m.model} key={m.model}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <p>
                Chat and agent reviews send messages and selected evidence
                through Console. Your workspace billing applies.
              </p>
              <button
                type="submit"
                className="dk-new"
                disabled={busy || (!connecting && choice.model === id)}
              >
                {busy
                  ? 'Working…'
                  : !models.length
                    ? 'Load models'
                    : connecting
                      ? 'Use model'
                      : 'Switch model'}
              </button>
            </form>
            {!connecting && (
              <button
                type="button"
                className="dk-link"
                disabled={busy}
                onClick={() => reset()}
              >
                Change Console key
              </button>
            )}
          </section>
          {choice && (
            <section>
              <button
                type="button"
                className="dk-link"
                disabled={busy}
                onClick={() => submit('disconnect')}
              >
                Disconnect and use project default
              </button>
              <small>
                {info.defaultLabel} · Changing or disconnecting stops pending
                personal requests.
              </small>
            </section>
          )}
        </>
      )}
      {!info && !error && <p>Loading model settings…</p>}
      {error && (
        <p role="alert" className="dk-error">
          {error}
        </p>
      )}
    </PanelDialog>
  )
}
export function ModelPicker({ ctx }) {
  const [opened, toggle] = useState(false)
  if (!ctx.data.scope || ctx.preview) return null
  const runtime = ctx.data.runtime
  return (
    <>
      <button
        className="dk-model-trigger"
        type="button"
        aria-haspopup="dialog"
        aria-label={'Choose model · ' + runtime.model}
        onClick={() => toggle(true)}
      >
        {runtime.personal && !runtime.ready ? 'Reconnect model' : runtime.model}
        <ChevronDown size={15} />
      </button>
      {opened && (
        <Picker
          key={ctx.data.scope.active}
          ctx={ctx}
          close={() => toggle(false)}
        />
      )}
    </>
  )
}
