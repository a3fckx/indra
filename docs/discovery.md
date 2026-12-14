# Simulation studies

In the signed-in app, open **Notebook → New simulation study** or type **/discover**. Choose a study, read its criteria and start it. In an existing chat, use **/discover eerie** or **/discover icon**. “Discover EERIE temperature anomalies” and “Test ICON hot area” invoke the same tests. Ordinary conversation can continue alongside studies.

For a custom test, choose **Program**. [The study language guide](study-language.md) covers typed operations, local measurement, optional review and replay. Use **/discover overlap** for the registered ICON spatial comparison with agent review.

## What was tested

Both studies analyze previously inspected simulations. The later intervals test fixed decisions within those snapshots. They do not establish independent replication, physical novelty, statistical significance or observed weather.

| Study | Calibration | Later test | Result |
| --- | --- | --- | --- |
| [EERIE](https://easy.gems.dkrz.de/simulations/EERIE/eerie_data-access_online.html) ICON SSP2-4.5, member 3 minus member 2, monthly global temperature | 120 pairs, February 2015 through January 2025 | 72 pairs, February 2025 through January 2031 | Previous month's gap gave 0.11705 K mean absolute error. The calibration median gave 0.11955 K. The 2.09% gain and 3 wins in 6 full blocks missed both targets. |
| [ICON d3hp003](../research/icon/README.md) daily area above 300 K | 32 days starting 2 January 2020 | 32 days starting 20 July 2020 | No grid met tolerance on all calibration days. Zoom 2 had the lowest calibration error and met tolerance on only 6 later days. Its later mean absolute error was 1.71305 percentage points. |

EERIE screened the absolute deviation from the calibration median divided by 1.4826 times the calibration median absolute deviation. The two test scores above 2.5 in magnitude occurred in April 2025 and February 2028. The February gap was −0.44513 K. The 12-month blocks are consecutive, so their errors can be correlated.

ICON used the stored 12-cell grid at zoom 0 and constructed zooms 1 and 2 by averaging nested zoom 3 cells. The test compares the fraction above 300 K with the zoom 3 fraction. Applying the threshold before averaging reproduces the reference by construction. The two windows cannot establish seasonality.

## From a measurement to a question

A study belongs to a project and points back to its source chat. The server registers the [decision rules](../prototype/service/discovery-plan.json), input hashes and analysis revision before it requests either calculation. For fixed tests the Docker researcher receives only the protocol name. For custom tests it receives the normalized study program and plan digest, then checks both again. It runs read-only with resource limits on an internal network. The app verifies the returned plan and result digest, then saves the measurements before asking OpenCode to interpret them.

The OpenCode scientist and skeptic read the same evidence in parallel. They share a [review guide](../prototype/agents/study-review.md). One can propose a falsifiable mechanism. The other can identify a confounder and a control. Either can abstain. They use the same model, so agreement supplies a second perspective only. It cannot establish novelty, statistical confidence or replication.

The notebook keeps routine ideas. For a red dot in Tasks both agents must flag a consequential decision, select the same observation and decision category, and have at least medium confidence that the check matters. These are qualitative judgments about the need for review. The decision card shows what is at stake, the measurement, a tentative explanation and what would change it. The run record retains the internal ratings. Incomplete reviews and replays never trigger a decision.

Track adds one shared task with the proposed check. Pass sets the idea aside. Either choice binds the measurement and reviews, and leaves the registered outcome unchanged. Running an experiment needs a separate plan and approval. Older notebook entries keep their original reviews and existing tasks.

A candidate raised in the ICON review is that hot-area errors concentrate in cells with high internal variance and mean temperature near 300 K. A useful next test would compare errors by variance at matched distances from 300 K on an unopened simulation, accounting for spatial and temporal dependence. The present study has not tested that hypothesis.

The **Run log** exports JSON with measurements, rules, hashes, citations, reviews, interpretation and task state. Repeating the same computation links back to its original result. Deduplication prevents identical outputs from counting repeatedly in a broad semantic search. Generated reviews may vary on replay.

## What Indra remembers

Access follows workspace membership and the active project. Members share project chats, notebook entries, studies, citations and tasks. A study ID is local to that project. Archiving a chat or disabling recall affects automatic chat retrieval for that user. It does not erase shared artifacts or disable explicit text searches. Project search matches words and meaning. Ask “What was the signed difference in S1 in 2028-02?” with the ID from your notebook to retrieve a dated measurement across chats.

The Mac embeds eligible passages with [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/tree/1110a243fdf4706b3f48f1d95db1a4f5529b4d41). Each vector is a normalized, attention-masked mean over at most 256 tokens, with 384 coordinates. The project cache is held in memory and rebuilt on demand. Queries combine cosine similarity with lexical ranking. IDs and dates constrain candidates. The notebook review buttons multiply the current user's relevance score for that study by 1.12 or 0.75. They never change numerical decisions or train model weights. Study questions and selected evidence still go to the configured OpenCode provider for interpretation.

Search includes project documents, accessible chat passages, hypotheses, notes, protocol text, measurement blocks, completed studies, proposals and replication tasks. DKRZ catalogue lookup is separate. A catalogue entry alone cannot support a numerical claim. No background process fetches arbitrary datasets or runs generated code. A disconnected encoder leaves keyword search available.

## Reproduce

From the prototype directory, the deterministic replay requires only Node. It runs without an agent or provider account.

~~~sh
node --input-type=module -e "import {experiment} from './service/experiment.mjs'; console.log(JSON.stringify(experiment('eerie'),null,2))"
node --input-type=module -e "import {experiment} from './service/experiment.mjs'; console.log(JSON.stringify(experiment('icon'),null,2))"
node --test tests/discovery.test.mjs
~~~

For the Apple Silicon deployment, run **service/install-embeddings.sh** as the Mac worker user with uv installed. The installer checks the pinned tokenizer and ONNX file digests. Install the updated Mac worker with **python3 service/install-flash.py** when queues are idle and rebuild the app and scientist services together. Keep the local worker and Docker agent revisions aligned.

For a live integration check, run **sh tests/discovery-live.sh** from the prototype directory. It makes hosted provider calls in a disposable project and checks the specialist review, absence of automatic tasks, embedding service and a dated follow-up.
