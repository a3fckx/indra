import { createHash } from 'node:crypto'

// Only the selected project's display context belongs in the workspace gallery.
// The portable and preview builds always use the unfilled template.
export function workspaceGallery(
  html,
  { active, workspaces, user, owner, demo },
) {
  const space = workspaces.find((w) => w.projects.some((p) => p.id === active))
  const project = space.projects.find((p) => p.id === active)
  const view = {
    project: active,
    name: project.name,
    workspace: space.name,
    remaining: demo?.remaining,
    canInvite: !demo && (owner || space.memberInvites === true),
    storageId: createHash('sha256')
      .update(JSON.stringify([user, active]))
      .digest('hex'),
  }
  const slot = '<script id="session" type="application/json">'
  return html.replace(
    slot + 'null',
    () => slot + JSON.stringify(view).replaceAll('<', '\\u003c'),
  )
}
