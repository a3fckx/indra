# Share a reproducible analysis

After a successful Python result or Python-rendered figure, select **Prepare workflow** in chat. Review the request and send it. You can also ask “Turn this analysis into a reproducible workflow and share it with this project.” Name a particular result, such as A3, to pick an earlier run in that chat.

Indra can package one of your own runs at a time. The agent can select the workflow tool or ask for clarification. The server binds the tool to the saved run, checks project and Python access, and reruns the exact cell with the saved inputs in a fresh offline kernel. It compares captured text and PNG bytes. If the cell depends on earlier variables, move its setup into the cell. If it uses randomness, set a seed. Run the revised analysis and try again.

## Share and reuse

The verified workflow appears in the conversation and in **Plugins → Shared** for the current project. **Copy project link** points to the workflow reply in its source chat. Members need existing project access. No public URL, invitation, external message or new permission is created. Project members can see the surrounding conversation.

**View code** opens the original analysis in Data. For an [Earth Science](earth-science.md) workflow, enable the matching provider in your own project profile and use **Try different inputs** on the shared card. Change the point or years and review the new chat request. Sending it fetches fresh public tiles. The original workflow stays pinned.

## Verify the original

1. Download **Workflow ZIP** and compare its SHA-256 with the value under **Code, inputs and verification**.
2. Unpack it in an isolated environment. Review the scripts, CSVs and source information. Code, files and captured output may contain private data. Check redistribution rights and remove sensitive information before distributing any copies beyond the project.
3. Follow README.txt in a clean Python 3.12 environment. Once the listed dependencies are available, run `python run.py` offline.

The archive includes the executed code, files supplied to the cell, offline climate snapshots, pinned requirements, captured output, original figures and a workflow.json manifest with file checksums. It excludes chat history and unrelated project uploads. Identical files share storage under the project's Python quota. Downloads use the saved scripts and data even if the app changes.

The replay checks file digests, captured text and PNGs. Fonts, platform libraries and Python versions can affect rendering. A match confirms the saved result repeated under those conditions. Scientific validity requires separate review.
