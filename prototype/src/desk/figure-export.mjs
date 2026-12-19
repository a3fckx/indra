import { scoped } from '../scope.mjs'
import { verifyPython } from './grid-python.mjs'
import { gridPython } from './grid-python.mjs'
// The generated code uses public computed rows and their provenance. Local
// edits only enter the user's script download, never a project or model request.
export function savedPlots(turns, requested) {
  const plots = new Map()
  let selected
  for (const t of turns) {
    if (t.state !== 'COMPLETE' || !t.figure?.output) continue
    // Reopening a duplicate (for example a paper draft) preserves its source chat.
    if (t.id === requested) selected = t
    plots.delete(t.figure.output)
    plots.set(t.figure.output, t)
  }
  if (selected) plots.set(selected.figure.output, selected)
  const items = [...plots.values()].reverse()
  return { items, turn: requested ? selected : items[0] }
}

export function csv(columns, rows) {
  return [columns, ...rows].map((row) => row.join(',')).join('\n') + '\n'
}

export function paperText(r) {
  return [
    '# ' + r.title,
    '## Methods',
    r.methods,
    '## Results',
    r.finding,
    '## Figure 1',
    r.caption,
    '## Limitations',
    r.limit,
    '## Data',
    r.provenance.source,
    r.provenance.url,
    ...r.provenance.ids,
    'Plan SHA-256 ' + r.digest,
    'Output SHA-256 ' + r.output,
  ].join('\n\n')
}

// The same matplotlib drawing code runs in a plain script and in the optional
// marimo export. Keep the table outside the script so the Data tab stays readable.
export const plotName = (r) =>
  'indra-' + r.plan.kind + '-' + r.output.slice(0, 10)

function drawing(r) {
  if (r.plan.kind === 'grid') return gridPython(r, false)
  const rain = r.plan.kind === 'rain'
  if (r.plan.kind === 'gems')
    return `temperature, area = table.T
fig = plt.figure(figsize=(10, 6), layout="constrained")
x = np.arange(1, len(area) + 1)
if show_detail:
    ax, bottom = fig.subplots(2, 1, sharex=True, height_ratios=[2, 1])
    bottom.plot(x, area, color="#1E6B57")
    bottom.set_ylabel("Area above 300 K (%)")
else:
    ax = fig.subplots()
ax.plot(x, temperature, color="#264F6E")
ax.set_ylabel("Temperature (${r.plan.unit})")
fig.axes[-1].set_xlabel("Day of year")`
  if (r.plan.kind === 'map')
    return `# Equal-area HEALPix cells. Latitude bands approximate their edges for display.
lat, lon, temperature = table.T
assert temperature.size == 12288 and np.isfinite(table).all()
print("Global mean", temperature.mean(), "${r.plan.unit}")

fig, ax = plt.subplots(figsize=(10, 6), layout="constrained")
centers = np.unique(lat)
edges = np.r_[-90, (centers[1:] + centers[:-1]) / 2, 90]
for i, center in enumerate(centers):
    band = lat == center
    x = lon[band]
    step = 360 / len(x)
    bounds = np.r_[x[0] - step, x, x[-1] + step, x[-1] + 2 * step] - step / 2
    values = np.pad(temperature[band], 1, mode="wrap")
    mesh = ax.pcolormesh(
        bounds, edges[i:i+2], values[None, :], cmap="inferno",
        vmin=temperature.min(), vmax=temperature.max(), rasterized=True,
    )
if show_detail:
    for line in coast:
        ax.plot(*zip(*line), color="white", linewidth=0.45)
ax.set(xlim=(-180, 180), ylim=(-90, 90), xlabel="Longitude (°E)", ylabel="Latitude (°N)")
fig.colorbar(mesh, ax=ax, label="2 m temperature (${r.plan.unit})", shrink=0.8)`
  const axis = rain
    ? `latitude, earlier, later, change = table.T
x = latitude`
    : `r2, r3, change = table.T
x = np.arange(1, 13)`
  const [a, b] = rain ? ['earlier', 'later'] : ['r2', 'r3']
  return `${axis}
assert len(x) == ${rain ? 94 : 12} and np.isfinite(table).all()
np.testing.assert_allclose(${b} - ${a}, change, atol=1e-12, rtol=1e-12)

fig = plt.figure(figsize=(10, 6), layout="constrained")
if show_detail:
    ax, delta = fig.subplots(2, 1, sharex=True, height_ratios=[2, 1])
    delta.axhline(0, color="0.4", lw=0.7)
    delta.plot(x, change, color="#1E6B57")
    for sign, color in [(1, "#237868"), (-1, "#C25A2A")]:
        delta.fill_between(x, change, 0, where=sign*change>=0, interpolate=True, color=color, alpha=0.22)
    delta.set_ylabel("${rain ? 'Later − earlier\\n(mm/day)' : 'r3 − r2 (K)'}")
else:
    ax = fig.subplots()

ax.plot(x, ${a}, color="#18556B", lw=2, ls="--", label=${JSON.stringify(r.labels[0])})
ax.plot(x, ${b}, color="#C25A2A", lw=2, label=${JSON.stringify(r.labels[1])})
ax.set_ylabel("${rain ? 'Precipitation' : 'Temperature'} (${r.plan.unit})")
ax.margins(y=0.18)
ax.legend(frameon=False, ncol=2, loc="upper left")
for panel in fig.axes:
    panel.grid(axis="y", alpha=0.2)
    panel.spines[["top", "right"]].set_visible(False)
${
  rain
    ? `ax.set_ylim(bottom=0)
ax.set_xlim(-90, 90)
ticks = ["90°S", "60°S", "30°S", "0°", "30°N", "60°N", "90°N"]
fig.axes[-1].set_xticks(range(-90, 91, 30), ticks)
fig.axes[-1].set_xlabel("Latitude")`
    : `months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
fig.axes[-1].set_xticks(x, months)
fig.axes[-1].set_xlabel("Month")`
}`
}

