# HypothesisNode

One claim in an investigation's tree, with its id, its test summary and its latest verdict.

- Children indent under a `--line-strong` connector (`.in-tree__kids`). Grow downward: branch from the winner of a round instead of fanning out from the root.
- The baseline (H0) is immutable once it has a result. Try ideas by branching a child.
- `.in-hyp--selected` marks the node shown in the inspector.
- Meta line, in mono: mode or tolerance, then the headline number, then the pass count.
