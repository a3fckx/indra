import React, { useRef, useState } from 'react'
import {
  Check,
  ChevronsUpDown,
  FolderOpen,
  Layers,
  Plus,
  Users,
  X,
} from 'lucide-react'
import { directory } from '../scope.mjs'

export function Projects({ ctx }) {
  const { scope } = ctx.data
  const dialog = useRef(null)
  const [busy, lock] = useState(false)
  const [error, fail] = useState('')
  if (!scope) return null
  const { user, owner, active, workspaces } = scope
  const current = workspaces.find((s) =>
    s.projects.some((p) => p.id === active),
  )
  const project = current.projects.find((p) => p.id === active)
  const open = (id) =>
    location.assign(
      (id === scope.home ? '/' : '/?project=' + encodeURIComponent(id)) +
        '#desk/chat',
    )
  async function change(action, workspace, name, form) {
    if (busy) return
    lock(true)
    fail('')
    try {
      const result = await directory({ action, workspace, name })
      if (result.id) open(result.id)
      else {
        form?.reset()
        await ctx.act(async () => {})
      }
    } catch (e) {
      fail(e.message)
    } finally {
      lock(false)
    }
  }
  function entry(action, label, workspace) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const form = e.currentTarget
          change(action, workspace, form.elements.label.value, form)
        }}
      >
        <input
          name="label"
          aria-label={label}
          placeholder={label}
          required
          maxLength={80}
        />
        <button className="dk-link" disabled={busy}>
          <Plus />
          {action === 'add' ? 'Grant access' : 'Create'}
        </button>
      </form>
    )
  }
  return (
    <>
      <button
        className="dk-switch"
        aria-label="Spaces"
        onClick={() => dialog.current.showModal()}
      >
        <Layers />
        <span>
          <small>Spaces · {current.name}</small>
          <b>{project.name}</b>
        </span>
        <ChevronsUpDown />
      </button>
      <dialog className="dk-directory" ref={dialog} aria-label="Spaces">
        <div className="dk-line">
          <h2>Spaces</h2>
          <button
            className="dk-icon"
            aria-label="Close spaces"
            onClick={() => dialog.current.close()}
          >
            <X />
          </button>
        </div>
        <p className="dk-identity">
          {user} · {owner ? 'Host' : 'Member'}
        </p>
        {workspaces.map((space) => (
          <section key={space.id}>
            <div className="dk-line">
              <strong>{space.name}</strong>
              <span>
                <Users /> {space.members.length}
              </span>
            </div>
            {space.projects.map((p) => (
              <button
                className="dk-project"
                key={p.id}
                aria-current={active === p.id ? 'page' : undefined}
                onClick={() =>
                  p.id === active ? dialog.current.close() : open(p.id)
                }
              >
                <FolderOpen />
                {p.name}
                {active === p.id && <Check />}
              </button>
            ))}
            {owner && entry('project', 'New space in ' + space.name, space.id)}
            <details>
              <summary>Members</summary>
              {space.members.map((name, i) => (
                <div key={name} className="dk-line">
                  {name}
                  {!i ? (
                    <small>Host</small>
                  ) : (
                    owner && (
                      <button
                        className="dk-link"
                        disabled={busy}
                        onClick={() => change('remove', space.id, name)}
                      >
                        Remove
                      </button>
                    )
                  )}
                </div>
              ))}
              {owner && (
                <>
                  <p>
                    Members can read and edit all spaces in {space.name},
                    including approvals. Use their exact Tailscale login.
                  </p>
                  {entry('add', 'Tailscale login', space.id)}
                </>
              )}
            </details>
          </section>
        ))}
        {owner && (
          <section>
            <strong>New workspace</strong>
            <p>
              Each space starts with its own copy of the ICON study and separate
              chat history.
            </p>
            {entry('workspace', 'Workspace name')}
          </section>
        )}
        {error && (
          <p className="dk-error" role="alert">
            {error}
          </p>
        )}
      </dialog>
    </>
  )
}
