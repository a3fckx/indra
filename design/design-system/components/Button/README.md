# Button

Buttons are verbs on a specific object: "Approve 18 core-h", "Branch from H2", "Replay run". They follow Apple's Human Interface Guidelines: four levels of emphasis, three sizes, one corner radius and one action colour, fern.

## Emphasis, from loudest to quietest
- **Filled** `.ix-primary`: `--fern` fill, `--fern-ink` label (6.4:1). One per view, for the step that moves the work forward.
- **Tinted** `.ix-tinted`: `--fern-wash` with a `--fern-text` label (6.9:1). Secondary steps that still belong to the flow.
- **Gray** `.ix-ghost` (and `.ix-pill`, its small form): `--field` surface, `--btn-line` hairline, ink label. Everyday actions.
- **Plain** `.ix-plain`: fern label only; a wash appears on hover. Toolbars and inline actions.
- **Destructive** `.ix-danger`: gray button with a `--heat` label, placed apart from the filled one.

## Sizes
All sizes use `--radius-control` (8px). Small `.ix-sm` 28px · regular 34px · large `.ix-lg` 44px, the touch minimum, for the website.

## Relatives
- **Icon button** `.iv-ib`: 32px, ink-muted glyph, `.on` turns it fern-wash (for toggles like the side panel or `{ }`, the data view).
- **Send** `.ix-send`: 32px fern square with an up arrow, always at the end of a composer.
- **Toggle chip** `.ix-chip` (`.on`): options inside a composer (Hub, Web, Terminal).

## Behaviour
Hover darkens one step (`--fern-hover`), press darkens again (`--fern-press`) and scales to 98.5%. Disabled is 40% opacity. Focus is a 2px `--focus` ring offset 2px. Use a real `<button>` (or an `<a>` for navigation); icon-only buttons carry `aria-label`. `--ai` indigo never fills a button: it is the agent's colour.

The legacy `.in-btn` classes map onto the same ladder (`--primary`, `--tinted`, `--ghost` = plain, `--danger`, `--sm`, `--lg`).
