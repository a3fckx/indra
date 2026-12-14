# Indra

**A garden of evidence for Earth-system science.** In the old image of Indra's net, a jewel sits at every knot and each one reflects all the others. Indra applies that image to research. Every institution's data, models, diagnostics and compute sites are jewels in the net. Each stays where its owner runs it, and each can be seen and used from every other. Indra is also the god of weather and rain, which suits a system built first for climate science.

The look borrows from two places. Its calm and warmth come from Anthropic's own design and from always-on assistants such as Claude Duet: warm paper, a serif voice, generous space and soft shapes. Its pictures come from ink paintings of old Japanese gardens: mist, stone, raked gravel, pine, and small people at work in the landscape. Every colour comes from the climate itself: ocean, ice, forest, earth, sun and the warming stripes.

## Surfaces

| Surface | Feels like | For |
|---|---|---|
| **Everything** (app) | one always-on stream across projects, after Claude Duet | updates as bubbles, tasks as inline chips, decisions as cards, the task beside it |
| **Projects and chats** (app) | a Claude project | a project holds many chats; instructions, files, memory, hypotheses, history and compute rules are shared by every chat in it |
| **Chat** (app) | a conversation with a team of agents | the thread, approval gates, and a side panel of evidence, artifacts, terminal and people |
| **Hypotheses and History** (app) | a theory store and a jj change graph | claims with their tests and runs; every change, revset and operation, with undo |
| **Hub** (app and web) | a model hub, a card per capability | data and tools, models, assistants, skills |
| **Journal** (web) | an essay-led institute blog | long-form essays, field notes, people |
| **`indra`** (CLI), **GraphQL**, **MCP** | one address per screen | every screen's objects, read and acted on by people and agents alike |

## Vocabulary

Use these words exactly. They are the types in the Indra GraphQL contract.

- **Project**: a body of work holding many **chats**. A chat is one research question and its conversation.
- **Task**: a unit of work an agent carries, shown in Everything and Tasks.
- **Hypothesis**: a claim branched from a parent, *exploratory* or *confirmatory*.
- **Test**: protocol, reference and tolerance with a unit, fixed before results are read.
- **Run**: states `PLANNED · NEEDS_APPROVAL · QUEUED · RUNNING · SUCCEEDED · FAILED · CANCELLED`.
- **Evidence**: verdicts `WITHIN_TOLERANCE · OUTSIDE_TOLERANCE · INCONCLUSIVE · INVALID · PENDING`.
- **Estimate** and **Decision**: the price of a plan, and the person's signed answer to it.
- **Capability**: a jewel in the net, kind `DATASET · KNOWLEDGE · DIAGNOSTIC · MODEL · COMPUTE`.

## Principles

1. **Every number carries its evidence.** A metric appears with its evidence (verdict, tolerance, run, hash). A number without one is a draft and says so.
2. **Agents work; people decide.** Background work is quiet. Colour is spent on decisions and on verdicts that changed.
3. **Show what will happen.** A gate states the exact action, the node, the estimate and the plan digest. People approve one plan, never a blanket permission.
4. **The owner stays visible.** Every capability and result names the institution that runs it. Indra never implies it holds the data.
5. **Agent-native.** Every screen has one address shared by the app, the CLI, GraphQL and MCP, shown under the `{ }` button; every row carries its object's stable ID.
6. **One of each.** One row, one tab style, one filter style, one action colour, one status vocabulary. Space and type carry the structure; lines are hairlines; shadows appear only on floating layers.

## Colour: a climate palette

Paper (warm washi) is the primary theme; Night (sumi ink: warm charcoal with a trace of moss) serves the terminal and late work. Every hue names something in the climate system.

