import React from 'react'
import {
  History,
  Sunrise,
  Settings2,
  FlaskConical,
  ArrowRight,
  BookOpen,
  Search,
  ListChecks,
  FolderOpen,
  NotebookPen,
  Database,
  CircleUserRound,
  Puzzle,
  Cpu,
  Terminal,
  MessageSquarePlus,
  SquarePen,
  GitBranch,
  Archive,
  SunMoon,
  Bookmark,
  MessageCircle,
  Bell,
  Sparkles,
} from 'lucide-react'

const commands = {
  timeline: ['Research timeline', History],
  discover: ['New simulation study', FlaskConical],
  search: ['Search project', Search],
  sources: ['Project sources', BookOpen],
  notebook: ['Notebook', NotebookPen],
  note: ['Write a note', NotebookPen],
  brief: ['Daily brief', Sunrise],
  settings: ['Settings', Settings2],
  schedules: ['Goals and schedules', ListChecks],
  tasks: ['Tasks', ListChecks],
  goal: ['Set a goal', ListChecks],
  watch: ['Watch project chats', Bell],
  datasets: ['Datasets', Database],
  projects: ['Workspaces and projects', FolderOpen],
  new: ['New chat', SquarePen],
  save: ['Save last reply', Bookmark],
  track: ['Track last reply', ListChecks],
  learn: ['Learn from last reply', Sparkles],
  branch: ['Branch here', GitBranch],
  archive: ['Archive this chat', Archive],
  profile: ['Your profile', CircleUserRound],
  plugins: ['Plugins', Puzzle],
  environment: ['Environment', Cpu],
  theme: ['Switch theme', SunMoon],
  terminal: ['Indra Terminal', Terminal],
  feedback: ['Feedback', MessageSquarePlus],
}

export const availableInDemo = (key) =>
  !['schedules', 'goal', 'watch', 'learn'].includes(key)

export function Commands({ demo, text, choose, thread, reply, dismiss }) {
  if (!/^\/[a-z]*$/i.test(text)) return null
  const choices = Object.entries(commands).filter(([key, [label]]) => {
    if (demo && !availableInDemo(key)) return false
    if (!thread && ['archive', 'branch'].includes(key)) return false
    if (!reply && ['save', 'track', 'learn'].includes(key)) return false
    return (key + ' ' + label)
      .toLowerCase()
      .includes(text.slice(1).toLowerCase())
  })
  if (!choices.length) return null
  return (
    <div
      className="dk-commands"
      role="group"
      aria-label="Chat commands"
      onKeyDown={(e) => {
        if (e.key === 'Escape') dismiss()
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          const list = Array.from(e.currentTarget.children)
          const n = list.indexOf(e.target)
          list[
            (n + list.length + (e.key === 'ArrowUp' ? -1 : 1)) % list.length
          ]?.focus()
        }
      }}
    >
      {choices.map(([key, [label, Icon]]) => (
        <button type="button" key={key} onClick={() => choose('/' + key)}>
          <Icon aria-hidden="true" />
          {label}
          <small>/{key}</small>
        </button>
      ))}
    </div>
  )
}
export function ReplyContext({ demo, turn, choose, selectThread }) {
  const action =
    (!demo || availableInDemo(turn?.openOffer)) && commands[turn?.openOffer]
  const Icon = action?.[1]
  return (
    <>
      {action && (
        <button
          className="dk-bookmark dk-offer"
          onClick={() => choose(turn.openOffer)}
        >
          <Icon />
          <span>
            <strong>{action[0]}</strong>
          </span>
          <ArrowRight />
        </button>
      )}
      {!!turn?.recalled?.length && (
        <details className="dk-recalled">
          <summary>
            <MessageCircle />
            Related chats · {turn.recalled.length}
          </summary>
          {turn.recalled.map((h) => (
            <button
              key={h.id}
              className="dk-link"
              onClick={() => selectThread(h.id + '/' + h.target)}
            >
              <span>
                {h.id} · {h.title}
              </span>
              <ArrowRight />
            </button>
          ))}
        </details>
      )}
    </>
  )
}
