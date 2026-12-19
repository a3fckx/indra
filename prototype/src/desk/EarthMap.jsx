import React, { useMemo, useRef } from 'react'
import { InteractivePlot } from './InteractivePlot.jsx'

function raster({ files, dataset }) {
  const { height, width } = dataset.map
  const grid = () =>
    Array.from({ length: height }, () => Array(width).fill(null))
  const z = grid(),
    customdata = grid()
  for (const line of files['dataset.csv'].trimEnd().split('\n').slice(1)) {
    const [year, r, c, lat, lon, score] = line.split(',', 6)
    if (year !== dataset.start) continue
    z[r][c] = Number(score)
    customdata[r][c] = [lat, lon]
  }
  return { z, customdata }
}

function specFor(receipt, rows, coast, color, small) {
  const { map } = receipt
  const axis = {
    constrain: 'domain',
    showgrid: false,
    zeroline: false,
    showticklabels: false,
  }
  const km = (i) => ((i * map.step) / 1000).toFixed(2)
  return {
    data: [
      {
        type: 'heatmap',
        ...rows,
        hoverongaps: false,
        zmin: 0,
        colorscale: Array.from({ length: 6 }, (_, i) => [
          i / 5,
          color('stripe-' + (i + 1)),
        ]),
        colorbar: { thickness: 12, len: 0.88, tickformat: '.3f', nticks: 5 },
        hovertemplate:
          '%{customdata[0]}, %{customdata[1]}<br>Cosine distance %{z:.4f}<extra></extra>',
      },
      {
        type: 'scatter',
        mode: 'markers',
        x: [map.column],
        y: [map.row],
        marker: {
          symbol: 'circle-open',
          size: 11,
          line: { width: 2 },
          color: color('ink'),
        },
        hoverinfo: 'skip',
      },
    ],
    layout: {
      title: { text: receipt.title, x: 0.5, font: { size: small ? 13 : 16 } },
      dragmode: 'zoom',
      showlegend: false,
      autosize: true,
      uirevision: receipt.output,
      paper_bgcolor: color('ground-1'),
      plot_bgcolor: color('ground-2'),
      font: {
        family: color('font-sans'),
        color: color('ink'),
        size: small ? 11 : 12,
      },
      xaxis: {
        ...axis,
        range: [-0.5, map.width - 0.5],
        title: {
          text: km(map.width) + ' × ' + km(map.height) + ' km · North ↑',
        },
      },
      yaxis: { ...axis, range: [map.height - 0.5, -0.5], scaleanchor: 'x' },
      margin: { t: 48, b: 50, l: 12, r: 14 },
    },
  }
}

export function EarthMap({ record }) {
  const chart = useRef(null)
  const rows = useMemo(() => raster(record), [record])
  const { map, sha256: output, spec } = record.dataset
  const caption =
    'Cosine distance at 320 m resolution. The ring marks the selected cell.'
  return (
    <>
      <InteractivePlot
        receipt={{ title: spec.label, caption, output, map }}
        rows={rows}
        chart={chart}
        specFor={specFor}
      />
      <small>{caption} Hover or tap for coordinates. Drag to zoom.</small>
      <p>
        <small>
          Google and Google DeepMind · AlphaEarth Foundations via Taylor
          Geospatial ·{' '}
          <a
            href="https://source.coop/tge-labs/aef"
            target="_blank"
            rel="noreferrer"
          >
            CC BY 4.0
          </a>
        </small>
      </p>
    </>
  )
}
