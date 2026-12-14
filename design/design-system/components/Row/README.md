# Row

`.iv-r` inside `.iv-rows`: the single list pattern for chats, tasks, projects, hypotheses, changes, hub cards, agents and connectors.

- Lead: a status dot `.iv-d`, an `.iv-logo` (two letters in mono), an `.ix-avatar`, or a mono `.id`.
- Middle `.x`: `.t` title (one line, 500) and `.m` meta (one line, ink-muted). Truncate, never wrap.
- End `.end`: the status word, then a mono `.iv-when` time; or a grey `.ix-tag`; or one small button.
- `.sel` marks the selected row with a fern inset edge. Rows are `<a>` when they navigate, `<button>` when they select.
- Every row carries `data-id` with the object's stable ID (`c-0412`, `H2.1`, `F-0002`) so agents can address it.
