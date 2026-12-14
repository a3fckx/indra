# Indra — product definition (v0.1)

## One sentence

Indra lets always-on research agents test hypotheses against data, models, diagnostics and computers where they already live, with people deciding and every result replayable.

## Surfaces

| Surface | For | Modelled on |
|---|---|---|
| **Threads** (app, phone) | one ongoing thread per investigation, approval gates | always-on agents (Claude Duet) |
| **Tree** (app) | hypotheses as git branches with fixed tests, runs and evidence | OpenResearch experiment tree |
| **Hub** (web) | a card per capability, "Use this", tested substitutions, discussions | Hugging Face Hub |
| **Atlas** (web) | kinds of models, techniques with suggestions and reviews, relevant media | field guide / review site |
| **Journal** (web) | essays, field notes, people | Cosmos Institute–style essay blog |
| **Benchmark** (web) | Earth and Climate Agent Benchmark tasks and results | community intercomparisons |
| **`indra` CLI + GraphQL** | everything above as commands and typed operations | `orx`, `hf`, GraphQL federation |

## Vocabulary (= GraphQL types in `research/contract.graphql`)

Investigation (shown as a thread) · Hypothesis (exploratory | confirmatory) · Test (protocol, reference, tolerance, unit) · Run (PLANNED, NEEDS_APPROVAL, QUEUED, RUNNING, SUCCEEDED, FAILED, CANCELLED) · Evidence (WITHIN_TOLERANCE, OUTSIDE_TOLERANCE, INCONCLUSIVE, INVALID, PENDING) · Estimate · Decision · Capability (DATASET, KNOWLEDGE, DIAGNOSTIC, MODEL, COMPUTE).

## CLI sketch

```
indra login | indra up
indra hub search "<query>" | hub show <id> | hub card <id> [--substitutions]
indra thread new "<question>" [--uses <capability>] | thread watch
indra hyp branch <parent> --claim "<claim>" --mode exploratory|confirmatory | hyp tree
indra plan <hyp> --on <node>          # → Estimate
indra gate ls | gate approve <estimate> | gate deny <estimate>   # → Decision
indra run <hyp> | wait <run> | logs <run> | evidence <hyp>
indra replay <run> [--as <identity>]
indra q '<graphql>'                   # raw query, mutation or subscription
indra compute ls
```

Every command maps to one GraphQL operation; output formats `human | json | agent`.

## Trust model

- Agents hold delegated, narrowed tokens (user → agent, never widened); they never see the user's credentials.
- Above a person's threshold, a run needs a Decision signed for the exact plan digest; it expires.
- Publishing, sharing protected data and deleting always need a person.
- Data stay with the provider; only results, sized and priced in the Estimate, leave.
- Results carry evidence: inputs with hashes, code version, parameters, execution location, people's decisions, a replay command.

## Organisation onboarding

1. Describe a capability in five answers (provides · callable · stays local · evidence · needed to reuse) → card (kcp/0.1).
2. Connect the institution's existing sign-in.
3. Set policy: who may discover, read, compute; what may leave; approval thresholds.
4. Validate with reference tests; community reviewers can mark it validated.
5. Publish: private, partners, or public.

Planned connections: JupyterHub, HPC shell (Slurm), MCP for assistants (Claude, ChatGPT, local models), VS Code, intake/STAC/ESGF import, GitHub, Slack/Mattermost, Zotero.

## Atlas

- Models by kind: km-scale physics (ICON, IFS-FESOM), AI forecasters (AIFS, GraphCast, FengWu, Aurora), probabilistic (GenCast), hybrid (NeuralGCM), generative emulators (cBottle), EO foundation (OlmoEarth).
- Techniques with status (supported by evidence · not admissible as tested · suggested · open), suggestions, and reviews that always name who made them: an agent with its evidence, or a named human reviewer.
- Media: papers, talks, notebooks and statements linked to a capability or investigation; agents propose, people confirm.

## Benchmark

Tasks T1–T9 from the statement (discovery, indices, calendars/units, area weighting, ensembles, observations, plausibility, code, reproduction). Axes: correct (vs reference), traceable, replayable, honest (uncertainty), frugal and safe (compute, gates). Rows pair assistant × language model with capabilities fixed.

## Next build steps

1. Hub service + capability profile validator (schema in `schema/`).
2. GraphQL gateway implementing `research/contract.graphql`, with a DKRZ HEALPix adapter.
3. `indra` CLI over the gateway.
4. Agent runtime: thread loop, gates, credential injection, evidence recorder (RO-Crate export) and replay.
5. The hackathon experiment: three providers, two assistants, two LLMs, GMST-anomaly or the ICON grid question as reference.
