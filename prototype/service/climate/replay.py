"""Reproduce the saved cell from an unpacked Indra project using Python 3.12."""
from pathlib import Path
import hashlib
import json
import os
import runpy
import ast
from contextlib import redirect_stdout, redirect_stderr
from io import StringIO

os.chdir(Path(__file__).resolve().parent)
workflow = None
if Path("workflow.json").exists():
    workflow = json.loads(Path("workflow.json").read_text())
    if workflow["version"] != "indra.workflow/1":
        raise ValueError("Unsupported workflow version")
    for name, expected in workflow["checksums"].items():
        path = Path(name).resolve()
        if not path.is_relative_to(Path.cwd()) or hashlib.sha256(path.read_bytes()).hexdigest() != expected:
            raise ValueError(f"Changed workflow file {name}")

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import xarray as xr
from climate_data import rain, mpi, ifs, eerie, nextgems, era5, coasts

for line in Path("inputs.sha256").read_text().splitlines():
    digest, name = line.split("  ")
    if hashlib.sha256((Path("inputs") / name).read_bytes()).hexdigest() != digest:
        raise ValueError(f"Changed climate input {name}")

plt.rcParams.update({"figure.figsize": (8, 4.6), "figure.dpi": 110, "axes.spines.top": False,
    "axes.spines.right": False, "axes.titlelocation": "left", "axes.titlepad": 12,
    "axes.prop_cycle": plt.cycler(color=["#166556", "#43549a", "#b65530", "#b28a20"])})
record = json.loads(Path("run.json").read_text())
if Path("dataset.json").exists():
    expected = json.loads(Path("dataset.json").read_text())["sha256"]
    if hashlib.sha256(Path("dataset.csv").read_bytes()).hexdigest() != expected:
        raise ValueError("Dataset differs from the saved snapshot")
if record["csv"]:
    data = pd.read_csv(record["csv"])
if workflow:
    # Match the kernel's final expression display and bounded output.
    tree = ast.parse(Path("analysis.py").read_text(), filename="cell.py")
    last = tree.body.pop().value if tree.body and isinstance(tree.body[-1], ast.Expr) else None
    scope = dict(__name__="__main__", np=np, pd=pd, xr=xr, plt=plt, rain=rain, mpi=mpi,
                 ifs=ifs, eerie=eerie, nextgems=nextgems, era5=era5, coasts=coasts)
    if record["csv"]:
        scope["data"] = data
    log = StringIO()
    with redirect_stdout(log), redirect_stderr(log):
        exec(compile(tree, "cell.py", "exec"), scope)
        if last is not None:
            value = eval(compile(ast.Expression(last), "cell.py", "eval"), scope)
            if value is not None and not plt.get_fignums():
                print(repr(value)[:3000])
    print(log.getvalue()[:6000], end="")
    if log.getvalue()[:6000] != record["output"] or len(plt.get_fignums()) != workflow["plots"]:
        raise ValueError("Replay text or figure count differs from the saved run")
else:
    runpy.run_path("analysis.py", run_name="__main__", init_globals=globals())
for i, n in enumerate(plt.get_fignums(), 1):
    fig = plt.figure(n)
    fig.savefig(f"replay-{i}.png", dpi=120, bbox_inches="tight")
    if workflow and Path(f"replay-{i}.png").read_bytes() != Path(f"original-{i}.png").read_bytes():
        raise ValueError(f"Figure {i} differs from the saved PNG. Check dependencies and fonts.")
    fig.savefig(f"replay-{i}.pdf", dpi=300, bbox_inches="tight")
if workflow:
    print("Verified workflow inputs, saved text and PNGs.")
