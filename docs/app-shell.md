# Indra app shell (simplified, Dec 2026)

Every screen in the app prototype ("Simplified" page) is built from one shell. Earlier screens sit on the "Earlier screens" page. Screenshots: `design/app/screens/`. Guide for coding agents: `design/AGENTS.md`.

## Structure
- **Navigation:** Everything, Tasks, Search, Projects, Hub, Agents, Compute. Pinned projects show their chats nested underneath. Recents lists chats across projects. Account and settings sit at the bottom.
- **Everything (after Claude Duet):** one stream across all projects. Timestamps sit centred between groups of messages. Indra posts as soft bubbles, and your messages sit on the right. Cards that need a decision get a white surface and inline buttons. Everything referenced in the stream is a chip you can click. The task panel on the right shows the task's title, summary, status, a thumbnail of what it produced, its collapsed earlier steps, the latest step, a status bar (Mark done / Reopen, or Approve for a gate) and a "Reply to task" box. A "See what needs you" pill floats above the composer.
- **Tasks:** groups Needs you · Running · Suggested · Scheduled. Every row opens its task beside the stream.
- **Project = many chats.** A project page works like a Claude project: title, a composer that starts a new chat, the list of chats (search plus filters All · Needs you · Running · Done · Planned), and a rail of what every chat shares: Instructions, Files, Memory, Hypotheses, History, Scheduled, Compute, Repository, Members.
- **Chat:** thread, approval gate, decision and practice cards, huddle notes, composer, and a side panel with Evidence · Artifacts · Terminal · People.
- **Agents and Connect:** the team, peers in other organisations, memory; Connect brings agents you already run (this computer, a cluster, another organisation, MCP).
- **Merged screens:** Feed + Ask → Everything + Tasks. Main + Chat + Notebook + Paper → Chat (notebooks and papers open as artifacts). Theories + Tree → Hypotheses. Hub + Connectors + Models + Explore → Hub (Data & tools · Models · Assistants · Skills). Agents + Context → Agents. Settings + Org → Settings (General · Models · Connectors · Organisation · Agent access).

## Rules
- Top bar: breadcrumb on the left; `{ }` (this screen as data) and at most two actions on the right.
- Page head: serif title, one line of lede, one filled button at most.
- One list row everywhere: status dot · title · one meta line · status word · time.
- One tab style (underline in fern), one filter style (segment).
- Status words: Needs you (blue), Running (ochre), Done (moss), Conflict (red), Planned/Idle (grey). Hub lifecycle (Listed → Card published → Connected → Validated) is a grey tag, so dots always mean the state of work.
- Inline references: a task is a tinted chip with a check (green), clock (blue, waits on you) or cross (red, conflict). A doc, finding or run is its name, underlined, with a small outline icon.

## Visual system
- **One stylesheet,** `design/indra.css`, generated from the design system's `tokens.json`. The design system's `components/bundle.css` is the same component layer.
- **Colour roles:** `--fern` is the one action colour (buttons, send, switches, selected tab, focus, links, task chips). `--ai` indigo is the agent and "needs you", never a button fill. Surfaces: `--ground-0` navigation and panels, `--ground-1` page, `--ground-2` selected items and your messages, `--bubble` Indra's messages and the task card, `--field` inputs, gray buttons and decision cards, `--btn-line` control hairlines.
- **Radius per job:** 6 chips and tags · 8 every control · 12 cards, gates, tables · 16 bubbles, composer, task card · round only for dots, avatars and meters.
- **Conversation:** the chat thread reads like Claude (plain agent text, your words in a bubble); the Everything stream reads like Duet (every message a bubble, centred times).
- **Cards inside a chat** (decision, practice call, huddle notes) sit on `--field` or `--fern-wash` with a 12px radius and a full hairline.

## Agent-friendly
- Every screen has one address that the app, CLI, GraphQL and MCP share, e.g. `indra://phi9/indra-pilot/chats` · `indra chats ls -p indra-pilot --json` · `indra.chats.list`. The `{ }` button shows all four.
- Every row carries a stable `data-id` (c-0412, H2.1, F-0002, r-icon-0312).
- Settings → Agent access lists the MCP server, A2A agent card, GraphQL schema and scoped tokens.
