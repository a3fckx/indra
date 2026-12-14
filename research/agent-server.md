# Indra with OpenCode, Open WebUI and Open Terminal

13 December 2026 · [Local setup](../prototype/README.md) · [Component bindings and recovery](components.md) · [Inspect agent code](http://127.0.0.1:4317/#library/code) · [Ai2 analysis](ai2.md)

## The product decision

A scientist opens an investigation and asks whether a cheaper grid is adequate. The analyst computes the differences. A reviewer reads those measurements. The scientist taps **Simplify**, keeps an explanation as a private note, then copies a deliberate revision to a project artifact. A second scientist can take the calculation into an institutional work environment. The numerical result and the commentary have different authority.

Use **OpenCode as the agent server**. Keep the thread, research record and decisions in Indra. Let an institution keep its existing assistant, model gateway and compute provider. This accommodates the summit proposal and keeps the scientist in one conversation.

| Layer | Responsibility | Pilot implementation |
|---|---|---|
| Indra | Project, notes, evidence, approvals, artifact revisions, CLI and UI | GraphQL on loopback with a queue, persisted requests and server-sent refreshes |
| OpenCode | Role definitions, model routing, resumable conversations and streamed output | Direct ACP over stdio, isolated local profile, one process per active turn |
| Scientific tools | Dataset discovery, methods and testable results | Local ICON worker, optional Asta title search, fixed public OpenAPI comparisons |
| Open WebUI | Another client for labs already using it | Standalone OpenAPI endpoint, separate from the private service. Full Open WebUI client integration remains untested |
| Open Terminal | Files, Python workspace, shell and persistent environment | Portable Python replay for manual inspection and execution. No terminal API credentials or machine provisioning |
| ORX or institutional scheduler | Run experiments near the data | Future provider adapter. Keep its native experiment, job ID, budget and receipts |

## Why ACP here

[OpenCode's API reference](https://opencode.ai/docs/build/api) describes a broad, experimental HTTP surface. [ACP](https://opencode.ai/docs/cli/acp/) supplies session and turn operations through a private process. The local installation is OpenCode v2.4.5. Its CLI offers `serve`, `api`, `acp` and `run`. A disposable profile loaded the custom Markdown role in `debug agents`; the tested standalone `GET /api/agent` returned an empty list. Rely on observed ACP negotiation for this version. The old Labs launch example includes a flag this build does not advertise. Set the child working directory when spawning it.

The [adapter](../prototype/service/opencode.mjs) starts the actual OpenCode executable with `acp`, initializes protocol version 1, creates or loads a conversation and chooses the requested mode. It selects the local model via `session/set_config_option`, verifies the selected model and collects only new assistant text after `session/prompt`. The older `session/set_model` call was rejected by this installation. Loading history cannot itself append another answer. Tool requests are declined. The app renders the final draft, keeping model reasoning out of the notebook.

The queue owns continuity. Browser closure does not cancel a turn. Pause prevents new starts. Stop interrupts the current processes. Restart preserves queued work and marks interrupted work for human attention. A turn has a two-minute timeout. The process exits after each turn to free memory. OpenCode stores the reloadable session under the workspace's private runtime directory.

For shared infrastructure, a provider could operate a long-lived OpenCode HTTP service and a model pool. Make that service a backend dependency behind a tenant-scoped adapter. Preserve the external session ID, record server version and capabilities at startup, and test disconnection, cancellation and replay before switching transports. The UI should only need Indra’s narrow API.

## Agents as code

[OpenCode agent files](https://opencode.ai/docs/agents/) combine a prompt, role metadata and permissions. The local Markdown files are the executable definitions, and the Library reads those same files. The current profile uses three separately selectable primary roles.

| Role | Input | Output | Cannot decide |
|---|---|---|---|
| [Planner](../prototype/agents/indra-planner.md) | Question and recent run summaries | Proposed prediction, control and rejection criterion | Authority to start a job |
| [Reviewer](../prototype/agents/indra-reviewer.md) | Observed results | A critique with limits | Scientific acceptance or independent reproduction |
| [Explainer](../prototype/agents/indra-explainer.md) | Selected message or question | Plain-language draft | Whether a result can generalize |
| ICON analyst | Structured parameters | SHA-256 receipt and daily series | Whether the model represents actual weather |

Each model turn records its role, a fingerprint of Markdown, runtime settings, result formatting code and weights, the input run IDs and the OpenCode session. A change to the role revision starts a fresh conversation. A scientist can request a fresh session explicitly. The context contains the thread question, up to four recent completed run summaries, the request and an optional selected excerpt. OpenCode restores that role's prior conversation within this thread. Nothing automatically includes other project discussions, personal notes or the full dataset.

Keep the [Asta](https://allenai.org/asta/agents) research patterns as explicit tasks. Finding a dataset, finding papers, searching measurements, analyzing, replaying and human review each have a different success criterion. Asta's [scientific corpus](https://allenai.org/asta/resources/mcp) supplies an opt-in public search. No hosted Asta agent is impersonated. A reviewer model sharing the planner's weights is a second perspective at best. Countercheck its output against the measured series.

## Configuration and boundaries

- [Configuration precedence](https://opencode.ai/docs/config/) matters. OpenCode can merge settings from multiple directories and machine policies. The adapter creates a dedicated working directory, XDG paths and configuration. The launcher on this Mac overrides XDG variables, so the adapter uses its underlying executable. Never copy an operator's personal plugin or provider configuration into a shared worker. A separate profile does not isolate operating-system resources.
- [Providers](https://opencode.ai/docs/providers/) allow a compatible local endpoint. This pilot pins [Qwen2.5 1.5B Instruct](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF) in Q4_K_M format for a modest local test. The provider receives an ephemeral loopback address. Inference is local. Package installation, model acquisition, OpenCode metadata refresh and a user-triggered literature search can still use the network.
- [Permissions](https://opencode.ai/docs/permissions/) deny tools in this profile. New tool access should be scoped to one task. Expose evidence reads first. A model can propose a plan. Approval of a digest and enforcement of compute or export constraints belong at the provider.
- [OpenCode](https://github.com/anomalyco/opencode) and [Open Terminal](https://github.com/open-webui/open-terminal) list MIT licences. [Open WebUI's current licence](https://docs.openwebui.com/license/) has separate branding terms. Keep an independent Indra interface and interoperate through documented APIs. Recheck terms for the exact versions before distributing a derivative.

## What crosses a boundary

Personal notes are browser-local, under the current origin and browser profile. They have no project API. Clearing site storage removes them. Anyone with access to the same profile can read them. This is a single-user prototype. A user can deliberately copy a note into a project draft, review the text and click **Create artifact**. From then on it is part of the local project and included in notebook exports.

Artifacts keep a stable ID, original message or run, saved versions, timestamp and digest. A conflicting save is rejected. Restoring prior text creates another revision. These are the first elements of [the proposed history model](../docs/versioning.md). The complete jj graph, automatic rebases, federated identity and replication remain future work.

[Open WebUI notes](https://docs.openwebui.com/features/notes/) support explicit attachments and editing. Indra keeps automatic note access disabled. For [OpenAPI tools](https://docs.openwebui.com/features/tools/openapi-servers/), run a separate local process. It computes exactly two comparisons from public fields and never opens the state file. Only a backend on the same host network can reach this loopback endpoint. An Open WebUI container has its own loopback. Do not expose the main application to make this work.

[Open Terminal](https://docs.openwebui.com/features/open-terminal/) can provide a real workspace under an institution's control. Start with [per-user isolation](https://docs.openwebui.com/features/open-terminal/advanced/multi-user/), a disposable directory, approved inputs and a deadline. The exported Python script carries only derived public fields, comparison settings and expected output. It verifies both digests and compares each row numerically. Its embedded hashes check consistency. Trust in the source still requires comparing with an independently obtained receipt. A successful replay can confirm a failed approximation.

## What live testing changed

The first live trial exposed two errors. Free-form review reversed the direction of the failed R2 comparison. The planner mistook 64 days for grid dimensions and invented a 32 × 32 test. Both are consequential in a scientific workflow.

In the current pilot, given completed runs, the reviewer selects a run ID or group. Indra renders the measured values and tolerance verdicts. Named run IDs in the question take priority within the four supplied summaries. The planner selects a change to the aggregation order, zoom or time interval. Indra checks the option and supplies editable test settings. Unsupported choices yield a labeled fallback. No plan executes from a model reply. The explainer still writes prose. Without completed evidence the model roles produce unverified free-form drafts. Neither assistant judgment nor the chosen scope should be taken as fact.

On a second live trial the reviewer distinguished R1 (64/64) from R2 (0/64). A new OpenCode process reloaded the reviewer session and selected R2 on a follow-up. The planner selected thresholding first and the explainer described the averaging effect. Testing used a temporary study, local Qwen and OpenCode 2.4.5. These are integration checks on one example. A held-out evaluation is still required.

## Next experiment

Ask two different assistants to recommend a grid from the same evidence. Change the threshold and hold out a third window. Score correct refusal of unsupported claims, exact attribution to run IDs, preservation of units during simplification, access decisions, replay error, latency and cost. Keep a deterministic template as the baseline. Require a reviewer outside the originating runtime before labeling any result independently reproduced.
