# Indra

**Can we use a smaller climate grid and still trust the answer?** Indra lets a scientist ask the question in chat, check individual dates in a notebook and hand a reproducible calculation to another lab.

[Explore the public prototype](https://a3fckx.github.io/indra/) · [Run the interactive notebook](https://molab.marimo.io/github/a3fckx/indra/blob/main/notebooks/icon.py/wasm) · [Scientist guide](docs/scientist.md) · [Review the study](https://github.com/a3fckx/indra/issues/new?template=scientific-review.md)

[![Open in molab](https://marimo.io/molab-shield.svg)](https://molab.marimo.io/github/a3fckx/indra/blob/main/notebooks/icon.py)

[![Indra chat alongside the open decisions and checks for the ICON study](prototype/previews/desk-chat.png)](https://a3fckx.github.io/indra/)

## Try the investigation

1. Open [Chat](https://a3fckx.github.io/indra/#desk/chat). Compare 12 and 768 cells from the same simulation. The **Now** panel points to decisions and surprising results.
2. Select [Notebook](https://a3fckx.github.io/indra/#desk/notebook). Inspect R2, switch to Table and try a tolerance of 20 percentage points. All 64 days now pass. Would that tolerance make sense for your question? The original run stays intact.
3. Open [Commons](https://a3fckx.github.io/indra/#desk/commons). Inspect the ORX replay and the ClimateClaw client check. Use the terminal button for recorded results. [Propose a change](https://github.com/a3fckx/indra/issues/new?template=scientific-review.md) with a reference and tolerance for the next experiment.

The public preview uses a fixed study. Run locally for live OpenCode chat, editable reviews, approvals, background work and fresh replays. Each collaborator runs their own workspace. Use GitHub to share public findings and reviewed changes.

## What we measured

| ICON diagnostic | Original tolerance | Days within tolerance | Largest gap |
|---|---:|---:|---:|
| R1 · Global mean temperature | 0.001 K | 64/64 | 0.000007212 K |
| R2 · Area above 300 K | 1 percentage point | 0/64 | 18.09896 percentage points |

ORX matched all 64 R2 records. Reproducing the result confirms that the coarse grid failed the hot-area test on every day. The [protocol and attribution](research/icon/README.md) cover two 32-day windows from MPI-M ICON d3hp003. Neither grid measures real-world accuracy.

## Run locally

Use Node 22, Python 3 and OpenCode v2. The tested native build uses OpenCode 2.4.5. Set `INDRA_OPENCODE` to the absolute path of the executable when it is outside the [default installation](prototype/README.md).

```sh
git clone https://github.com/a3fckx/indra.git
cd indra/prototype
npm ci
npm run compile
npm run build
npm test
npm start
```

Open [Indra on this machine](http://127.0.0.1:4317/). For live inference install llama.cpp, set `INDRA_LLAMA` to the absolute path of `llama-server` if necessary, and run `uv run --python 3.12 service/model.py` in `prototype/` before starting. This downloads the pinned 1.12 GB model. The study and notebook work without the weights.

Enable **Watch new runs** to have Indra review newly completed calculations while the browser is closed. The host and service must remain awake. New calculations require approval. The native pilot is designed for one trusted local researcher.

## Work with another lab

- [Start a scientific review](docs/scientist.md) or [edit the marimo notebook](notebooks/icon.py).
- [Replay with ORX and test ClimateClaw](docs/implementation.md). ClimateClaw’s client retrieved both results through a local adapter. The full Freva chat workflow remains unverified.
- [Map the kScale statement to the product](docs/commons-mapping.md) and [run the Docker ARM64 pilot](research/federation.md). Two local providers simulate separate policies. Validation across independent institutions remains open.
- [Read the original proposal](research/brief.md), [inspect the agent backend](research/agent-server.md) and [browse the application schema](prototype/service/local.graphql).

[Notebook](prototype/previews/desk-notebook.png) · [Commons](prototype/previews/desk-commons.png) · [Phone](prototype/previews/desk-phone.png) · [Night](prototype/previews/desk-night.png)
