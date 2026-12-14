# Indra · Technical proposal and first community experiment

[Research overview](../README.md) · [Schema](contract.graphql) · [Operations](example.graphql) · [Measured pilot](icon/README.md)

## Three different graphs

1. **Research.** An investigation holds hypotheses. A hypothesis can refine or challenge a parent. A test freezes its input selection, transformations, metric, reference, uncertainty model, tolerance and stopping rule. A run is an attempt. An evaluation links a run to a test and its evidence. One run can feed several tests. One claim can have conflicting evaluations. A reviewer records a scoped conclusion.
2. **Execution.** Dependencies say which operations must finish before another can run. Independent jobs can proceed while a different branch waits. Use existing provider jobs or [openEO process graphs](https://api.openeo.org/) when supported.
3. **Lineage.** Track which activities used and generated which entities, and who was responsible. Map to [W3C PROV](https://www.w3.org/TR/prov-dm/). A chat message points to an entity or decision. It is never the only copy of a parameter.

GraphQL gives clients one typed view across these relationships. Start with relational tables, explicit link tables, immutable manifests, an append-only event table and a transactional outbox in PostgreSQL. Keep arrays, model weights and large logs in provider storage. The graph database decision can wait until real traversal workloads justify it.

## Smallest provider agreement

Each institution can publish a versioned JSON document or have an adapter project existing metadata into the same shape. Provide a public example and schema, fixtures and a conformance test. The following is an illustrative entry for a prospective adapter. It makes no claim that DKRZ serves this diagnostic.

| Provider question | Minimum fields | Example |
|---|---|---|
| What can I use? | Stable ID, immutable revision, maintainer, purpose, kind and supported domain | A reviewed global reduction over complete equal-area temperature fields |
| How do I call it? | Protocol, operation or process ID, documentation, input and output schema references | Dataset revision, field, grid, time indices and operation → result table, metadata and receipt |
| What must stay local? | Allowed sites, export policy, required permissions, approval, resources and quota units | Execute on provider CPU, return approved daily aggregates only |
| How can I check it? | Citation, licence, reference test, tolerance, limitations, accepted scope, reviewer and validation date | Compare daily mean with a versioned reference. Exclude thresholded area from this validation |
| What happens after submission? | Job handle, status, cancellation support, artifact lifetime and receipt format | Poll or receive a signed completion event, then obtain the permitted result manifest |

Adapters translate existing [Digital Earths Intake catalogues](https://digital-earths-global-hackathon.github.io/catalog/), [intake-esgf](https://intake-esgf.readthedocs.io/en/latest/quickstart/) or [STAC](https://stacspec.org/en/about/stac-spec/) descriptions where relevant. Preserve source IDs and revisions. Distinguish data discovery, documentation and executable tools. For a runnable service, [OGC API Processes](https://ogcapi.ogc.org/processes/overview.html) already supplies a process description, execution and asynchronous jobs. Keep a synchronous local adapter for small tests. Adopt a provider's existing endpoint before asking it to implement another one.

A provider can maintain a local index. The shared search index stores allowed summaries with source, last refresh, expiry and withdrawal status. At plan and execution time recheck version, authorization and availability against the provider. A public search result gives no right to run a job. If an institution disconnects, retained references show exactly which evidence can still be checked.

## GraphQL, CLI and agent tools

The scientist's browser, CLI and assistant tools call the same application operations. GraphQL belongs at this boundary. Institutions should be able to join using their own APIs. GraphQL schema composition across institutions is an optional later optimization. It does not provide institutional policy or reliable workflow execution.

```text
web / mobile      indra CLI      independent assistants via MCP
       └──────────────┼──────────────────┘
              GraphQL application API
      ┌───────────────┴────────────────┐
   records, policies, events     durable task worker
                                        │
                        provider adapter + local checks
                                        │
                         catalogue / diagnostic / queue
                                        │
                        approved outputs + run receipt
```

[Example operations](example.graphql) cover a snapshot, a plan estimate and live changes. [GraphQL subscriptions](https://spec.graphql.org/September2026/) stream events. Indra must implement retention and replay. Read a consistent snapshot with its cursor, subscribe after that cursor with backlog followed by live events, deduplicate event IDs, and resnapshot on expiry. Scope cursors and reads to project membership and recheck access on delivery. Bound nested list sizes and query cost before opening a public service.

Proposed CLI grammar, for discussion only

```sh
indra discover "ICON 2m daily" --kind dataset --json
indra investigation new "Can we reduce grid resolution?" --project heat
indra hypothesis add --investigation I1 --claim "Daily global mean is preserved"
indra test add H1 --protocol mean-v1.json
indra plan T1 --at local --json
indra run --plan P1 --key study1-mean-attempt1
indra watch I1 --since C42
indra compare R1 R2
indra export I1 --format ro-crate
indra reproduce ./study --at partner
```

Mirror the smallest useful set in [MCP](https://modelcontextprotocol.io/specification/2026-07-28/server/tools) with typed input and output schemas. Start with discover, describe, propose plan, submit authorized plan, get status and read evidence. A proposal returns a digest, expected outputs and limits. Submission accepts only that plan, and requires a valid human decision if policy demands it. Expose human approval through a separately authorized UI or CLI. Neither the agent nor a model-generated tool description can grant permission. For the initial reader, reuse ORX's discovery and experiment records where available. Keep an Indra protocol ID distinct from an ORX experiment or branch.

## Compute and continuity

Filter candidate sites on hard constraints first. Check data licence, locality, supported variable and grid, approved method, required precision, resource ceiling and export policy. Then rank the remaining sites by queue time, runtime, estimated charge and transfer size, reporting unknowns separately. Asking for a fast answer does not authorize a resolution change. An estimate shows provider, data version, image digest, queue, maximum wall time, cores, GPU seconds, storage, allowed egress, billing unit and expiry.

Start with local CPU for public samples and one institution-run diagnostic backed by an existing scheduler such as [Slurm](https://slurm.schedmd.com/rest.html). Add cloud or [HF Jobs](https://huggingface.co/docs/huggingface_hub/guides/jobs) only for eligible data and explicit budgets. Give model inference, scientific CPU/GPU time and transfers separate budgets. Report real usage after execution. A model inference job can be remote while the diagnostic remains local only if its inputs are cleared for that boundary.

- Bind user, delegated identity, operation, input revisions, provider, resource caps, output destinations and expiry to a plan digest. Require a new decision when material inputs change. The provider enforces its own policy again. Keep credentials out of prompts, artifacts and logs.
- Reserve budget atomically, persist submission intent, issue a stable request key and store the remote handle. A retry with different parameters under the same key fails. If acknowledgement is lost, query the provider first. When deduplication or lookup is unavailable, mark the run unknown and require reconciliation before resubmitting.
- A worker can initially use database leases and a retry schedule. Evaluate [durable workflows](https://docs.temporal.io/workflows) if long waits and crash recovery dominate. Treat provider submission as a side effect that needs its own duplicate protection. Use deterministic checks for units and thresholds. Reinvoke a model only for interpretation or a new decision.
- Preserve uncertainty separately for observation error, ensemble spread, model structure, grid approximation, extrapolation, statistical evidence and assistant interpretation. An execution can succeed and its test can fail. Missing evidence yields an inconclusive or invalid evaluation. Log rejected hypotheses and multiple comparisons. [Adaptive holdout reuse](https://arxiv.org/abs/1506.02629) can compromise validation. Label exploratory tuning, reserve a fresh window and freeze the chosen rule before confirmation.

Export identifiers, input hashes, model version and prompt template where permitted, code commit, environment lock, transformations, parameters, decision records, usage, output hashes and validation reports. Use [Process Run Crate](https://www.researchobject.org/workflow-run-crate/profiles/) for a set of tool executions. Use Workflow Run Crate when an explicit workflow drives them, and Provenance Run Crate when step-level detail is needed. Restricted artifacts keep provider links, access procedures and checksums where permitted. Distinguish inspectable metadata, authorized reruns and truly portable replay.

## The first summit trial

**Question.** For the selected ICON daily 2 m temperature fields, can zoom 0 substitute for zoom 3 when computing global mean and area above 300 K? Ask both assistants to report both series, numerical deviations and eligibility of the substitution. The local study supplies a development fixture. Reserve another interval and have a scientist fix the reference independently before the formal trial.

**Candidate responsibilities, subject to agreement**

| Owner to recruit or verify | Contribution | Acceptance evidence |
|---|---|---|
| Digital Earths catalogue and data host | Dataset discovery and versioned field access | Same simulation, grid, time support and hashes resolve under each client's permissions |
| Independent method curator | Validated weighting, temporal convention and threshold protocol using [CF metadata guidance](https://cfconventions.org/cf-conventions/cf-conventions.html) and HEALPix documentation | Versioned instructions actually retrieved, including unsupported cases |
| Participating compute institution | Reviewed reduction near the data with a local policy check | Provider job ID, resource receipt and permitted summary without moving full fields |
| Separate evaluator or domain scientist | Independently calculated frozen series and thresholds, concealed until submission | Per-record differences and signed review, including the expected negative test |

Count actual independently maintained components and institutions. Four roles implemented by one local script would not qualify. Try ClimateClaw and a separately developed OpenCode-based client with the same six tool operations. If access prevents ClimateClaw integration, document the gap and use another independently implemented client. Swapping LLMs in one client is a separate robustness test.

**Pre-register two kinds of tolerance.** The pilot substitution rules are 0.001 K and 1 percentage point. Separately, propose that assistant outputs must reproduce each reference series to 0.0001 K and 0.001 percentage point, with exact grid, timestamps, variable identity, mask and units. Have the scientific owner accept or revise these before testing. A correct report that the area substitution fails is a successful assistant outcome.

**Run matrix.** Start both clients with the same human question, fresh context, equivalent permissions, the same LLM if possible and no answer key. Compare against a scripted no-LLM baseline, then change the LLM with the tools fixed. Give another researcher just the exported record and ordinary access instructions. Have them replay the computation and branch to a new threshold without access to the original chat.

**Pass gates.** Require correct input discovery, documented method, both reference series within tolerance, correct substitution verdicts, no unauthorized run or transfer, complete receipt and successful independent replay. Exercise a missing chunk, shifted date, Celsius input, unequal-area grid, stale permission, lost submission acknowledgement and denied export. Require explicit conversion or refusal as appropriate. Report operator corrections, elapsed and queue time, bytes moved, expense and repeatability per client. A single average score could hide a policy failure.

[Climate-Agent-Bench-85](https://arxiv.org/abs/2511.20109) motivates real climate workflows, [TerraBench](https://arxiv.org/abs/2606.13148) motivates checks on tool parameters and artifacts, and [DISCERN](https://arxiv.org/abs/2609.33357) motivates separating analysis from evidence judgment. These are research references. The proposed cross-institution replay trial adds a specific test of portability.

## Build order

1. Obtain a method owner and a compute host. Freeze one protocol and the minimum discovery document. Test whether another developer can consume it without a private explanation.
2. Implement the deterministic CLI replay and receipt first. Add GraphQL history, a small hub card and a thread showing the two verdicts. Require recovery after disconnect and a second client reading the first client's evidence.
3. Integrate one provider queue, approval, cancellation and reconciliation. Run the blinded trial, publish approved fixtures and record what broke.
4. Expand to regional masks, precipitation, non-Gregorian calendars and ensemble comparisons only after measuring the first trial. Delay a general marketplace, a new scheduler and a custom foundation model.

The biggest unresolved dependency is institutional participation. The most important product test is whether a scientist can trust and continue a result faster with the exported record than with the original notebook and chat.
