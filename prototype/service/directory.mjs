// Project IDs select server-owned files. Never use a browser-supplied filesystem path.
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'

export function directory(store, owner, imported = false) {
  const file = store + '.directory.json'
  const initial = (id, name, project) => ({
    id,
    name,
    members: [owner],
    projects: [{ id, name: project }],
  })
  let spaces = existsSync(file)
    ? JSON.parse(readFileSync(file, 'utf8'))
    : [initial('pilot', 'Climate lab', 'ICON pilot')]
  if (spaces.some((s) => s.members[0] !== owner))
    throw Error('Workspace owner changed. Check INDRA_OWNER.')
  if (imported && !spaces.some((s) => s.id === 'scientist'))
    spaces.unshift(initial('scientist', 'Personal', 'ICON investigation'))

  function view(user, project, onlyWorkspace) {
    const workspaces = spaces.filter(
      (s) =>
        (!onlyWorkspace || s.id === onlyWorkspace) && s.members.includes(user),
    )
    const active = project ?? workspaces[0]?.projects[0]?.id
    if (!workspaces.some((s) => s.projects.some((p) => p.id === active)))
      return null
    return {
      user,
      owner: user === owner,
      active,
      workspaces: workspaces.map((w) => ({
        ...w,
        projects: w.projects.map(({ hiddenFor, ...project }) => ({
          ...project,
          archived: !!hiddenFor?.includes(user),
        })),
      })),
    }
  }

  function change(user, input) {
    const next = structuredClone(spaces)
    const { action, workspace, name } = input
    const space = next.find((s) => s.id === workspace)
    const canInvite =
      space?.memberInvites === true && space.members.includes(user)
    const personal =
      ['archive', 'restore'].includes(action) && space?.members.includes(user)
    if (user !== owner && !personal && !(action === 'add' && canInvite))
      throw Error('Only the host can manage workspaces')
    let id
    if (
      typeof name !== 'string' ||
      !name.trim() ||
      name.length > 80 ||
      /[\x00-\x1f]/.test(name)
    )
      throw Error('Enter a name of up to 80 characters')
    const label = name.trim()
    const unique = (list) => {
      if (list.some((x) => x.name.toLowerCase() === label.toLowerCase()))
        throw Error('That name is already in use')
    }
    if (personal) {
      const project = space.projects.find((p) => p.id === label)
      if (!project) throw Error('Choose a project in this workspace')
      const list = (project.hiddenFor ??= [])
      if (action === 'archive' && !list.includes(user)) list.push(user)
      if (action === 'restore')
        project.hiddenFor = list.filter((x) => x !== user)
    } else if (action === 'workspace' || action === 'project') {
      if (next.flatMap((s) => s.projects).length >= 24)
        throw Error('This host supports 24 active projects')
      id = randomUUID()
      if (action === 'workspace') {
        unique(next)
        next.push(initial(id, label, 'General'))
      } else {
        if (!space) throw Error('Choose a workspace')
        unique(space.projects)
        space.projects.push({ id, name: label })
      }
    } else if (space && action === 'invites' && ['on', 'off'].includes(label)) {
      space.memberInvites = label === 'on'
    } else if (space && ['add', 'remove'].includes(action)) {
      if (label === owner || !/^[^\s@]+@[^\s@]+$/.test(label))
        throw Error('Enter another user’s exact Tailscale login')
      if (action === 'add' && !space.members.includes(label)) {
        space.members.push(label)
        space.invitations ??= []
        space.invitations.push({
          login: label,
          by: user,
          at: new Date().toISOString(),
        })
      }
      if (action === 'remove') {
        space.members = space.members.filter((m) => m !== label)
        space.invitations = space.invitations?.filter((i) => i.login !== label)
      }
    } else throw Error('Unknown workspace action')
    writeFileSync(file + '.tmp', JSON.stringify(next), { mode: 0o600 })
    renameSync(file + '.tmp', file)
    spaces = next
    return { id }
  }

  const paths = () =>
    spaces.flatMap((s) =>
      s.projects.map((p) => [
        p.id,
        p.id === 'pilot' ? store : store + '.' + p.id,
      ]),
    )
  return { view, change, paths }
}
