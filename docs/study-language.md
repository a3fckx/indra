# Write a climate study

Indra DSL v1 composes small, deterministic measurements over two archived simulations. Open **Notebook → New simulation study → Program** in the local app. Start with **Hot area**, **Global mean** or **Members**. Edit the example, inspect the compiled steps and choose **Run locally**. The notebook saves the result in the current project without requesting a model response. **Run with agent review** also submits the study for interpretation using the configured provider.

## Does agreement on hot area imply agreement on location?

The following program compares two ways of classifying the same daily field. Each parent at zoom 2 averages four zoom 3 temperatures. The first mask assigns the parent classification back to all four cells. The second classifies each child separately.

~~~text
tas = icon
coarse = mean tas z2
blocks = above coarse 300K
mapped = expand blocks z3
fine = above tas 300K
cells = compare mapped fine
gap = area_gap cells
changed = disagreement cells
test changed > 1% where gap <= 1pp
~~~

The last line asks whether more than 1% of cells disagree on **every** day that passes the global area tolerance. The saved result includes all 32 later records. Six days qualify and all six exceed 1% disagreement. On the record labelled 26 July 2020, 26 cells belong only to the coarse mask, 26 only to the fine mask and 102 to both. The absolute area gap is zero. The masks differ on 52 of 768 cells, or 6.770833% of the globe.

To see how Indra proposes that next question, remove the last two lines and finish with `test gap <= 1pp`. Run locally and choose **Inspect proposed study**. When an upper bound on the area gap passes on at least one record, a fixed rewrite can reuse the two masks to test spatial disagreement on the passing subset. The proposed percentage cutoff copies the numerical value of the original tolerance as a starting point. Review it before running. This rule does not learn from feedback.

The analysis is retrospective. The thresholds are illustrative. The finer grid is another representation of the simulation. Neither grid is observational ground truth. See [the ICON protocol and attribution](../research/icon/README.md) and [the EERIE study](eerie.md).

## Language reference

Write one binding per line as `name = operation arguments`. Names begin with a lowercase letter and may contain lowercase letters, digits and underscores, up to 24 characters. Use whitespace between tokens. A hash begins a comment. Bind each name once and use it after its definition. Every operation must contribute to the test or its filter. A program can contain up to 24 operations and 1,100 characters.

| Expression | Result |
|---|---|
| `icon`, `icon.z0` | Archived daily 2 m temperature field in K at HEALPix zoom 3 or 0. The window covers 32 records labelled 20 July to 20 August 2020. |
| `eerie.r2`, `eerie.r3` | Member 2 or 3 monthly global mean temperature series in K, February 2025 through January 2031. |
| `mean field z2` | Average nested, equal-area cells to a strictly coarser zoom. A derived zoom 0 can differ slightly from the stored zoom 0. |
| `above field 300K` | Boolean mask with a strict greater-than comparison. |
| `expand mask z3` | Repeat parent classifications on a strictly finer grid. Supported zoom levels range from z0 to z3. |
| `compare left right` | Count cells in the left mask only, right only and both on an identical grid. |
| `area_gap comparison` | Absolute difference of the two exclusive counts divided by total cells, multiplied by 100 in percentage points (pp). |
| `disagreement comparison` | Sum of exclusive counts divided by total cells, multiplied by 100 in percent (%). |
| `area mask`, `global field` | Area share in % or global mean temperature in K. |
| `abs_gap a b` | Absolute difference of same-unit scalar series. Two percentages give a gap in pp. |

Finish with `test series <= limit` and optionally `where other_series > limit`. Comparisons accept <, <=, > and >=. Limits use a decimal number immediately followed by K, % or pp. A failing selected record fails the test. An empty selection is inconclusive. Daily and monthly sources cannot be combined. The interpreter has no arbitrary file, network, loop or host-language operations.

## CLI and agents

From the prototype directory with Node 22, try the built-in names overlap, mean and members. A program file or a dash for standard input also works. These commands run independently of the application and do not create notebook entries.

~~~sh
node indra.mjs dsl examples
node indra.mjs dsl check overlap
node indra.mjs dsl run overlap
node indra.mjs dsl workflow overlap > workflow.md
node indra.mjs workflow workflow.md
~~~

