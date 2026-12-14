# What runs behind the three tabs

The [public preview](https://a3fckx.github.io/indra/) is generated from the seed study in memory. It has no workspace connection. The [native app](../prototype/README.md) serves the full investigation on loopback. The public interface and local interface share [React components](../prototype/src/desk).

## Browser relay and OpenCode

The [Mac deployment](../prototype/README.md#private-mac-hosting-with-docker) runs the workspace service in Docker. The browser can open a project with `/?project=<id>#desk/chat`. The relay forwards only to the local Indra container. The browser API `window.indra.describe()` lists routes and draft actions, and `window.indra.read()` returns the active project, available workspace and project names, and run summaries. Use the switcher for membership and the command panel for interactive commands.

The local OC2 checkout separates server routing (`packages/opencode/src/server/instance/middleware.ts`) from workspace metadata and adapters (`server/instance/workspace.ts`). Indra follows that separation with an application-owned membership directory and project-specific workers. The hosted route sends turns to the private Mac worker, which starts OpenCode ACP over stdio, loads the conversation and uses DeepSeek V4.1 Flash. Members can also connect a personal OpenCode Console key. OpenCode's HTTP admin and PTY routes are not exposed. Indra has its own project IDs and user grants. It does not import accounts from Labs or Buzz.

## How the desk groups research

A **workspace** controls who can collaborate. Each **project** in it has its own state file, chat history, notebook, tasks, sources and research runs. The switcher displays the current workspace first. New workspaces start with a project named General. The existing pilot remains under **Notebook → Examples**. Research added to that study remains accessible. Archiving a project or chat only changes your list. It preserves membership, tasks and shared data.

- **Chat** opens a new conversation or resumes a project thread. **Branch here** copies the visible conversation through that answer, retains the authors and links to the original. The first model turn starts a fresh OpenCode session with bounded recent history. Decisions and scheduled work stay in the original chat.
- **Notebook** holds project notes, replies saved from chats and run results. A saved reply links back to its source. Select up to five notes to discuss together in a new chat. Only the first 1,800 characters of each selected entry go into the comparison. The local source index also includes notebook passages. Notes are working material and do not establish a measured result.
- **Tasks** collects follow-ups marked with the checklist icon, pending experiment decisions, agent work and goals. Marking a reply creates a shared follow-up without launching another inference. **Done** resolves it. A goal runs through the existing project worker. **On project changes** runs immediately, then waits for new notebook entries, source uploads or completed measurements. It groups changes at most once per hour after completion. The model receives a bounded summary and relevant indexed evidence. Agent messages alone never wake this watch.
- **Indra Terminal** is a project command interface. Use `here` for context, `tasks`, `chats` or `notebook` for lists, and `open N1` to open an entry. `note <text>` saves a shared note, `branch` forks the current chat, `auto <question>` continues it, and `thread new <question>` starts a new chat. The browser has no host shell. The up and down arrows recall session commands.

## Chat, personal skills and goals

- **Live answers.** The [Mac worker](../prototype/service/flash-bridge.mjs) streams partial answers and source review stages to Docker. The [project service](../prototype/service/server.mjs) sends named events to authorized browsers. Only the latest in-progress frame stays in memory for reconnects. The conversation stores completed replies. Each project runs one main turn at a time. Other chats can queue work while OpenCode dispatches specialist sessions within a turn.
- **Search.** Press Cmd-K or Ctrl-K in the desk. The [chat index](../prototype/src/desk/search.mjs) uses Unicode token prefixes to jump to a message. A separate request looks up source passages and DKRZ catalog entries in the current project. The dataset links point to the provider. A catalog match alone does not mean a dataset has been loaded.
- **Cards.** [Reply](../prototype/src/desk/Reply.jsx) renders supported Markdown as local components. Link cards show the actual host without fetching external previews. Tables in ordinary chat are model output. Check source citations or recorded run panels for scientific evidence.
- **Personalization.** Use **Learn from reply** to send a sample answer, your note and your current skill to a fresh OpenCode session. Review and edit the draft under **Your profile**, then save it. The next draft can refine the saved skill. Reset and save to clear the active skill. The [personal reviewer](../prototype/agents/specialists/indra-lens.md) is optional and can choose one supporting passage or abstain. It adds model usage. The application scopes settings and drafts to a researcher and project. The host stores them, the provider processes them, and generated answers remain shared. Keep sensitive details out of preferences.
- **Goals.** Ask Indra to propose a weekly check on a project question, or select **Set a goal**. Review the wording and frequency. Only **Start goal** creates work. A [goal](../prototype/service/companion.mjs) runs immediately and can request up to two more project searches per cycle. It posts in its own shared chat. Daily and weekly repeats run 24 or 168 hours after completion while the Mac and services are available. Missed periods coalesce into one run. The creator can pause or restart work. Interrupted turns, failed runs and lost project access pause the goal. Each researcher can have five active goals per project. The scheduler reads the available project index and cannot refresh external datasets or approve new experiments.

## Follow an action

| Action | Implementation | Boundary |
|---|---|---|
| Suggest a question | The [actions agent](../prototype/service/actions.mjs) uses a fresh local OpenCode session on demand. | The client can select a stored question by digest and index. Only a source review is allowed. Stale or unverified responses produce no actions. |
| Chat | [Routing](../prototype/service/federation.mjs) selects an internal role. [OpenCode ACP](../prototype/service/opencode.mjs) handles drafts with the selected hosted model. | One visible assistant. Named roles are internal. Explicit test settings use deterministic parsing and an OpenCode explanation. |
| Search | [Retrieval](../prototype/service/retrieval.mjs) selects up to six matching passages. A fixed local [dispatcher](../prototype/service/specialists.mjs) uses OpenCode 2.5.1 standalone subagent calls for up to three source families. | Each child can nominate one of its own labels. A valid choice gets an 18% ranking boost. Indra returns up to three extracts. The parent cannot approve a replay. |
| Review a source | Distinct normalized questions contribute one signed vote per family. Equal votes cancel. A net count of two activates a bounded term preference for future queries. | Project members share rules. The review digest binds the question, candidate snapshots, specialist versions and preference hash. |
| Create a panel | [Panel registry](../prototype/service/panels.mjs) accepts a bounded model choice. [Evidence](../prototype/src/desk/Evidence.jsx) renders the selected view. | A panel carries a run ID and output digest. Unrecognised output falls back to a registered view. Model output never becomes executable UI code. |
| Approve a test | [Workspace](../prototype/service/workspace.mjs) checks the estimate, plan digest and decision. [Science](../prototype/service/science.mjs) computes the result. | Exact matches reuse receipts. A fresh replay needs its own approval. |
| Watch a chat | [Worker](../prototype/service/research.mjs) tracks completed runs and persists queued work. [Server](../prototype/service/server.mjs) pushes changes to open browsers. | Only new calculations wake the watch. It skips reused results. Interrupted turns are marked for review. Sleep or stopping the service suspends work. |
| Review a view | Notebook stores a note, output digest and preferred layout per investigation and metric. | Layout preferences affect later displays. The scientific procedure has a separate [replay and promotion process](../prototype/service/knowledge.mjs). |
| Check a provider | [Commons](../prototype/src/desk/Panels.jsx) shows pinned clients and replay receipts. | Source search can cite catalogue descriptions. It does not download the referenced datasets or run the listed models. |
| Inspect commands | The dock uses the same [command parser](../prototype/src/client.mjs) as the CLI. | The dock also supports Auto questions and new chats. The owner separately authorizes a fixed ORX replay. |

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
node tests/search-benchmark.mjs
npm run build
npm run preview:build
uv run --with playwright python tests/desk.py
```

The browser check needs Chrome. Set `INDRA_LIVE_TEST=1` to exercise real OpenCode turns with the hosted model. This can incur charges. Tests use a temporary investigation.

To refresh the public preview, review the generated `prototype/dist-preview/` files and publish only that directory with a `.nojekyll` marker at the root of the `gh-pages` branch. To refresh the notebook preview, run `uvx --python 3.12 marimo@0.20.4 export session --force-overwrite notebooks/icon.py` from the repository root and review its session JSON.


### Search checks

The 12-question [pilot benchmark](../prototype/tests/search-benchmark.mjs) compares first results against expected IDs and includes two missing subjects. Its target is at least nine correct with both missing cases rejected. Plan `d38bf99f84411658ba6e36e9974b5fb189b7233756cd2238b1b3dad15a1d5ff8` scored 12/12 versus 11/12 with normalized word overlap. Only the absent R997 differed. This tests retrieval before model selection or feedback. The [feedback test](../prototype/tests/retrieval.test.mjs) separately checks a controlled tie on a new question, reversibility and isolation.

For a full native check use a disposable container from the repository root with an existing healthy Compose stack, model and ORX proof. Run `prototype/tests/spaces.py` against a separate fresh test container to verify agent suggestions and navigation. The source browser test imports a fixture, submits three questions and rates citations. It requires a fresh project and Chrome.

```sh
docker compose build app
docker compose run --rm -d --no-deps --name indra-verify \
  -e PORT=4337 -e INDRA_OWNER=host@example.org -e INDRA_STORE=/tmp/verify.json \
  -e INDRA_IMPORT=0 -p 127.0.0.1:4337:4337 app
curl -fsS --retry 10 --retry-all-errors http://127.0.0.1:4337/ >/dev/null
uv run --with playwright python prototype/tests/sources.py
uv run --with playwright python prototype/tests/eerie.py
docker stop -t 5 indra-verify
```