function plotBody(r) {
  const source = {
    grid: r.plan.field === 'tas' ? 'ERA5' : 'NCEP/NCAR',
    gems: 'DKRZ',
    map: 'ERA5',
    rain: 'NCEP/NCAR',
    icon: 'ICON SSP2-4.5',
  }[r.plan.kind]
  return `${drawing(r)}

title = ${JSON.stringify(r.plan.kind === 'grid' ? r.title : source + '  ·  ' + r.title)}
source = ${JSON.stringify(r.provenance.source)}${r.plan.kind === 'map' || r.plan.view === 'map' ? '\nif show_detail:\n    source += "    •    Natural Earth"' : ''}
for panel in fig.axes:
    if panel.get_label() == "<colorbar>":
        continue
    panel.spines[["top", "right", "left"]].set_visible(False)
    panel.spines["bottom"].set_color("#A9B8BE")
    panel.tick_params(length=0, pad=6, colors="#3E505B")
    if panel.lines and len(panel.lines) < 8:
        panel.set_axisbelow(True)
        panel.grid(axis="y", color="#DCE4E7", linewidth=0.7, alpha=1)
fig.suptitle(title, fontsize=15 if len(title)<62 else 12, weight="bold", x=0.025, ha="left", color="#172F3D")
fig.supxlabel(source, fontsize=10, color="#425965")`
}

