# How Indra chooses the next question

## Evaluation plan v1

Freeze this plan before computing results. Use SHA-256 of the serialized plan as the run identifier. Retain the ordered receipt IDs and predictions with each comparison.

- Replay each verified study family in project log order. Before reading each result, mix the registered estimate and its registered baseline in proportion to the two policy probabilities. Start at equal odds. After scoring, use the difference in absolute errors divided by 32 as the signed advantage of the estimate. Include ties. Compare mean absolute error in selected days against both inputs. Report improvement only if strictly better than both. This retrospective comparison uses overlapping data and cannot establish independent replication.
- For a synthetic check of sequence memory, train on 16 repeats of A A B B with positive choices. Freeze the weights. Predict eight further repeats one step ahead using the actual preceding choices. Compare with order zero and order one trained identically, with ties going to A. The full model should exceed both in accuracy. This tests context sensitivity on a known pattern. It cannot measure scientific usefulness.
- The example on Discover replays the same registered overlap program on the archived grid at 299, 299.25 and 299.5 K with z1. Show the observed qualifying counts even if they are monotone. This is a worked example selected after prior inspection.

## Forward check

For new proposals, freeze the mixture as a two-input Shunya program before inspecting the candidate. Require exact numeric agreement between JavaScript and the configured kernel, including after reloading the record. The inputs are the registered count estimate and the last count. Compare this forecast with both inputs and the simple equal mix. Keep the policy as an additional forecast until it beats all three on new studies. The equal mix was added as a diagnostic after inspecting the retrospective results.

## Try it

In a signed-in workspace, choose **Find my next question** in Chat or open **Notebook**. Choose a starting preference, then use **More like this** or **Less like this**. The shortlist shows at most one question in each of three categories. Expand all questions for the rest. Undoing a vote rebuilds the policy without that event. Reset clears your project preferences and log markers. Disabling recall suspends the personal queue.

For a first study choose **New simulation study → Program** and run the overlap example. Notebook rebuilds the queue from verified original programs, scientist and skeptic checks, reading leads, empty selections and failed runs. Open a question's **Library** to inspect a generated program or evaluate a paper. A paper title is a lead. Record the section, decision and reasoning in Library. Held study families leave the queue. **Run agent round** explicitly starts a model-backed comparison. The local command `node indra.mjs agenda` reads the current queue for the local workspace identity.

**Check a prior run log** scans one UTF-8 file up to 2 MiB in the browser. Indra stores the SHA-256 file digest, a fixed event label, the first line and the count per label, for up to 32 logs per profile. A text match can be misleading. Check the original line and compare dates before interpreting it. The system cannot infer the corresponding simulation or time window from a filename. Removing a log removes its votes. These markers and ranking preferences stay out of the specialist forecast packets.

## What learns

The two policies share an update rule adapted from Ian Osband's [Delightful Policy Gradient](https://arxiv.org/abs/2603.14608), algorithm 1. The suffix tables and logged feedback are Indra's design. This is an online ranking heuristic with observed feedback. The paper's on-policy sampling assumptions do not apply to researcher-selected votes.

Let C contain the empty history and the last one and two tokens when available. Each suffix has an initially zero vector of action logits. For choice a, signed advantage A and each active suffix c, use

```text
π = softmax(Σ[c ∈ C] θ[c])
surprise = −log π[a]
gate = sigmoid(A × surprise)
θ[c] ← θ[c] + (0.5 / |C|) × gate × A × (one_hot(a) − π)
```

- **Personal ranking** uses signed category tokens such as +control and −literature. Explicit feedback supplies +1 or −1 relative to indifference. The optional starting preference counts as a first positive choice. Each project keeps separate event histories for each account. Weights rank categories. They carry no confidence in the science.
- **Count forecasting** uses outcome tokens win, tie and loss within one verified study family. The estimate receives advantage (last-count error − estimate error) / 32. The two probabilities weight the corresponding counts. The scientist and skeptic receive past aggregate errors and the baseline weight. They still propose their own expressions. The host generates the weighted program and checks it with Shunya when configured. The typed operators, units, archive, acceptance rules and proof obligations remain fixed.

## First checks

The frozen AABB diagnostic scored 32 of 32 next choices with two prior tokens and 16 of 32 with either shorter context. Its plan digest is `98cca7a166cdd57a67e7437193f01a0693f33c7809319ae06013e90289a0d0d3`.

The local ICON pilot had four previously scored comparisons. The plan digest is `a2b1ed6c20d8037f7ef54115645050acb31bd4daf37397843741f842fd33cc39`. Displayed predictions are rounded to two decimals.

| Study | Estimate | Last count | Equal mix | Policy replay | Observed |
| --- | ---: | ---: | ---: | ---: | ---: |
| S8 | 18 | 15 | 16.5 | 16.50 | 0 |
| S9 | 8 | 0 | 4 | 3.95 | 4 |
| S10 | 4.5 | 4 | 4.25 | 4.25 | 0 |
| S11 | 9.5 | 0 | 4.75 | 4.69 | 19 |
| Mean absolute error in days | 9.00 | 10.50 | 8.75 | 8.77 | |

Simple averaging had the smallest error. The four comparisons give no evidence that learning the weights improved on averaging. Assess future frozen predictions separately in Library. For personal ranking, a useful next evaluation would compare the share of proposals that researchers choose to investigate against chronological ordering on new research sessions.

### First frozen forecast in the local pilot

S12 used the same 32 ICON dates at 299.25 K, comparing 192 cells with 768. The archive plan was `a6e57e7c98521b31d367a61585f1fdddc20727a7f32d5a085e04f143c4e3c807`. The Shunya forecast receipt was `bde6a514f91b1dd792279b37b705b5c1c61bb9a0b2b5452f1c626994519f9a6d`. The run log records verification before measurement.

Zero days met the area-gap condition. The linear midpoint forecast of 1.5 days and the transferred offset forecast of 11 days both missed the half-day tolerance. The frozen policy predicted 10.233980162746537 days, versus 10.25 for equal weighting and 19 for persistence. With no qualifying dates the spatial disagreement test is inconclusive. The policy missed badly and the linear midpoint had lower error. This is a new grid and threshold combination on previously examined dates.

## Interpretation checks

For the existing S11 and S12 results, compare the same dates and record IDs with the same inputs, program structure, threshold and selection rule. Allow only a single grid change or one shared cutoff change. Count entries and exits exactly, with no tolerance. Their difference must equal the change in the number of qualifying dates. Show the date closest to the filter boundary by absolute distance. A result with zero qualifying rows must remain inconclusive. This is a retrospective explanation of an existing result.

### Spatial reference for interpretation

Use only verified binary mask partitions. Hold each hot-cell count fixed and uniformly permute one mask over the N cells. Compute the exact expected overlap as K × M / N, where K and M are hot-cell counts. Expected disagreement is K + M − 2KM / N. Record the signed difference between observed and expected overlap for every date before selection. Compare this analytic expression against exhaustive placement on small grids with exact integer numerators. No significance threshold or inference about skill is permitted by this diagnostic. This is a descriptive reference for already inspected data. It cannot change the selection rule or the registered outcome.

This question was inspired by [Antonio and Aitchison, 2025](https://doi.org/10.1175/MWR-D-24-0120.1), who study the reference for the fractions skill score. Indra compares cell counts directly. The permutation reference here destroys spatial structure and does not implement their FSS method.
