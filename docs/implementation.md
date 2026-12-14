# What runs behind the three tabs

The [public preview](https://a3fckx.github.io/indra/) is generated from the seed study in memory. It has no workspace connection. The [native app](../prototype/README.md) serves the full investigation on loopback. The public interface and local interface share [React components](../prototype/src/desk).

## Follow an action

| Action | Implementation | Boundary |
|---|---|---|
| Chat | [Routing](../prototype/service/federation.mjs) picks a mode. [OpenCode ACP](../prototype/service/opencode.mjs) handles the turn with a local model. | One visible assistant. Named roles are internal. Explicit test settings use deterministic parsing and an OpenCode explanation. |
| Create a panel | [Panel registry](../prototype/service/panels.mjs) accepts a bounded model choice. [Evidence](../prototype/src/desk/Evidence.jsx) renders the selected view. | A panel carries a run ID and output digest. Unrecognised output falls back to a registered view. Model output never becomes executable UI code. |
| Approve a test | [Workspace](../prototype/service/workspace.mjs) checks the estimate, plan digest and decision. [Science](../prototype/service/science.mjs) computes the result. | Exact matches reuse receipts. A fresh replay needs its own approval. |
| Watch a chat | [Worker](../prototype/service/research.mjs) tracks completed runs and persists queued work. [Server](../prototype/service/server.mjs) pushes changes to open browsers. | Only new calculations wake the watch. It skips reused results. Interrupted turns are marked for review. Sleep or stopping the service suspends work. |
| Review a view | Notebook stores a note, output digest and preferred layout per investigation and metric. | Layout preferences affect later displays. The scientific procedure has a separate [replay and promotion process](../prototype/service/knowledge.mjs). |
| Check a provider | [Commons](../prototype/src/desk/Panels.jsx) shows pinned clients and replay receipts. | Catalogue entries become references when pinned. They are never silently used as model inputs. |
| Inspect commands | The dock uses the same [command parser](../prototype/src/client.mjs) as the CLI. | Read-only commands only. The native ORX button separately authorizes one fixed host operation. |

## Reproduce the integration checks

Run these commands from the repository root after installing the prototype dependencies.

```sh
node scripts/orx-replay.mjs
./scripts/check-climateclaw.sh
```

The first command needs Git, Python 3 and ORX. Tested with ORX 0.2.32. The [runner](../scripts/orx-replay.mjs) generates a pinned Python replay, checks the SHA-256 and creates a dedicated local project under the ignored runtime directory. It records an experiment branch, checks the committed file and run command, invokes the local backend, waits for a new run ID and checks the logs against the 64-day reference. It uses no rented compute.

The second command uses Git and uv to fetch a pinned ClimateClaw revision and Python dependencies. The [client check](../research/climateclaw/README.md) opens temporary loopback ports, discovers one MCP tool and validates both output hashes. The agent’s conversations, credentials, approval controls and membership data stay outside this test. The next milestone is a Freva user asking the question in a full ClimateClaw session.

The local app reads the latest matching reports from `prototype/.indra/orx/proof/`. These are operator-supplied records of completed checks. A public preview records the checks at build time. It cannot report a live connection.

## Upstream source review

| Reviewed source | Decision for Indra |
|---|---|
| OpenResearch [experiment creation](https://github.com/alphaXiv/OpenResearch/blob/0f6ac9200d0d640d369386960e6aba250e5a16dd/src/commands/create_experiment.rs) and [runs](https://github.com/alphaXiv/OpenResearch/blob/0f6ac9200d0d640d369386960e6aba250e5a16dd/src/commands/runs.rs) | Keep a scientific hypothesis separate from execution attempts. Use ORX for a committed replay and retain the run ID, experiment, commit and measured verdict. |
| Open WebUI [chat](https://github.com/open-webui/open-webui/blob/f8e9e6cef585b4bb83029d717ac4bef47ddb2a28/src/lib/components/chat/Chat.svelte) and [terminal dock](https://github.com/open-webui/open-webui/blob/f8e9e6cef585b4bb83029d717ac4bef47ddb2a28/src/lib/components/chat/TerminalDock.svelte) | Keep the chat in view and let the terminal fold away. Retain recent command output across tab changes. |
| Open Terminal [OpenCode adapter](https://github.com/open-webui/open-terminal/blob/9b47074a273280574dc8727830a6c163d9dc4345/open_terminal/agents/opencode.py) | Connect to OpenCode through ACP. Keep arbitrary shell access outside the application. The [existing Open WebUI setup](../prototype/README.md#open-webui-and-open-terminal) exposes two read-only OpenAPI diagnostics. |
| ClimateClaw [MCP client](https://github.com/freva-org/climateclaw/blob/5029a357c0eccf4935a4259e9063abec236026d3/src/climateclaw/services/mcp/client.py) | Keep the HTTP adapter separate from the workspace’s stdio service. Share public measurements without delegating approvals. |
| [marimo GitHub previews](https://docs.marimo.io/guides/publishing/github/) | Publish the notebook, source digest and rendered session together. Keep the portable computation independent of the workspace server. |

## Verify a change

```sh
cd prototype
npm test
npm run build
npm run preview:build
uv run --with playwright python tests/desk.py
```

The browser check needs Chrome. Set `INDRA_LIVE_TEST=1` to exercise real OpenCode turns with the local model. Set `INDRA_ORX_TEST=1` to exercise the ORX approval button. Tests use a temporary investigation. The ORX test updates the host's public replay receipt.

To refresh the public preview, review the generated `prototype/dist-preview/` files and publish only that directory with a `.nojekyll` marker at the root of the `gh-pages` branch. To refresh the notebook preview, run `uvx --python 3.12 marimo@0.20.4 export session --force-overwrite notebooks/icon.py` from the repository root and review its session JSON.
