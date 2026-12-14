# Research notes behind Indra

Compiled 12 December 2026. Each section says what the source is and what Indra takes from it.

## 1. The brief: kScale26 summit statement

*Toward a Federated Climate AI Commons for Earth System Science* (Kadow, Koldunov, Ekinci, Hall, Prein, Lee, Hinz, Watt-Meyer, Arora, Muetzelfeldt, Kluft et al.).

- Asks for a federated, secure, open **Climate AI Commons**: a shared interoperability and trust layer, explicitly *not* a chatbot, a central platform or one preferred foundation model.
- Central question: the smallest common layer that lets independently developed capabilities be discovered, invoked, combined, evaluated and reproduced across institutions.
- Minimum profile per capability: what it provides and for which purpose; how it is accessed (open interfaces); constraints (data locality, authentication, permissions, compute); evidence (versions, provenance, citations).
- Principles: open and interoperable; federated and institutionally controlled; verifiable and reproducible ("leave a scientific record, not a chat history"); secure and human-governed (explicit identity, permissions, limits, approval for consequential actions); inclusive and community-governed.
- Proposed experiment for the next km-scale hackathon: one question with an agreed reference; components from several institutions (≥3); at least two independent assistants; repeat with different LLMs; results within tolerance; replay by another participant.
- Supplements: capability catalogue fields; federated identity ("agents should not receive unrestricted credentials"); compute where the data are; provenance fields; uncertainty types; benchmark tasks (CMIP discovery, indices, calendars/units, area weighting, ensembles, obs evaluation, implausible results, code changes, reproducing published diagnostics).

**Indra takes:** the four-part profile (→ `schema/capability-profile.schema.json`), the experiment design, the benchmark task list, and the trust principles as non-negotiables.

## 2. OpenResearch and the `orx` CLI (alphaXiv)

Local-first, MIT-licensed workspace that turns coding agents (Claude Code, Codex, OpenCode) into research agents. `orx up` opens a local dashboard; the CLI drives projects, experiments, runs, logs, artifacts, an evidence DB (read-only DuckDB via `orx query`), literature search (`orx lit`, `orx paper`) and compute (`orx compute`, `orx instance create`; backends hf, modal, k8s, ssh, slurm, local, managed).

- Data model: project → experiment tree (each node is a git branch) → runs (logs, artifacts, W&B links).
- Principles: immutable baseline; fixed run contract inherited by children; vary code, not knobs; grow downward, not sideways; git as the code interface; literature first; ids never mix.

**Indra takes:** the git-native hypothesis tree, the immutable-baseline and fixed-contract rules, the evidence DB idea, and a CLI where research verbs are first-class (`indra hyp branch`, `indra plan`, `indra replay`).

## 3. Hugging Face Hub and the `hf` CLI

Repositories for models, datasets and Spaces, each with a card (README with metadata), a "use this" snippet, discussions and pull requests. The `hf` CLI covers auth, download/upload, repos, cache verification, papers, buckets, skills for AI assistants and **Jobs** (run and schedule compute on Hub infrastructure, `hf jobs uv` for scripts with inline dependencies); output formats include `agent` and `json`.

**Indra takes:** a card per capability, "Use this" (CLI · GraphQL · Python) on every page, discussions as reviews, jobs next to the hub, and agent-friendly output formats.

## 4. GraphQL federation

Independent subgraphs, each owned by a team, composed into one supergraph that clients query as a single schema; entities are shared by keys across subgraphs; open federation can wrap non-GraphQL APIs.

**Indra takes:** one typed graph for agents and the app, with each institution running its own subgraph or adapter over existing protocols (Zarr, MCP, OGC, Slurm). Subscriptions carry live run events (`changes(id, after: cursor)` in the contract).

## 5. Always-on agents (Claude Duet and peers)

Claude Duet (research preview from 21 October 2026, Pro and Max) is a separate app with one ongoing thread, a daily morning brief, check-ins every few hours, background tasks on a hosted machine, notifications when work finishes or needs review, and approval gates before sending messages, paying, signing or deleting. Credentials stay outside the model's environment (the Managed Agents design). Peers this autumn: OpenAI's ChatGPT Dots, Meta's Muse. Claude Code's agent view (`claude agents`) shows background sessions by state: working, needs input, done.

**Indra takes:** the one-thread model, quiet background work, gates that show exactly what will happen, credentials the model never sees, and a calm, warm visual tone.

## 6. AI co-scientist (Google DeepMind / Research)

Multi-agent system (generation, reflection, ranking via Elo tournament, evolution, proximity, meta-review) that generates, debates and evolves hypotheses, scaling test-time compute asynchronously; published in Nature (May 2026) and offered as "Hypothesis Generation". Arbor (RUC-NLPIR) grows a hypothesis tree with real experiments and held-out evaluation.

**Indra takes:** tournaments and reviews for proposing and ranking hypotheses, with one addition: a hypothesis only gains standing when a fixed test runs against real data and returns evidence.

## 7. The km-scale community and its data

The WCRP Global km-scale Hackathon (May 2025; about 700 participants at 10+ nodes) standardised outputs of km-scale models on the HEALPix grid as cloud-accessible Zarr, indexed by an intake catalogue with locations × datasets (Gettelman et al., BAMS; Ziemen et al., EGU26 "km Scales Hacked at Global Scale"; easy.gems HEALPix guides). Data at DKRZ (project bb1153), ECMWF/AWI IFS-FESOM, and other nodes.

**Indra takes:** HEALPix catalogues as the first hub entries, locations as compute nodes, and the first investigation (`research/icon/`), which found that the global mean survives z3→z0 coarsening (max 0.000007212 K over 64 days) while the >300 K area share does not (max 18.10 pp). Design consequence: record admissible substitutions per quantity and operation order on dataset cards.

## Sources

- kScale26 Summit Statement (PDF provided by the user).
- alphaXiv OpenResearch: github.com/alphaXiv/OpenResearch; openresearch-cli skill.
- Hugging Face Hub CLI docs: huggingface.co/docs/huggingface_hub/guides/cli.
- IBM, "What is GraphQL federation?"; Apollo Federation subgraph docs.
- Claude Duet coverage: Digital Applied (21 Oct 2026), Zapier; Anthropic engineering, "Scaling Managed Agents"; Claude Code docs, agent view.
- Google DeepMind, "Co-Scientist" (19 May 2026); arXiv:2502.18864.
- Digital Earths Global Hackathon catalogue and talks; BAMS preprint (Gettelman et al.); EGU26-10714; easy.gems.
