"""Compare zonal precipitation on native grids. Edit 'periods' to change the years."""
import calendar

import matplotlib.pyplot as plt
import numpy as np
from matplotlib.lines import Line2D
from climate_data import mpi, rain

periods = [(1961, 1990), (1991, 2020)]
assert 1961 <= periods[0][0] <= periods[0][1] < periods[1][0] <= periods[1][1] <= 2020
labels = [f"{a}–{b}" if a != b else str(a) for a, b in periods]
# NCEP/NCAR prate and CMIP6 pr are both annual rates in mm/day.
# Each year was reduced from monthly rates using calendar-day weights.
sources = [("NCEP/NCAR R1", rain()), ("MPI-ESM1-2-LR", mpi())]
colors = ["#18556B", "#C25A2A"]
styles = ["--", "-"]


def climatology(field, start, stop):
    window = field.sel(year=slice(start, stop))
    years = np.arange(start, stop + 1)
    np.testing.assert_array_equal(window.year, years)
    assert field.attrs["units"] == "mm/day" and np.isfinite(window.values).all()
    days = [365 + calendar.isleap(int(y)) for y in years]
    zonal = np.average(window.mean("lon").values, axis=0, weights=days)
    # Gaussian weights for NCEP, native areacella for MPI. Longitudes are uniform.
    global_mean = np.average(zonal, weights=field.weight.values)
    reverse = np.average(window.weighted(window.weight).mean(("lat", "lon")), weights=days)
    np.testing.assert_allclose(global_mean, reverse, atol=1e-10, rtol=0)
    return zonal, global_mean


fig = plt.figure(figsize=(10, 6.8), facecolor="white")
grid = fig.add_gridspec(2, 2, left=.085, right=.975, top=.79, bottom=.155,
                        wspace=.11, hspace=.46, height_ratios=[1.42, 1])
left = fig.add_subplot(grid[0, 0])
right = fig.add_subplot(grid[0, 1], sharey=left)
delta = fig.add_subplot(grid[1, :])
delta.axhline(0, lw=.9, color="#71818A")
for i, ((name, field), ax) in enumerate(zip(sources, (left, right))):
    lat = field.lat.values
    (first, a), (second, b) = [climatology(field, *period) for period in periods]
    print(f"{name} global mean was {a:.3f} then {b:.3f} mm/day ({b-a:+.3f}).")
    ax.fill_between(lat, first, second, color="#D2DFDF", alpha=.6)
    for k, curve in enumerate((first, second)):
        ax.plot(lat, curve, styles[k], color=colors[k], lw=2)
    ax.set_title(f"{'AB'[i]}   {name}", loc="left", fontsize=12, pad=9, weight="bold")
    ax.set_ylim(bottom=0)
    # Difference within each dataset. Do not subtract arrays on different latitudes.
    delta.plot(lat, second-first, color=["#18556B", "#8C4983"][i], lw=1.9, label=name)
left.set_ylabel("Precipitation (mm/day)")
right.tick_params(labelleft=False)
delta.set_title("C   Change by latitude", loc="left", fontsize=12, weight="bold", pad=10)
delta.set_ylabel("Change (mm/day)")
delta.legend(loc="lower right", bbox_to_anchor=(1, 1.005), ncol=2, frameon=False, fontsize=10)
for ax in (left, right, delta):
    ax.set_xlim(-90, 90)
    ax.set_xticks(range(-90, 91, 30), ["90°S", "60°S", "30°S", "0°", "30°N", "60°N", "90°N"])
    ax.set_axisbelow(True)
    ax.grid(axis="y", color="#DBE2E5", lw=.7)
    ax.spines[["top","right","left"]].set_visible(False)
    ax.spines["bottom"].set_color("#B0BFC6")
    ax.tick_params(length=0, pad=5, labelsize=9.5, colors="#3E505B")
fig.text(.06, .936, "Zonal mean precipitation", fontsize=19, weight="bold", color="#172F3D")
fig.text(.06, .886, "Reanalysis and one CMIP6 simulation  ·  Latitude profiles on native grids",
         fontsize=10.5, color="#425965")
fig.legend([Line2D([], [], color=c, ls=s, lw=2.2) for c,s in zip(colors,styles)],
           labels, loc="upper right", bbox_to_anchor=(.99,.985), frameon=False, fontsize=11)
start, end = periods[0][0], periods[1][1]
scenario = ("historical through 2014, SSP2-4.5 from 2015" if start <= 2014 < end
            else "historical" if end <= 2014 else "SSP2-4.5")
fig.text(.06, .057, f"Change = {labels[1]} minus {labels[0]}.  Calendar-day weighted annual rates.",
         fontsize=10, color="#425965")
fig.text(.06, .022, f"NOAA PSL  ·  MPI-M / ESGF, r1i1p1f1, {scenario}.", fontsize=9.5, color="#425965")
print(f"MPI-M r1i1p1f1 uses {scenario}. This comparison cannot establish attribution.")
plt.show()