To pin a reviewed plan, pass its digest as the final argument to `dsl run` or `dsl workflow`. The CLI checks the digest before reading measurements. The workflow command computes the result and embeds both the plan and result hashes. Replay validates every step before starting. Formatting, comments and renamed variables normalize to the same bindings. The normalized program, inferred types, decision, implementation and input fingerprints determine the plan. Any change to the implementation files requires a fresh registration. Existing fixed protocols keep their original hashes.

The standalone OpenCode research MCP exposes `study_check`. Pass an empty program to read the examples, then provide a candidate program to obtain the inferred graph, decision and plan hash. This tool cannot start a study. In chat, `/discover overlap` requests the example with agent review. For a custom program, put `/discover dsl` on the first line for review or `/discover measure` for measurement only, then paste the program. The notebook uses the project-scoped GraphQL mutation `studyProgram(program, review, key, parent, proposal)`. The optional `parent` is the ID of the study you branched from.

The native service and Docker researcher compile the same language. The Docker worker independently verifies the normalized program and plan before evaluating a read-only snapshot. Rebuild the application and scientist images together. Specialist interpretations and subsequent proposals remain separate from replayable measurements.

## Inspect work across roles

Open **Work** on a new DSL result. Expand a role to see its inputs, operations and output types. Read the handoffs between roles to see how the verdict depends on the measurements. In the hot area example, the scientist counts cells that changed classification. The skeptic checks the area gap and selects days. The reviewer needs both outputs to test the claim.

The host registers this dependency graph before measurement. After measurement it walks back from the report, checking each shared input once. It checks counts, pair arithmetic, the selected records and the verdict against the saved trace. Field and mask arrays live only in the interpreter, so this pass checks their types and dependencies. Run a replay to recompute the arrays.

These roles group deterministic work. **Run with agent review** also requests independent OpenCode sessions for the scientist and skeptic. Each gets its own ordered checklist and the measured observations. Neither sees the other's answer. The handoff records returned, missing and abstaining reviewers separately. Interpretations and suggested controls remain hypotheses.

| Assignment | What the agent receives |
|---|---|
| Chat, actions, planner, reviewer, explainer | A role-specific sequence of three steps and the assigned evidence references |
| Evidence, EERIE, commons, ORX, librarian | Their own candidate passages and labels for source selection |
| Lens | The candidate list and a preference for breaking ties |
| Scientist, skeptic | Observations, the study and permission to suggest one kind of change each |

Source feedback can reorder eligible passages for the same member, project and specialist. Indra looks back up to 128 turns and requires a net score of at least two in either direction from distinct requests. **Track** and **Pass** can reorder the scientist's observations for the same dataset. The skeptic stays independent. Archived threads and disabled personal recall are excluded from this preference calculation.

Under **Next checks**, inspect a scientist's shared temperature threshold change or a skeptic's aggregation grid change. Indra tries the reviewer's edit first, then a compatible edit from a completed branch on that dataset, then a default sensitivity check. It recompiles each candidate with the same test and filter. Open an existing result or inspect the program and choose whether to run it. No branch runs automatically.

## Test a formula across studies

From the prototype directory, inspect the graph without a model or enable the optional Shunya checkout for arithmetic synthesis. Set the same environment variable before starting the local service to enable it in Notebook. The checkout needs its own working `.venv/bin/python` and `src/shunya/kernel/typed_dsl.py`.

~~~sh
node indra.mjs dsl team overlap
export INDRA_SHUNYA_ROOT="$(cd ../../../research/shunya && pwd)"
node indra.mjs dsl team members mean
~~~

The two-study command fits on EERIE member differences and checks the frozen expression on ICON global means. Inspect `work.skills` for the expression, origin, fit count, held-out matches, synthetic checks and rejected attempts. A transfer has zero destination fit records.

Shunya can reconstruct absolute gaps and the numerators of area gap and disagreement. It fits the first half of the series and can retry twice using swapped training inputs as counterexamples. Indra checks the remaining half and five synthetic pairs. In Notebook, it looks back through up to 64 completed project studies with work records for a matched formula with the same operation and unit. A transferred formula must match the kernel revision and pass on every destination record and probe. A failed transfer stays rejected. Replays skip fitting.

These tests measure recovery of known arithmetic. Climate interpretation still needs independent evidence. An unavailable Shunya worker leaves the original measurement intact.

## Learn from a series of studies

