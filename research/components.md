# From a Claude component to an Indra agent

13 December 2026 · [Open Tasks](http://127.0.0.1:4317/#tasks) · [Inspect the bundle](http://127.0.0.1:4317/#library/bundles) · [Inspect R2](http://127.0.0.1:4317/#thread/I1/evidence/R2)

Start with one question. Does averaging temperature before counting hot cells preserve the hot area? Open R2, choose **Review evidence**, and then **Plan a follow-up**. The reviewer reports zero of 64 days within tolerance. One next test would count hot cells before averaging. A planner proposes a change. A person decides whether to run it.

## What came from the design

I inspected the [Claude prototype](../design/app/), including the Simplified canvas and Tasks, and the project’s [app outline](../docs/app-structure.md). The app uses the local handoff for the [design system](../design/design-system/). The [project guidance](../AGENTS.md) points a coding agent to the [Indra design skill](../.agents/skills/indra-design/SKILL.md). Vite imports [tokens](../design/tokens.css) and [components](../design/components.css) directly. It substitutes the already packaged typefaces for the stylesheet’s web font request. Every build runs the shared design checker.

There are two separate handoffs. Changes to the shared CSS enter the next app build. Changes to a research role or action can be reviewed while the app runs. The Claude canvas is a visual reference. A new artboard still needs an implemented React component, a data contract and tests. An exported illustration, a model reply, a project artifact or a JSX string has no permission to install a plugin.

| What the person sees | What Indra does | Output |
|---|---|---|
| A message → Simplify | `MessageRow` → `simplify` → [explainer](../prototype/agents/indra-explainer.md) | An unreviewed draft in plain language |
| A message → Review | `MessageRow` → `critique` → [reviewer](../prototype/agents/indra-reviewer.md) | A review using completed evidence from that thread |
| A completed chart → Review evidence | `Run` → `review` → reviewer | The selected receipt and its measured verdict |
| A completed chart → Plan a follow-up | `Run` → `follow-up` → [planner](../prototype/agents/indra-planner.md) | An editable test proposal |
| Branch or Comment | Save a passage or chart window and a separate discussion | A task, an agent reply or an explicit copy back to the main thread |
| Note or Artifact | Keep a personal browser copy or save a versioned project draft | Distinct visibility and history |
| Decision for you | Show the proposed calculation, the estimate, what changes it and recent events | Feedback records a response. Approval separately authorizes the exact plan. |

The [manifest](../prototype/components/icon.json) has four supported bindings. **Skills & bundles → Components** shows each prompt, revision, source and command. The version label 0.3.0 comes from the mockup. A SHA-256 digest identifies the exact local pilot release.

## Compile, connect and run

In the [prototype directory](../prototype/README.md), with the dependencies installed, run the first three commands to start a new workspace service. Skip the start command if it is already listening.

```sh
npm run compile
npm run build
npm start
```

In another terminal in the same folder, these commands check and use the running service.

```sh
./indra.mjs connect
./indra.mjs screen tasks
./indra.mjs screen thread/I1/evidence/R2
./indra.mjs component run review I1 R2
./indra.mjs agent status A1
```

Replace A1 with the ID from the previous command. Wait for completion before sending another turn in the same thread. For a plan use `./indra.mjs component run follow-up I1 R2`. For a message use `./indra.mjs component run simplify I1 3`. Message indices are zero-based.

1. The [compiler](../prototype/service/bundle.mjs) checks component, input, role, result, and Markdown permissions. It loads the definitions through a temporary OpenCode profile and writes `.indra/icon.compiled.json` for inspection. The service uses the same compiler and stores its active and previous releases in the local workspace.
2. The [React action](../prototype/src/bindings.jsx) and [CLI](../prototype/src/client.mjs) use the same [GraphQL operation](../prototype/service/local.graphql), `invokeComponent`. The client sends a revision and source ID. The server resolves the prompt and evidence, rejects stale revisions and pins the queued job.
3. The [worker](../prototype/service/research.mjs) starts local inference and [OpenCode ACP](https://opencode.ai/docs/cli/acp/) for the turn. The pinned [indra.link plugin](../prototype/plugins/indra-link.js) reads all three staged Markdown files. Before sending the prompt, Indra checks the hashes and a fresh launch identifier. The plugin uses OpenCode’s [server plugin interface](https://opencode.ai/docs/build/plugins/server/).
4. The reviewer and planner use bounded choices when measurements exist. [Deterministic code](../prototype/service/grounding.mjs) renders recorded values and validated settings. A named run takes precedence. An unsupported model selection produces a labeled fallback. The explainer writes free text. Check any draft against its evidence.
5. The queued result survives a closed browser. A separate local decision and submission are required to start a new calculation. The worker requires an awake machine and a running service.

## Connect a separate client

Choose **{ }** in the top bar for the address, command, GraphQL and MCP call. The [read-only MCP server](../prototype/service/mcp.mjs) exposes one tool, `indra.screen`. It accepts a thread ID or a route. The summary leaves out message bodies, task text, notes, drafts and configuration. Directory and editorial pages return lightweight route metadata.

| Interface | Same investigation |
|---|---|
| Address | `indra://phi9/indra-pilot/chats/I1` |
| GraphQL | `{ screen(threadId: "I1") }` |
| CLI | `./indra.mjs screen I1` |
| MCP | `indra.screen` with `{"threadId":"I1"}` |

`./indra.mjs connect` starts a separate temporary OpenCode service on loopback. It waits for OpenCode to report the MCP connection, calls the stdio tool independently, compares the reply to GraphQL, then removes the temporary profile. A cold client can report zero servers on its first poll. For a persistent external client, `./indra.mjs connect config` prints an [OpenCode v2 project configuration](https://opencode.ai/docs/mcp-servers/) with this machine’s absolute paths and port. Merge the Indra server entry with existing project settings. The check leaves your normal profile untouched.

## Updates and recovery

| Situation | Response |
|---|---|
| The manifest or an agent file changes | Check the files, replay R1 and R2 and load the candidate in OpenCode. The default is to stage it for comparison. |
| A person enables automatic local updates | Apply subsequent verified edits to new requests. Existing jobs keep their release. |
| Invalid binding, expanded permission, missing file, failed handshake or different reference output | Reject the candidate and keep the previous verified release. Inspect the reason in History. |
| A generated plugin or role copy is damaged | Rebuild the generated file from the pinned release before the next prompt. Keep the editable source files intact. |
| A previously accepted release is unsuitable | Restore a verified version from History. This disables automatic activation and preserves evidence and earlier turns. |
| The service restarts during a turn | Mark that turn interrupted. A user can request another turn. No silent retry or duplicate compute. |

A successful replay checks numerical reproducibility. R1 reproduces 64 of 64 within tolerance, and R2 reproduces 0 of 64. This check says nothing about prompt quality or the identity of a publisher. The pilot does not fetch executable plugins, repair arbitrary source code, or verify a third-party signature. It has local version history. The full [jj history design](../docs/versioning.md), a remote ORX runner, organisation permissions, and institutional quotas remain separate work.

## Verification

- `npm test` checks the pilot and update rules. `npm run test:live` runs real agents, checks MCP and GraphQL parity, then exercises an upgrade, a rejection, restart, repair and restore in disposable workspaces.
- `INDRA_LIVE_TEST=1 uv run --with playwright python tests/browser.py` exercises the browser with local Chrome. The test damages only a generated role in its temporary profile and checks the repaired file and returned reply.
- [Tasks in Paper](../prototype/previews/tasks.png) · [Tasks in Night](../prototype/previews/tasks-night.png) · [Component details](../prototype/previews/bundles.png) · [Decision](../prototype/previews/decision.png) · [Sub-thread](../prototype/previews/subthread.png)

