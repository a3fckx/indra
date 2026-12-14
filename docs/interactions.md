# How Indra cards and lists work

A researcher returning to a running investigation should be able to tell what happened, what needs a decision and what a click will do. Use the same controls wherever the same work appears. The [app shell](app-shell.md) defines the layout and the [shared controls](../prototype/src/controls.jsx) implement these interactions.

## Choose the smallest useful surface

| What the researcher sees | What belongs there | What a click does |
| --- | --- | --- |
| Message | A question, explanation or clearly labelled agent draft | Open the referenced work or save the text in the thread |
| Row | A short title, one line of context and a state or action | A chevron opens the item. An action such as Start reviewer runs the named action. Pin, preview and access controls work independently. |
| Result card | Verdict, run ID, measured quantity, days within tolerance, largest gap and graph | Explore graph opens the same run. Evidence opens the record. Branch test starts from these settings. |
| Plan card | Hypothesis, method, tolerance, compute, maximum cost and transfer | Approve & run submits the displayed plan. Edit plan prepares a separate proposal. Decline rejects the pending plan. Review plan opens the full rationale and trace. |

Keep the action order stable. Use one filled fern button for the leading decision, a bordered button for a secondary action and a text link for details. Pair each status colour with a word or symbol. Keep the result of a scientific comparison distinct from whether a lab reproduced the calculation.

## Keep the researcher’s place

- Use the conversation the researcher selected. Show that destination when opening an agent. Keep unsent text by conversation and graph settings by run in tab memory. Reloading the tab clears those temporary choices.
- Put a completed result beside its message. Order results by completion time. A plan written yesterday can finish today.
- Start the selected reviewer or planner directly. An agent can propose the next calculation. Only a researcher can approve its specific estimate. A paused queue and an expired plan must explain their next action.
- Keep the composer outside the scrolling message list. On small screens, let actions wrap and make the search field a full row. Keep button focus visible in both Paper and Night.
- Load external previews only on request. Pinning records the chosen revision and leaves the researcher in the catalogue.

## Check a change

Use the [browser checks](../prototype/tests/browser.py) for the repeated controls, draft recovery, chart selection, narrow layouts and late completions. The [disposable Docker check](../prototype/tests/pilot.py) also exercises an actual reviewer and the two pilot labs. Keep test writes in a disposable workspace.