Choose **Library** on a completed DSL study. **Browse project library** searches the project by ID, output, operation or test. **Template history and types** shows the inferred dependencies. **Download library record** exports the current template, validation, scores, related catalogue and relevant review entries. Keep the original run receipts alongside this export.

Indra rebuilds the index from the project's saved studies. It replays original programs against their pinned snapshots and caches successful matches in memory. Replays, unfinished runs and duplicate plans add no votes. When local code or inputs can no longer reproduce a receipt, it is ineligible. Restoring its pinned environment may be necessary to inspect an older template.

Each operation gets a structural type ID from the operation, input type IDs, output and parameter kind. Each study family keeps the same input fingerprints, code, wiring, output type, test and selection expression. The values of `mean` zooms and `above` thresholds may vary. The first differing value introduces a parameter. When two temperature thresholds have always moved together, they share a parameter until a new example separates them. Version IDs refer to the previous version and the new receipt. A generated study carries its parent's version, and once complete it can refine that same abstraction. These history references cannot create an execution cycle or add host code.

### Ask a question that can fail

On a filtered ICON study, choose **Explore follow-up questions and evidence**. A single study can suggest a one-step change in aggregation grid. Once two grids have been measured with a common cutoff, Indra can propose changing that cutoff by one kelvin on one grid. Both initial controls predict that the number of qualifying days stays the same. The identity of those days can still change.

The next question comes from comparing earlier studies with the same test and inputs. For a missing combination of settings, Indra can apply the mean of matching changes to a parent count. An effect that loses to the last-study baseline disables that transfer rule for the family. The first recovery test tries a midpoint on the failed interval.

With a common cutoff and one aggregation grid per program, Indra also looks for missing midpoints between adjacent thresholds. It considers up to 32 recent receipts for brackets. When another grid has both endpoints and their midpoint, it can test whether the offset from linear interpolation repeats across grids. This tests a different quantity from the endpoint change. A transferred offset that misses tolerance and loses to local interpolation is retired for this family. Where no matching triple is available, it can compare linear interpolation with persistence of the lower cutoff count. Among eligible midpoint questions, matched grids take priority, followed by larger differences between predictions. This ranking measures how easily the predictions can be distinguished. It is a heuristic for choosing experiments.

Open **Shunya programs and evidence** for the typed functions and their inputs. The generator composes a bounded set of scalar operations on counts. It skips rival forecasts outside the window or with overlapping tolerance intervals. The proposal digest fixes both programs, their source counts, predictions, the previous count, the measurement plan and a half-day tolerance. A half-day allows either integer at an exact rounding tie. Each prediction is checked separately. Both can fail. Absolute error against the measured count compares each with the latest completed count in the family.

Choose **Inspect generated program** and **Run locally**. The server recompiles the study and rejects stale or paused proposals. An edit starts a manual study outside the prediction score. With `INDRA_SHUNYA_ROOT` set, Shunya parses and executes both functions on the earlier counts before measurement. A mismatch stops the run. Without that checkout, Indra uses the generator's arithmetic and marks the result accordingly. The later arithmetic synthesis pass has a separate receipt. Neither step requires a language model. Optional specialist review receives the comparison after measurement.

### Run one agent round

In **Library**, select **Run agent round** on a current filtered ICON proposal. This authorizes two hosted phases using the selected OpenCode model and one local study on an existing archive. Model charges may apply. To stay local, use **Inspect generated program** and **Run locally** instead.

1. The planner gives the scientist and skeptic the new program, the relevant historical counts and settings, and the latest baseline. Each also receives up to four of its own previous scored forecasts for this project and study family. Neither sees a sibling draft or the new measurement.
2. Each agent can abstain or submit a question, tentative hypothesis and count expression. For example, `["mean","x0","x1"]` predicts the midpoint of two earlier counts. The allowed expressions reference up to five historical inputs and compose `mean`, `add`, `sub`, `min` and `max` to a maximum depth of three. Indra compiles these to typed Shunya functions. The comparison uses the original program, test, filter, baseline and half-day tolerance.
3. Indra validates submissions independently. An unsupported expression cannot run. If neither role supplies a valid forecast, the study stops before measurement. A stale proposal or hold also stops the round. The log records the registered proposal digest and an arithmetic check before measurement. The Shunya checkout, when configured, must reproduce the predictions.
4. **Results** shows each valid forecast against the measured count. Expand the agent's question to inspect its program and baseline comparison. **Review** contains the subsequent interpretation and controls. Each reviewer receives its own prior hypothesis and the measured comparison. A missing review is marked incomplete. **Library** retains scores for the next round. One click covers one setting. Follow-up studies require another decision.

