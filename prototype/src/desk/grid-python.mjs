// Pure Python reproductions from the verified plotted values.
export function gridPython(r, interactive) {
  const { view, unit, years } = r.plan
  const field = view === 'profile' ? 'Latitude (°N)' : 'Year'
  const map = view === 'map',
    image = map || view === 'section',
    compare = years.length === 4
  const labels = JSON.stringify(r.labels)
  const pre = `table = np.atleast_2d(table).astype(float)
assert np.isfinite(table).all()
labels = ${labels}
`
  const mesh = `lat, x, z = table.T
xs, ys = np.unique(x), np.unique(lat)
values = np.full((len(ys), len(xs)), np.nan)
values[np.searchsorted(ys,lat), np.searchsorted(xs,x)] = z
${
  r.plan.field === 'tas'
    ? `# Sample nearest HEALPix longitudes within each band for display only.
west, east = ${JSON.stringify(r.plan.box.slice(0, 2))}
n = int(np.ceil(east-west))
xs = west + (np.arange(n)+0.5)*(east-west)/n
values = np.array([z[lat==y][np.abs(x[lat==y,None]-xs).argmin(axis=0)] for y in ys])`
    : ''
}
`
  if (!interactive)
    return (
      pre +
      `fig, ax = plt.subplots(figsize=(${map && r.plan.box[1] - r.plan.box[0] < 1.5 * (r.plan.box[3] - r.plan.box[2]) ? 7.2 : 10}, 6), layout="compressed")
` +
      (image
        ? mesh +
          `mesh = ax.pcolormesh(xs, ys, values, shading="nearest", cmap="${compare ? 'BrBG' : r.plan.field === 'tas' ? 'inferno' : 'YlGnBu'}"${compare ? ', vmin=-abs(z).max(), vmax=abs(z).max()' : ''})
${
  map
    ? `west, east, south, north = ${JSON.stringify(r.plan.box)}
if show_detail:
    for line in coast:
        ax.plot(*zip(*line), color="${r.plan.field === 'tas' ? 'white' : '#233F49'}", lw=0.75)
ax.set(xlim=(west, east), ylim=(south, north))
ax.set_aspect(1 / np.cos(np.deg2rad((north+south)/2)), adjustable="box")
`
    : ''
}
fig.colorbar(mesh, ax=ax, shrink=.82, pad=.03, label="${compare ? 'Later minus earlier' : r.plan.field === 'tas' ? 'Temperature' : 'Precipitation'} (${unit})")
ax.set(xlabel="${map ? 'Longitude (°E)' : 'Year'}", ylabel="Latitude (°N)")`
        : `${
            compare
              ? `np.testing.assert_allclose(table[:,2]-table[:,1], table[:,3], atol=1e-10)
if show_detail:
    ax.remove()
    ax, delta = fig.subplots(2, 1, sharex=True, height_ratios=[2, 1])
    delta.axhline(0, color="#71818A", lw=.8)
    delta.plot(table[:,0], table[:,3], color="#237868", lw=1.8)
    delta.set_ylabel("Change (${unit})")
`
              : ''
          }
for i, label in enumerate(labels):
    ax.plot(table[:,0], table[:,i+1], label=label, marker="." if len(table)<25 else None,
            color=["#18556B", "#C25A2A"][i], lw=2, ls="--" if i==0 and len(labels)>1 else "-")
fig.axes[-1].set_xlabel("${field}")
ax.set_ylabel("Precipitation (${unit})")
ax.legend(frameon=False)
ax.grid(axis="y",alpha=.2)`)
    )
  const plot = image
    ? mesh +
      `fig = go.Figure(go.Heatmap(x=xs, y=ys, z=values, colorscale="${compare ? 'RdBu_r' : map ? 'Viridis' : 'Blues'}", colorbar=dict(title="${unit}")${compare ? ', zmid=0' : ''}))
fig.update_xaxes(title="${map ? 'Longitude (°E)' : 'Year'}")
fig.update_yaxes(title="Latitude (°N)")`
    : `fig = make_subplots(rows=${compare ? 2 : 1}, cols=1, shared_xaxes=True)
for i, label in enumerate(labels):
    fig.add_scatter(x=table[:,0], y=table[:,i+1], name=label, mode="lines+markers" if len(table)<25 else "lines", row=1, col=1)
${
  compare
    ? `np.testing.assert_allclose(table[:,2]-table[:,1], table[:,3], atol=1e-10)
fig.add_scatter(x=table[:,0], y=table[:,3], name="Change", row=2, col=1)
fig.update_yaxes(title="Δ mm/day", row=2, col=1)`
    : ''
}
fig.update_xaxes(title="${field}", row=${compare ? 2 : 1}, col=1)
fig.update_yaxes(title="${unit}", row=1, col=1)`
  return (
    pre +
    plot +
    `
fig.update_layout(title=${JSON.stringify(r.title)}, template="plotly_white", height=560)`
  )
}

export function verifyPython(r, name) {
  return `"""Recompute the figure from the selected annual cells. Run with numpy==2.2.6."""
from pathlib import Path
import calendar, hashlib, json
import numpy as np

folder = Path(__file__).resolve().parent
record = json.loads((folder / 'run.json').read_text())
plan = record['plan']
bounds = plan['years']
periods = [bounds[i:i+2] for i in range(0,len(bounds),2)] if len(bounds)>1 else [bounds*2]
years = np.concatenate([np.arange(a,b+1) for a,b in periods])
days = np.array([365 + calendar.isleap(y) for y in years])
raw = (folder / 'annual.f64').read_bytes()
assert hashlib.sha256(raw).hexdigest() == "${r.inputDigest}"
# Rows 0–2 are latitude, longitude and quadrature weight. Remaining rows
# hold each year's per-cell rate (mm/day) or temperature in the plotted unit.
array = np.frombuffer(raw,dtype='<f8').reshape(3+len(years),-1)
lat, lon, weights = array[:3]
fields = array[3:]
west, east, south, north = plan['box']
assert np.all((lat>=south)&(lat<=north)&(lon>=west)&(lon<=east))
means = np.average(fields,axis=1,weights=weights)
averages = []
for a,b in periods:
    keep = (years>=a)&(years<=b)
    averages.append(np.average(fields[keep],axis=0,weights=days[keep]))
np.testing.assert_allclose(np.average(averages,axis=1,weights=weights),
                           record['means'],atol=1e-10,rtol=0)
def profile(values):
    return np.array([values[lat==y].mean() for y in np.unique(lat)])

view = plan['view']
if view == 'series':
    table = np.column_stack([years,means])
elif view == 'map':
    z = averages[0] if len(averages)==1 else averages[1]-averages[0]
    table = np.column_stack([lat,lon,z])[np.lexsort((lon,lat))]
elif view == 'section':
    table = np.vstack([np.column_stack([np.unique(lat),np.full(len(np.unique(lat)),y),profile(g)])
                       for y,g in zip(years,fields)])
else:
    profiles = [profile(g) for g in averages]
    if len(profiles)==2:
        profiles.append(profiles[1]-profiles[0])
    table = np.column_stack([np.unique(lat), *profiles])
saved = np.loadtxt(folder / "${name}.csv",delimiter=",",skiprows=1,ndmin=2)
np.testing.assert_allclose(table,saved,atol=1e-10,rtol=0)
print("Verified",len(table),"rows and all period means",record['means'],plan['unit'])
`
}
