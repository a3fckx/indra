# Project Home

The site opens on **New chat** in the current project. The Indra logo and the old Home link lead to the same composer. Sending the first message creates a conversation. Its audience follows project membership. A change of researcher starts a fresh model session with that researcher’s preferences. Branches appear under their parent while both are visible.

On a phone, tap the project title for Chat, Notebook and Datasets. The corner menu opens the sidebar. The two controls on the other side start a new chat and open more options. The plus menu in the composer opens sources, studies and commands. Use @ to choose an indexed study or a related chat. The chat picker respects personal recall settings and archived chats.

## Projects and history

Use **New project** in the sidebar to start with an empty chat, notebook and task list. The host creates a project in the selected workspace. Browser members create their own projects in **My research**. The project switcher lists each workspace and its projects. In an ICON project, the sample question appears in **Chats** and its completed runs appear in **Notebook** alongside other results.

Open **Chats** in the sidebar to return to conversations, branches and daily brief discussions. Indra derives titles from the agent’s topic or the conversation itself. Earlier Home conversations appear in this history. Links to specific replies still open the original messages.

**Datasets** shows the active workspace and project. Pin up to eight catalogue entries per person in each project. The agent uses the IDs to interpret ambiguous questions. A pin neither imports measurements nor establishes evidence. **Plugins** shows the current project alongside its connections.

## Continue research

An explicit chat or study link still opens its destination. Expand **Continue research** to scroll through earlier work. Select a title to revisit that reply or **Open chat** to go to the latest message. Selecting a suggested question drafts it in the original conversation. Your unsent text takes precedence. Sending from a highlighted reply includes a quoted excerpt of up to 2,000 characters from that answer.

During a substantive answer, the chat agent can supply a topic, summary and question. It can also leave the card out. The project supplies the links to studies, notebook entries, runs, branches and related conversations. The stack retains one current card per conversation, with separate topics for the original Home conversation. Following up replaces the previous card. Outstanding decisions and tasks stay accessible above recent work. Older chats use their saved text until new answers arrive.

Each project builds this view from its own records. The stack respects personal archives and disappears when project recall is disabled. Opening it requires no additional model inference.

## Timeline

Open **Timeline** from the sidebar or Notebook, or type `/timeline`. Long conversations fold older messages after twelve messages. Expand them in place or open an original reply from the timeline. The source messages stay intact.

Indra can attach a short summary, theme and topic while answering. A settled topic stays in the timeline and retires its suggestion. A follow-up can appear in Continue research. Related replies link back to prior turns in that topic, branches, explicit continuations and recalled evidence. Unannotated replies use excerpts. A measurement uses the recorded study finding. Verify summaries against their sources.

Project search indexes summaries alongside the original text. When a conversation grows, Indra can include up to four earlier entries outside the recent seven messages. It matches the question to prior topics, follows related replies and can restore recent topics for a fresh session. Personal archives and project recall preferences apply to this view and its exports. Archiving a chat changes your own history. Other project members retain access.

Filter by theme or search and choose **Markdown** to export all matches, including older pages. Keep private exports within the intended audience. The file records turn IDs, source hashes and links between entries. A saved study adds a replay step with its plan and expected output hash.

## Tasks

Tasks are grouped by chat. The red dot signals a decision. Blue marks new brief content or active work. Open the linked chat to see the context.

- A local experiment shows its method, scale, tolerance and maximum cost. Swipe right to approve, or left to decline. The same choices work as buttons. The server verifies the plan digest and estimate before it queues the run. A paused queue stays paused.
- When both specialists flag the same consequential decision, open **What would change this?** to see the proposed test. Swipe right to track one shared follow-up or left to pass. Neither choice runs an experiment. Other ideas remain available under **Notebook → Review**.
- Each scheduled goal has an owner. Open **Settings → Goals and schedules** to manage it. Only the owner can pause or resume it. Scheduled model work uses the configured provider.

## Daily brief

After a member opens a project, Indra prepares an in-app edition at 08:00 in the browser's time zone by default. Change the time or disable delivery under **Settings**. Saving a schedule uses the device's current time zone. The server checks once per minute. If it missed a delivery, it catches up on the next eligible check. A first edition covers up to a day. Later editions include changes since the previous edition. Each member gets seven editions per project, with up to 20 recent items each.

The brief collects measured results, completed updates from the member's goals, new follow-ups and notebook entries. It skips archived chats and duplicate study outputs. It makes no provider calls on its own. **Discuss this brief** sends eligible excerpts to OpenCode and starts a dated chat in the project, visible to its members. **Continue discussion** returns to that chat. Each member can start one discussion per edition. There are no email or push notifications.

## Clients

**Settings → Environment** shows the signed-in browser's connection to project events, including live specialist progress. The web app can be installed on supporting devices. The browser listens while it is open. The Mac runs the queue, schedules and brief delivery independently. Installation does not grant access to local files or shell commands.

The bottom-left profile controls personal preferences and display name for this project. Authentication and attribution still use the signed-in account.

## Plugins and agents

In **Settings → Plugins and agents**, Connections separates available tools and datasets from directory listings. Files shows agent instructions, versions and skills. Workflows offers an editable example and a link to the timeline.

From the prototype directory in an installed checkout, run

~~~sh
node indra.mjs setup my-indra
node indra.mjs workflow my-indra/workflow.md
node indra.mjs workflow timeline.md
~~~

The last command expects a downloaded timeline with a simulation study. The runner reads one version 1 Indra block with 1–16 steps. Each step names a fixed EERIE or ICON test or carries a checked [study program](study-language.md). All steps pin their plans. Exported steps also check the result digest. Replay recomputes the measurements locally. It skips narrative text, model interpretation and proposed experiments.

Setup creates a new directory. Merge the Indra entry from `my-indra/client.json` into an [OpenCode ACP client](https://opencode.ai/docs/cli/acp/) that supports agent_servers. Use your own provider sign-in and select the indra agent. Its editable instructions live in `profile/agents/indra.md`. The local MCP definition lives in `profile/opencode.json`. Review both files before adding a server. Paths depend on the checkout. Generate a fresh folder after moving it. No project chats or provider keys are included.

## Checks

From the prototype directory, run the following against disposable data.

~~~sh
npm test
npm run build
npm run preview:build
uv run --with playwright python tests/desk.py
uv run --with playwright python tests/swipes.py
~~~
