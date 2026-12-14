# Indra app — structure, agents, memory and similar work (v0.3)

[Prototype](../design/app/) (19 screens in five labelled rows).

## Navigation (nested sidebar)

```
Indra
  New investigation   ⌘N
  Ask                 ⌘K
  ▾ Projects
      ▾ Indra pilot
          Threads · Hypotheses · Notebooks · Artifacts & issues · Project memory
      kScale hackathon
      Agent benchmark
  ▾ Explore
      Similar work · Hub · Models · Connectors
  ▸ Library
      Skills · Notes → paper · Packages
  Compute             142/400
  ▸ Phi9 (organisation)
      Members & access · Settings
  [profile: ORCID · GitHub · Hugging Face]
```

Every page has a header with sub-tabs underneath:
- **Thread:** Chat · Notebook · Artifacts · Similar work · Discussion, plus a live activity strip showing what the always-on agent is doing.
- **Project:** Overview · Threads · Notebooks · Artifacts · Packages · Issues · Discussions · Members.
- **Organisation:** Members · Access requests · Connected platforms · Agents (A2A) · MCP servers · Policies.
- **Profile:** Agents · Models and roles · Memory · Context flow.
- **Models:** Earth-system models · Assistant models · Progress loop.

## Agents (pattern borrowed from Ai2 Asta)

Each agent has a name, a one-line promise, a description, the model role it uses, and a benchmark category. Each offers "Try it" and "Fork the code".

| Agent | Does | Model role | Benchmark category |
|---|---|---|---|
| Find data | dataset, revision, grid, variables; reads tested substitutions | planner | data and literature |
| Find papers | decomposes, searches, follows citations, links papers to datasets and findings | planner + reranker | data and literature |
| Summarize evidence | cited mini-review from findings and papers, with scope, limits and gaps | reviewer | synthesis |
| Analyze near the data | drafts code from skills, runs it after a gate, returns plots, tables and evidence | planner + code | data analysis |
| Reproduce | replays from pinned inputs, checks digests, diffs outputs | deterministic | end-to-end discovery |
| Review | critiques plans and claims, ranks hypotheses | reviewer | review |

The benchmark follows AstaBench's grouping (literature understanding, coding and execution, data analysis, end-to-end discovery). Each category has its own leaderboard, and every score is reported with compute and model cost.

## Which model does what

| Role | Default | Purpose |
|---|---|---|
| Planner | Claude Opus 5.5 | hypotheses, tests, plans, analysis code, reading plots |
| Reviewer | Claude Sonnet 5.5 | critique, ranking, mini-reviews |
| Embeddings | institute-hosted (to choose) | similar work, memory recall |
| Reranker | to choose | ordering retrieved passages |
| Local measurement | typed study interpreter | check an archive without sending a prompt |

## Memory and context flow

- **Personal memory:** yours across projects, editable, never shared outside the organisation.
- **Project memory:** decisions, findings and rules shared by project members (e.g. "coarse zoom admissible for means, not exceedance shares").
- **Thread context:** the current conversation.
- **Prior threads:** recalled by embedding similarity within the project; they enter as short summaries with links, never as full transcripts.

Each turn assembles, from most stable to most specific: project instructions → personal memory → project memory → recalled prior threads → findings and evidence → tool results (including the prior-run lookup) → the message.

## Similar work and clustering

- **Indexed:** findings, runs, hub cards, papers, notebooks, discussions and skills, re-indexed on every write.
- **Map:** a 2-D projection of the embeddings, with clusters named by a small model from their most central items. People can rename clusters.
- **Accelerate panel:** reuse a prior run, point to a neighbouring cluster that may already answer the question, link overlapping threads, request access to another organisation's findings (titles visible, content after approval).

## Collaboration and reproducibility

- **Notebooks:** pinned environment (from `check.py`: python 3.12, xarray 2026.12.0, numpy 2.5.5, zarr 3.4.2, numcodecs 0.17.1, requests 2.34.2, pandas 3.1.2), hashed inputs, Replay all, Fork, comments per cell, notes collected for the paper.
- **Notes → paper:** notes from findings, notebook cells, comments and papers; inserting one brings its citation. Export to LaTeX or Overleaf, and mint a DOI on Zenodo.
- **Issues:** synced with GitHub. Agents open issues for follow-ups they can't do alone, and closing one links its evidence.
- **Access requests:** outgoing (e.g. DKRZ hackathon project bb1153) and incoming, approved by the owning organisation under its own rules.
- **Connected platforms:** ORCID, GitHub, Hugging Face, Zenodo, Google Scholar, alphaXiv.
- **Protocols:** A2A agent cards for peer assistants; MCP for tools and data.

## Model registry facts used (as of December 2026)

- AIFS ENS (ECMWF): operational since 1 July 2025, 51 members, 31 km, 15 days at 6-hourly steps; v2 implemented 12 May 2026. AIFS Single operational since 25 February 2025. Open data under CC BY 4.0.
- GenCast (Google DeepMind): 15-day ensemble, 0.25°, 12-hour steps. WeatherNext Gen datasets were deprecated in July 2026 in favour of WeatherNext 3 (0.05° stations, 0.1° surface, 0.25° levels, hourly).
- Aurora (Microsoft): 1.3B-parameter foundation model, about 0.1° (~11 km); Aurora 1.5 adds hourly output and ensembles.
- NeuralGCM (Google Research): precipitation model trained on satellite observations at 2.8°, stable for decadal runs (Science Advances, 2026).
- cBottle (NVIDIA): cascaded diffusion emulating 5 km global simulations on HEALPix; field-tested at the WCRP km-scale hackathon.
- A2A: complements MCP for agent-to-agent communication across organisations; v1.0 stable; moved to the Agentic AI Foundation alongside MCP (August 2026).
