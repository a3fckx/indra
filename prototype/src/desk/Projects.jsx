import { PanelDialog } from './Widgets.jsx'
import React, { useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  Check,
  Link2,
  UserPlus,
  Folder,
  FolderOpen,
  Plus,
  Settings2,
  Users,
} from 'lucide-react'
import { directory } from '../scope.mjs'

export function openProject(id) {
  location.assign('./?project=' + encodeURIComponent(id) + '#desk/project')
}
export function ProjectTree({ scope, dialog, create, children, activate }) {
  if (!scope) return null
  const spaces = scope.workspaces
    .map((space) => ({
      ...space,
      projects: space.projects.filter((project) => !project.archived),
    }))
    .filter((space) => space.projects.length)
    .sort((a, b) => Number(!!b.sponsor) - Number(!!a.sponsor))
  return (
    <nav className="dk-tree" aria-label="Spaces and projects">
      <div className="dk-tree-head">
        <span>Spaces</span>
        <span className="dk-tree-actions">
          {create && (
            <button
              type="button"
              className="dk-icon"
              aria-label="New project"
              title="New project"
              onClick={create}
            >
              <Plus />
            </button>
          )}
          <button
            type="button"
            className="dk-icon"
            aria-label="Manage workspaces and projects"
            title="Manage spaces, members and invites"
            onClick={() => dialog.current?.showModal()}
          >
            <Settings2 />
          </button>
        </span>
      </div>
      {spaces.map((space) => (
        <section
          key={space.id}
          className="dk-tree-space"
          aria-label={space.name}
        >
          <div className="dk-tree-space-name">
            {space.name}
            {space.sponsor && <small>Personal</small>}
          </div>
          <ul className="dk-tree-projects">
            {space.projects.map((project) => (
              <li key={project.id}>
                <button
                  type="button"
                  className="dk-tree-project"
                  data-id={project.id}
                  aria-current={
                    scope.active === project.id ? 'page' : undefined
                  }
                  title={project.name}
                  onClick={() =>
                    scope.active === project.id
                      ? activate?.()
                      : openProject(project.id)
                  }
                >
                  {scope.active === project.id ? <FolderOpen /> : <Folder />}
                  <span>{project.name}</span>
                </button>
                {scope.active === project.id && children}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </nav>
  )
}

export function Projects({ ctx, dialog }) {
  const { scope } = ctx.data
  const [busy, lock] = useState(false)
  const [error, fail] = useState('')
  const [notice, setNotice] = useState(null)
  if (!scope) return null
  const { user, owner, active, workspaces } = scope
  const current = workspaces.find((s) =>
    s.projects.some((p) => p.id === active),
  )
  function projectRow(space, p) {
    const archived = p.archived
    return (
      <div className="dk-project-row" key={p.id}>
        <button
          className="dk-project"
          aria-current={active === p.id ? 'page' : undefined}
          onClick={() => {
            if (p.id !== active) return openProject(p.id)
            dialog.current.close()
            ctx.navigate('desk/project')
          }}
        >
          <FolderOpen />
          <span>
            {p.name}{' '}
            {p.template === 'icon' && !/example/i.test(p.name) && (
              <small>Example</small>
            )}
          </span>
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
  async function copyLink(space) {
    const id =
      space.projects.find((p) => p.id === active)?.id ?? space.projects[0].id
    const url =
      (space.browserOrigin || scope.shareOrigin) +
      '/?project=' +
      encodeURIComponent(id) +
      '#desk/project'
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
      if (result.id) openProject(result.id)
      else {
        if (action === 'demo')
          setNotice({
            id: workspace,
            text: 'Demo access granted. Share the site link separately. No shared project access was added.',
          })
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
          type={
            ['add', 'demo'].includes(action) && label !== 'Tailscale login'
              ? 'email'
              : 'text'
          }
          aria-label={label}
          placeholder={label}
          required
          maxLength={80}
        />
        <button className="dk-link" disabled={busy}>
          {['add', 'demo'].includes(action) ? <UserPlus /> : <Plus />}
          {action === 'demo'
            ? 'Invite to demo'
            : action === 'add'
              ? 'Invite'
              : 'Create'}
        </button>
      </form>
    )
  }
  return (
    <PanelDialog
      dialog={dialog}
      title="Workspaces"
      label="Workspaces and projects"
      closeLabel="Close workspaces"
    >
      <p className="dk-identity">
        {user} · {owner ? 'Host' : 'Member'}
      </p>
      {(owner || current.browserOrigin) && (
        <section className="dk-create">
          <h3>New project</h3>
          <p>
            {owner
              ? 'Start a blank project in ' +
                current.name +
                '. Members of this workspace can collaborate.'
              : 'Start with an empty notebook and chat. Only you can open this project in Indra.'}
          </p>
          {entry(owner ? 'project' : 'personal', 'Project name', current.id)}
        </section>
      )}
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
          {owner && space.id !== current.id && (
            <details>
              <summary>New project</summary>
              {entry('project', 'Project name', space.id)}
            </details>
          )}
          {space.sponsor ? (
            <small>Only you · Two projects plus the ICON example</small>
          ) : (
            <>
              {space.browserOrigin && (owner || space.memberInvites) && (
                <details>
                  <summary>Invite to a personal demo</summary>
                  <p>
                    Give a friend their own ICON example and chat. Your
                    workspace stays separate. Send them {space.browserOrigin}{' '}
                    after adding their sign-in email.
                  </p>
                  {entry('demo', 'Demo email', space.id)}
                  {space.demos?.map((d) => (
                    <div className="dk-line" key={d.login}>
                      {d.login}
                      <button
                        className="dk-link"
                        disabled={busy}
                        onClick={() =>
                          change(
                            d.disabled ? 'restoreDemo' : 'suspendDemo',
                            space.id,
                            d.login,
                          )
                        }
                      >
                        {d.disabled ? 'Restore demo' : 'Pause demo'}
                      </button>
                    </div>
                  ))}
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
                          <small key={invite.login}>
                            Invited by {invite.by}
                          </small>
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
                        ? 'Add the email they’ll use to sign in, then share the link. This grants access to existing shared chats.'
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
                  </>
                )}
              </details>
              {notice?.id === space.id && <p role="status">{notice.text}</p>}
            </>
          )}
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
            Start with one project called General. You can invite members later.
          </p>
          {entry('workspace', 'Workspace name')}
        </details>
      )}
      {error && (
        <p className="dk-error" role="alert">
          {error}
        </p>
      )}
    </PanelDialog>
  )
}
