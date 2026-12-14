# From the kScale26 statement to Indra

How each part of *Toward a Federated Climate AI Commons for Earth System Science* becomes a concrete Indra feature. This covers connectors, skills, card design, projects and organisations, model availability and self-improvement, prior-run reuse with version control, and compounding research. Page references are to the supplied PDF (pages 1–10 current; 11–13 marked OLD).

## Pilot status · 14 December 2026

[Try the three screens](https://a3fckx.github.io/indra/) · [Review as a scientist](scientist.md) · [Inspect implementation and upstream code](implementation.md)

The tables below map the proposal to the intended product. Use this status table for what the pilot actually demonstrates.

| Requirement | Demonstrated | Remaining test |
|---|---|---|
| Discover and combine | Commons exposes sources, measured output and a catalogue with pinned revisions. | Have a separately operated provider publish and maintain a compatible capability. |
| Switch assistants | The ClimateClaw client discovered one read-only tool and retrieved both ICON results. OpenCode runs the local assistant. | Ask the same question through two full assistants and repeat with another model. |
| Reproduce a decision | ORX matched 64 R2 values. The notebook exposes the threshold and tolerance assumptions. | Obtain an independent reference and agree on tolerances before scoring an untouched window. |
| Keep authority with providers | Human approval gates local experiments. Two simulated lab policies are available via Docker. | Verify identity, export policy and costs across at least three independent institutions. |
| Improve through review | Local preferences, skill replay and GitHub review templates support separate presentation and method changes. | Review an external contribution and measure its effect on a new case. |

## 1. The statement, part by part

| Statement part | What it asks | Indra feature | Prototype screen |
|---|---|---|---|
| p.1 vision | Assistant of the researcher's choice; discover knowledge, simulations, observations; trusted tools; analysis near the data; evidence to inspect, reproduce, continue | Threads (chat), Ask, Hub, Compute, Evidence | Thread, Ask |
| p.2 central question | Smallest common layer to discover, invoke, combine, evaluate, reproduce across institutions | Capability card (kcp/0.1) + GraphQL graph + MCP/adapters | Connector directory, Hub |
| p.2 minimum profile | What it provides · how invoked · constraints · evidence | The four mandatory blocks of every card | Card panel in the directory |
| p.2–3 principles | Open, federated, verifiable, secure and human-governed, community-governed | Delegated tokens, signed decisions, provider-side enforcement, reviewers | Settings › Approvals, Projects |
| p.3–4 community experiment | One question, agreed reference, ≥3 institutions, ≥2 assistants, different LLMs, replay | Project "kScale hackathon experiment"; benchmark harness; model-swap runs | Projects, Models |
| p.4 evaluation | Realistic tasks, not generic QA; toward an Earth and Climate Agent Benchmark | Benchmark tasks T1–T9 | Website › Benchmark |
| Suppl. A · assistants | ClimateClaw, ClimSight, ClimAgent/HydroAgent stay independent but share capabilities | Assistants join as **peers** (agent-to-agent), not as tools | Directory › Scientific assistants |
| Suppl. A · Earth-system AI | OlmoEarth, FengWu, cBottle, AIFS, GraphCast/GenCast, Aurora, NeuralGCM as callable capabilities | Model capabilities with defined inputs, outputs, versions, provenance | Directory › Earth-system AI; Models |
| Suppl. A · infrastructure | ESGF/CMIP, ESMValTool, Freva, easy.gems, Pangeo/xarray/Dask, observational archives, catalogues, HPC/cloud, BLABLADOR; "use trusted capabilities rather than regenerate procedures" | Connectors for data, diagnostics, knowledge, compute; skills wrap reviewed procedures | Directory › Scientific infrastructure |
| Suppl. B.1 skills and knowledge | Reusable packages of docs, validated procedures, examples, infrastructure instructions, domain rules, multilingual knowledge; survive LLM changes | Skills (SKILL.md + files + tests); project knowledge | Skills |
| Suppl. B.2 tool interoperability | MCP as one option; agent-to-agent later; capability separable from the model | MCP for tools and data; A2A for assistants; GraphQL for the app and CLI | Settings › Connectors |
| Suppl. B.3 capability discovery | Catalogue fields: purpose, provider, I/O schema, protocol, version, compute, locality, auth, licence and citation, validation | The full card layout (section 2) | Card panel |
| Suppl. B.4 federated identity | Who the user is, what they may access, what the agent may do, which actions need approval; no unrestricted credentials | Vault + narrowed short-lived tokens; Approvals tab | Settings › Approvals, Account |
| Suppl. B.5 compute where the data are | Interface says what; node decides how and where | Estimates, plan digests, provider execution | Compute |
| Suppl. C provenance | Inputs, models, code, tool calls, parameters, location, outputs, human interventions; exportable research object | Evidence record + RO-Crate export + replay | Thread › Evidence |
| Suppl. C uncertainty | Observational, ensemble, model, AI-model, extrapolation, resolution, insignificance | Required "scope" and "limits" on every finding | Ask › Finding card |
| Suppl. C benchmarking | Real workflows | Benchmark tasks and axes | Website › Benchmark |
| Suppl. D five questions | Provide? callable? local? evidence? reuse? | Onboarding form; "Five answers" block on every card | Directory card panel; website › Organisations |

## 2. Card design

Every capability, whatever its kind, has one card with three levels of detail.

**Tile (directory grid, ~260 px wide).** Initials tile · name · provider line (always the operator) · one-line purpose · footer: kind tag, interface, locality, status. The status words are fixed:
- *Connected · read/write* — a live connection exists for this project.
- *Listed in statement* — known to the commons, no card published yet.
- *Card published* — the provider has published kcp/0.1, not yet connected here.
- *Validated* — reference tests passed and a reviewer signed the scope.

**Card panel (right side).** Identity row, status and primary action (Connect, Request access, Invite as assistant, Open hub card), then two blocks:
1. *Capability card · kcp/0.1*, the ten catalogue fields of Supplement B.3, in this order: Purpose · Provider · Input/output · Interface · Version · Compute · Locality · Access · Licence and citation · Validation.
2. *Five answers*: the Supplement D questions in the provider's own words.

Unknown values are shown as `[provider to fill]`, never guessed.

**Hub page (full).** Card on top, then tabs: Card · Interface · Evidence · Runs · Discussions. Datasets add a table of *admissible substitutions* (quantity · operation order · use · instead of · tolerance · verdict), which grows with every investigation.

**Assistants are a different kind of card.** An assistant joins as a peer. Its card says who operates it, which capabilities it may call, and its benchmark record. It is never presented as a tool of Indra's own assistant.

## 3. Skills: from artifact to reusable procedure

A skill is `SKILL.md` (name, description, when to use, inputs, steps, evidence returned) plus supporting files (scripts, pinned input manifests, tests).

Lifecycle:
1. **Capture.** Any artifact (chart, table, notebook) or finished hypothesis offers "Save as skill". Indra drafts SKILL.md from the artifact, its run and its code.
2. **Edit.** The person adjusts the name, the trigger ("when should an agent use it?") and the inputs.
3. **Test.** The skill runs against the reference that produced the artifact; it passes only if the replay matches (the ICON skill: 64 of 64 rows).
4. **Share.** Only me · organisation · public hub.
5. **Govern.** In Settings › Skills, each skill is either loaded automatically or used only when invoked.

Skills survive model changes because they hold procedure and evidence, not prompts tuned to one model (Supplement B.1).

## 4. Projects and organisations

Modelled on always-on assistants' projects and on institutional reality:
- **Organisation** (e.g. Phi9): members, identity provider, default policies, compute budget, shared skills and connectors.
- **Project** (e.g. Indra pilot): instructions every thread follows, knowledge files, members (people and their delegated agents), shared connectors and skills, inherited policies.
- **Institutions in the net**: each one onboards through the five answers, keeps its data and rules, and can be a member of a project without joining the organisation. The hackathon experiment is one project with members from at least three institutions.

## 5. Models available, and progress made by AI

**Availability.** Two registries:
- *Assistant models* (planner, reviewer): hosted APIs, institute endpoints, local open-weight models, community services. They are swappable per role, and capabilities stay unchanged.
- *Earth-system models*: simulations (as datasets) and AI models (as callable capabilities). Each has versions; each entry shows whether it is on the net and its benchmark record.

**Progress by AI, under review.** The improvement loop:
1. *Propose*: agents suggest a better skill version, a planner rule, or a new hypothesis (generation, then review, then ranking among competing proposals).
2. *Test*: replay against the agreed reference. Anything that cannot be tested is parked, not promoted.
3. *Review*: a person promotes or rejects.
4. *Version*: the old version stays citable; nothing is overwritten.
5. *Fuel*: the new evidence feeds the next answer and plan.

The prototype shows four examples:
- a skill version bump (1.0.0 → 1.1.0) with a passing replay, awaiting review;
- a tournament-ranked hypothesis that is parked because it cannot be tested yet;
- a planner rule learned from H1 and H2, promoted by a person;
- a scheduled model-swap run, which is the statement's core test.

## 6. Prior runs and version control

Every plan is content-addressed:

```
planDigest = sha256( capability revision
                   + input object hashes (or dataset revision + selection)
                   + parameters
                   + code revision
                   + execution image )
```

Before any run, the planner queries `prior(planDigest)`:
- **Exact match**: reuse the evidence and spend no compute. Say so ("Already run. Reusing the existing result"), and offer "Run anyway", which needs a reason and becomes a replay.
- **Near match** (same dataset and statistic, different zoom or window): show the prior result and propose the delta only.
- **No match**: estimate, gate if needed, run.

Versioned objects: capability cards (immutable revisions), skills (semver), hypotheses (git branches), runs (immutable), evidence (append-only), findings (revisions with history). Relationships: `supersedes`, `refines`, `contradicts`, `replays`, `derivedFrom`. Corrections create new revisions. Old ones stay citable, with a visible "superseded" mark.

## 7. Compounding research

Ask works like an answer engine whose first source is the net's own evidence:
1. Search findings, runs and hub cards; then papers; then the web (each toggleable).
2. Check for prior runs before planning anything.
3. Answer with numbered citations to evidence, cards, papers and guides; state open gaps.
4. Write back a **Finding** (claim · scope · limits · evidence links · revision), update the hub card's substitution table, add planner rules and skill test cases, and feed benchmark references.

Each answer makes the next one cheaper (reuse) and sharper (rules, substitutions, tests). That is the "knowledge as fuel" loop: the net learns from every run it records, under the same review rules as everything else.

## 8. GraphQL additions (proposal; extends `research/contract.graphql`)

See `schema/knowledge.graphql`.
