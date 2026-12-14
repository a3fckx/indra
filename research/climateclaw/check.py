# /// script
# requires-python = ">=3.13"
# dependencies = ["mcp==1.28.1", "httpx==0.28.1", "python-dotenv==1.2.2", "uvicorn==0.56.0"]
# ///
"""Exercise the upstream ClimateClaw MCP client against the two public ICON diagnostics."""
import asyncio
import json
import socket
from pathlib import Path
from typing import Literal

import httpx
import uvicorn
from climateclaw.services.mcp.client import McpClient
from mcp.server.fastmcp import FastMCP

ROOT = Path(__file__).resolve().parents[2]
HOST = "127.0.0.1"
NODE = """
import { publicTools } from './service/public-tools.mjs'
const app = publicTools().listen(0, '127.0.0.1', () => console.log(app.address().port))
"""
EXPECTED = {
    "mean": (64, "c5fda95f37df4db474314f75e0e089e2fced87713269591e980d02e54b13535f"),
    "area": (0, "4ec076aceec113102cd35864740d194bcc667d4b68f742e0b6c2c755bb709d2d"),
}


async def probe(url):
    client = McpClient(url)
    try:
        listing = await client.tools_list_rpc()
        names = [t["name"] for t in listing.result["tools"]]
        if names != ["indra_icon_comparison"]:
            raise RuntimeError(f"Unexpected tools: {names}")
        for metric, (passed, digest) in EXPECTED.items():
            reply = await client.call_tool(name=names[0], args={"metric": metric})
            if reply.get("isError"):
                raise RuntimeError(reply["content"])
            row = json.loads(reply["content"][0]["text"])
            if (row["metric"], row["passed"], row["total"], row["output"]) != (
                metric, passed, 64, digest
            ):
                raise ValueError(f"Unexpected diagnostic: {row}")
            print(metric, f"{passed}/64", row["maxAbsDifference"], row["unit"], digest)
    finally:
        await client.close()


async def run_adapter(port):
    adapter = FastMCP("Indra public ICON test", host=HOST, json_response=True)

    @adapter.tool()
    async def indra_icon_comparison(metric: Literal["mean", "area"]) -> str:
        """Compare the global mean or area above 300 K on the two ICON grids."""
        async with httpx.AsyncClient(trust_env=False) as http:
            result = await http.get(f"http://{HOST}:{port}/icon/{metric}")
            result.raise_for_status()
            return result.text

    config = uvicorn.Config(adapter.streamable_http_app(), log_level="warning")
    server = uvicorn.Server(config)
    with socket.socket() as sock:
        sock.bind((HOST, 0))
        url = f"http://{HOST}:{sock.getsockname()[1]}"
        task = asyncio.create_task(server.serve(sockets=[sock]))
        try:
            while not server.started:
                if task.done():
                    raise RuntimeError("Adapter stopped before startup")
                await asyncio.sleep(0.02)
            await probe(url)
        finally:
            server.should_exit = True
            await task


async def main():
    node = await asyncio.create_subprocess_exec(
        "node", "--input-type=module", "-e", NODE,
        cwd=ROOT / "prototype", stdout=asyncio.subprocess.PIPE,
    )
    try:
        async with asyncio.timeout(30):
            port = int(await node.stdout.readline())
            await run_adapter(port)
    finally:
        if node.returncode is None:
            node.terminate()
        await node.wait()


if __name__ == "__main__":
    asyncio.run(main())