For CLI use, read `node indra.mjs library S10` and pass the returned `family.proposal.digest` to `node indra.mjs round S10 <digest>`. Use a study ID in your project. The equivalent GraphQL mutation is `studyProgram` with the normalized program, parent, proposal digest, `agents: true`, `review: true` and a fresh request key. The server recomputes the proposal and supplies the agent inputs.

### A negative result worth keeping

The local ICON example varies the common temperature threshold and averaging grid while keeping `test changed > 1% where gap <= 1pp` fixed. The table reports how many days met the **filter**.

| Grid | 299 K | 299.5 K | 300 K |
|---|---:|---:|---:|
| z2 | 3 | 0 | 6 |
| z1 | 15 | 4 | 0 |

At z2 the threshold change added three days. Applying the same change at z1 predicted 18. Zero days qualified, so the claim about disagreement on qualifying days was inconclusive. The last-count baseline missed by 15. The original midpoint study rounded 7.5 to eight days and its baseline predicted zero. Both missed by four. New paired comparisons keep fractional predictions.

At 299.5 K on z2 the linear prediction was (3 + 6) / 2 = 4.5 days. On z1 the observed offset was 4 − (15 + 0) / 2 = −3.5 days. Applying that offset to z2 predicted one day. The last-study baseline predicted four. The measured count was zero. Both candidate functions missed their tolerance. The three counts on z2 give a direct counterexample to monotonicity on this window. The filter selected no days at the middle threshold, so the spatial disagreement claim there remains inconclusive.

This is exploratory work on a previously examined window. Assess predictive utility on untouched simulations with fixed baselines and a record of all trials.

## Check a claim