function interactiveBody(r) {
  if (r.plan.kind === 'grid') return gridPython(r, true)
  const { kind, unit } = r.plan
  const rain = kind === 'rain',
    daily = kind === 'gems',
    map = kind === 'map'
  const plot = map
    ? `# Display one-degree longitude samples. Statistics use the original cells.
lat, lon, temperature = table.T
assert len(lat) == 12288 and np.isfinite(table).all()
centers = np.unique(lat)
x = np.arange(-179.5, 180)
values = []
for y in centers:
    band = lat == y
    n = band.sum()
    indices = np.floor((x - lon[band][0]) * n / 360 + 0.5).astype(int) % n
    values.append(temperature[band][indices].tolist())

fig = go.Figure(go.Heatmap(
    x=x.tolist(), y=centers.tolist(), z=values,
    zmin=${unit === 'K' ? 213.15 : -60}, zmax=${unit === 'K' ? 309.15 : 36},
    colorscale=["#1F4A66","#5F8FAD","#C9D9E0","#EED2BF","#CF7A5A","#9A3323"],
    colorbar=dict(title="${unit}"), hovertemplate="%{z:.3f} ${unit}<extra></extra>",
))
if show_detail:
    paths = [point for line in coast for point in line + [[None, None]]]
    fig.add_scatter(x=[p[0] for p in paths], y=[p[1] for p in paths],
                    mode="lines", line=dict(width=0.7, color="#2A2A28"),
                    hoverinfo="skip", showlegend=False)
fig.update_xaxes(title="Longitude (°E)", range=[-180, 180])
fig.update_yaxes(title="Latitude (°N)", range=[-90, 90])
print("Global mean", temperature.mean(), "${unit}")`
    : `${rain ? 'x, earlier, later, change = table.T' : daily ? 'temperature, area = table.T' : 'r2, r3, change = table.T'}
assert len(x) == ${rain ? 94 : daily ? (r.plan.years[0] === 2024 ? 366 : 365) : 12} and np.isfinite(table).all()
${daily ? 'assert np.all((0 <= area) & (area <= 100))' : 'np.testing.assert_allclose(' + (rain ? 'later - earlier' : 'r3 - r2') + ', change, atol=1e-12, rtol=1e-12)'}

fig = make_subplots(
    rows=2 if show_detail else 1, cols=1, shared_xaxes=True,
    row_heights=[2, 1] if show_detail else [1], vertical_spacing=0.08,
)
style = "${kind === 'icon' ? 'lines+markers' : 'lines'}"
fig.add_scatter(x=x, y=${rain ? 'earlier' : daily ? 'temperature' : 'r2'}, mode=style,
                name=${JSON.stringify(r.labels[0])}, line=dict(color="#264F6E", dash="${daily ? 'solid' : 'dash'}"), row=1, col=1)
${
  daily
    ? ''
    : `fig.add_scatter(x=x, y=${rain ? 'later' : 'r3'}, mode=style,
                name=${JSON.stringify(r.labels[1])}, line=dict(color="#A93C2A"), row=1, col=1)
`
}fig.update_yaxes(title="${rain ? 'Precipitation' : 'Temperature'} (${unit})", row=1, col=1${rain ? ', rangemode="tozero"' : ''})
if show_detail:
    fig.add_scatter(x=x, y=${daily ? 'area' : 'change'}, mode=style, name="${daily ? 'Area above 300 K' : rain ? 'Later − earlier' : 'r3 − r2'}",
                    line=dict(color="#1E6B57"), row=2, col=1)
    fig.update_yaxes(title="${daily ? 'Area (%)' : rain ? 'Δ mm/day' : 'Δ K'}", rangemode="tozero", row=2, col=1)
fig.update_xaxes(title="${rain ? 'Latitude (°N)' : 'Time'}", row=2 if show_detail else 1, col=1)
fig.update_layout(hovermode="x unified")`
  return `${plot}
fig.update_layout(
    title=${JSON.stringify(r.title)}, template="plotly_white", height=560,
    legend=dict(orientation="h", y=1.02, yanchor="bottom"), margin=dict(b=100, t=100),
)
fig.add_annotation(
    text=${JSON.stringify(r.provenance.source + (map ? ' · Natural Earth' : '') + ' · Indra ' + r.output.slice(0, 12))},
    x=0.5, y=0, yshift=-84, xref="paper", yref="paper", showarrow=False,
)`
}

