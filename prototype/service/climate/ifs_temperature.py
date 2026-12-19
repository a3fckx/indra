"""Two simulated members of the same EERIE experiment. No observational baseline."""
import matplotlib.pyplot as plt
import numpy as np
from climate_data import ifs

monthly = ifs()
assert len(monthly) == 12 and monthly.index.is_unique
np.testing.assert_array_equal(monthly.index.month, np.arange(1, 13))
np.testing.assert_array_equal(monthly.index.days_in_month, monthly.days)
delta = monthly.r3_C - monthly.r2_C
np.testing.assert_allclose(delta, monthly.r3_minus_r2_K, atol=1e-10, rtol=0)
a, b = np.average(monthly[["r2_C", "r3_C"]], axis=0, weights=monthly.days)
np.testing.assert_allclose(b-a, np.average(delta, weights=monthly.days), atol=1e-10, rtol=0)
print(f"2023 simulated global means were {a:.3f} °C for r2 and {b:.3f} °C for r3.")
print(f"The day-weighted r3 minus r2 difference was {b-a:+.3f} K. One year cannot establish a trend.")

fig, (ax, diff) = plt.subplots(2, 1, sharex=True, figsize=(9, 6), height_ratios=[2,1])
fig.subplots_adjust(top=.79, bottom=.17, left=.11, right=.97, hspace=.22)
x = monthly.index.month
for field, color, marker in [("r2_C","#18556B","o"), ("r3_C","#C25A2A","s")]:
    ax.plot(x, monthly[field], marker=marker, ms=5, lw=2, color=color, label=field[:2]+"i1p1f1")
ax.set_ylabel("2 m temperature (°C)")
ax.legend(ncol=2, frameon=False, loc="upper right")
diff.bar(x, delta, width=.66, color="#237868")
diff.axhline(0, color="#344E58", lw=.8)
diff.set_ylabel("r3 − r2 (K)")
diff.set_xticks(x, monthly.index.strftime("%b"))
for panel in (ax,diff):
    panel.grid(axis="y", color="#DBE2E5", lw=.7)
    panel.set_axisbelow(True)
    panel.spines[["top","right","left"]].set_visible(False)
    panel.tick_params(length=0, pad=6)
fig.text(.075, .91, "Global air temperature in 2023", fontsize=19, weight="bold", color="#172F3D")
fig.text(.075, .85, "EERIE  ·  IFS-FESOM2-SR  ·  SSP2-4.5  ·  Two simulated members", fontsize=11)
fig.text(.075, .045, "DKRZ  ·  Monthly mean2t  ·  Area-weighted on the 0.25° grid  ·  12 months per member", fontsize=10)
plt.show()
