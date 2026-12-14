# Can ClimateClaw read Indra’s ICON results?

Yes, through a small HTTP adapter. On 14 December 2026 the unmodified [ClimateClaw MCP client](https://github.com/freva-org/climateclaw/blob/5029a357c0eccf4935a4259e9063abec236026d3/src/climateclaw/services/mcp/client.py) discovered one tool, called it twice and closed its session. Both output digests matched the values recorded from Indra before the test.

| Diagnostic | Daily comparisons within tolerance | Largest absolute difference |
|---|---:|---:|
| Global mean, tolerance 0.001 K | 64/64 | 0.000007212 K |
| Area above 300 K, tolerance 1 percentage point | 0/64 | 18.09896 percentage points |

Both calls succeeded. The second returned evidence against using the coarser grid for this statistic. See the [study](../icon/README.md) for the two time windows, data attribution and limits.

## Where the systems fit

[ClimateClaw](https://github.com/freva-org/climateclaw/tree/5029a357c0eccf4935a4259e9063abec236026d3) manages climate conversations, connects language models to tools and supports Jupyter execution. Its [MCP manager](https://github.com/freva-org/climateclaw/blob/5029a357c0eccf4935a4259e9063abec236026d3/src/climateclaw/services/mcp/mcp_manager.py) discovers tool definitions for models. Indra keeps the study plan, evidence, tolerances and run history. A researcher could use ClimateClaw to ask which approximation is supported and follow the result back to Indra.

Indra’s [workspace MCP service](../../prototype/service/mcp.mjs) uses standard input and output. ClimateClaw’s client sends HTTP requests to `/mcp` and expects a session ID. The [test](check.py) runs a temporary MCP server on loopback. It translates `indra_icon_comparison` calls into GET requests to Indra’s [public diagnostics](../../prototype/service/public-tools.mjs). The workspace, private chats and approval controls stay outside the test.

## Reproduce from the repository root

After `npm ci` in `prototype/`, run `./scripts/check-climateclaw.sh` at the repository root. It downloads the pinned client and Python dependencies and writes a receipt only after both comparisons match. Open **Commons → ClimateClaw** or enter `climateclaw status` in the local terminal. Receipt discovery runs every few seconds. A matching local receipt confirms a past test. It cannot report live Freva service availability.

### Inspect the test in a separate checkout

Use Node 22, Git and uv. The script imports the client from a separate checkout at the tested revision. No Freva account, model weights or API keys are needed.

```sh
(cd prototype && npm ci)
work=$(mktemp -d)
git clone https://github.com/freva-org/climateclaw.git "$work/climateclaw"
git -C "$work/climateclaw" checkout --detach 5029a357c0eccf4935a4259e9063abec236026d3
PYTHONPATH="$work/climateclaw/src" CLIMATECLAW_FILE_LOGGING=0 NO_PROXY=127.0.0.1 \
  uv run --python 3.13 research/climateclaw/check.py
```

The test starts both local servers on temporary ports and shuts them down on completion. It checks the tool list, metric, counts and full output digest. The SHA-256 of the executed test plan in `check.py` was `7051b02a63bd34275e2e96217750df667882d018beecf84f9869aa3eb70bd0bf`.

This checks transport and result fidelity. Both calls use Indra’s own calculation. Independent scientific replication remains open. The next test would use a real ClimateClaw chat to select the tool, report both verdicts with units and cite the correct evidence. This run did not exercise Freva login, model selection, Jupyter or a deployed service.
