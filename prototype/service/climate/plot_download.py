"""Plot a validated time series. The downloaded dataset.csv contains the actual input."""
from pathlib import Path
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt

# These four values are set from the verified input record.
variable = "__VARIABLE__"
label = "__LABEL__"
source = "__SOURCE__"
annual = False
folder = Path(__file__).resolve().parent if "__file__" in globals() else Path.cwd()
frame = pd.read_csv(folder / "dataset.csv", parse_dates=["date"]).set_index("date")
assert frame.index.is_monotonic_increasing and frame.index.is_unique
if annual:
    # A full calendar year is required for every annual total or mean.
    expected = pd.date_range(f"{frame.index.year.min()}-01-01", f"{frame.index.year.max()}-12-31")
    assert frame.index.equals(expected) and np.isfinite(frame.values).all()
    years = frame.groupby(frame.index.year)
    frame = years.sum() if variable == "precipitation" else years.mean()
    frame.index = pd.to_datetime(frame.index, format="%Y")

fig, ax = plt.subplots(figsize=(9, 5))
fig.subplots_adjust(left=.105, right=.97, top=.77, bottom=.22)
colors = ["#18556B", "#BB542C", "#764783"]
if variable in ("oni", "soi"):
    ax.axhline(0, color="#52646A", lw=.9)
    for sign, color in [(-1, colors[0]), (1, colors[1])]:
        s = frame.iloc[:, 0]
        ax.fill_between(frame.index, s, 0, where=s*sign>0, color=color, alpha=.75, interpolate=True)
for i, column in enumerate(frame.columns):
    name = column.removesuffix("_temperature_C").removesuffix("_precip_mm")
    curve = frame[column]
    ax.plot(frame.index, curve, color=colors[i], lw=1 if variable in ("oni", "soi") else 1.9,
            marker="o" if len(frame)<45 else None, ms=3.8, label=name)
    if annual:
        print(f"{name} averaged {curve.mean():.2f} {label} over {len(curve)} complete years.")
    else:
        unit = {"co2": " ppm", "oni": " °C", "soi": ""}[variable]
        print(f"{curve.count()} monthly values ranged from {curve.min():.2f} to {curve.max():.2f}{unit}.")
if annual:
    ax.legend(frameon=False, ncol=len(frame.columns), loc="lower left", bbox_to_anchor=(0,1), borderaxespad=0)
    print("These are downscaled simulations for one grid point. They do not measure a city or region.")
else:
    if frame.isna().any().any():
        print(f"{frame.isna().sum().sum()} missing months. Gaps are left unfilled.")
title = {"precipitation":"Annual precipitation", "temperature":"Annual mean 2 m temperature",
         "co2":"Atmospheric CO₂ at Mauna Loa", "oni":"Oceanic Niño Index",
         "soi":"Southern Oscillation Index"}[variable]
period = f"{frame.index[0]:%Y}–{frame.index[-1]:%Y}" if annual else f"{frame.index[0]:%b %Y} – {frame.index[-1]:%b %Y}"
fig.text(.065,.91, title, fontsize=17, weight="bold", color="#172F3D")
fig.text(.97,.915, period, fontsize=11, ha="right", color="#425965")
ax.set_ylabel(label)
ax.margins(x=.01, y=.14)
ax.tick_params(length=0, pad=6, colors="#425965")
ax.spines[["top","left","right"]].set_visible(False)
ax.spines["bottom"].set_color("#A8BEC8")
ax.grid(axis="y", color="#DBE2E5", lw=.7)
ax.set_axisbelow(True)
fig.text(.065,.055,source,fontsize=9.5,color="#425965")
plt.show()