1. **Reproduction.** Compare plan, data and output hashes, run the original program, and check support, exclusions, denominators and units. A matching replay establishes computational repeatability on that snapshot.
2. **Mathematical scope.** For binary masks on a complete equal-area grid, let L and R be exclusive cell counts. The excess of spatial disagreement over the magnitude of the net difference, in cells, is `L + R − |L − R| = 2 min(L,R)`. If L ≥ R the expression is 2R, otherwise it is 2L. Both are nonnegative. Indra checks exact counts on every row before filtering. This elementary proof and finite checks have no implication for observational accuracy.
3. **Physical scope.** Inspect **Equations and physical limits**. The [ICON atmosphere documentation](https://docs.icon-model.org/2026.04/documentation/atmosphere/atmosphere.html) describes the model's prognostic fields. A source-free mass balance needs density and velocity fields, temporal support and flux information. Archived daily temperatures cannot establish that budget. For EERIE, a common signal plus member deviation is an assumption about an ensemble. [Ensemble size depends on the quantity being estimated](https://doi.org/10.5194/esd-11-885-2020).
4. **Scientific utility.** Specify a decision the diagnostic might change, its reference and a tolerance before examining additional data. Compare strong simple baselines. Check another model, period or independent observation on aligned support. Document selection effects and uncertainty. Independent replication stays pending here. A claim can remain useful as a counterexample even when a proposed model fails.

## Literature and governance

The Library suggests a method lead for the kind of study. For spatial masks, [Mittermaier and Roberts](https://doi.org/10.1175/2009WAF2222260.1) examine scale-sensitive forecast verification for precipitation. A possible next control is how the mismatch changes with neighborhood size. This is an analogy across diagnostics. For area-weighted reductions, check the [HEALPix construction](https://doi.org/10.1086/427976) and verify that the data actually have full coverage.

**Find recent papers** makes an explicit public Crossref query for a fixed topic and date range. It requests up to eight journal article records, filters titles and deduplicates DOIs. It sends no study content or project notes. Coverage is partial. The lookup does not fetch full texts, establish peer review, check retractions or conduct a systematic review. Follow the DOI, read the paper, check corrections and reuse rights, and record a section, page or figure and an assessment in your own words. State which claim it concerns and where the methods differ. Context, support and challenge notes enter librarian retrieval as attributed assessments. Exclusion removes that study's active note from future retrieval. Earlier reports and the review history remain.

**Manage suggestions and review history** pauses or resumes a template's new suggestions and template search results. This control leaves manual studies, independent Work suggestions, already queued jobs and original receipts intact. Project members can review. The server binds each review to the project, actor, output, template version, timestamp and prior review digest. Concurrent changes require a refresh. Hash linkage detects accidental edits but cannot prevent a storage administrator rewriting the chain. The local host identity provides no independent reviewer credential.

The [NIST AI Risk Management Framework](https://www.nist.gov/publications/artificial-intelligence-risk-management-framework-ai-rmf-10) is voluntary guidance. Here the controls address human oversight, scope, performance measurement and suspension. Before deployment, responsible reviewers still need to determine applicable jurisdictions, permitted data uses, provider agreements, access and retention policies, and obligations for the intended use. Indra does not certify legal compliance, scientific novelty or publication readiness.

### Local interfaces

From `prototype/`, set `PORT` and `INDRA_PROJECT` for the local service if needed. Substitute a completed DSL study ID in your project.

~~~sh
node indra.mjs library S9
node indra.mjs search prediction check baseline error
node indra.mjs papers masks
~~~

The last command queries Crossref. Topics are `masks`, `mean` and `members`. GraphQL exposes `studyLibrary(id)`, `literatureSearch(topic)` and `reviewResearch`. To score an unedited generated study, pass the exact normalized program, parent study ID and proposal digest to `studyProgram`. Use a fresh request key for each new decision.

## Interpret a result with the literature

Open **Notebook → a completed program → Interpret**. The same evidence map is available from `node indra.mjs interpret S12` in the local pilot or the `interpretation` field of the JSON returned by `studyLibrary(id: "S12")`. Substitute an existing study ID in your own project. Download the map as JSON to retain the program steps, linked assessments, output digest, comparisons and reference calculations together.

1. Start with the selection rule. A conditional test with no selected records is inconclusive. Check the closest recorded value to the boundary and the original input counts.
2. Choose a comparison. Indra matches the input hashes, test and ordered dates, then changes one grid level or threshold setting. Expand the changed dates to see both measurements. Changes describe sensitivity within the archive. They cannot isolate physical causes.
3. Choose a typed step such as **gap**. Follow the inputs back to **cells**, inspect the equation and open a method guide. The stored trace includes scalar series and comparison counts. Field and mask bindings show their typed definitions.
4. Check the source and record a section, figure or page alongside the claim and its limits. Choose context, support or challenge for the study or a particular binding. New assessments replace the active note at the same study, DOI and binding. Excluding the paper withdraws all active notes for that study and DOI while preserving the decision history. Opposing labels flag a question for review. They do not prove the claims contradict each other.
5. **Find recent papers** retrieves Crossref metadata for the public topic. A title alone supplies no evidence. Reviewed notes are searchable in the project. For a named study, try “Explain S12 selection with literature”. Forecasting agents receive bounded method guides and the last eight active review labels with their bindings, study IDs, DOI and receipt digests. Their forecast packets omit free-form notes. A change to that review context before measurement stops the pending agent comparison. Personal preferences and paper reviews leave measured results and test tolerances intact.

The reading guides draw on the abstracts of [Mittermaier and Roberts on spatial scale](https://doi.org/10.1175/2009WAF2222260.1), [Górski and colleagues on the HEALPix hierarchy](https://arxiv.org/abs/astro-ph/0409513), [Milinski and colleagues on ensemble size](https://esd.copernicus.org/articles/11/885/2020/) and [Antonio and Aitchison on random forecast references](https://doi.org/10.1175/MWR-D-24-0120.1). Each guide separates the published method, its proposed use and its limits.

### Worked example from the local pilot

At 299.25 K, 19 dates qualified when comparing 48 cells with 768 in S11. Comparing 192 cells with 768 in S12 removed all 19 dates. On 31 July 2020, the smallest area gap was 8 of 768 cells, exceeding the limit of 7. The masks disagreed on 58 locations because 25 cells were hot only on one map and 33 only on the other.

Of 172 and 180 hot cells on the respective maps, 147 coincided. The expected overlap under uniform random placement is 172 × 180 / 768 = 40.3125 cells. This descriptive comparison includes dates outside the selection. It gives no independent forecast verification. See the [reference calculation and evaluation plan](research-policy.md#spatial-reference-for-interpretation).
