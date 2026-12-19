"""Reproduce the saved cell from an unpacked Indra project using Python 3.12."""
from pathlib import Path
import hashlib
import json
import os
import runpy

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import xarray as xr
from climate_data import rain, mpi, ifs, eerie, nextgems, era5, coasts

os.chdir(Path(__file__).resolve().parent)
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
runpy.run_path("analysis.py", run_name="__main__", init_globals=globals())
for i, n in enumerate(plt.get_fignums(), 1):
    fig = plt.figure(n)
    fig.savefig(f"replay-{i}.png", dpi=120, bbox_inches="tight")
    fig.savefig(f"replay-{i}.pdf", dpi=300, bbox_inches="tight")
