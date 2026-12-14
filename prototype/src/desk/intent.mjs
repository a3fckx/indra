// Direct, user-entered shortcuts. Model offers can only open a reviewed UI.
export function shortcut(input) {
  const q = input.trim()
  if (/^\/discover\s+(?:eerie|icon|overlap|dsl|measure)\b/i.test(q)) return null
  if (/^(?:\/home|go home|open home)$/i.test(q))
    return { name: 'new', args: '' }
  if (q.startsWith('/')) {
    const [name, ...args] = q.slice(1).trim().split(/\s+/)
    return { name: name.toLowerCase(), args: args.join(' ') }
  }
  const text = q
    .replace(/^(?:hey\s+)?indra[,\s]+/i, '')
    .replace(/^(?:(?:can|could|would) you |please )+/i, '')
    .replace(/[.!?]+$/, '')
  const open = text.match(
    /^(?:go to|show|open|bring up)(?: me)?(?: the| my| project)? (timeline|daily brief|settings|schedules|notebook|datasets|tasks|goals|profile|plugins|environment|terminal|projects|workspaces|sources|feedback|search)$/i,
  )
  if (open) {
    const name = open[1].toLowerCase()
    return {
      name:
        { 'daily brief': 'brief', goals: 'schedules', workspaces: 'projects' }[
          name
        ] || name,
      args: '',
    }
  }
  if (/^(?:start |open |create )?(?:a )?new chat$/i.test(text))
    return { name: 'new', args: '' }
  if (
    /^(?:save|add) (?:this|that|the last) (?:reply|answer) to (?:my |the )?notebook$/i.test(
      text,
    )
  )
    return { name: 'save', args: '' }
  if (
    /^add (?:this|that|the last) (?:reply|answer) to (?:my )?tasks$/i.test(text)
  )
    return { name: 'track', args: '' }
  if (/^branch (?:here|this chat)$/i.test(text))
    return { name: 'branch', args: '' }
  const note = q.match(
    /^(?:please )?(?:save|add|write) (?:a )?(?:notebook )?note[: ,]+(.+)$/i,
  )
  if (note) return { name: 'note', args: note[1] }
  const watch = text.match(
    /^watch (?:my |this |the )?(?:project )?chats for (.+)$/i,
  )
  if (watch) return { name: 'watch', args: watch[1] }
  const find = text.match(
    /^search (?:this |my |the )?(?:project|chats) for (.+)$/i,
  )
  if (find) return { name: 'search', args: find[1] }
  return null
}
