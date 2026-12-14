# ThreadMessage

A message in a chat. Two layouts share one vocabulary:

- **Chat thread** (`.iv-msg`): the agent writes plain text under a small header (`.iv-who` with the `.mk` avatar in `--ai-wash`). Your words sit right-aligned in `.iv-bub.me`. Tool calls collapse behind `.iv-tog` into an `.iv-trace`; footnote numbers are `.iv-fn`.
- **Everything stream**: every message is a bubble (see StreamCard).

References are always inline: a task is an `.iv-task` chip, a document, finding or run is an `.iv-ref`. Agent answers lead with the explanation, then the action taken. When an action needs the person, the next item is an ApprovalGate.
