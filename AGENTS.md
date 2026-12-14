# Indra: notes for coding agents

Indra is a federated climate-AI research system: projects of chats, hypotheses, runs and findings, with agents that plan, run and review, and a hub of data, models and skills from many organisations.

## Where things are

- `docs/`: product, research, versioning (jj model), commons mapping, app structure.
- `schema/`: GraphQL schemas (`knowledge.graphql`, `history.graphql`) and JSON schemas for capability cards and evidence.
- `research/`: the ICON pilot (`research/icon/check.py`, `daily.csv`).
- `design/`: the design system as files: `tokens.json`, `tokens.css`, `components.css`, `check_design.py`, illustrations.
- `.agents/skills/indra-design/`: how to build UI that matches the design system.

## Rules for UI work

- Read `.agents/skills/indra-design/SKILL.md` before writing any UI.
- Every colour, font, space and radius comes from `design/tokens.css`. Fern green is the action colour; indigo is the agent's voice.
- Finish UI work by running `python3 design/check_design.py <files>` until it prints `design check passed`, and look at the result in Paper and Night.

## Rules for research code

- Pin packages; record the plan digest for every run; leave numbers as the run produced them.
- Write hypotheses and tolerances before reading results.
