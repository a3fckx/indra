import React, { useRef, useState } from 'react'
import {
  Check,
  Link2,
  UserPlus,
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
  const [notice, setNotice] = useState(null)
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
  async function copyLink(space) {
    const id =
      space.projects.find((p) => p.id === active)?.id ?? space.projects[0].id
    const url =
      (space.browserOrigin || scope.shareOrigin) +
      '/?project=' +
      encodeURIComponent(id) +
      '#desk/chat'
    try {
      await navigator.clipboard.writeText(url)
      setNotice({
        id: space.id,
        text: 'Private link copied. Share it with approved members.',
      })
    } catch {
      setNotice({ id: space.id, text: url })
    }
  }
  async function change(action, workspace, name, form) {
    if (busy) return
    lock(true)
    fail('')
    setNotice(null)
    try {
      const result = await directory({ action, workspace, name })
      if (result.id) open(result.id)
      else {
        if (action === 'add')
          setNotice({
            id: workspace,
            text:
              'Access granted to ' +
              name.trim() +
              '. Share the private link separately.',
          })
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
          type={label === 'Sign-in email' ? 'email' : 'text'}
          aria-label={label}
          placeholder={label}
          required
          maxLength={80}
        />
        <button className="dk-link" disabled={busy}>
          {action === 'add' ? <UserPlus /> : <Plus />}
          {action === 'add' ? 'Invite' : 'Create'}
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
              <summary>
                Members{(owner || space.memberInvites) && ' and invites'}
              </summary>
              {space.members.map((name, i) => (
                <div key={name} className="dk-line">
                  <div className="dk-member">
                    {name}
                    {space.invitations
                      ?.filter((invite) => invite.login === name)
                      .map((invite) => (
                        <small key={invite.login}>Invited by {invite.by}</small>
                      ))}
                  </div>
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
                <label className="dk-invite-toggle">
                  <input
                    type="checkbox"
                    checked={!!space.memberInvites}
                    disabled={busy}
                    onChange={(e) =>
                      change(
                        'invites',
                        space.id,
                        e.target.checked ? 'on' : 'off',
                      )
                    }
                  />
                  Allow members to invite others
                </label>
              )}
              {(owner || space.memberInvites) && (
                <>
                  <p>
                    {space.browserOrigin
                      ? 'Add the email they’ll use to sign in, then share the link. Each person needs their own invitation.'
                      : 'Invite by exact Tailscale login. They also need private network access to Indra.'}{' '}
                    Members can read, edit and approve work in all spaces in{' '}
                    {space.name}.
                  </p>
                  {entry(
                    'add',
                    space.browserOrigin ? 'Sign-in email' : 'Tailscale login',
                    space.id,
                  )}
                  {(space.browserOrigin || scope.shareOrigin) && (
                    <button
                      type="button"
                      className="dk-link"
                      onClick={() => copyLink(space)}
                    >
                      <Link2 /> Copy private link
                    </button>
                  )}
                  {notice?.id === space.id && (
                    <p role="status">{notice.text}</p>
                  )}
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
