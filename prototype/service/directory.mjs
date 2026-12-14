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
  if (spaces.some((s) => (s.host ?? s.members[0]) !== owner))
    throw Error('Workspace owner changed. Check INDRA_OWNER.')
  if (imported && !spaces.some((s) => s.id === 'scientist'))
    spaces.unshift(initial('scientist', 'Personal', 'ICON investigation'))

  function view(user, project, onlyWorkspace) {
    const workspaces = spaces.filter(
      (s) =>
        (!onlyWorkspace ||
          s.id === onlyWorkspace ||
          s.sponsor === onlyWorkspace) &&
        !s.disabled &&
        s.members.includes(user),
    )
    const active =
      project ??
      workspaces
        .flatMap((s) => s.projects)
        .find((p) => !p.hiddenFor?.includes(user))?.id ??
      workspaces[0]?.projects[0]?.id
    if (!workspaces.some((s) => s.projects.some((p) => p.id === active)))
      return null
    return {
      user,
      owner: user === owner,
      active,
      workspaces: workspaces.map(
        ({ host, invitedBy, consoleRequests = [], ...w }) => ({
          ...w,
          ...(!w.sponsor &&
            (user === owner
              ? { consoleRequests }
              : {
                  consoleRequested: consoleRequests.some(
                    (r) => r.login === user,
                  ),
                })),
          ...(user === owner && !w.sponsor
            ? {
                demos: spaces
                  .filter((s) => s.sponsor === w.id)
                  .map((s) => ({
                    login: s.members[0],
                    disabled: !!s.disabled,
                  })),
              }
            : {}),
          projects: w.projects.map(({ hiddenFor, ...project }) => ({
            template: 'icon',
            ...project,
            archived: !!hiddenFor?.includes(user),
          })),
        }),
      ),
    }
  }

  function change(user, input) {
    const next = structuredClone(spaces)
    const { action, workspace, name } = input
    const space = next.find((s) => s.id === workspace)
    if (space?.sponsor && !['archive', 'restore', 'personal'].includes(action))
      throw Error('Personal projects cannot be shared')
    const consent =
      action === 'console' &&
      space?.members.includes(user) &&
      !space.disabled &&
      user !== owner &&
      /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(user)
    const canInvite =
      space?.memberInvites === true && space.members.includes(user)
    const personal =
      ['archive', 'restore'].includes(action) && space?.members.includes(user)
    const self =
      space?.members.includes(user) && !space.disabled && action === 'personal'
    if (
      user !== owner &&
      !personal &&
      !consent &&
      !self &&
      !(['add', 'demo'].includes(action) && canInvite)
    )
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
    const capacity = (count = 1) => {
      if (next.flatMap((s) => s.projects).length + count > 24)
        throw Error('This host supports 24 projects')
    }
    if (action === 'console') {
      if (!consent || !['request', 'withdraw'].includes(label))
        throw Error('Only a collaborator can change their own Console request')
      const requests = (space.consoleRequests ??= [])
      if (label === 'withdraw')
        space.consoleRequests = requests.filter((r) => r.login !== user)
      else if (!requests.some((r) => r.login === user))
        requests.push({
          login: user,
          id: randomUUID(),
          at: new Date().toISOString(),
        })
    } else if (
      ['demo', 'personal', 'suspendDemo', 'restoreDemo'].includes(action)
    ) {
      if (!space || space.disabled) throw Error('Choose a workspace')
      const sponsor = space.sponsor || space.id
      const login = action === 'personal' ? user : label.toLowerCase()
      if (login === owner || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(login))
        throw Error('Enter a sign-in email address')
      let demo = next.find(
        (w) => w.sponsor === sponsor && w.members[0] === login,
      )
      if (action === 'suspendDemo' || action === 'restoreDemo') {
        if (!demo) throw Error('Unknown demo')
        demo.disabled = action === 'suspendDemo'
      } else {
        if (demo?.disabled) throw Error('Ask the host to restore this demo')
        if (!demo) {
          capacity(action === 'personal' ? 2 : 1)
          demo = {
            ...initial(randomUUID(), 'My research', 'ICON example'),
            members: [login],
            sponsor,
            host: owner,
            invitedBy: user,
          }
          next.push(demo)
        }
        if (action === 'personal') {
          if (demo.projects.length >= 3)
            throw Error(
              'Each demo includes two new projects and the ICON example.',
            )
          capacity()
          unique(demo.projects)
          id = randomUUID()
          demo.projects.push({ id, name: label, template: 'blank' })
        }
      }
    } else if (personal) {
      const project = space.projects.find((p) => p.id === label)
      if (!project) throw Error('Choose a project in this workspace')
      const list = (project.hiddenFor ??= [])
      if (action === 'archive' && !list.includes(user)) list.push(user)
      if (action === 'restore')
        project.hiddenFor = list.filter((x) => x !== user)
    } else if (action === 'workspace' || action === 'project') {
      capacity()
      id = randomUUID()
      if (action === 'workspace') {
        unique(next)
        const created = initial(id, label, 'General')
        created.projects[0].template = 'blank'
        next.push(created)
      } else {
        if (!space) throw Error('Choose a workspace')
        unique(space.projects)
        space.projects.push({ id, name: label, template: 'blank' })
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
        space.consoleRequests = space.consoleRequests?.filter(
          (r) => r.login !== label,
        )
        space.members = space.members.filter((m) => m !== label)
        space.invitations = space.invitations?.filter((i) => i.login !== label)
      }
    } else throw Error('Unknown workspace action')
    persist(next)
    return { id }
  }
  function persist(next) {
    writeFileSync(file + '.tmp', JSON.stringify(next), { mode: 0o600 })
    renameSync(file + '.tmp', file)
    spaces = next
  }

  const paths = () =>
    spaces.flatMap((s) =>
      s.projects.map((p) => [
        p.id,
        p.id === 'pilot' ? store : store + '.' + p.id,
        {
          workspaceId: s.id,
          blank: p.template === 'blank',
          demo: s.sponsor ? s.members[0] : null,
        },
      ]),
    )
  function consentFor(workspace, user) {
    const space = spaces.find(
      (s) =>
        s.id === workspace &&
        !s.disabled &&
        !s.sponsor &&
        s.members.includes(user),
    )
    return space?.consoleRequests?.find((r) => r.login === user)?.id
  }
  // Only the dedicated registration handler supplies a verified login.
  // A paused account keeps its seat and cannot register a replacement.
  function canRegister(login, sponsor, seats) {
    const parent = spaces.find(
      (s) => s.id === sponsor && !s.sponsor && !s.disabled,
    )
    const demos = spaces.filter((s) => s.sponsor === sponsor)
    return (
      !!parent &&
      login !== owner &&
      login.length <= 80 &&
      /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(login) &&
      Number.isSafeInteger(seats) &&
      seats > 0 &&
      !parent.members.includes(login) &&
      !demos.some((s) => s.members.includes(login)) &&
      demos.filter((s) => s.selfRegistered).length < seats &&
      spaces.flatMap((s) => s.projects).length < 24
    )
  }
  function registerDemo(login, sponsor, seats) {
    if (!canRegister(login, sponsor, seats)) return false
    const demo = {
      ...initial(randomUUID(), 'My research', 'ICON example'),
      members: [login],
      sponsor,
      host: owner,
      selfRegistered: true,
    }
    persist([...spaces, demo])
    return true
  }
  return { view, change, paths, consentFor, canRegister, registerDemo }
}