export function plotPython(r) {
  const name = plotName(r)
  const { kind } = r.plan,
    map = kind === 'map',
    dates = kind === 'icon' || kind === 'gems'
  return `# ${r.title}
# ${r.provenance.source}
from pathlib import Path
import csv
${map ? 'import json\n' : ''}import numpy as np
import plotly.graph_objects as go
${map ? '' : 'from plotly.subplots import make_subplots\n'}
folder = Path(__file__).resolve().parent if "__file__" in globals() else Path.cwd()
with (folder / "${name}.csv").open(encoding="utf-8", newline="") as f:
    reader = csv.reader(f)
    assert next(reader) == ${JSON.stringify(r.columns)}
    rows = list(reader)

${dates ? 'x = [row[0] for row in rows]\ntable = np.asarray([row[1:] for row in rows], dtype=float)' : 'table = np.asarray(rows, dtype=float)'}
${map ? 'coast = json.loads((folder / "coast.json").read_text(encoding="utf-8"))\n' : ''}show_detail = True

${interactiveBody(r)}

# The HTML includes Plotly and all plotted values. It works offline.
fig.write_html(folder / "${name}.html", include_plotlyjs=True, auto_open=False)
`
}

export function printPython(r) {
  const map = r.plan.kind === 'map' || r.plan.view === 'map'
  const name = plotName(r)
  return `# ${r.title}
# ${r.provenance.source}
from pathlib import Path
${map ? 'import json\n' : ''}import matplotlib.pyplot as plt
import numpy as np

folder = Path(__file__).resolve().parent if "__file__" in globals() else Path.cwd()
# ${r.columns.join(', ')}
table = np.loadtxt(
    folder / "${name}.csv", delimiter=",", skiprows=1${r.plan.kind === 'gems' ? ',\n    usecols=(1, 2),' : r.plan.kind === 'icon' ? ',\n    usecols=(1, 2, 3),  # The first column is the month.' : ','}
)
${map ? 'coast = json.loads((folder / "coast.json").read_text(encoding="utf-8"))\n' : ''}show_detail = True  # ${map ? 'Draw coastlines' : 'Show the difference panel'}

${plotBody(r)}

fig.savefig(folder / "${name}.pdf", dpi=300)
plt.show()
`
}

export async function plotBundle(r, rows, coast, code = plotPython(r)) {
  const { zipSync, strToU8 } = await import('fflate')
  const name = plotName(r)
  const files = {
    [name + '.py']: strToU8(code),
    [name + '.csv']: strToU8(csv(r.columns, rows)),
    'run.json': strToU8(JSON.stringify(r, null, 2)),
    'requirements.txt': strToU8(
      (code.includes('import plotly') ? 'plotly==7.2.0\n' : '') +
        'matplotlib==3.10.3\nnumpy==2.2.6\n',
    ),
    'print_figure.py': strToU8(printPython(r)),
  }
  if (r.plan.kind === 'map' || r.plan.view === 'map')
    files['coast.json'] = strToU8(JSON.stringify(coast))
  if (r.plan.kind === 'grid' && r.inputDigest) {
    const res = await fetch(scoped('/grid-input/' + r.output))
    if (!res.ok) throw Error('Grid inputs unavailable')
    const bytes = new Uint8Array(await res.arrayBuffer())
    const digest = await crypto.subtle.digest('SHA-256', bytes)
    if (
      Array.from(new Uint8Array(digest), (v) =>
        v.toString(16).padStart(2, '0'),
      ).join('') !== r.inputDigest
    )
      throw Error('Grid hash mismatch')
    files['annual.f64'] = bytes
    files['verify.py'] = strToU8(verifyPython(r, name))
  }
  return zipSync(files)
}

