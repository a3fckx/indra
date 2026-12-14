# Indra · local research workspace

Start with [Chat](http://127.0.0.1:4317/#desk/chat), [Notebook](http://127.0.0.1:4317/#desk/notebook) and [Commons](http://127.0.0.1:4317/#desk/commons). The [scientist guide](../docs/scientist.md) covers the current workflow. The investigation views below provide detailed controls. Select Indra to return to Chat.

[Docker climate commons](http://127.0.0.1:4327/#hub) · [Project tree](http://127.0.0.1:4327/#tree) · [Setup, agent tools and access boundaries](../research/federation.md)

The Docker pilot and the native workspace below use separate storage and ports. Use Docker for the two local labs, peer checks and ORX report.

[Today](http://127.0.0.1:4317/#today) · [Investigate the result](http://127.0.0.1:4317/#thread/I1) · [Research roles](http://127.0.0.1:4317/#project/agents) · [Ai2 review](../research/ai2.md) · [Summit brief](../research/brief.md)

[Design handoff and agent actions](../research/components.md) · [Tasks](http://127.0.0.1:4317/#tasks) · [Skills & bundles](http://127.0.0.1:4317/#library/bundles)

## Start locally

Keep the parent project's design, research and schema folders in place. Tested with Node 22.22.2 and OpenCode 2.4.5. Use Python 3 for the shared design checker. The initial install and verification of the research bundle require a local OpenCode v2 binary. Set `INDRA_OPENCODE` to its absolute path if it is outside the location below. From this folder, use `npm ci` on a clean install, then run the following commands.

```sh
npm run compile
npm run build
npm test
npm start
```

Open [127.0.0.1:4317](http://127.0.0.1:4317). The service binds to loopback. The worker checks the queue every second while the server runs. Closing the browser leaves it running. While the computer sleeps or the server is stopped, work pauses. Run one process per state file. The default is `.indra/state.json`. Set both `INDRA_STORE` and `PORT` to use a separate workspace.

## OpenCode and the personal library

[Architecture, boundaries and upstream documentation](../research/agent-server.md) · [Agent definitions](http://127.0.0.1:4317/#library/code) · [Personal notes](http://127.0.0.1:4317/#library/notes) · [Artifacts](http://127.0.0.1:4317/#library/artifacts)

Use the agent picker below the chat box. **ICON analyst** is the deterministic default. Choose **Reviewer** and ask “Based on R1 and R2, can I use the smaller grid for both quantities?” Expand the response to see which evidence the model received. **Simplify** sends a selected message to the explainer. **Planner** drafts a proposal that requires separate human action. Treat all model output as unreviewed.

**Note** opens an editable browser-local copy. Edit to autosave or choose **View my notes**. The project service does not store it. Use **Artifact** or **Copy to project draft** and explicitly create the artifact to include a version in this local project's notebook. Update a draft and use **History** to recover prior text. The Markdown export includes links to local evidence.

For a new machine use a real OpenCode v2 executable that respects XDG configuration paths and a recent llama.cpp server. Set `INDRA_OPENCODE` and `INDRA_LLAMA` to absolute executable paths if necessary. This Mac uses the underlying v2.4.5 binary at `~/.local/share/opencode-clean/bin/opencode` and `/opt/homebrew/bin/llama-server`. Keep the existing user profile separate. A clean install can fetch the pinned 1.12 GB Qwen file once using Python 3.11+ and curl.

```sh
uv run --python 3.12 service/model.py
./indra.mjs agent ls
./indra.mjs agent show reviewer
./indra.mjs agent ask reviewer I1 "Which substitution failed?"
./indra.mjs agent status A1
./indra.mjs artifact ls
```

Use the actual returned turn ID in place of A1. Stop a queued or active turn with `./indra.mjs agent stop A1`. A worker runs one model request at a time. The server stores its local ACP profile and session data alongside the state file, under a directory ending in `.runtime`. Running `node tests/live.mjs` uses temporary state, the real runtime and the public ICON study. Set `INDRA_LIVE_TEST=1` for the optional browser inference test.

The service watches [agent files](agents) and the [action manifest](components/icon.json). Review verified edits in **Library → Skills & bundles**. Enable automatic updates only for trusted local files. History supports restoring a verified version. Running and queued turns keep their original release. The generated profile is checked and rebuilt before inference when needed. The model is pinned in the adapter config. Inspect trusted files before enabling them. This prototype does not run code submitted through a chat, note or artifact.

### Inspect the local connection

```sh
./indra.mjs connect
./indra.mjs screen tasks
./indra.mjs bundle show
./indra.mjs component run review I1 R2
```

The final command adds a reviewer turn in I1. For an isolated end-to-end test use `npm run test:live` instead. The connect check launches a temporary external OpenCode client, checks its MCP status and verifies that the read-only tool matches GraphQL. Use `./indra.mjs connect config` to print a client configuration. No personal settings change.

## Open WebUI and Open Terminal

Run `npm run tools` in another shell for the [OpenAPI definition](http://127.0.0.1:4320/openapi.json). For Open WebUI running directly on this machine, the integration base URL is `http://127.0.0.1:4320`. Test [mean](http://127.0.0.1:4320/icon/mean) and [area](http://127.0.0.1:4320/icon/area). The connector serves only public pilot data. A container's loopback is separate. Keep port 4317 private.

For a workspace with Python 3.9+, including an existing Open Terminal machine, open **Evidence → Python replay**. Inspect the script, then run `python3 Indra-R2.py` for R2. Compare the number of matched days to the number within tolerance. A reproducible negative finding should report 64 matched rows and 0 passed. Replay carries no chat or project notes. This is a portable handoff. The app does not provision a shell.

## Try the investigation

1. Open **Threads → Can we use a smaller grid?** Compare R1 with R2 in Evidence. The global mean passed on all 64 days. The hot-area approximation failed on all 64. The largest discrepancy was about 18.10 percentage points.
2. Open [R3](http://127.0.0.1:4317/#thread/I1/evidence/R3). Inspect its proposed change, then approve or decline. The test counts above-threshold cells on the fine grid first. It should agree by construction. It still needs the fine data. An expired or changed plan needs a fresh estimate.
3. Ask **Test hot area above 298 K at zoom 2**. Review the new calculation. Branch to change one parameter or tolerance. Exact matches reuse evidence automatically. **Plan replay** deliberately schedules fresh work after approval.
4. Under **Project → Ask**, find evidence about hot area and follow a source. Under **Agents**, try a public title lookup. Only the title is included as user content in that external request. A closest match needs human checking. Saved references stay separate from measurement evidence.
5. From a completed run choose **Save as skill**. Run its local check and decide whether to recommend it. Matching output validates repeatability, even for a failed hypothesis. Promotion records a local preference. It does not train or deploy a model.
6. Leave a review in **Notebook** and export Markdown. The export includes the thread, settings, output hashes and unreviewed project references. Links require this server. Download data and receipts separately from Evidence if needed.

## CLI and interfaces

Open a second shell in this folder. The UI and CLI use the same GraphQL service. The embedded terminal offers a read-only subset.

```sh
./indra.mjs help
./indra.mjs brief
./indra.mjs hyp tree I1
./indra.mjs gate ls
./indra.mjs evidence R2
./indra.mjs q '{project(id:"pilot"){name instructions members}}'
```

The API accepts JSON POST requests at `/graphql`. See [investigation contract](../research/contract.graphql), [knowledge extension](../schema/knowledge.graphql) and [local operations](service/local.graphql). The UI uses server-sent events on `/events` to refresh. Read history by cursor for missed events. The subscription example validates against the schema but the server has no GraphQL subscription transport.

## Evidence and checks

- [Source, attribution, tolerances and replay](../research/icon/README.md). The input snapshot is derived from MPI-M ICON d3hp003, Karl-Hermann Wieners, Marco Giorgietta and Siddhant Tibrewal, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It packs two 32-day windows of daily mean 2 m temperatures into little-endian float32, zoom 0 followed by 3. Zooms 1 and 2 are local aggregations of zoom 3. The result concerns one simulation and these operations. There is no observational reference.
- `npm test` uses a local OpenCode binary without model inference and compares both seeded calculations day by day to the Python reference. It also checks the schema, approvals, pause and restart, reuse, cancellation, reproducibility and review.
- For a fresh network check run `uv run --python 3.12 ../research/icon/check.py`. To rebuild the binary, run `service/prepare.py` in the same Python environment with the dependencies pinned in the header of `check.py`. It verifies the original comparison before writing the snapshot.
- For UI tests with Chrome installed, run `uv run --with playwright python tests/browser.py` after the build. This launches a temporary server with isolated state and checks desktop, tablet and phone widths plus complete user flows.

## Scope

The ICON analyst uses rules for one diagnostic. Three opt-in OpenCode roles produce local language model drafts. There is no independent reviewer service, remote GPU, ORX job submission or research federation. The Hub accepts local schema-checked descriptions. Directory entries, model cards, people, articles and benchmark designs are illustrative or informational. The app has no multi-user authentication, remote access grants or enforced operating-system quotas. Keep it on a trusted computer with public pilot data.

The interface uses the project's [design system](../design/README.md) and original illustrations. [Open WebUI](https://openwebui.com/), [Open Terminal](https://openwebui.com/open-terminal) and [sovereign AI](https://openwebui.com/sovereign-ai) informed the adjacent tools panel, explicit transfer decisions and local deployment. No Open WebUI service is installed or required.

The next field test needs an institution-owned diagnostic, a data owner and a separate verification component. Agree on a held-out period and tolerance, then have two independent assistants request the same work. Check both a permitted job and a denied export at the provider.
