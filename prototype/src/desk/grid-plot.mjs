// Sample staggered HEALPix bands for display only. Calculations use original cells.
export function gridPlot(r, rows, coast, color, small, layout, axis) {
  const { view, unit, years, box, field } = r.plan
  const profile = view === 'profile',
    compare = years.length === 4
  layout.title = undefined
  layout.margin.t = compare && profile ? 48 : 22
  layout.margin.b = 70
  layout.showlegend = compare && profile
  const x = rows.map((row) => row[0])
  if (view === 'series' || profile) {
    layout.hovermode = 'x unified'
    layout.xaxis = {
      ...axis,
      ticksuffix: profile ? '°' : '',
      tickformat: profile ? '.1f' : 'd',
      ...(profile
        ? { title: { text: 'Latitude (°N)' } }
        : { dtick: Math.max(1, Math.ceil(rows.length / (small ? 5 : 12))) }),
    }
    layout.yaxis = {
      ...axis,
      title: { text: unit },
      rangemode: profile ? 'tozero' : 'normal',
    }
    const trace = (i, token, name) => ({
      type: 'scatter',
      mode: rows.length < 25 ? 'lines+markers' : 'lines',
      x,
      y: rows.map((row) => row[i]),
      name,
      line: {
        width: 2.5,
        color: color(token),
        dash: compare && i === 1 ? 'dash' : 'solid',
      },
      marker: { size: 7 },
      hovertemplate: name + ' · %{y:.3f} ' + unit + '<extra></extra>',
    })
    const data = [trace(1, 'ai', r.labels[0])]
    if (compare) {
      layout.legend = { orientation: 'h', y: 1.04, yanchor: 'bottom' }
      layout.yaxis.domain = [0.4, 1]
      layout.xaxis.anchor = 'y2'
      layout.yaxis2 = {
        ...axis,
        domain: [0, 0.27],
        rangemode: 'tozero',
        title: { text: 'Δ ' + unit },
      }
      data.push(trace(2, 'heat', r.labels[1]), {
        ...trace(3, 'fern', 'Change'),
        yaxis: 'y2',
        showlegend: false,
      })
    } else if (!profile) {
      layout.shapes = [
        {
          type: 'line',
          xref: 'paper',
          x0: 0,
          x1: 1,
          y0: r.means[0],
          y1: r.means[0],
          line: { color: color('ink-faint'), width: 1, dash: 'dot' },
        },
      ]
      layout.annotations.push({
        text: 'Mean ' + r.means[0].toFixed(3),
        xref: 'paper',
        x: 1,
        y: r.means[0],
        yanchor: 'bottom',
        bgcolor: color('ground-1'),
        showarrow: false,
      })
    }
    return { data, layout }
  }
  const map = view === 'map'
  layout.xaxis = {
    ...axis,
    showgrid: false,
    ...(map
      ? { ticksuffix: '°', range: box.slice(0, 2) }
      : {
          tickformat: 'd',
          dtick: Math.max(
            1,
            Math.ceil((years[1] - years[0] + 1) / (small ? 5 : 10)),
          ),
        }),
  }
  layout.yaxis = {
    ...axis,
    ticksuffix: '°',
    showgrid: false,
    ...(map ? { range: box.slice(2) } : { title: { text: 'Latitude (°N)' } }),
  }
  const max = Math.max(...rows.map((row) => Math.abs(row[2])))
  const scale =
    compare || field === 'tas'
      ? ['stripe-1', 'stripe-2', 'stripe-3', 'stripe-4', 'stripe-5', 'stripe-6']
      : ['stripe-3', 'stripe-2', 'stripe-1']
  const data = [
    {
      type: 'heatmap',
      x: rows.map((row) => row[1]),
      y: x,
      z: rows.map((row) => row[2]),
      hoverongaps: false,
      ...(compare ? { zmin: -max, zmax: max } : {}),
      colorscale: scale.map((v, i) => [i / (scale.length - 1), color(v)]),
      colorbar: {
        title: { text: unit },
        thickness: 12,
        outlinewidth: 0,
        tickfont: { size: 11 },
      },
      hovertemplate:
        (map ? 'Longitude %{x:.2f}°' : 'Year %{x}') +
        ' · Latitude %{y:.2f}°<br>%{z:.3f} ' +
        unit +
        '<extra></extra>',
    },
  ]
  if (map) {
    layout.yaxis.scaleanchor = 'x'
    layout.yaxis.constrain = 'domain'
    layout.xaxis.constrain = 'domain'
    if (field === 'tas') {
      const bands = new Map()
      for (const row of rows) {
        if (!bands.has(row[0])) bands.set(row[0], [])
        bands.get(row[0]).push(row)
      }
      const n = Math.ceil(box[1] - box[0])
      const lons = Array.from(
        { length: n },
        (_, i) => box[0] + ((i + 0.5) * (box[1] - box[0])) / n,
      )
      data[0].x = lons
      data[0].y = [...bands.keys()]
      data[0].z = [...bands.values()].map((band) =>
        lons.map((x) => {
          const near = band.reduce((a, b) =>
            Math.abs(a[1] - x) <= Math.abs(b[1] - x) ? a : b,
          )
          return near[2]
        }),
      )
    }
    const lines = coast.flatMap((line) => [...line, [null, null]])
    data.push({
      type: 'scatter',
      mode: 'lines',
      x: lines.map((p) => p[0]),
      y: lines.map((p) => p[1]),
      line: { width: 1, color: color('ink') },
      hoverinfo: 'skip',
    })
  }
  return { data, layout }
}
