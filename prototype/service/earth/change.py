"""Annual AlphaEarth embedding change, using the saved Source Cooperative CSV.
The AlphaEarth Foundations Satellite Embedding dataset is produced by Google and Google DeepMind.
CC BY 4.0 via Taylor Geospatial. Cropped and reoriented to north-up, 320 m overview.
"""
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt

# The exported dataset.csv keeps the original quantized vectors.
cells = pd.read_csv("dataset.csv")
years = sorted(cells.year.unique())
assert len(years) == 2
fields = [f"A{i:02d}" for i in range(64)]
keys = ["row", "column", "latitude", "longitude"]
early, late = [cells[cells.year == year].set_index(keys).sort_index() for year in years]
assert early.index.is_unique and early.index.equals(late.index)

def vectors(frame):
    q = frame[fields].to_numpy(dtype=float)
    assert np.isfinite(q).all() and np.abs(q).max() <= 127
    v = np.sign(q) * (q / 127.5) ** 2
    norms = np.linalg.norm(v, axis=1, keepdims=True)
    assert (norms > 0).all()
    return v / norms

score = 1 - np.clip(np.sum(vectors(early) * vectors(late), axis=1), -1, 1)
for frame in (early, late):
    np.testing.assert_allclose(score, frame.cosine_distance, rtol=0, atol=1e-10)
result = early.index.to_frame(index=False)
result["distance"] = score
peak = result.iloc[np.argmax(score)]
grid = np.full((HEIGHT, WIDTH), np.nan)
grid[result.row, result.column] = score

fig, ax = plt.subplots(figsize=(7.2, 5.6), layout="constrained")
image = ax.imshow(grid, origin="upper", interpolation="nearest", cmap="magma",
                  vmin=0, vmax=max(float(score.max()), 1e-8))
ax.set_title(f"AlphaEarth · {years[0]} to {years[1]}", loc="left", pad=14)
ax.set_xlabel("Column east · 320 m per cell")
ax.set_ylabel("Row south · north is up")
fig.colorbar(image, ax=ax, shrink=0.82, label="Cosine distance")
fig.supxlabel("The AlphaEarth Foundations Satellite Embedding dataset is produced by Google and Google DeepMind.\n"
              "CC BY 4.0 · via Taylor Geospatial · source.coop/tge-labs/aef", fontsize=8)
print(f"Median embedding change was {np.median(score):.4f} across {len(result):,} paired cells ({years[0]} to {years[1]}).")
print(f"Maximum cosine distance {peak.distance:.4f} at {peak.latitude:.5f}, {peak.longitude:.5f}.")
print("Each cell covers 320 m × 320 m. Differences flag places to inspect and cannot establish a cause or land-cover class.")
