---
name: indra-design
description: Build or change any Indra screen, component, page, chart or illustration so it matches the Indra design system (paper and sumi-night themes, fern-green actions, Newsreader/Geist type, one-shell layout). Use for any UI work in the Indra repo.
---

# Indra design system, for agents

Source of truth, in this repo:

- `design/tokens.json`: every colour (Paper and Night values), type scale, spacing, radius, shadow.
- `design/tokens.css`: the same tokens as CSS variables. Paper on `:root`, Night on `[data-theme="night"]` and on `prefers-color-scheme: dark`.
- `design/components.css`: the `in-*` component classes (buttons, badges, evidence chips, gates, terminal, thread messages).
- `design/check_design.py`: the checker. Run it before you finish.
- See `design/design-system/` and `design/app/` for the design system and prototype.

## Workflow

1. Link `design/tokens.css` then `design/components.css`. Use `var(--token)` for every colour, font, space and radius.
2. Build the screen from the shell below and the components listed here. Reach for an existing class before writing CSS.
3. Run `python3 design/check_design.py <your files>`. Fix every line it prints, then run it again until it says `design check passed`.
4. Look at the result in both themes (`data-theme="paper"` and `data-theme="night"`).

## Colour

- Grounds: `--ground-0` page, `--ground-1` panels and cards, `--ground-2` raised, hovered or selected rows. Lines: `--line` hairlines, `--line-strong` control borders.
- Text: `--ink`, `--ink-muted` (meta lines), `--ink-faint` (labels on ground-0/1 only).
- **Action colour is fern.** `--fern` fills the one primary button per view, the send button, switches in the on state, the selected tab underline, focus rings and links. `--fern-wash` + `--fern-text` make tinted buttons and selected chips.
- **The agent's voice is ai (indigo).** `--ai` and `--ai-wash` mark agent avatars, agent marks and approval gates. Keep fern for what a person presses and ai for what the agent says.
- Status: `--moss` done / within tolerance, `--ochre` running, `--heat` failed / conflict / destructive, `--ai` needs you, `--ink-faint` planned or idle. Always pair a status colour with a word or glyph.
- `--stripe-1..6` are the warming stripes, for data scales and illustrations only.
- Night is warm sumi charcoal with a trace of moss. Write no blue-black backgrounds.

## Type

- Newsreader serif, regular weight, for page titles (32–36px), section titles and essay text. Never bold the serif.
- Geist for interface text: body 15/24, meta 13/18, labels 12/16 weight 500.
- Geist Mono for IDs, numbers, digests, commands: `r-icon-0312`, `18 core-h`, `F-0002`.

## Controls (Apple HIG ladder)

| Class | Use | Size |
| --- | --- | --- |
| `in-btn in-btn--primary` | the one step that moves work forward | 34px, radius 8 |
| `in-btn in-btn--tinted` | secondary steps in the flow (Branch, Replay) | 34px |
| `in-btn` | everyday actions | 34px |
| `in-btn in-btn--ghost` | toolbars, inline actions | 34px |
| `in-btn in-btn--danger` | deny, delete; place apart from primary | 34px |
| `in-btn--sm` / `in-btn--lg` | dense rows / website calls to action | 28px r7 / 44px r10 |

Controls use 7–10px corners. Pills (999px) are for status tags only. Every control has a visible focus ring (2px fern, 2px offset) and a real `<button type="button">`; icon-only buttons carry `aria-label`.

## The shell every screen uses

- Left navigation: New chat, Search, Projects, Hub, Agents, Compute; pinned projects with their chats nested; recents.
- Top bar: breadcrumb on the left; on the right `{ }` (this screen as data) and at most two actions.
- Page head: serif title, one line of lede, at most one filled button.
- Lists: one row everywhere: status dot · title · one meta line · status word · time.
- Tabs: underline in fern. Filters: segmented control.
- Every row carries a stable `data-id` (c-0412, H2.1, F-0002, r-icon-0312). Every screen has one address shared by app, CLI, GraphQL and MCP, shown by `{ }`.

## Indra patterns to reuse

- **Decision card** (agent update): label "Decision for you", the question, then What changed / If you approve / If you wait / Would change it, then "Would you decide the same with the full trace? Yes / No".
- **Approval gate**: estimate, prior runs, acts as, who approves (by resource scope), then Approve (primary) · Edit plan · Deny (plain).
- **Practice call**: dashed fern border, "Your call · practice budget ε", choices as chips, "logged to the practice ledger".
- **Huddle record**: proposed readings, each with Confirm / Correct; only confirmed lines enter the record.
- **Evidence chip**: verdict word plus number (`64 of 64 within`, `0 of 64 · 18.10 pp`).

## Writing in the interface

- Plain, specific, positive statements. Lead with the answer and its number.
- Name things the way the data does: run IDs, hypothesis IDs, core-hours, pp, K.
- Status words: Needs you, Running, Done, Conflict, Planned, Idle.

## Illustrations

Original ink-garden paintings in an old Japanese style: sumi lines, mist and sand washes, pine green, small human figures raking or tending. Use the stripe colours sparingly as accents. Files: `design/illustrations/`.
