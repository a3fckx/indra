# Badge

The state of a piece of work, shown as a coloured dot and a word: `.iv-st` with one of five classes. A bare dot `.iv-d` leads a row; the word repeats at its end.

| Class | Word | Means | API values |
|---|---|---|---|
| `s-need` (indigo `--ai`) | Needs you | a person must decide: a gate, a review, a question | `NEEDS_APPROVAL` |
| `s-run` (`--ochre`, pulsing) | Running | an agent is working | `QUEUED`, `RUNNING` |
| `s-done` (`--moss`) | Done | finished, or a verdict within tolerance ("Within") | `SUCCEEDED`, `WITHIN_TOLERANCE` |
| `s-bad` (`--heat`) | Conflict | a conflict, a failure, or a verdict outside tolerance ("Outside") | `FAILED`, `OUTSIDE_TOLERANCE`, `INVALID` |
| `s-idle` (`--ink-faint`) | Planned / Idle | not started, scheduled or suggested | `PLANNED`, `PENDING`, `INCONCLUSIVE` |

- The word always appears somewhere in the row, so colour never carries the meaning alone.
- Lifecycle of a hub card (Listed → Card published → Connected → Validated) is a grey `.ix-tag`, never a dot: dots mean the state of work.
- `.ix-count` is a count beside a tab or a pill.
- The running dot pulses unless the reader prefers reduced motion.
