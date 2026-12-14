"""Fetch the pinned public GGUF. Resume complete chunks and verify before use."""

from concurrent.futures import ThreadPoolExecutor
from hashlib import file_digest
from pathlib import Path
import subprocess, os, shutil

URL = "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/91cad51170dc346986eccefdc2dd33a9da36ead9/qwen2.5-1.5b-instruct-q4_k_m.gguf"
EXPECTED = "6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e"
SIZE = 1117320736
BLOCK = 32 * 1024 * 1024
directory = Path(__file__).resolve().parents[1] / ".indra" / "models"
directory.mkdir(parents=True, exist_ok=True)
target = directory / "qwen.gguf"
part = directory / "qwen.gguf.partial"


def valid(path):
    if not path.is_file() or path.stat().st_size != SIZE:
        return False
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest() == EXPECTED


def get(start):
    stop = min(SIZE, start + BLOCK)
    chunk = directory / f"{start}.part"
    for _ in range(4):
        offset = chunk.stat().st_size if chunk.exists() else 0
        if start + offset == stop:
            break
        with chunk.open("ab") as data:
            subprocess.run(
                [
                    "curl",
                    "--fail",
                    "--silent",
                    "--show-error",
                    "--location",
                    "--max-time",
                    "450",
                    "--max-filesize",
                    str(stop - start - offset),
                    "--range",
                    f"{start + offset}-{stop - 1}",
                    URL,
                ],
                stdout=data,
                check=False,
            )
    if chunk.stat().st_size != stop - start:
        raise ValueError("Unexpected byte range")
    return chunk


if valid(target):
    print("Verified local model")
    raise SystemExit
if part.exists() and part.stat().st_size >= SIZE and not valid(part):
    raise ValueError("Invalid partial model. Move aside qwen.gguf.partial to retry.")
with part.open("ab") as out, ThreadPoolExecutor(max_workers=6) as workers:
    for chunk in workers.map(get, range(out.tell(), SIZE, BLOCK)):
        with chunk.open("rb") as data:
            shutil.copyfileobj(data, out)
        out.flush()
        chunk.unlink()
        print(f"{out.tell() / SIZE:.0%}", flush=True)
if not valid(part):
    raise ValueError("Model digest mismatch")
os.replace(part, target)
print("Model verified")
