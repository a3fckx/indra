import React, { useRef, useState } from 'react'
import {
  Archive,
  ArchiveRestore,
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
  function projectRow(space, p) {
    const archived = p.archived
    return (
      <div className="dk-project-row" key={p.id}>
        <button
          className="dk-project"
          aria-current={active === p.id ? 'page' : undefined}
          onClick={() =>
            p.id === active ? dialog.current.close() : open(p.id)
          }
        >
          <FolderOpen />
          <span>{p.name}</span>
          {active === p.id && <Check />}
        </button>
        <button
          className="dk-icon"
          disabled={busy}
          aria-label={
            (archived ? 'Restore project ' : 'Archive project ') + p.name
          }
          title={archived ? 'Restore project' : 'Archive for me'}
          onClick={() =>
            change(archived ? 'restore' : 'archive', space.id, p.id)
          }
        >
          {archived ? <ArchiveRestore /> : <Archive />}
        </button>
      </div>
    )
  }
  const archived = workspaces.flatMap((w) =>
    w.projects.filter((p) => p.archived).map((p) => [w, p]),
  )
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
        aria-label="Workspaces and projects"
        onClick={() => dialog.current.showModal()}
      >
        <Layers />
        <span>
          <small>{current.name}</small>
          <b>
            {project.name}
            {project.archived ? ' · Archived' : ''}
          </b>
        </span>
        <ChevronsUpDown />
      </button>
      <dialog
        className="dk-directory"
        ref={dialog}
        aria-label="Workspaces and projects"
      >
        <div className="dk-line">
          <h2>Workspaces</h2>
          <button
            className="dk-icon"
            aria-label="Close workspaces"
            onClick={() => dialog.current.close()}
          >
            <X />
          </button>
        </div>
        <p className="dk-identity">
          {user} · {owner ? 'Host' : 'Member'}
        </p>
        <p>
          People in a workspace share its projects. Each project has separate
          chats, notes and tasks. Archiving only changes your list.
        </p>
        {[
          current,
          ...workspaces.filter(
            (w) => w !== current && w.projects.some((p) => !p.archived),
          ),
        ].map((space) => (
          <details
            key={space.id}
            className="dk-workspace"
            open={space.id === current.id}
          >
            <summary>
              {space.name}
              <span>
                <Users /> {space.members.length}
              </span>
            </summary>
            {space.projects
              .filter((p) => !p.archived)
              .map((p) => projectRow(space, p))}
            {owner && (
              <details>
                <summary>New project</summary>
                {entry('project', 'Project name', space.id)}
              </details>
            )}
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
                    Members can read, edit and approve work in all projects in{' '}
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
          </details>
        ))}
        {archived.length > 0 && (
          <details className="dk-workspace">
            <summary>Archived projects · {archived.length}</summary>
            {archived.map(([w, p]) => (
              <div key={p.id}>
                <small>{w.name}</small>
                {projectRow(w, p)}
              </div>
            ))}
          </details>
        )}
        {owner && (
          <details className="dk-workspace">
            <summary>New workspace</summary>
            <p>
              Start with one project called General. You can invite members
              later.
            </p>
            {entry('workspace', 'Workspace name')}
          </details>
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
