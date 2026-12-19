import { gridPlot } from './grid-plot.mjs'
// Rows are already checked by the host. Never average a display raster.
export function mapGrid(rows) {
  const bands = new Map()
  for (const row of rows) {
    if (!bands.has(row[0])) bands.set(row[0], [])
    bands.get(row[0]).push(row)
  }
  const x = Array.from({ length: 360 }, (_, i) => i - 179.5)
  const y = [...bands.keys()]
  const z = [...bands.values()].map((band) =>
    x.map((lon) => {
      const i = Math.round(((lon - band[0][1]) * band.length) / 360)
      return band[(i + band.length) % band.length][2]
    }),
  )
  return { x, y, z }
}

export function plotSpec(r, rows, coast, color, small) {
  const { kind, unit } = r.plan
  const map = kind === 'map',
    rain = kind === 'rain',
    daily = kind === 'gems'
  const font = {
    color: color('ink'),
    family: color('font-sans'),
    size: small ? 11 : 13,
  }
  const axis = {
    automargin: true,
    gridcolor: color('line'),
    zerolinecolor: color('ink-faint'),
  }
  const source = r.provenance.source + (map ? ' · Natural Earth' : '')
  const layout = {
    autosize: true,
    paper_bgcolor: color('ground-1'),
    plot_bgcolor: color('ground-1'),
    font,
    title: { text: r.title, font: { size: small ? 13 : 18 }, x: 0.5 },
    margin: {
      l: small ? 42 : 62,
      r: small ? 12 : 25,
      t: map ? 56 : 84,
      b: rain ? 94 : 68,
    },
    dragmode: 'zoom',
    uirevision: r.output,
    hoverlabel: { namelength: -1 },
    showlegend: !map,
    annotations: [
      {
        text: source,
        xref: 'paper',
        yref: 'paper',
        x: 0.5,
        y: 0,
        yshift: rain ? -84 : -56,
        showarrow: false,
        font: { size: 11, color: color('ink-muted') },
      },
    ],
  }
  if (kind === 'grid')
    return gridPlot(r, rows, coast, color, small, layout, axis)
  if (map) {
    layout.xaxis = {
      ...axis,
      range: [-180, 180],
      dtick: small ? 90 : 60,
      ticksuffix: '°',
      showgrid: false,
    }
    layout.yaxis = {
      ...axis,
      range: [-90, 90],
      dtick: 30,
      ticksuffix: '°',
      showgrid: false,
    }
    const coords = coast.flatMap((segment) => [...segment, [null, null]])
    const offset = unit === 'K' ? 273.15 : 0
    return {
      layout,
      data: [
        {
          type: 'heatmap',
          ...mapGrid(rows),
          zmin: -60 + offset,
          zmax: 36 + offset,
          colorscale: Array.from({ length: 6 }, (_, i) => [
            i / 5,
            color('stripe-' + (i + 1)),
          ]),
          colorbar: {
            thickness: small ? 9 : 13,
            title: { text: unit },
            tickfont: { size: 11 },
            outlinewidth: 0,
          },
          hovertemplate:
            'Latitude %{y:.2f}° · Longitude %{x:.1f}°<br>%{z:.3f} ' +
            unit +
            '<extra></extra>',
        },
        {
          type: 'scatter',
          mode: 'lines',
          x: coords.map((p) => p[0]),
          y: coords.map((p) => p[1]),
          line: { color: color('sumi'), width: 0.7 },
          hoverinfo: 'skip',
        },
      ],
    }
  }
  const x = rows.map((row) => (kind === 'icon' ? row[0] + '-01' : row[0]))
  const xaxis = rain
    ? {
        ticksuffix: '°',
        dtick: small ? 60 : 30,
        range: [-90, 90],
        hoverformat: '.2f',
      }
    : {
        type: 'date',
        tickformat: '%b',
        hoverformat: daily ? '%d %b %Y' : '%b %Y',
        dtick: small ? 'M3' : daily ? 'M2' : 'M1',
      }
  Object.assign(layout, {
    hovermode: 'x unified',
    legend: {
      orientation: 'h',
      x: 0,
      y: 1.04,
      yanchor: 'bottom',
      font: { size: small ? 11 : 13 },
    },
    xaxis: {
      ...axis,
      ...xaxis,
      anchor: 'y2',
      title: { text: rain ? 'Latitude (°N)' : '' },
    },
    yaxis: {
      ...axis,
      domain: [0.4, 1],
      title: { text: small || rain ? unit : 'Temperature (' + unit + ')' },
      rangemode: rain ? 'tozero' : 'normal',
    },
    yaxis2: {
      ...axis,
      domain: [0, 0.29],
      title: { text: daily ? 'Area (%)' : rain ? 'Δ mm/day' : 'Δ K' },
      rangemode: 'tozero',
    },
  })
  function line(col, name, token, target, dash, suffix) {
    return {
      type: 'scatter',
      mode: kind === 'icon' ? 'lines+markers' : 'lines',
      x,
      y: rows.map((row) => row[col]),
      yaxis: target,
      name,
      line: { color: color(token), dash, width: 2 },
      hovertemplate: name + ' · %{y:.3f} ' + suffix + '<extra></extra>',
    }
  }
  const data = [line(1, r.labels[0], 'ai', 'y', daily ? 'solid' : 'dash', unit)]
  if (!daily) data.push(line(2, r.labels[1], 'heat', 'y', 'solid', unit))
  data.push({
    ...line(
      daily ? 2 : 3,
      daily ? r.labels[1] : rain ? 'Later − earlier' : 'r3 − r2',
      'fern',
      'y2',
      'solid',
      daily ? '%' : rain ? 'mm/day' : 'K',
    ),
    showlegend: daily,
  })
  return { data, layout }
}