export function notebook(r, rows, coast) {
  const map = r.plan.kind === 'map' || r.plan.view === 'map'
  const payload = JSON.stringify({ receipt: r, rows, coast: map ? coast : [] })
  return `# /// script
# requires-python = ">=3.11"
# dependencies = ["marimo==0.20.4", "plotly==7.2.0", "matplotlib==3.10.3", "numpy==2.2.6"]
# ///
import marimo

__generated_with = "0.20.4"
app = marimo.App(width="medium")


@app.cell
def _():
    import io
    import json
    import marimo as mo
    import matplotlib.pyplot as plt
    import numpy as np
    import plotly.graph_objects as go
    from plotly.subplots import make_subplots
    return go, io, json, make_subplots, mo, np, plt


@app.cell
def _(json):
    # The exact plotted rows, source hashes and registered analysis plan.
    packet = json.loads(${JSON.stringify(payload)})
    receipt = packet["receipt"]
    rows = packet["rows"]
    return packet, receipt, rows


@app.cell
def _(mo, receipt):
    mo.md("# " + receipt["title"] + "\\n\\n" + receipt["methods"])
    return


@app.cell
def _(mo):
    detail = mo.ui.checkbox(value=True, label="${map ? 'Show coastlines' : r.plan.kind === 'gems' ? 'Show area above 300 K' : 'Show difference panel'}")
    detail
    return (detail,)


@app.cell
def _(detail, go, make_subplots, np, packet, rows):
    def _interactive():
        table = np.asarray(${['icon', 'gems'].includes(r.plan.kind) ? '[row[1:] for row in rows]' : 'rows'})
        x = [row[0] for row in rows]
        show_detail = detail.value
        coast = packet["coast"]
        ${interactiveBody(r).replaceAll('\n', '\n        ').replaceAll('        \n', '\n')}
        return fig
    _interactive()
    return


@app.cell
def _(detail, io, np, packet, plt, rows):
    def _draw():
        table = np.asarray(${['icon', 'gems'].includes(r.plan.kind) ? '[row[1:] for row in rows]' : 'rows'})
        show_detail = detail.value
        coast = packet["coast"]
        ${plotBody(r).replaceAll('\n', '\n        ').replaceAll('        \n', '\n')}
        return fig
    _fig = _draw()
    pdf = io.BytesIO()
    _fig.savefig(pdf, format="pdf", dpi=300)
    plt.close(_fig)
    return (pdf,)


@app.cell
def _(mo, receipt):
    methods = mo.ui.text_area(value=receipt["methods"], label="Methods", rows=4, full_width=True)
    results = mo.ui.text_area(value=receipt["finding"], label="Results", rows=3, full_width=True)
    caption = mo.ui.text_area(value=receipt["caption"], label="Figure 1 caption", rows=3, full_width=True)
    limits = mo.ui.text_area(value=receipt["limit"], label="Limitations", rows=3, full_width=True)
    mo.vstack([
        mo.md("## Edit the paper draft"),
        methods, results, caption, limits,
        mo.md("The run record covers the original rows. Check your edits against the figure before sharing."),
    ])
    return caption, limits, methods, results


@app.cell
def _(caption, detail, limits, methods, mo, pdf, receipt, results):
    _source = receipt["provenance"]
    draft = "\\n\\n".join([
        "# " + receipt["title"], "## Methods", methods.value,
        "## Results", results.value, "## Figure 1", "[View figure](figure.pdf)",
        caption.value, "## Limitations", limits.value, "## Data",
        _source["source"], _source["url"], *_source["ids"],
        "Plan SHA-256 " + receipt["digest"], "Output SHA-256 " + receipt["output"],
    ])
    mo.vstack([
        mo.md("Data source · " + _source["url"] if detail.value else
              "**Check the caption.** You hid part of the original figure."),
        mo.hstack([
            mo.download(pdf.getvalue(), filename="figure.pdf", label="Download figure PDF"),
            mo.download(draft.encode("utf-8"), filename="draft.md", label="Download edited draft"),
        ], justify="start"),
    ])
    return (draft,)


if __name__ == "__main__":
    app.run()
`
}
