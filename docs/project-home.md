# Project Home

**Home** is a shared conversation in one project. The first message creates it. Returning members use the same conversation, and a change of researcher starts a fresh model session with that researcher's preferences. **New chat** opens another stream. Branches appear under their parent while both are visible.

On a phone, tap the project title for Chat, Notebook and Datasets. The corner menu opens the sidebar. The two controls on the other side start a new chat and open more options. The plus menu in the composer opens sources, studies and commands. Use @ to choose an indexed study or a related chat. The chat picker respects personal recall settings and archived chats.

## Continue research

Opening the site takes you to Home. An explicit chat or study link still opens its destination. Expand **Continue research** to scroll through earlier work. Select a title to revisit that reply or **Open chat** to go to the latest message. Selecting a suggested question drafts it in the original conversation. Your unsent text takes precedence. Sending from a highlighted reply includes a quoted excerpt of up to 2,000 characters from that answer.

During a substantive answer, the chat agent can supply a topic, summary and question. It can also leave the card out. The project supplies the links to studies, notebook entries, runs, branches and related conversations. The stack retains one current card per conversation, with separate topics in Home. Following up replaces the previous card. Outstanding decisions and tasks stay accessible above recent work. Older chats use their saved text until new answers arrive.

Each project builds this view from its own records. The stack respects personal archives and disappears when project recall is disabled. Opening it requires no additional model inference.

## Tasks

Tasks are grouped by chat. The red dot signals a decision. Blue marks new brief content or active work. Open the linked chat to see the context.

- A local experiment shows its method, scale, tolerance and maximum cost. Swipe right to approve, or left to decline. The same choices work as buttons. The server verifies the plan digest and estimate before it queues the run. A paused queue stays paused.
- When both specialists flag the same consequential decision, open **What would change this?** to see the proposed test. Swipe right to track one shared follow-up or left to pass. Neither choice runs an experiment. Other ideas remain available under **Notebook → Review**.
- Each scheduled goal has an owner. Open **Settings → Goals and schedules** to manage it. Only the owner can pause or resume it. Scheduled model work uses the configured provider.

## Daily brief

After a member opens a project, Indra prepares an in-app edition at 08:00 in the browser's time zone by default. Change the time or disable delivery under **Settings**. Saving a schedule uses the device's current time zone. The server checks once per minute. If it missed a delivery, it catches up on the next eligible check. A first edition covers up to a day. Later editions include changes since the previous edition. Each member gets seven editions per project, with up to 20 recent items each.

The brief collects measured results, completed updates from the member's goals, new follow-ups and notebook entries. It skips archived chats and duplicate study outputs. It makes no provider calls on its own. **Discuss in shared Home** sends the selected edition's eligible excerpts to OpenCode and posts the conversation in the project. There are no email or push notifications.

## Clients

**Settings → Environment** shows the signed-in browser's connection to project events, including live specialist progress. The web app can be installed on supporting devices. The browser listens while it is open. The Mac runs the queue, schedules and brief delivery independently. Installation does not grant access to local files or shell commands.

The bottom-left profile controls personal preferences and display name for this project. Authentication and attribution still use the signed-in account.

## Checks

From the prototype directory, run the following against disposable data.

~~~sh
npm test
npm run build
npm run preview:build
uv run --with playwright python tests/desk.py
uv run --with playwright python tests/swipes.py
~~~
