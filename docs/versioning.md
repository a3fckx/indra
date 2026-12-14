# Indra versioning: the jj model for science

Indra keeps every piece of an investigation in a change graph modelled on Jujutsu (jj). Hypotheses, run plans, runs, evidence, findings, notebooks, skills, figures and paper sections are all changes in one graph per project. Git stays the storage and exchange format underneath, the way jj itself sits on a Git backend, so GitHub, Zenodo and every Git tool keep working.

The reasoning is simple: research is a stream of rewrites. A finding is described, tested, narrowed, replayed and cited. A skill gets a new release and everything built on it has to be checked again. jj was designed for exactly this shape of work: rewriting is cheap, history of each rewrite is kept, and every action can be undone.

## 1. The eight ideas we take from jj

| jj idea | What it means in jj | What it becomes in Indra |
|---|---|---|
| Working copy is a change | Edits are recorded automatically and amended on every change; no staging area, no stash | Each person and each agent has a working-copy change `@`. Notes, notebook edits and drafts are snapshotted continuously. There is no Save button and no lost draft. |
| Stable change ID, moving content | A change keeps its ID through every rewrite; only the content version moves. `jj evolog` lists every version | `F-0002` is a change ID. Rev 1, 2, 3 are versions in its evolution log. Links, citations and comments point at the change and still resolve after rewrites; a citation can pin a version when it needs the exact text. |
| Describe before you build | `jj describe` sets the message of any change, including one with no content yet | A hypothesis is described as an empty change before any run exists. The evolution log then proves the prediction came first: pre-registration falls out of the data model. |
| Automatic rebase of descendants | Rewriting a change rebases every descendant onto the new version | When an input moves (a new ICON catalogue revision, skill 1.1.0, a corrected tolerance), every descendant run, finding, figure and paper section is restacked onto it. |
| First-class conflicts | A conflicting rebase succeeds; the conflict is stored in the change and resolved later; the resolution flows to descendants | Disagreement is stored as data. A restack that collides, two replays that disagree, two orgs' findings on the same question: each becomes a conflicted change with both sides and their evidence. The thread keeps moving; a person resolves when ready, and the resolution travels down the graph. |
| Operation log and undo | Every command is recorded with a snapshot of the repo view; any operation can be undone | Every action by a person or agent is an operation: plan, describe, restack, approve, run, publish. Undo restores the earlier view of the graph. |
| Anonymous heads and bookmarks | Branches need no names; bookmarks are movable labels that follow a change through rewrites | Each open hypothesis is simply a head. Names appear only where people need them: `paper-draft`, `published`, `skill/icon-coarsen-check/1.1.0`. A bookmark follows its change through every rewrite. |
| Revsets | A small query language over the graph | The same language queries knowledge: `conflicts()`, `stale()`, `descendants(icon@d3hp003) & findings()`, `runs() & replayed()`. It is exposed in the app, the CLI and GraphQL. |

## 2. What Indra adds on top

### Compute as content, not as history
jj restacks text for free. Indra restacks runs, which cost core-hours, so restacking is split in two:

1. **Restack the graph** (instant): descendants move onto the new parent and each recomputes its **plan digest**, the hash of inputs, code, parameters, packages and data revision.
2. **Rerun only what changed**: a descendant whose plan digest matches a cached run reuses that result. A descendant whose digest changed is marked `stale()` and joins the queue behind an approval gate if it needs remote compute.

This is jj's "resolution flows down" applied to compute: the cache plays the role of `rerere`, so the same question never costs twice.

### Effects sit outside undo
Undo restores the view of the graph. Some operations reach the outside world: compute spent on a remote node, a message sent through a connector, a DOI minted, a paper submitted. The operation log marks these as **effects**. Undo of an effectful operation hides the change and writes a compensating note; the effect itself stays on the ledger. This keeps undo honest and lets agents act freely on everything that is reversible.

### Immutability earned by evidence
jj protects `immutable_heads()` from rewriting. Indra decides immutability by what has happened to a change:

- replayed under a second identity,
- cited by another change outside this project,
- published (bookmark `published`, tag, DOI),
- an input data revision.

To change an immutable finding you add a new change on top; the old one stays intact as a record.

### Workspaces per agent
jj supports several working copies on one repo. Indra gives each agent its own workspace: `@you`, `@planner`, `@coder`, `@reviewer`. They work concurrently. The operation log is lock-free, so concurrent operations merge; if two agents rewrite the same change, the result is a **divergent change** shown with both versions, resolved like any conflict.

### Federation
Projects push and fetch like jj remotes. Another org fetching your project gets the same change IDs. Their replay arrives as a new change on top of yours, which is how `sxnoqwlz` (the replay of `r-icon-0312`) appears in your graph and makes its ancestors immutable.

## 3. Everyday verbs

| Verb | jj | Indra (CLI · app) |
|---|---|---|
| Start a question | `jj new` | `indra new -m "H3: …"` · New change |
| State the prediction | `jj describe` | `indra describe H3` · edit the title before running |
| See the graph | `jj log` | `indra log -r 'heads(hypotheses())'` · History |
| See a change's past | `jj evolog` | `indra evolog F-0002` · Evolution panel |
| Split an overloaded change | `jj split` | split a notebook into two hypotheses |
| Fold notes into a section | `jj squash` | Squash into paper §3 |
| Send review comments home | `jj absorb` | reviewer edits land in the changes that introduced each line |
| Undo | `jj undo`, `jj op restore` | Undo last · Operations panel |
| Name something | `jj bookmark set` | `paper-draft`, `published`, skill release tags |
| Share | `jj git push` | push bookmarks to GitHub; tags mint DOIs |

## 4. How this sits in the system

```
            app · CLI · GraphQL · MCP · A2A
                         │
                 revset + change API
                         │
   ┌─────────────────────┼─────────────────────┐
change graph        operation log           plan-digest cache
(changes, versions, (operations, views,      (digest → run result,
 conflicts, bookmarks) effects ledger)        content-addressed objects)
   └─────────────────────┼─────────────────────┘
                 Git backend (colocated)
                         │
       GitHub · Zenodo · other Indra orgs (fetch/push)
```

- Large outputs (Zarr chunks, NetCDF, figures) are content-addressed objects. A change holds pointers, so r-icon-0312's 38 hashed objects (246,808 bytes) live once and every version that reuses them points at the same objects.
- The GraphQL schema exposes `Change`, `ChangeVersion`, `Operation`, `Conflict`, `Bookmark` and a `revset(expr)` query. See `schema/history.graphql`.

## 5. Where it shows up in the prototype

- **History** artboard: graph with the working copy, two anonymous heads (the H2.1 plan, and the skill 1.1.0 restack carrying a conflict), F-0002 with its three versions, and immutable replayed runs; revset bar; evolution, conflict and operations panels.
- Sidebar: Indra pilot → History.

## 6. Open design questions

1. Granularity of the working copy for agents: snapshot on every tool call, or on every message.
2. Whether `stale()` changes should block paper bookmarks from moving.
3. How a conflict between two organisations' findings is resolved: by either side, by both, or by a third reviewer.
4. Garbage collection for abandoned heads that point at large objects.

Reference: Jujutsu, https://github.com/jj-vcs/jj (latest release at time of writing: 0.47.0, 4 November 2026).
