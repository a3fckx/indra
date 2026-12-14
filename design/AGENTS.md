# Indra design — guide for coding agents

Read this before you change Indra's look or build a screen in `prototype/`. Everything here is exported from the live design (app prototype and design system in Claude). The design is the reference; the React app in `prototype/` implements it.

## What is where

| Path | What |
|---|---|
| `design/tokens.json` | **The source of truth:** colours (Paper and Night), type, spacing, radius, shadow. Everything below is generated from it. |
| `design/tokens.css` | The tokens as CSS variables (Paper on `:root`, Night on `[data-theme="night"]` and dark mode). **The prototype imports this** (`prototype/src/main.jsx`). |
| `design/components.css` | The component layer (same file as the design system's `bundle.css`). **The prototype imports this** after `tokens.css`. Older `in-*` classes first, then the `iv-*` / `ix-*` components the screens use. |
| `design/indra.css` | Tokens + components in one file, as the design canvas loads it. Use it for a standalone page; in the app use the two files above. |
| `design/check_design.py` | The gate: `python3 design/check_design.py prototype/src design/app/canvas` must print "design check passed" (colours from tokens, controls ≤ 10px radius, text ≥ 11px, AA contrast in both themes). |
| `design/design-system/` | The brand book (`README.md`) and one folder per component: `README.md` (rules) and `preview.html` (the component in isolation, using classes from `indra.css`). |
| `design/app/screens/*.png` | One screenshot per screen of the simplified app, at 1500 px wide. Match these. |
| `design/app/canvas/*.dc.html` | The source of each screen. `App*.dc.html` are the simplified screens; the rest are earlier explorations kept for reference. |
| `design/app/canvas/canvas.json` | Board layout. Pages: `v2` "Simplified" (the current app), `v1` "Earlier screens". |
| `docs/app-shell.md` | The shell rules in prose. |

## Screens (simplified app)

| Screen | Source | Route suggestion | What it is |
|---|---|---|---|
| Everything | `AppFeed.dc.html` | `/` | Always-on stream across projects (after Claude Duet), with the task panel on the right |
| Tasks | `AppTasks.dc.html` | `/tasks` | Needs you · Running · Suggested · Scheduled |
| Projects | `AppProjects.dc.html` | `/projects` | List of projects |
| Project | `AppProject.dc.html` | `/p/:project` | Like a Claude project: composer, the project's many chats (search + filter), and a rail of what all chats share |
| Chat | `AppChat.dc.html` | `/p/:project/c/:chat` | Thread, approval gate, decision and practice cards, huddle notes; side panel with Evidence · Artifacts · Terminal · People |
| Hypotheses | `AppHypotheses.dc.html` | `/p/:project/hypotheses` | Theories, each with hypotheses and their status |
| History | `AppHistory.dc.html` | `/p/:project/history` | jj-style change graph, revset field, operations with undo (see `docs/versioning.md`) |
| Hub | `AppHub.dc.html` | `/hub` | Data & tools · Models · Assistants · Skills |
| Agents | `AppAgents.dc.html` | `/agents` | Team, peers (A2A), memory |
| Connect | `AppConnect.dc.html` | `/agents/connect` | Bring your own agents: this computer, a cluster, another org, MCP |
| Compute | `AppCompute.dc.html` | `/compute` | Budget, gates waiting, nodes, rules |
| Settings | `AppSettings.dc.html` | `/settings` | General · Models · Connectors · Organisation · Agent access |
| Shared | `AppNav.dc.html`, `AppData.dc.html` | — | Navigation; the "this screen as data" drawer |

## Reading a `.dc.html` file

Each file is plain HTML inside `<x-dc>…</x-dc>`, with a small logic class at the bottom.

- `{{ name }}` is a value from `renderVals()` in the `<script type="text/x-dc">` block. `{{ item.x }}` inside `<sc-for list="{{ items }}" as="item">` is one list item.
- `<sc-if value="{{ flag }}">` shows its content when `flag` is true.
- `<dc-import name="AppNav" active="project">` mounts the component in `AppNav.dc.html` with props (`active` → `this.props.active`).
- `onClick="{{ fn }}"` binds a handler returned by `renderVals()`; `this.setState` holds UI state (selected tab, filter, approved).
- `href="AppChat.dc.html"` is navigation between screens.

To port a screen to React: copy the markup into JSX (`class` → `className`), keep the class names, turn `renderVals()` data into props or fetched data, and `sc-for` into `.map()`. The class names are the contract with `indra.css`.

## Rules that keep it consistent

1. **Tokens only.** No raw hex in components; use `var(--ink)`, `var(--fern)` and so on. The terminal is the one dark surface with fixed colours.
2. **One action colour.** `--fern` for anything a person presses. `--ai` indigo is the agent and "needs you", never a button fill.
3. **Buttons:** `.ix-primary` (one per view) · `.ix-tinted` · `.ix-ghost` · `.ix-plain` · `.ix-danger`; sizes `.ix-sm` 28 · default 34 · `.ix-lg` 44. Icon buttons `.iv-ib`, send `.ix-send`.
4. **Radius:** 6 chips and tags · 8 every control · 12 cards, gates, tables · 16 bubbles, composer, task card · round only for dots, avatars and meters.
5. **Shell on every screen:** `.iv` › `AppNav` + `.iv-main` › `.iv-bar` (breadcrumb `.iv-crumb`, then `{ }` and at most two actions) › `.iv-body` (`.iv-h1` serif title, `.iv-lede`, content). A right rail is `.iv-rail`; a right panel is `.iv-side`.
6. **One row** for every list: `.iv-rows` › `.iv-r` with a lead (dot, logo, avatar or id), `.x` (`.t` title + `.m` meta) and `.end` (status word, `.iv-when` time, tag or one small button).
7. **Status:** `.iv-st` dot + word with `s-need` Needs you · `s-run` Running · `s-done` Done · `s-bad` Conflict · `s-idle` Planned/Idle. Verdicts use Within / Outside on the same colours. Hub lifecycle is a grey `.ix-tag`.
8. **Tabs** `.iv-tabs` (fern underline) and **filters** `.iv-seg` are the only two switchers.
9. **Conversation:** chat thread uses `.iv-msg` (plain agent text) and `.iv-bub.me` (your words). The Everything stream uses `.iv-bub` bubbles, `.iv-time` centred times, `.iv-bub.need` for decisions. Inline references: `.iv-task` chips for tasks (`.wait`, `.bad`), `.iv-ref` for documents, findings and runs.
10. **Agent-friendly:** every row has `data-id` with the object's stable ID; every screen has one address shared by the app, CLI, GraphQL and MCP, shown by the `{ }` button (`AppData`). Keep both when you build screens.
11. **Copy:** buttons are verbs on an object ("Approve 18 core-h"); lead with the verdict, then the number, then the scope; numbers carry units. No morning brief.

## Fonts

Newsreader (serif, titles), Geist (interface), Geist Mono (ids, numbers, commands). The prototype already depends on the `@fontsource-variable` packages for all three.

## Updating the design

See the [prototype](app/) and [design system](design-system/). To change a value, edit `tokens.json`, then regenerate `tokens.css` and the `:root` block of `indra.css`. To add a component, add it to `components.css` (and the same block in `indra.css`) using tokens only, and add a folder under `design/design-system/components/` with a `README.md` and a `preview.html`. Run the checker before you finish.
