# Ai2 and Indra · Research and integration review

13 December 2026 · [Public repository index](ai2-public-repos.csv) · [Ai2's research portfolio](https://allenai.org/) · [Indra local project](http://127.0.0.1:4317/#project)

## Recommendation

**Adopt the literature tools first. Make the experimental record portable across research assistants.** Asta already does retrieval, synthesis, theory generation and data exploration. The most valuable part of Indra to own is the link between a claim, an authorized computation near institutional data, a test with agreed tolerances, contrary evidence and another lab's replay. A researcher should be able to start with Asta and finish the experiment in Indra, or take the same record to a different assistant.

I paged through GitHub's public repository search for [the allenai organisation](https://github.com/orgs/allenai/repositories) with the GitHub connector. The snapshot returned **611 distinct public repositories, including 162 archived**. The CSV lists all returned names, archive flags, default branches and links. Source-level review was selective. I reviewed selected first-party documentation, repository READMEs, papers, product pages and research examples below. Separate organisations matter. In particular, [the climate emulator lives under ai2cm](https://github.com/ai2cm/ace). This review does not claim coverage of every affiliated organisation, paper, deployment or private repository.

## Start from the shared investigation

[The user's Asta share](https://asta.allen.ai/share/fbf806c6-4e23-4004-ac90-42f655c0ac62) asks under what conditions giving language models an explicit reasoning prompt improves performance or has no benefit. The page exposed the question and a read-only state. The text reader did not return its theory cards or the underlying citations. I cannot attribute any particular explanation, score or count to this run.

That question has a useful form for Indra. Ask **under which conditions a substitution preserves a result**. Here, does a coarse grid preserve a mean, an area above a threshold, both, or neither? The answer changes with the operation. A system that stores a single “good dataset” badge discards the interesting result.

The [Theorizer repository](https://github.com/allenai/asta-theorizer) describes retrieving literature, extracting study evidence, generating several explanations, then evaluating properties such as novelty, fit and prediction on later papers. The product opportunity is to expose each candidate with conditions, evidence for and against, predicted observation, decisive test, uncertainty and the specific result that would cause a researcher to abandon it. Preserve the original as read-only and create a child for refinements.

A direct precedent is [Ai2's work with researchers in Peru](https://allenai.org/blog/theorizer-in-asta). A seasonal explanation for unusually high reconstructed dew points failed a check. The researchers then examined how estimates were constructed far from stations. They still needed independent validation. The rejected explanation and the unresolved anomaly are different findings. [Project paper](https://allenai.org/papers/theorizer-pisco). In Indra, the next step after a failed test should be a discriminating follow-up, with the rejected hypothesis retained.

## The research system, component by component

| Component | What the source supports | Decision for Indra |
|---|---|---|
| [Asta agents](https://allenai.org/asta/agents) and [Semantic Scholar](https://www.semanticscholar.org/) | Search and citation traversal, evidence synthesis and analysis are distinct jobs. | One conversation can dispatch different operations. Show the role and source behind each answer. |
| [Scientific Corpus MCP](https://allenai.org/asta/resources/mcp) | Paper lookup, citations, authors, relevance and passage retrieval. | Integrate a narrowly scoped title lookup now. Keep institutional data out of the public query. Add passage retrieval only when it has been tested. |
| [Paper Finder](https://github.com/allenai/asta-paper-finder) | Structured search and relevance judgments. Its README calls the released implementation an unmaintained snapshot. | Use as a reproducibility reference. Do not assume parity with the hosted system. |
| [ScholarQA](https://github.com/allenai/ai2-scholarqa-lib) and [AstaBrief](https://allenai.org/blog/astabrief) | Retrieve and rerank passages, write a report supported by sources. AstaBrief is an 8B report-generation model. | Evaluate retrieval and citation correctness separately. A fluent report cannot repair missing evidence. Keep run IDs alongside paper citations. |
| [SPECTER3](https://allenai.org/blog/specter3) | Scientific retrieval models, task-dependent query instructions and ranking evaluations. | Evaluate related work against simple lexical search on real lab questions before indexing private material. Exact computation reuse must still use digests. |
| [AutoDiscovery](https://allenai.github.io/asta-autodiscovery/autodiscovery/overview/) | Hypotheses form a search tree. Exploration rewards changes in expectations. | Keep unexplored alternatives. Prioritize surprise only after coverage, calendar, units and reference checks. No exploratory result silently becomes confirmatory. |
| [Experiment generation](https://allenai.github.io/asta-autodiscovery/autodiscovery/hypothesis_generation/) and [tree search](https://allenai.github.io/asta-autodiscovery/autodiscovery/tree_search/) | Separate proposal and execution responsibilities, structured experiments, deduplication, search policies, progressive widening and resumption. | Cap spend and branch width. Preserve the human's stopping rule. Record attempted, failed and parked branches. A replay needs the exact data, method and environment. |
| [CodeScientist](https://github.com/allenai/codescientist) | Semi-automated experiment generation, code execution, revision and reporting. | Compare a generated method with a reviewed procedure, retaining the original diagnostic as a baseline. |
| [Asta plugins](https://github.com/allenai/asta-plugins) | Reusable research skills, coordinated workflows, a longer-running mission assistant, CLI and manuscript tooling. | Store project instructions and validated methods outside any one model. Export research records to the scientist's writing workflow. |
| [Asta resource repository](https://github.com/allenai/asta-resource-repo) | A versionable metadata index for papers and resources. | Keep a paper ID, URL, selection reason and citation. A saved link is not a reviewed source or an endorsement. |
| [AstaBench](https://github.com/allenai/asta-bench), [agent-eval](https://github.com/allenai/agent-eval), [agent-baselines](https://github.com/allenai/agent-baselines) | Scientific tasks, reusable solvers, Inspect-based evaluation, scoring, traces and reporting. | Use an evaluation adapter before building a leaderboard. Record both model and agent version, retries, tools, budget and operator interventions. |

## The wider institute

- **Earth science.** [ACE](https://allenai.org/climate-modeling) simulates atmospheric evolution. [OlmoEarth](https://allenai.org/olmoearth) supplies representations from Earth observation. [Vernier](https://allenai.org/blog/weather-downscaling) uses landscape information and station observations to downscale surface forecasts. [rslearn](https://github.com/allenai/rslearn) supports remote-sensing datasets and models. These play different roles. A simulation, land embedding, local weather estimate and measured station value must keep distinct identities.
- **Research to operations.** [EarthRanger, Skylight, Wildlands and Satlas](https://allenai.org/ai-for-the-planet) illustrate monitoring, field decisions and visual geography. Give a research result a named audience, location and decision horizon. Preserve who can act on it.
- **Models and data.** [Olmo](https://allenai.org/olmo), [Molmo](https://allenai.org/molmo), [open data](https://allenai.org/open-data), [olmOCR](https://github.com/allenai/olmocr) and [Ai2's evaluation frameworks](https://allenai.org/evaluation-frameworks) cover language, multimodal understanding, document extraction, training data and evaluation. Treat these as candidate components for a local deployment. Test table extraction against units, captions, superscripts and negative signs. Never infer a numeric series from a chart when the data file exists.
- **Robotics.** [Ai2 robotics](https://allenai.org/robotics) is a longer-term precedent for evaluating actions in environments. Simulation or field control is outside this pilot.

## What the repository inventory surfaced beyond Asta

The [GitHub organisation API](https://api.github.com/orgs/allenai/repos?per_page=100&page=1) and repository search returned the same set of names across seven pages each. Of 611 repositories, 82 are forks and 150 lack descriptions. The CSV includes the primary language, reported licence identifier, topics, description and last push time where available. A blank or unrecognised licence needs a manual check. The declared primary language is Python in 410 cases and Jupyter Notebook in 34. A Python and notebook workflow is consequently worth testing early alongside the browser and CLI.

| Area | What I would borrow | Concrete application |
|---|---|---|
| Connecting existing work | The [Asta browser extension](https://github.com/allenai/asta-extension) starts from a paper identifier. [ARIES](https://github.com/allenai/aries) connects review comments to manuscript edits. | Let a scientist attach a DOI from their current reading environment. Give every review a link to the exact revision, a disposition and a follow-up run. |
| Finding combinations | [ArtifactLinker](https://github.com/allenai/artifact-linker) ranks untested model and dataset pairs and then evaluates candidates. | Let the Hub propose substitutions. Display “suggested”, “tested here” and “independently repeated” separately. The same grid could have both a successful and failed evaluation for different operations. |
| Always-on work | [Panda](https://github.com/allenai/panda) plans the overall study and iterates within individual steps. [Continual AutoDiscovery](https://github.com/allenai/autodiscovery-continual-beliefs) investigates updating beliefs with evidence. | Persist pending decisions and the observation that would change each claim. At wake-up collect new evidence, recalculate affected claims, and surface disagreements. Stop at budget, missing permission or a change of scientific scope. |
| Compute | [Gantry](https://github.com/allenai/beaker-gantry) provides an experiment CLI for Beaker. [Tango](https://github.com/allenai/tango) caches individual steps. | Use ORX or the institution's existing launcher to submit an approved job. Record the provider job ID and immutable inputs per step. Reuse a spatial subset across diagnostics only within the same access boundary. |
| Climate applications | [OlmoEarth projects](https://github.com/allenai/olmoearth_projects) separates dataset and model configuration and supports checking labels. [Live fuel moisture](https://github.com/allenai/lfmc) demonstrates a mapping problem with sparse ground measurements. | A second pilot could test a satellite estimate against held-out locations and months. Show where validation sites exist and keep an extrapolation warning elsewhere. |
| Scientific judgment | [DiscoveryBench](https://github.com/allenai/discoverybench) tests discovery from data. [PreScience](https://github.com/allenai/prescience) sets a historical cutoff. [Novelty evaluation](https://github.com/allenai/novelty-eval) investigates the instability of judge scores under changed wording. | Freeze the catalogue and claims before the test window. Have a separate reviewer grade the predicted direction and effect size. Report the sensitivity of any model judgment to wording. Do not pay for a new compute job on an LLM novelty score alone. |

## A worked handoff between products

1. **Read.** A scientist finds a downscaling paper in Asta. They save its paper ID, the relevant passage and the reason it matters. The prototype currently saves a closest-title match and URL. A match alone provides no evidence for the numerical claim.
2. **Specify.** In Indra the scientist pins a run to a dataset revision, calendar, grid and window. They set the comparison quantity, reference and tolerated difference before scheduling. The analyst suggests a branch for the competing explanation.
3. **Execute.** The institution should authorize the job, execute it near its data and return only allowed derivatives and a receipt. The pilot runs on one machine. An ORX adapter, remote policy enforcement and independent job reconciliation are future work.
4. **Challenge.** Keep the failed area comparison next to the successful global mean. For the next test predict that reversing the operation order removes the discrepancy. A zero gap is an arithmetic check because both paths need the fine cells. It cannot establish that a coarse field alone recovers the lost information.
5. **Reuse.** Save a tested procedure separately from the claim. Export a notebook with references, settings and output hashes. Today the export links to local results. For a second lab, package approved artifacts and require independent reproduction with a different implementation.

## What to measure before adopting more

[AstaBench](https://allenai.org/asta/bench) separates literature understanding, coding and execution, data analysis and end-to-end discovery. Its [standard tools](https://allenai.org/asta/resources) include a literature time cutoff. Use the same principle for climate catalogue revisions and observations.

| Trial | Controlled comparison | Failure to expose |
|---|---|---|
| Find a dataset | Same corpus cutoff, query, grid, variable, calendar and access rights | Right title, wrong revision or variable |
| Explain a result | Local records alone vs records plus curated literature | Citation supports a general method but does not support the numeric result |
| Analyze a field | Trusted diagnostic vs agent-written equivalent | A plausible global mean hides an incorrect threshold calculation |
| Design a follow-up | Equal budget, scripted baseline vs suggested alternatives | Repeating identical work or selecting only positive results |
| Transfer and replay | Two independently implemented assistants, fixed capabilities, separate model swaps, independent reviewer | Good prose or matching labels without matching series, authorization or provenance |

Use binary gates for unauthorized transfer and wrong data. Report the numerical error, valid citations, independently replayed fraction, wall time, token and compute costs separately. Preserve uncertainty, sample size, retries and inconclusive runs. A counterexample can count as successful research.

## What actually ran

- The Ai2 public MCP server identified itself as Asta Scientific Corpus Tools 1.12.3 and returned eight tool names. The local Indra GraphQL mutation successfully looked up [the Theorizer paper](https://www.semanticscholar.org/paper/cdfcc1890f873b407bb0bf82269e57bcb1aad5ae) by title. Some calls timed out, including keyword search. The UI offers a user-triggered closest-title lookup and local reference saving. It does not automatically send messages, documents, or the project history. The lookup uses no account key.
- The local ICON experiment reuses a verified snapshot. The answer view cites completed runs. Two hand-authored explanations distinguish a date mismatch from aggregation effects. A rule-based analyst prepares tests, a local worker computes them, and exact matches reuse prior evidence.
- No Asta agent, foundation model, external cluster or benchmark suite was run. No Ai2 partnership or provider authorization is implied. A formal evaluation still needs a holdout interval, a reference owner, independent assistants, consenting institutions and equalized tool access.

