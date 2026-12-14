# Indra

**Indra is a local climate research workspace for testing hypotheses and tracing results back to their inputs.**

The included ICON study asks whether a cheaper grid preserves two temperature statistics. It preserved the global mean within tolerance on all 64 days. It missed the tolerance for the area above 300 K on every day.

[Study and data attribution](research/icon/README.md) · [ClimateClaw client test](research/climateclaw/README.md) · [Investigation walkthrough](investigation.html) · [Architecture](research/design.md)

![Indra evidence view comparing hot area on two ICON grids](prototype/previews/pilot-graph-R2.png)

## Run locally

Use Node 22, Python 3 and OpenCode v2. Set `INDRA_OPENCODE` to the absolute path of your OpenCode executable if needed. See [native setup](prototype/README.md) for the local model and optional agent workflows.

```sh
cd prototype
npm ci
npm run compile
npm run build
npm test
npm start
```

Open [the native workspace](http://127.0.0.1:4317). For the two simulated labs, follow [the Docker ARM64 setup](research/federation.md) instead. Both pilots are for local use by one trusted researcher.

## Research brief

[GraphQL sketch](research/contract.graphql) · [Components and agent code](research/components.md) · [OpenCode architecture](research/agent-server.md) · [Ai2 review](research/ai2.md) · [Ai2 repository inventory](research/ai2-public-repos.csv)

## The product decision

Make **the investigation** the thing people open, follow, fork and cite. It holds a research question, competing hypotheses, protocols, executions, evidence and unresolved decisions. A person can change assistants halfway through. An institution can participate by exposing a single diagnostic, without adopting Indra's app or moving its data.

The first useful interaction is “Can we answer this more cheaply without changing the result?” This is more specific than “analyse my climate data.” It gives a scientist a reason to use Indra even if they already have a notebook, a cluster and a favourite agent.

### A real example to design around

I pulled public [Digital Earths](https://digital-earths-global-hackathon.github.io/catalog/) ICON data from DKRZ and compared two levels of the same simulated temperature field. The smaller grid has 12 cells and the finer one 768. For 64 daily records I asked two questions.

| Could we substitute the smaller grid? | Rule fixed before the first run | Observed | Recommendation for this sample |
|---|---|---|---|
| H1 · Global mean temperature | Within 0.001 K each day | 64 passed, worst gap 0.000007212 K | Offer the cheaper representation for this calculation |
| H2 · Fraction of area above 300 K | Within 1 percentage point each day | 0 passed, worst gap 18.10 points | Retain the requested resolution and threshold first |

This is one successful execution with two different scientific verdicts. On the first record, averaging before thresholding erased all 82 above-threshold cells. The agent should tell the researcher exactly that. The same dataset and tool can be appropriate for one question and misleading for another.

[Methods, limits, source attribution and replay](research/icon/README.md) document both windows and a second arithmetic check. This is evidence about an approximation on simulated fields. It establishes neither real-world temperature accuracy nor federation.

## What the summit asks us to prove

The supplied *kScale26 Summit Statement — Toward a Federated Climate AI Commons for Earth System Science* is a proposal. I treated pages 1–4 and supplements A–D on pages 5–10 as current. Pages 11–13 start with “OLD.” Source SHA-256 is `110fc91d1128253f32c468e061c04655c11f6a4c86b6c530faba90571a1eed58`. The [summit](https://km-scale-summit-26.org/) and [mini-hackathon](https://km-scale-summit-26.org/mini-hackathon/) provide context. No endorsement, partnership or adoption of Indra is implied.

| Brief | Product commitment | Proof |
|---|---|---|
| pp. 1–2 · Independent providers | A small public capability description with purpose, invocation, constraints and evidence | A second client discovers a useful tool without custom prompting about its endpoint |
| pp. 3–4, 10 · Community experiment | One agreed question, three or more independently maintained components across institutions, two independently developed assistants | Each produces a result within a pre-agreed reference tolerance. A third person can repeat it |
| pp. 5–7 · Existing tools | Reuse scientific procedures and knowledge in provider-owned interfaces | Changing the assistant or LLM leaves those components unchanged |
| p. 8 · Provider control | Local processing, delegated access and explicit limits, including human approval where required | A disallowed job or export is rejected at the provider even through another client |
| pp. 8–9 · Trust | Record data, tools, models, transformations, human choices, uncertainty and output lineage | Independent review can follow a number back to inputs and find a failed test |

The Commons belongs to a community. Indra can ship a reference client, a reusable provider adapter and conformance tests. A working group should be able to keep using the profile if Indra disappears. Public metadata and private investigations can coexist. Give institutions control over which metadata is even searchable, support descriptions in their own languages, and retain original scientific terms beside translations.

## What already exists

| Reference | What is already strong | Indra decision |
|---|---|---|
| [OpenResearch experiments](https://openresearch.sh/docs/experiments) and [compute](https://openresearch.sh/docs/compute) | Baselines, child experiments, committed source snapshots, separate runs and backends | Keep the tree for changing one idea. Add many-to-many evidence links because a run can test several claims. Import an ORX run before writing another launcher |
| [Hugging Face cards](https://huggingface.co/docs/hub/model-cards) and [Jobs](https://huggingface.co/docs/huggingface_hub/guides/jobs) | Human-readable cards with searchable metadata, hardware choice, log streaming and bounded jobs | Every card answers “Can I run this here?” and “What has actually been verified?” Treat hosting as optional |
| [Claude Duet, Dec 10](https://claude.com/resources/articles/claude-duet-waitlist-lifted) and [usage guide](https://support.claude.com/en/articles/17631495-get-started-with-claude-duet) | Ongoing conversation, separate channels, proactive briefs, persistent cloud tasks and decisions returned to the main thread | One inbox for the scientist. Separate threads and permissions by investigation. Limit interruptions to material changes |
| [ClimateClaw](https://github.com/freva-org/climateclaw/blob/main/README.md), [Freva](https://docs.dkrz.de/doc/dataservices/finding_and_accessing_data/freva/index.html) and [ClimSight](https://github.com/CliDyn/climsight) | ClimateClaw connects sessions to tools and Jupyter. Freva handles search and evaluation. ClimSight combines location, climate data and literature | Candidate participants with different strengths. Verify integration separately. A second skin on the same assistant would fail the summit test |
| [Earthmover MCP](https://docs.earthmover.io/mcp/tools) and [compute](https://docs.earthmover.io/compute/) | Agents can already discover, query, visualize and process scientific arrays near data | Tool calling alone offers little differentiation. Make the scoped validity of a result reusable across providers |
| [Copernicus openEO federation](https://documentation.dataspace.copernicus.eu/APIs/openEO/federation/openeo_federation.html) and [API](https://api.openeo.org/) | One entry point across independent processing backends, with distinct credits, consent and availability | Reuse process graphs where available. Preserve provider identity, permission, cost and failure information end to end |
| [ESMValTool](https://docs.esmvaltool.org/en/latest/community/diagnostic.html) and [easy.gems](https://easy.gems.dkrz.de/Processing/healpix/index.html) | Recipe provenance, diagnostics and guidance on choosing resolutions | Wrap reviewed procedures. Preserve their own provenance. Only suggest substitutions with applicable evidence |

I also checked the local **orx 0.2.10** help for experiment creation, execution, wake, wait and agent delegation. It already offers parent and baseline selection, detached supervision, local execution, Slurm, Kubernetes, Hugging Face and other targets. The interesting integration boundary is a committed experiment plus a provider run ID, inputs and artifacts. Local supervision alone cannot guarantee continuity if a laptop stops. The [local ORX replay](research/federation.md#orx-and-ssh) subsequently reproduced all 64 public R2 records. No remote hardware was rented.

## How a scientist uses it

**Today** is one conversation per signed-in scientist with a visible project scope. It opens on changes since the last visit. A question becomes a proposed investigation with editable scope, stopping rule and budget. Unrelated studies stay out of the model context. Across projects, the inbox shows only authorized summaries with deep links.

> **Scientist** · Can we use the smallest ICON grid for both statistics? Check a second window. Keep it on local CPU.
>
> **Indra** · I’ll test the global mean and area above 300 K separately. I’ll compare matching daily records and stop if coverage or units differ.
>
> **Indra, on return** · The mean passed on all 64 records. The area test failed on all 64. On July 20 the two grids give 0% and 16.54%. Open the comparison or keep zoom 3 for area.
>
> **Scientist** · Find the cheapest resolution that still passes the area test.
>
> **Indra** · I’ll branch from H2 and compare zooms 1 and 2 against 3. These dates have already been inspected. Before recommending a default I’ll need an untouched evaluation window.

This is an example interaction using measured numbers. The proposed follow-up has not run.

**Investigations** shows questions grouped by project, with active, waiting, blocked and finished states. Open one to see the question and hypotheses on the left, the selected discussion and decisions in the centre, and a linked plot, protocol or run on the right. The main thread summarizes changes. Each hypothesis has its own discussion. Selecting a point in a chart should take the question, date, grid and run into the reply. Replies can change a proposed plan. A change after execution creates a child, preserving the original claim and contrary evidence. An execution retry keeps the same protocol and gets a new attempt ID.

**Hub** lets people search datasets, diagnostics, models, knowledge, compute nodes and published investigations. Filter on variable, region, grid, time coverage, calendar, access, location and validation scope. Open `provider/name@revision` to see Overview, Inputs & outputs, Validations, Runs and Discussion. Render provenance, citation, licence, limitations, supported operations, last health check and local execution options above generic popularity. “Use in investigation” attaches a pinned reference. “Reproduce” makes a new run. “Fork” changes the scientific question. Mark provider-declared, independently reproduced, disputed and superseded claims separately. A reviewer signs off on a specific protocol and scope, with a route to challenge or revoke it.

**Compute** shows queue, location, runner, committed code, data crossing the boundary, reserved versus used resources and stop controls. A compact version sits inside the thread. Open it for logs or raw tool arguments. On mobile keep Today, Investigations and Hub within thumb reach, collapse navigation alongside the composer while reading, and restore the selected plot and scroll position on return. This adapts the earlier local Duet navigation observations. It is a proposed Indra layout.

## What “always running” means

A durable service owns the investigation. A worker wakes on a new message, scheduled check, dataset revision, job transition, approval or failure. It loads the scoped record, does one bounded piece of work, persists the event and sleeps. A queued job needs a watcher, not a continuously generating model. Provider jobs can continue independently. A local-only watcher goes offline with its host and must reconcile on restart. An institutional worker or hosted coordinator is required for proactive messages while personal devices are off.

| Event | Automatic work within scope | When to interrupt |
|---|---|---|
| New dataset revision | Check metadata and mark dependent results as potentially stale. Keep the original pinned | Material change to a watched finding or permission needed to rerun |
| Run completes | Check outputs, compare reference, attach evidence, update dependent questions | Contradiction, completion requested by user or next decision |
| Data unavailable or job status unknown | Reconcile by provider ID and submission key. Continue independent work | Ambiguous submission, expired access or exhausted retry limit |
| Agent proposes more work | Check remaining steps, elapsed time, data permissions and budget | New external transfer, added expense, new scope or changed scientific protocol |

Give the scientist “pause agent,” “cancel job” and “stop watching” as separate actions. A pause stops new work. A cancellation is pending until confirmed. Muting a watch does not release compute. Show the next wake condition and last successful check. Persist tool inputs, outputs and concise decision rationales. Hidden model reasoning has no role in the scientific record.

## Architecture and scientific acceptance

[Read the technical proposal and first community experiment](research/design.md). The [schema](research/contract.graphql) and [example operations](research/example.graphql) were statically validated together. They are design artifacts. The local pilot has its own [GraphQL schema](prototype/service/local.graphql). No hosted service is provided.
