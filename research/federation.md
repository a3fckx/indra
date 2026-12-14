# Indra climate commons · local pilot

[Open Indra](http://127.0.0.1:4327/#everything) · [Browse resources](http://127.0.0.1:4327/#hub) · [Inspect the project tree](http://127.0.0.1:4327/#tree) · [See the evidence](http://127.0.0.1:4327/#graph/R2)

A researcher can ask whether a smaller grid preserves a quantity, compare the two series, trace a claim to the inputs, ask a second implementation to check it and plan a new test. The pilot uses one public ICON simulation and two 32-day windows in 2020. See the [protocol and limitations](icon/README.md).

**For one trusted researcher on a local machine.** The two labs are Docker services under the same operator. They simulate two provider policies. Independent institutions have yet to validate this deployment.

## Start and stop

Run from the Indra project root on Docker Desktop with Linux ARM64 containers. The bootstrap uses Docker Compose with named interfaces, curl, tar, OpenSSL and shasum. A clean setup uses uv for the weights. The bootstrap validates the model and Linux OpenCode archive hashes before use. This is the tested ARM64 configuration.

```sh
./scripts/start.sh
docker compose ps
docker compose stop
```

The workspace is published on the Mac at 127.0.0.1 port 4327. The native app on port 4317 has separate storage. Docker keeps the project and lab receipts in named volumes. Browser notes belong to the browser profile and origin. Deleting site data loses them. The queue runs with the browser closed while Docker and the machine are running. A stopped service cannot work. Interrupted inference and verification are surfaced for review.

## Follow the evidence

See [how Indra cards and lists work](../docs/interactions.md) for the shared interaction rules.

| Surface | Control | Research purpose |
|---|---|---|
| Everything | Message Indra | Use Auto with the selected chat. Try “Review R2”. Opening a new chat instead starts a separate investigation. |
| Plan card | Approve & run, Edit plan, Decline | Decide in place. Review plan opens the method, prior results and exact plan digest. Feedback is separate. |
| Tasks | Start reviewer, Start planner | Start the selected agent on the named result and open the same chat. |
| Chat | Auto or a named role | Ask for an explanation, a review or a next step. “Test 298 K at zoom 2” drafts settings. A new computation waits. |
| Chat | Note, Artifact, Branch | Keep a personal thought in the browser, save a versioned project draft, or open a discussion on a passage. |
| Chat panel | Evidence, Artifacts, Terminal, People | Compare records, reopen writing, query the limited CLI, or inspect participating labs. The terminal has no general shell. |
| Research graph | Daily values, Error, Inspect day | Compare resolutions or inspect the absolute gap. The dashed line is the tolerance. Use the arrow keys on the slider to choose a date. The break between windows is real. |
| Research graph | Discuss in chat | Draft a question containing the selected run, date, gap and tolerance. Edit it before sending. |
| Research graph | Branch test, Plan follow-up | Set the next parameters yourself or ask the planner to choose one change. Both keep ancestry. |
| Evidence graph | Source, hypothesis, run, checks, receipts | Inspect the input, claim, test and independent arithmetic. Download the JSON receipt or portable Python replay. |
| Pinned tree | Expand a node or View tree | Follow chat → hypothesis → run → checks, agent work and drafts. New hypotheses nest recursively. The sidebar and agent views derive from the same records. |
| Hub | Search, Pin to project, Check current revision | Search the curated collection, store an exact reference in the tree, or request the current public repository revision. |
| Hub | Load preview | Explicitly load a live third-party viewer. Closing it removes the frame. The pinned revision remains unchanged. |
| Agents | Agent definitions, Skills and bundles | Inspect versioned roles, component actions, validation and activation. |
| Organisations | Pause, Resume, Check again | Stop a lab's requests, restore access or verify a public benchmark again. Existing receipts remain available. |
| Connect | This computer, MCP tools, A cluster, Another organisation | Distinguish agent sessions, local tools, a restricted host handoff and provider-owned operations. |

The two grid tests have different verdicts. The global mean passed 64 of 64 days at 0.001 K. Hot area after averaging passed 0 of 64 days at 1 percentage point. Its largest gap was 18.098958333333332 percentage points. A verified replay means the numbers agree. It does not establish that the coarser method is suitable.

## Resources and embedding

The [catalogue](../prototype/service/commons.json) includes [CHIRTS-ERA5](https://huggingface.co/datasets/CGIAR-CDH/chirts-era5-daily), [Climate-FEVER](https://huggingface.co/datasets/tdiggelm/climate_fever), [Prithvi WxC](https://huggingface.co/ibm-nasa-geospatial/Prithvi-WxC-1.0-2300M), [its rollout checkpoint](https://huggingface.co/ibm-nasa-geospatial/Prithvi-WxC-1.0-2300M-rollout), [ClimateBERT](https://huggingface.co/climatebert/distilroberta-base-climate-f) and [Climate Globe](https://huggingface.co/spaces/Major-TOM/Climate-Globe). These are public references with fixed repository commits. License metadata is a starting point for review. Indexing a resource gives no permission to train, redistribute or execute it.

The two live views follow the Hub's [Dataset Viewer](https://huggingface.co/docs/hub/datasets-viewer-embed) and [Spaces embedding](https://huggingface.co/docs/hub/spaces-embed) guides. The app uses a fixed frame allowlist, sandboxed frames and a no-referrer policy. The viewer and its own services can receive normal browser traffic. No chat, private note, key or project object is passed to the frame. Repository checks send the public repository path to the [Hub API](https://huggingface.co/docs/hub/api). The separate Asta search sends the title the researcher enters. The workspace has outbound network connectivity.

## How agents work

1. [The routing skill](../prototype/skills/route/SKILL.md) chooses a role using explicit rules. The service reads the local definitions and watches for changes. [The component manifest](../prototype/components/icon.json) binds four operations to the three Markdown roles. The bundle pins their revisions. A changed bundle is checked before activation.
2. The [OpenCode ACP adapter](../prototype/service/opencode.mjs) starts or resumes a role session and supplies relevant evidence. OpenCode routes requests to the selected hosted model. Roles have general tools denied. Measurement summaries are rendered from receipts. Free-form explanations remain drafts. See [OpenCode ACP](https://opencode.ai/docs/acp/) and [ACP session setup](https://agentclientprotocol.com/protocol/v1/session-setup).
3. “Plan a follow-up for R2” or Plan follow-up creates one planning turn. A supported change may adjust resolution, window or the order of operations. Matching children are reused. A different plan adds a hypothesis with an approval gate. A completed child can be decomposed again. There is no unbounded background expansion.
4. External clients use [MCP over stdio](../prototype/service/mcp.mjs). The default profile exposes only `indra.screen`. The opt-in planning profile also exposes `indra.decompose`. The external tool asks the workspace to call ACP. The model cannot call a shell, grant itself access or approve an experiment.

From the prototype directory, with Node 22 on the host, run these independently as needed.

```sh
PORT=4327 ./indra.mjs screen tree
PORT=4327 ./indra.mjs screen graph/R2
PORT=4327 ./indra.mjs connect
PORT=4327 ./indra.mjs connect config
PORT=4327 ./indra.mjs connect plan
```

The connection test needs a local OpenCode executable. It uses a temporary profile. The last two commands print alternative configurations. Only give the planning profile to a trusted client. It can use the hosted account and add proposals. Request `indra.screen` with `{"route":"tree"}`, then call `indra.decompose` with a completed `runId`, the returned `revision` as `digest` and a new UUID as `requestId`. Repeat the UUID only for retries of that request. The server checks the binding revision and source run. The state can also be read with GraphQL.

```graphql
query Investigation {
  screen(route: "tree")
  screenGraph: screen(route: "graph/R2")
  resources: screen(route: "hub")
  federation
}
```

## Where trust begins and ends

- The only published port is the browser port bound to loopback. The app listens on its own loopback and dedicated browser interface. Each lab and the model has a separate internal network. Containers use a non-root identity, read-only root, dropped capabilities and bounded resources. See [Docker port publishing](https://docs.docker.com/engine/network/port-publishing/) and [Compose network interfaces](https://docs.docker.com/reference/compose-file/container-spec/).
- Delta and Cedar have separate local key files and volumes. Requests and responses carry a keyed MAC, nonce and timestamp. Nonce history is in memory. A request carries a fixed action, public run ID and revision. The lab validates all three. Only R1 and R2 are accepted. A discovery call requests only the definition. Pausing discards pending replies. A job that already reached a lab may still finish there.
- Each lab supplies its own [screen and skill files](../prototype/federation). The app checks the definition and renders approved result, series, lineage and receipt blocks. A provider cannot install JavaScript through a screen. Delta evaluates the local public fixture. Cedar additionally uses [the Python verification plugin](../prototype/plugins/verify-rows.mjs). New revisions can trigger an automatic R2 check. The app compares input and output digests, counts and worst error. Both labs use copies of the same public fixture.
- The GraphQL API trusts local callers. The narrow MCP surface limits what that client offers. It cannot prevent a local process with direct access to the API from making other changes. Docker secrets here are files on the operator's computer. A shared MAC provides integrity between holders of a key. It provides no transport encryption or attribution between those holders.
- Before involving outside institutions, provide authenticated users, institution identity, encrypted transport, per-project authorisation at each provider, revocable delegation, durable replay protection, audit retention, quotas and explicit egress policies. A new operator should verify the fixture and acceptance rules independently. Do not publish this pilot to a LAN or the internet.

## ORX and SSH

From the project root, `node scripts/orx-replay.mjs` runs the fixed public R2 replay through ORX's explicit local backend. It uses a dedicated CLI home, Git project and experiment. A verified report appears in R2 receipts. The native pilot was retested with ORX 0.2.32. From the native Commons tab, expand OpenResearch and choose **Approve local ORX replay**. The Docker app reads the host’s receipts through a read-only mount. The CLI can also generate the pinned replay from the seed study without a running server. The [ORX compute documentation](https://openresearch.sh/docs/compute) describes SSH and Slurm backends. These backends are outside the Docker pilot.

For a trusted host approved for direct Python jobs, the separate [host script](../scripts/cluster-replay.mjs) prepares a smaller handoff. The preview takes the alias of a preconfigured SSH host and performs no remote connection.

```sh
node scripts/cluster-replay.mjs --preview climate-lab
```

Only the host operator can run the script with `--run` and an approved alias. It sends one hash-checked 300,766-byte public replay on stdin to Python 3. Host verification is required and agent forwarding is disabled. Docker never receives the SSH key. The local report records the numerical match and timestamp without retaining the alias. It is an operator-provided record. No remote host was used in verification. Use the institution's approved scheduler for scheduler-only clusters.

## Verification

The pilot tests exercise paper and night themes, desktop and phone widths, graph controls, the chat reviewer, a paused provider, Cedar's Python replay, receipt validation, scoped MCP tools, duplicate requests, recursive branching, source pins and explicit approval. The source design checker passes on the application. Some original Claude canvas exports use colours outside the current tokens.

Run `npm test` and `npm run check:design` in the prototype directory. For live checks use a disposable app with its own temporary state. Keep the main stack running. From the project root, with Python Playwright and Chrome installed, run the following.

```sh
docker compose run -d --rm --no-deps --name indra-pilot-check-4337 -e PORT=4337 -e INDRA_STORE=/tmp/isolated-pilot.json -p 127.0.0.1:4337:4337 app
(cd prototype && python3 tests/pilot.py && node tests/commons-live.mjs)
docker stop indra-pilot-check-4337
```

During development a broad initial copy placed local state and generated keys in a temporary local Docker UI build layer. No image was pushed. The affected cache layers were removed and the generated keys were rotated. The Dockerfile now copies named directories and excludes local storage. The final images were checked without mounts and all 23 unique image layers were inspected for local state and key paths.
