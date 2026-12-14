# A first review of the ICON pilot

[Explore the prototype](https://a3fckx.github.io/indra/) · [Open the notebook in molab](https://molab.marimo.io/github/a3fckx/indra/blob/main/notebooks/icon.py/wasm) · [Share a public review](https://github.com/a3fckx/indra/issues/new?template=scientific-review.md)

The question for a co-developer is **which calculation could your lab accept on a cheaper grid, and under what conditions?** The initial pilot tests two global quantities. Please challenge the choice of quantity, grid, dates and tolerance before extending it.

## 1. Read the decision

In Notebook, select **R2**. On 2 January, 82 of 768 fine cells had daily mean temperatures above 300 K. Zero of the 12 coarse cells did. With equal-area cells, that changes the estimated area from 10.68% to 0%. The same averaging step preserved the global mean within 0.001 K.

The left column shows pending approvals, Space settings and completed runs. On a phone, open the panel at top left. Select the moon to change theme.

## 2. Try to break the conclusion

![The lab notebook shows the daily error and the gap between the two sampled windows](../prototype/previews/desk-notebook.png)

Select **Table** to inspect dates. The break in the plot separates two 32-day windows. There are no intervening observations. The inputs are simulated daily means and say nothing about instantaneous peaks.

Change the R2 tolerance from 1 to 20 percentage points. The decision flips, although the measurements are unchanged. The control is exploratory. It leaves the recorded protocol and result alone. What tolerance would be useful for a downstream decision? Choose it before viewing a new window.

The [marimo notebook](../notebooks/icon.py) includes the rounded daily aggregates. It works independently of the server. Use molab for the published notebook or edit it locally from the repository root.

```sh
uv run --python 3.12 notebooks/icon.py
uvx --python 3.12 marimo@0.20.4 edit notebooks/icon.py
```

For a stronger check, [replay the raw inputs](../research/icon/README.md). Recomputing from rounded CSV columns can change the last decimal. The compiled workspace and the portable R2 replay use the binary fields.

## 3. Work with Indra locally

[Start the native app](../README.md#run-locally) with the OpenCode runtime. Ask one question at a time in Chat.

| Ask or select | Look for |
|---|---|
| Show R2 as a table | An inline component with dates, the two grids and the daily gap. Inspect its source in Notebook. |
| Explain why R2 failed | A hosted model response. Treat explanations as drafts. Check numerical claims against receipts. |
| Plan a follow-up for R2 | A linked child plan or an existing equivalent plan. New work waits for approval. |
| Test hot area above 298 K at zoom 2 | A new proposal. Read its exact settings in Now and edit or decline if needed. |
| Watch new runs | A review after a new calculation completes in this chat. Close the browser after approval and reopen it later. |

R3 counts hot cells before averaging. It uses the same fine inputs on both sides, so agreement is expected by construction. It does not establish that the cheaper representation is adequate. **Approve & run** spends the stated local budget. **Pause queue** stops new work from starting. A running operation can finish.

Save a **local review** with a preferred view in Notebook. The next automatic panel for this metric in this investigation uses that view. The note stays in the local workspace. Saving a view never changes an acceptance rule or trains the model. For a reusable procedure, open the detailed investigation, save a skill, replay it and review it before promotion.

## 4. Reproduce and contribute

Use **Spaces** to switch between projects. Within a Space, **Datasets** shows locally loaded inputs separately from indexed references. **Plugins** lists connected research tools. **Environment** shows the active model and compute providers.

The questions under **Suggested by Indra** come from the local agent. Select one to request a review of matching sources. If the agent cannot provide a suitable question, the suggestions are omitted. You can always type your own. On a chart, adding a date to chat prepares context for your next message.

A [public review](https://github.com/a3fckx/indra/issues/new?template=scientific-review.md) should name the claim, expected result, scope, reference, tolerance and what would change your decision. For private material, keep the note local and share only a public summary. No local note is automatically posted.

For a code change, start a branch from main and include a small public fixture or a provider-side replay procedure. Open a pull request linking the review. State accepted and rejected cases, record the old and new plan digests, and include a new untouched evaluation window when proposing a scientific default. Preserve the old result for comparison.

**Still open for the kScale experiment** — agree on a reference with participating scientists, run one procedure through two independent assistants and at least three independent institutions, repeat with another model, and ask another person to reproduce it. The current two local lab services and one external client test cover part of this workflow.