| Role | Token | Climate source | Used for |
|---|---|---|---|
| Action | `--fern` | fern in the forest understory | everything a person presses: filled buttons, send, switches, the selected tab, focus rings, links, task chips |
| Agent and attention | `--ai` | ai-iro indigo, the deep ocean | the agent's avatar and marks, the "Needs you" status, a task chip that waits on you. Never a button fill |
| Running | `--ochre` | dry earth and sun | work in progress |
| Done / within tolerance | `--moss` | forest | finished work and good verdicts |
| Conflict / outside tolerance | `--heat` | the warm end of the warming stripes | conflicts, failures, destructive actions |
| Surfaces | `--ground-0` nav and panels · `--ground-1` page · `--ground-2` selected, your messages · `--bubble` Indra's messages · `--field` inputs, gray buttons, decisions | paper | structure |
| Data | `--glacier`, `--stripe-1`…`--stripe-6` | ice, water, the warming stripes | charts, maps and the cover; never for UI state |
| Illustration | `--sumi`, `--mist`, `--sand`, `--pine` | ink, mountain mist, gravel, pine | paintings only |

Indigo (the person is needed) and ochre (the machine working) sit on opposite sides of the wheel, so "waiting for you" never looks like "working". Moss and heat are close in lightness, so the status word always travels with the dot.

## Type

**Newsreader**, a serif, for display, headings, pull quotes and essay body, always at regular weight. **Geist** for interface text. **Geist Mono** for everything machine-made: ids, hashes, commands, queries and every number from a run. All three load from Google Fonts. Write numbers with their unit and reported precision (`0.000007212 K`, `18.10 pp`).

## Shape and space

4px grid up to `--space-24` (96px) around essay openings and paintings. One radius per job:

| Token | Value | For |
|---|---|---|
| `--radius-sm` | 6px | inline task chips, tags, segment thumbs |
| `--radius-control` | 8px | every control: buttons of all sizes, icon buttons, inputs, search, chips, segments, logos |
| `--radius-md` | 12px | cards, gates, tables, the data view |
| `--radius-lg` | 16px | message bubbles, the composer, the task card |
| `--radius-full` | 999px | status dots, avatars, meters, the floating pill. Never buttons |

## Illustration: ink-garden paintings

Indra's pictures are original paintings in the manner of old Japanese garden and landscape art: sumi ink on washi, layered washes, and plenty of empty paper.

- **Motifs:** a karesansui garden of raked gravel whose ripples circle the stones (the jewels of the net), distant mountains in two or three mist washes, a pine branch, a pavilion or bridge, rain, waves, cloud bands.
- **People:** small figures inside the landscape, at work: a researcher reading at a pavilion, two people raking gravel, someone carrying a lantern along a path. They are never portraits of real people.
- **Palette:** `--sumi` for line and the darkest wash, `--mist` for distance, `--sand` for gravel, `--pine`, and at most one accent from the climate palette (indigo water or an ochre sun).
- **Making them:** flat layered shapes with soft opacity, never glossy gradients or 3D. Compositions are our own and are never copies of a specific historical painting. Where a real public-domain print is used, credit the artist and the collection beside it.
- **Where:** website heroes and essay openings, and empty states in the app ("No hypotheses yet"). Never behind data or text.

## Writing

Calm, plain and specific, in the voice of an essay rather than a dashboard.

- Lead with the verdict, then the number, then the scope: "Within tolerance · max 0.000007 K · 64 daily records, z0 vs z3."
- State limits next to results ("One simulation; neither grid is ground truth").
- Name people's decisions as decisions ("You approved 18 core-h on DKRZ Levante").
- Buttons are verbs on an object: "Approve 18 core-h", "Branch from H2", "Replay run".
- Reviews and suggestions always show who or what made them (a person, or an agent with its evidence) and never invent a voice.

## Components

One stylesheet, `components/bundle.css`, plain CSS with no JavaScript. The app prototype uses the same file as `indra.css`. Prefixes: `iv-` for layout and content, `ix-` for controls; `in-` classes are kept for older screens.

Shell: Navigation · top bar with breadcrumb · DataView. Lists: Row · RailRow · Badge (status). Actions: Button · Controls (tabs, segment, search, switch, composer). Conversation: ThreadMessage · StreamCard · TaskPanel · ApprovalGate. Domain: CapabilityCard · EvidenceChip · HypothesisNode · Terminal.
