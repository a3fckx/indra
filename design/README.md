# Indra design

Warm, editorial and calm, in the manner of Anthropic's own design and always-on assistants like Claude Duet. Every colour comes from the climate, and the pictures are original ink-garden paintings in an old Japanese style.

- **Design system** (tokens, type, components, guidelines) in [design-system](design-system/)
- **App prototype** in [app](app/) (screen sources in `app/canvas/`, screenshots in `app/screens/`)
- **Building screens in code:** read `AGENTS.md`, import `tokens.css` and `components.css`, and run `python3 design/check_design.py <paths>` before you finish.

## Files

| File | What |
|---|---|
| `tokens.json` | source of truth for every value |
| `tokens.css` | tokens as CSS variables (imported by `prototype/`) |
| `components.css` | the component layer (imported by `prototype/`) |
| `indra.css` | tokens and components in one file, as the design canvas uses it |
| `check_design.py` | colours from tokens, control radius, text size, contrast |

## Palette (Paper theme)

| Token | Hex | From the climate | Role |
|---|---|---|---|
| ground-0 / ground-1 / ground-2 | #F4F0E6 / #FBF9F3 / #E9E2D2 | washi paper | navigation and panels / page / selected items and your messages |
| bubble · field | #F1ECE1 · #FFFFFF | paper | Indra's messages · inputs, gray buttons, decision cards |
| ink | #1B2A33 | deep sea | text |
| fern | #1E6B57 | fern in the forest understory | the one action colour: buttons, send, switches, selected tab, focus, links, task chips |
| ai | #264F6E | ai-iro indigo, deep ocean | the agent and "needs you"; never a button fill |
| ochre | #8A5B12 | dry earth, sun | running |
| moss | #3C6844 | forest | done, within tolerance |
| heat | #A93C2A | warming stripes, hot end | conflict, outside tolerance |
| glacier | #2F6E8C | ice water | data |
| stripe-1…6 | #1F4A66 → #9A3323 | warming stripes | charts, cover |
| sumi / mist / sand / pine | | ink, mist, gravel, pine | illustration only |

Radius per job: 6 chips and tags · 8 every control · 12 cards, gates, tables · 16 bubbles, composer, task card · round only for dots, avatars and meters.

Type: Newsreader (serif display, essay), Geist (interface), Geist Mono (machine-made text).

## Illustrations

`illustrations/` holds the four original SVG paintings used on the site (garden hero, rakers, rain bridge, wave sea). They were generated as layered vector washes with paper grain; regenerate or replace them with commissioned paintings in the same manner.
