# Indra · local research workspace

Start with [Chat](http://127.0.0.1:4317/#desk/chat), [Notebook](http://127.0.0.1:4317/#desk/notebook) and [Commons](http://127.0.0.1:4317/#desk/commons). The [scientist guide](../docs/scientist.md) covers the current workflow. The investigation views below provide detailed controls. Select Indra to return to Chat.

[Docker climate commons](http://127.0.0.1:4327/#hub) · [Project tree](http://127.0.0.1:4327/#tree) · [Setup, agent tools and access boundaries](../research/federation.md)

The Docker pilot and the native workspace below use separate storage and ports. Use Docker for the two local labs, the climate catalogue and peer checks.

[Today](http://127.0.0.1:4317/#today) · [Investigate the result](http://127.0.0.1:4317/#thread/I1) · [Research roles](http://127.0.0.1:4317/#project/agents) · [Ai2 review](../research/ai2.md) · [Summit brief](../research/brief.md)

[Design handoff and agent actions](../research/components.md) · [Tasks](http://127.0.0.1:4317/#tasks) · [Skills & bundles](http://127.0.0.1:4317/#library/bundles)

See [Project Home](../docs/project-home.md) for the research timeline, study replay, and local ACP and MCP setup.

## Start locally

Keep the parent project's design, research and schema folders in place. Tested with Node 22.22.2 and OpenCode 2.5.1. On Apple silicon, run `../scripts/install-opencode-mac.sh` to install the pinned build in `.indra/`. Use Python 3 for the shared design checker. The initial install and verification of the research bundle require a local OpenCode v2 binary. Set `INDRA_OPENCODE` to its absolute path if it is outside the location below. From this folder, use `npm ci` on a clean install, then run the following commands.

```sh
npm run compile
npm run build
npm test
npm start
```

Open [127.0.0.1:4317](http://127.0.0.1:4317). The service binds to loopback. The worker checks the queue every second while the server runs. Closing the browser leaves it running. While the computer sleeps or the server is stopped, work pauses. Run one process per state file. The default is `.indra/state.json`. Set both `INDRA_STORE` and `PORT` to use a separate workspace.

## Plot in chat

Start a chat in your project. Ask “Plot precipitation for India from 1990 to 2010”, then “1990 to 1995 global”. The first selection uses the labelled India box, including surrounding land and ocean. The second uses the full globe. Open **Code, data and methods** under a figure to download Python and check the result. The [figure guide](../docs/figures.md) describes the data and supported operations.

The active project folder lists chats and **Saved work**. Each browser remembers the last chat by user and project. With recall enabled, “Show my last plot” uses your latest completed figure in an unarchived chat in this project. Shared projects remain visible to other members. Use a personal workspace for private sessions.

### Optional Python sessions

From `prototype/`, build the offline worker with Docker Desktop.

```sh
docker build -t indra-kernel:local -f service/kernel/Dockerfile ..
INDRA_TEST_KERNEL=1 node --test tests/python.test.mjs
INDRA_KERNEL=1 npm start
```

For the hosted Mac deployment, set `INDRA_KERNEL=1` in the repository root `.env`, reinstall the Mac worker and rebuild the app as described under **Inference on the Mac**. The authenticated bridge starts workers with the local Docker CLI. Keep the Docker socket out of the app and worker containers. Enable this feature only for trusted workspace members. Public demos without membership cannot run Python.

Ask “Use Python to plot annual India precipitation for 1990–2020 with a five-year rolling mean.” Indra writes a cell and can retry once on a Python error. Open **View code** to inspect or edit it in Data. **New Python cell** accepts manual code. Select a project CSV there, or name the file in chat, to read it as a pandas DataFrame called `data`. The worker also provides `rain()`, `mpi()`, `ifs()`, `era5()`, `eerie()`, `nextgems()` and `coasts(ax)`. See the [model data and Python replay guide](../docs/figures.md#compare-reanalysis-and-a-climate-simulation). Rebuild the image when updating the worker or pinned inputs.

Each user, project and chat has a separate temporary Python process with no network or project mount. A cell gets 20 seconds, 512 MiB and up to three Matplotlib figures. Variables expire on reset, cancellation, timeout, restart, 10 minutes of inactivity, eviction at five workers or one hour total. Run the setup cells again if needed. Saved records include code, inputs, attempts, text, PNGs and runtime digest in `<project store>.python/`. Back up this folder with the project. New runs stop once records reach 256 MiB per project. Project members can see these records. Avoid secrets in code or data. Agent requests can send prior code, column names and error messages to the selected model. Review generated calculations and assumptions before relying on them.

### Research access and second calculations

In a Python request, name up to five project CSVs. The first loads as `data`, and additional tables are available via `pd.read_csv("table2.csv")` through `table5.csv`. Name project text files or notebook entry IDs to include short excerpts. Ask about your own saved Python turn by its ID, such as “Explain the code from A7”. Cross-chat lookup respects personal recall and archived chats. Saved project artifacts are accessible to the project’s members.

Ask “Use Python and subagents to compare the annual India rainfall means for 1990 and 2020.” Complex requests such as regression, correlation, trends and multi-panel plots also trigger a second calculation and critique. Say “skip review” to opt out. Simple manual cells run without model review. The scientist receives the question and input descriptions and can write a separate cell in a fresh worker. The skeptic sees the main cell and printed result. Both use the configured inference route, so a review can take longer and use additional model capacity. Inspect the review in Chat, Data or Notebook. A second calculation uses the same data, and review completion alone does not establish agreement. The primary output is retained if a reviewer fails.

Enable optional catalogue search with `INDRA_PUBLIC_SEARCH=1` alongside the kernel configuration. In chat, try “Find papers and datasets on Indian monsoon precipitation”. The composer previews the topic sent to Crossref for journal articles and DataCite for datasets. Use public terms only. No chat transcript or project file is attached to the index requests. The librarian and commons specialists can rank the returned metadata. If ranking is unavailable, matching records are still shown. Select a citation number to open its DOI or **Save reference** to Project sources. Search retrieves metadata only. Separate foreground requests can [fetch public datasets](../docs/figures.md#fetch-a-public-dataset) from Open-Meteo, NOAA or supported CSV hosts. Python remains offline. Check the destination preview before sending. The project keeps a copy of the table and its source record.

## Private Mac hosting with Docker

The Mac mini runs the [browser relay](service/relay.mjs) as the login agent
`work.attri.indra`. The relay listens on loopback at 4317 for the local
browser and CLI, and at 4318 for [Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve)
on HTTPS port 8443. Keep both ports and Docker port 4327 on loopback.
The Mac account and local processes are trusted. The relay checks the
remote identity and origin, builds a fresh upstream request and streams
responses and events to the browser. The relay also forwards project-scoped dictation to the Mac worker and supports the owner's approved, fixed ORX replay.

**Choose the workspace and project name in the sidebar.** Personal opens the
original Mac investigation. Climate lab opens the earlier Docker pilot.
The host can create workspaces and projects. Under Members and invites, use
the sign-in email for the browser workspace or the exact Tailscale login
for private workspaces. Members can read and edit all projects
in that workspace and approve computations. The host can allow members to invite others.
Removing a member closes their event streams. Copies they downloaded remain
on their devices. Project members share visible chat history. OpenCode resumes a conversation only for the same user and compatible settings.
Personal browser notes stay in that browser profile and origin.

The [directory](service/directory.mjs) resolves the signed-in user's memberships
and the selected project before serving GraphQL, events or downloads. New projects start empty. Each project has separate state and OpenCode
session storage and keeps processing its queue when the browser closes.
There is a 24-project limit on this pilot. Projects share one container,
model and two simulated providers. Use trusted collaborators.

### Browser invitations

Visitors can explore the public studies at the site root without signing in. **Start a personal demo** and **Sign in** both open `/app/`. A verified email opens existing workspaces first. New users can choose **Create my demo** when registration is open. They receive a separate ICON project. Everyone needs a specific invitation to view shared research. Share links separately. Indra sends no invitation email.

Set `INDRA_PUBLIC_DEMOS` to a positive integer to limit self-service registrations. Zero (the default) closes registration and keeps existing access. Paused accounts retain their place. Direct invitations are separate. The host supports 24 projects total, including blank projects. When capacity runs out, the public gallery stays available. The host can pause a demo in Members and invites.

- **Personal demo**. Open **Workspaces and projects → Friends → Invite to a personal demo**, enter the sign-in email and share the site root. The invite grants a private copy of the ICON example. The recipient can create two blank projects in **My research**. Other members have no access to these projects. The Mac operator controls the underlying storage and can pause or restore a demo. Removing someone from Friends does not revoke a separate demo.
- **Shared research**. Use **Friends → Members and invites → Invite** and **Copy private link**. This grants access to existing chats and results in Friends. Members can use **New project** to start their own private work. Enabling member invitations allows members to issue either kind of invitation. Demo access alone grants no invitation rights.

Personal demos allow ten accepted research requests per account per UTC day across projects, with a combined limit of 100 per UTC day across demos. A failed or cancelled request counts. A retry with the same request key does not count twice. A turn may use multiple model calls. The limits apply to requests, not spending. The personal demo supports foreground research, local experiment decisions and in-app briefs. Scheduled model jobs, skill coaching and automatic suggestions require a regular workspace.

Use **Feedback** in the sidebar for a product note or **Give feedback** on a reply. **Open reply** returns to the original conversation. Everyone in the space can see chats, sign-in names and feedback. The host and their AI assistant can review them to improve Indra. Feedback stays out of model prompts and the source index. It never changes the model or initiates a job.

The Docker app serves the browser workspace on loopback port 4328 through a dedicated [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/local-management/create-local-tunnel/). Scope the self-hosted Access application to `<hostname>/app` with email PIN and [passkeys](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/passkeys/). Enable both in the application and its login-method policy. The hosted setup asks returning users for a saved passkey and retains email verification for initial setup and recovery. Keep the same audience and policy when migrating from a whole-host application. Deploy the origin first. The browser listener serves only the packaged gallery and a fixed list of public assets outside `/app/`. Old project links redirect there. Requests to workspace routes still require a valid signed identity at the origin. Indra [verifies the signed application token](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/) and checks membership on each request. A verified identity by itself grants no workspace membership. One web workspace can be configured per deployment.

For this deployment the ignored `.env` has `INDRA_WEB_HOST`, `INDRA_WEB_WORKSPACE` (the Friends workspace UUID), `INDRA_ACCESS_TEAM` (the team hostname), and `INDRA_ACCESS_AUD` (the Access application audience). Leave all four unset to disable the browser listener. Point the proxied DNS record only to the dedicated tunnel. Keep its ingress restricted to the chosen hostname and `http://127.0.0.1:4328`, with a final 404 rule. Never point public traffic at a local host or Tailscale relay port.

For [Google sign-in](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/google/), use the Google provider for both Gmail and Google Workspace accounts. Use the Cloudflare team origin as the OAuth client’s JavaScript origin and append `/cdn-cgi/access/callback` for its exact redirect URI. The OAuth client secret belongs in Cloudflare’s provider configuration. Keep it out of the repository, Docker environment and browser app. Select the Google provider in both the Indra Access application and its login-method policy, retaining email codes as a fallback. Invitations match individual primary email addresses. A matching organization domain alone never grants access.

The Mac login agent `work.attri.indra.tunnel` uses `~/.cloudflared/config-indra.yml`. To stop web access while leaving local and Tailscale access alone, run `launchctl bootout "gui/$(id -u)/work.attri.indra.tunnel"`. Restore it with `launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/work.attri.indra.tunnel.plist"`. For permanent removal, delete the DNS record before retiring the Access app or tunnel.

### Private invitations

Create a separate workspace before adding friends. Under **Spaces → Members and invites**, enter an exact Tailscale login and choose **Invite**. This grants access immediately. **Copy private link** gives you the current space URL to share separately. It contains no access token. Set `INDRA_SHARE_ORIGIN` to the private HTTPS origin in the operator’s ignored `.env` to enable copying links.

Network admission is separate. Give trusted people access to Indra on TCP 8443 through the tailnet policy. Keep other Mac services private. See [Tailscale sharing](https://tailscale.com/docs/features/sharing) and [Serve identity headers](https://tailscale.com/docs/features/tailscale-serve). Opening a link requires both network access and workspace membership.

**Allow members to invite others** is off by default. Enabling it lets every member, including new invitees, add people to that workspace. Each invite records who granted access. Only the host changes this setting, removes members or creates spaces. Disabling invites or removing an inviter leaves their previous invitees in place. Review the list and remove unwanted members individually.

### Inference on the Mac

The default model is **DeepSeek V4.1 Flash** (`opencode/deepseek-v4.1-flash`). Chat, specialist source reviews, suggestions and panel selection use the same route. OpenCode sends prompts, relevant conversation history and selected evidence to hosted inference. Background jobs and invited members use the host’s OpenCode account. The project database and ICON calculations stay on the Mac. Provider failures surface as errors. There is no automatic fallback.

This deployment uses the isolated OpenCode installation in `~/.local/share/opencode-clean`. Check the selected account with `opencode auth list --standalone`.

For the Docker Desktop deployment on this Mac, run these from the repository root after signing in with OpenCode. Reinstall the worker after changes to model routing, agent definitions or research tools.

```sh
python3 prototype/service/install-flash.py
docker compose up -d --build --wait app
```

The installer adds the login agent `work.attri.indra.flash`. Docker sends bounded requests to the Mac worker on loopback port 4336 using its own bridge key. The OpenCode login stays outside Docker. By default the worker uses the host OpenCode account with a separate configuration and working directory per project. Linked members get their own model identity and data directory. It checks session ownership before resuming. The host’s OpenCode history can contain Indra conversations. Keep the worker directory `~/.local/share/indra/flash`, OpenCode data and workspace volume together when migrating.

Changing models preserves the transcript and starts a new model session with recent context.

### Test a research question locally

Open a completed **Hot area** study in Notebook and select **Library**. Inspect the proposed program, then choose **Run locally** to measure on the pinned ICON archive. The [question selection and scoring guide](../docs/study-language.md#ask-a-question-that-can-fail) explains how to enable Shunya, compare competing predictions and interpret counterexamples. No Console key is needed for local measurements.

**Run agent round** on a filtered ICON proposal asks the scientist and skeptic to [propose, test and review forecasts](../docs/study-language.md#run-one-agent-round). This uses the selected hosted model and can incur charges. One round tests one archive setting.

### Connect a personal OpenCode model

1. Sign in to Indra and open a project. Select the model under the chat box or in **Environment → Model and computation**.
2. In [OpenCode Console](https://opencode.ai/console), create a personal API key with **Models only** access. Use an existing Console catalogue or have a workspace owner or admin connect a provider under [Providers](https://opencode.ai/docs/console/providers/). A connected provider can serve the whole Console workspace. Keep the vendor key there.
3. Paste the personal OpenCode key into **Choose a model**, select **Load models**, choose a chat model and press **Use model**. The list uses the [Console model API](https://opencode.ai/docs/console/api/models/) and includes compatible connected providers. The [key's workspace permissions and budget](https://opencode.ai/docs/console/api/) apply. Listing a model does not establish sufficient credit for a request.

The picker applies to your foreground chats, source searches and agent reviews in this Indra project. Study measurements remain local. Scheduled work, watches, coaching and automatic suggestions keep the existing server route. One review can involve several model calls. Existing demo limits still apply.

Your Console key goes to the Indra host and its isolated OpenCode processes. Use a trusted host. The host checks the key with Console, keeps the active key in memory and saves the model preference separately from shared project data. Each personal turn starts a fresh OpenCode profile with bounded chat context. Other members can see the model ID on shared turns. Signing out through Indra or restarting the server requires reconnection. Closing a tab leaves the connection active. Switching or disconnecting cancels pending personal work. Use **Disconnect and use project default** to return to the configured route. Revoke the key in Console to invalidate it everywhere.

### Per-member OpenCode limits

Indra controls access to project records. [OpenCode Console](https://opencode.ai/docs/console/members/) controls member roles and [budgets](https://opencode.ai/docs/console/budgets/). Console MCP is for the operator. Connecting MCP or enabling the reporting integration below does not switch inference accounts.

On the Mac, **Environment → OpenCode Console → Model accounts** shows the configured route for each member of the selected workspace. This is a routing list. It does not verify the remaining balance or current validity of each key. This list describes the default route. A personal model selection overrides it for foreground requests in that project.

A collaborator opens a shared project and selects **Settings → Environment → OpenCode Console → Request Console membership**. The host sees the request and sign-in email under Environment in that workspace. Only the requester and host see the request. No invitation is sent, no key is created and the host login continues to handle model calls while setup is pending. Personal demos do not offer this control or inherit shared workspace links.

**Withdraw request** cancels a pending request. **Disconnect and pause access** stops future calls under a linked account in that workspace. Removal from the workspace clears the opt-in. A fresh request needs a fresh binding, even after rejoining with the same email. Disconnecting does not cancel work already in flight, revoke a Console key or remove Console membership. Use the pause command below to remove the stored key and revoke it in Console separately.

1. For a collaborator who has opted in, use the same email in Indra and the intended Console workspace. The Console owner can set a workspace budget and an individual member allowance under Controls. A Console invitation is separate from Indra project membership and can affect plan charges.
2. Run `./indra.mjs console list` on the Mac. Check the current routes with `./indra.mjs console members WORKSPACE_ID`.
3. To link an existing member in the Docker deployment, run `./indra.mjs console bind WORKSPACE_ID org_REPLACE_ME MEMBER_EMAIL` on the trusted Mac. The member must authorize storing a dedicated **Models only** personal key on this Mac. Enter it directly at the hidden prompt. Keep it out of messages, shell arguments and the repository. The key sits in the operator's private Console folder in a mode 0600 file. The Mac operator has access to it.
4. Indra checks the workspace, email, member ID and scopes with [Console](https://opencode.ai/docs/console/api/management/). All projects in that Indra workspace use the same binding for that person. The first linked request starts a fresh OpenCode session. Specialist requests inherit the selected account. Suggestions use the requesting member, goals use their owner, and newly created watches use the person who enabled them. Older unattributed automation stays with the host.
5. A blocked request stops on that account. To rotate a key, repeat the bind command for the same identity. To stop new model calls for that member, run `./indra.mjs console pause WORKSPACE_ID MEMBER_EMAIL`. This removes the stored model key and retains the paused assignment. Revoke the key separately in Console. Removing a member from Indra stops their project access but does not revoke a Console key. Pause the assignment when offboarding.

### OpenCode usage

**Environment → Agent usage** counts saved turns in the current project, including incomplete turns. Indra records the authenticated requester on new interactive turns. Background reviews and older unattributed turns appear separately. Only reported OpenCode token counts are included. Suggestions are excluded. A specialist review can complete without a token count.

[OpenCode Console](https://opencode.ai/docs/console/) manages hosted keys, [budgets and billing](https://opencode.ai/docs/console/billing/). The optional Mac relay connector reads the [usage export](https://opencode.ai/docs/console/api/usage-export/) for the selected workspace. Usage reporting is independent of model selection. Indra grants no Console roles, sends no invitations to Console, makes no purchases and forwards no chats.

1. In the Console workspace create a dedicated Custom key with only **Usage → Read**. Copy the organization ID.
2. From the prototype folder on the Mac run `./indra.mjs console list` for Indra workspace IDs.
3. Run `./indra.mjs console link WORKSPACE_ID org_REPLACE_ME` with both IDs replaced. Paste the key at the hidden prompt. The CLI verifies the organization, scopes and export before storing it. Repeating the command replaces the existing connection.
4. Open **Environment → OpenCode Console** as the host. Refresh to read the trailing 30 days of workspace-wide costs, including activity outside Indra. Only exact member emails are matched. Linked members must also match the Console member ID. Other people and service accounts are aggregated. These amounts are provider usage reports, not charges to friends.
5. Run `./indra.mjs console unlink WORKSPACE_ID` to remove the local file. Revoke the key in Console separately.

The Mac stores the credential in a mode 0600 file under `~/.local/share/indra/console/`. It stays outside the Docker volumes, browser, source tree and agent profiles. The Mac account is trusted. Only the native relay serves hosted usage. The installed relay needs the matching `service/console.mjs`, `service/console-accounts.mjs`, science helpers and pinned `csv-parse` package.

### Operation

At login `work.attri.indra.docker` opens Docker Desktop. Compose restarts
the app, Delta and Cedar with `unless-stopped`. The Mac must be awake
and signed in. Run these checks from the repository root.

```sh
docker compose ps
launchctl list | grep work.attri.indra
tailscale serve status
curl -fsS http://127.0.0.1:4317/directory
tail -n 30 ~/Library/Logs/Indra/{service,error}.log
```

The ignored `.env` sets `INDRA_OWNER` to the host's Tailscale login,
`INDRA_IMPORT=1` for the migrated Mac study and `INDRA_PROOF` to the host
ORX proof directory. Keep this configuration when updating. The active
data lives in the Compose workspace volume under `/work`. Back up that
volume, including runtime directories and membership records, before migration.
`study.json` holds the original Docker pilot. `study.json.scientist` holds
the migrated Mac investigation. The previous native store under
`~/.local/share/indra/data/scientist` is a pre-migration copy.

After testing code changes, run `docker compose up -d --build --wait app`
when no work is running. The relay uses its own installed copy in
`~/.local/share/indra/app/prototype/service`. After updating relay files,
restart it with `launchctl kill SIGTERM "gui/$(id -u)/work.attri.indra"`.
To disable Tailscale access alone, run `tailscale serve --https=8443 off`.
Restore it with `tailscale serve --bg --https=8443 http://127.0.0.1:4318`.

## Chat controls

The **Spaces** tree in the sidebar lists every active project under its workspace. Click a project folder to switch projects; **Manage spaces, members and invites** opens the administrative workspace dialog. Indra no longer includes microphone dictation.

Tap **+** in Chat or type **/**. Filter by typing, then use the arrow keys and Enter. Try “Open my notebook”, “Search my chats for storms”, “Write a note: check July data”, “Save this answer to my notebook”, or “Watch project chats for new EERIE questions”. The last one opens a goal for review. The command menu includes projects, sources, settings, tasks, feedback, plugins and the terminal. Use `/new <question>` to start a separate conversation. Agent-generated navigation cards open a bounded list of views. They cannot submit forms or run commands.

In an answer, `[1]` citation markers are clickable and open that source beside the reply. **Backlinks** in the source panel list the other replies in this project that cite the same source, like linked notes, and jump directly to them.

Indra applies the current user's profile across chats within a project. **Profile → Use related chats in this project** lets Indra select up to three shared exchanges for the model, excluding the current chat and chats archived by that user. A reply shows links to the chats supplied. Selection uses word matches and recent history, not embeddings. Disabling recall stops new lookups. It does not remove earlier shared replies. Changing users, archives or recall settings starts a fresh OpenCode context on the next request.

**Tasks → New goal → On new chat questions** starts a watch after you choose **Start goal**. It checks the latest six shared research questions initially, then groups new questions into at most one cycle per hour. A cycle can take up to three agent steps plus specialists and spends model credits. Watches persist while the browser is closed, pause if the owner loses access and ignore other scheduled turns. They run only while the Mac and services are online.

## OpenCode and the personal library

[Architecture, boundaries and upstream documentation](../research/agent-server.md) · [Agent definitions](http://127.0.0.1:4317/#library/code) · [Personal notes](http://127.0.0.1:4317/#library/notes) · [Artifacts](http://127.0.0.1:4317/#library/artifacts)

Choose **New chat** in the sidebar or the pencil on a phone. The first message creates a conversation in the current project. Reopen it under **Chats**. Expand the chat header to see the OpenCode session. ICON projects include the sample discussion in **Chats** and its results in **Notebook**.

Chat and tasks use **Auto**. The [chat agent](agents/chat/indra-chat.md) answers directly through OpenCode ACP. Follow-ups and source reviews resume the same conversation. At the conversation context threshold, Indra starts a fresh session with up to six recent messages. The full transcript stays in the Space. A profile change can also start a fresh session. New ICON runs still require approval.

Type `/help` in chat or use the terminal button. Try `/spaces`, `/members`, `/brief`, `/evidence R2`, `/thread new <question>` or `/auto <question>`. Browser commands use the Indra command set. Shell execution and arbitrary GraphQL are outside the command panel. In a terminal, use `INDRA_PROJECT=pilot ./indra.mjs brief` to target a specific project through port 4317.

**Note** opens an editable browser-local copy. Edit to autosave or choose **View my notes**. The project service does not store it. Use **Artifact** or **Copy to project draft** and explicitly create the artifact to include a version in this local project's notebook. Update a draft and use **History** to recover prior text. The Markdown export includes links to local evidence.

Use an OpenCode v2 executable that respects XDG configuration paths. Set `INDRA_OPENCODE` to the absolute executable path if needed.

```sh
./indra.mjs agent ls
./indra.mjs agent show reviewer
./indra.mjs agent ask reviewer I1 "Which substitution failed?"
./indra.mjs agent status A1
./indra.mjs artifact ls
```

Use the actual returned turn ID in place of A1. Stop a queued or active turn with `./indra.mjs agent stop A1`. A worker runs one model request at a time. The server stores its local ACP profile and session data alongside the state file, under a directory ending in `.runtime`. Running `node tests/live.mjs` uses temporary state, the real runtime and the public ICON study. Set `INDRA_LIVE_TEST=1` for the optional browser inference test.

The service watches [agent files](agents) and the [action manifest](components/icon.json). Review verified edits in **Library → Skills & bundles**. Enable automatic updates only for trusted local files. History supports restoring a verified version. Running and queued turns keep their original release. The generated profile is checked and rebuilt before inference when needed. The model is pinned in the adapter config. Inspect trusted files before enabling them. This prototype does not run code submitted through a chat, note or artifact.

### Agent suggestions and Spaces

Each Space has its own chats, saved sources, reviews and current suggestions. Existing project links and membership continue to work. **Plugins** shows installed tools and research agents. **Environment** shows the runtime, queue and provider access. **Datasets** searches the climate catalogue.

Only a verified [OpenCode agent](agents/actions/indra-actions.md) supplies the suggested questions. Indra sends a bounded summary of available runs, the latest question and source titles to the configured model. A click submits a thread ID, context digest and index. The server resolves the saved question and routes it to cited source review. A changed context invalidates the old suggestions. Failed generation yields no buttons. No generated suggestion can grant access or approve a calculation.

### Search a Space with Auto

Open the book beside the chat box. Search immediately, or choose **Ask Indra with citations** for a local OpenCode review. You can paste up to 40,000 characters or add a text, Markdown or CSV file up to 40,000 bytes. The source becomes part of the shared project history. A saved source is selected for the next question in that window. Choose **All space sources** to search across the project again. The main chat searches the whole project.

Try “Find the R2 gap on 2020-01-06” or “What did ClimateClaw verify?”. Click a numbered source to see the stored passage, digest and available inspection actions. The terminal accepts `/search <question>` for direct results and `/learning` for project preferences. ORX questions read the checked replay report. Starting a new replay still requires the owner's explicit action on the Mac relay.

Source searches use a deterministic dispatch plan with up to three [OpenCode subagents](https://opencode.ai/docs/agents/) per question. The ORX, EERIE, evidence, commons and librarian definitions live in [agents/specialists](agents/specialists). Each local child can select a numbered passage or abstain. The chat agent receives the selected evidence. Check generated claims against the original numbered passages and structured records. Document contents cannot grant tools. The project retains the plan digest, cited text, specialist revisions and session IDs. The temporary standalone child profiles are removed after the turn. Ordinary drafting still uses ACP.

**Useful** and **Not relevant** update this project's ranking. Click the active vote again to undo it. A vote applies to one source family per turn. A difference of at least two votes across distinct normalized questions can change that family's score by up to 35% for related queries. It can only adjust existing matches. Open **Search feedback** for the active rules. No weights, measurements, approvals or other projects change. This is local passage retrieval with a small synonym dictionary. It does not fetch web pages, parse PDFs or search private notes.

### Ask about EERIE and reuse the results

Ask “Compare EERIE in 2020” in Chat. Select a month with the pointer or arrow keys and add it to the composer. Send the selected date for the two underlying temperatures. Ask “Find EERIE ocean datasets for SST” for catalogue references. The dock command `/datasets icon-esm-er ocean gr025` returns IDs, Zarr URLs and local availability, up to 50 entries. Datasets offers a JSON download of the full index, raw time series, hashes, plan and result.

The [DKRZ access guide](https://easy.gems.dkrz.de/simulations/EERIE/eerie_data-access_online.html) describes the km-scale cloud. The [indexer](../scripts/index-eerie.py) snapshots its public dataset list. Only time and tas_gmean from two ICON SSP2-4.5 ensemble members are cached locally. The [study note](../docs/eerie.md) describes the comparison and limitations. Refresh manually with `uv run --python 3.12 scripts/index-eerie.py` at the repository root, review the snapshot changes, then rebuild the app. Normal questions use pinned inputs and make no data-provider requests.

Indra's Docker runtime pins OpenCode 2.5.1. Its Auto agent can call two local MCP tools before asking the specialists to select sources. **orx_check** reads the validated experiment receipt and recomputes R2 against the archived inputs. **eerie_compare** independently pairs the two monthly series and checks the complete comparison. Indra verifies the returned values against the search snapshot. Fresh verification jobs remain separate operator tasks. The separate `./indra.mjs connect config` output includes a research server with these tools and a read-only **datasets** lookup for another OpenCode client.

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

The ICON analyst uses rules for one diagnostic. Auto routes drafting and source review to OpenCode. The Docker pilot uses two simulated providers and a fixed, owner-approved local ORX replay. The Hub accepts local schema-checked descriptions. Catalogue entries are references. Only the private Mac relay uses tailnet identities for workspace access. Keep the underlying app port on loopback. Workspace membership grants access to the shared project's source texts and history.

The interface uses the project's [design system](../design/README.md) and original illustrations. [Open WebUI](https://openwebui.com/), [Open Terminal](https://openwebui.com/open-terminal) and [sovereign AI](https://openwebui.com/sovereign-ai) informed the adjacent tools panel, explicit transfer decisions and local deployment. No Open WebUI service is installed or required.

The next field test needs an institution-owned diagnostic, a data owner and a separate verification component. Agree on a held-out period and tolerance, then have two independent assistants request the same work. Check both a permitted job and a denied export at the provider.

### Optional Shunya verification in Docker

The hosted installation uses a local `compose.override.yaml` for the app service. It mounts a versioned snapshot read-only at `/opt/shunya` and sets `INDRA_SHUNYA_ROOT=/opt/shunya`. The snapshot contains the Python modules `src/shunya/kernel/{typed_dsl,inet}.py` and `src/shunya/reasoner/evolution.py` from the same checkout. It uses namespace packages and a `.venv/bin/python` symlink to the container's `/usr/bin/python3`. The snapshot and override stay on the host. Back up both when moving this installation.

After updating the app, run `docker compose exec -T app node indra.mjs dsl team overlap` to check the arithmetic worker without a model call or a project write. Verify the recorded revision against the SHA-256 of the chosen typed DSL file. The installation can run without the override using the host arithmetic path described in the [study guide](../docs/study-language.md).
