import React, { useState, useRef } from 'react'
import { useArtifact, VisualNotes } from './PythonCell.jsx'
import { Code2 } from 'lucide-react'
import { ResultFrame } from './Widgets.jsx'
import { usePlotRows } from './usePlotRows.mjs'
import { download } from './download.mjs'
import {
  csv,
  plotName,
  paperText,
  plotBundle,
  plotPython,
  printPython,
} from './figure-export.mjs'
import { InteractivePlot } from './InteractivePlot.jsx'
import coast from './coast.json'
import './figure.css'

const round = (x) => Math.round(x * 100) / 100
const lat = (v) => Math.abs(v) + '°' + (v === 0 ? '' : v < 0 ? 'S' : 'N')

export function ClimateFigure({ turn, navigate, inNotebook }) {
  const [packError, setError] = useState('')
  const r = turn.figure,
    ref = useRef(null),
    [index, choose] = useState(null)
  const { rows, error } = usePlotRows(turn)
  const artifact = useArtifact(turn)
  const record = artifact.data?.pythonArtifact
  const png = record?.images[0]
  const [interactive, toggle] = useState(false)
  const displayPNG = png && !interactive
  const code = record?.code ?? (r.render ? printPython(r) : plotPython(r))
  if (error) return <p role="alert">{error}</p>
  // Reserve the plot before the async rows arrive so following the conversation
  // stays anchored to the answer even when several old figures load together.
  if (!rows || (r.render && !record && !artifact.error))
    return (
      <div
        className="dk-figure"
        role="status"
        aria-label="Checking saved figure"
      >
        <div className="dk-plotly" />
      </div>
    )
  const map = r.plan.kind === 'map',
    daily = r.plan.kind === 'gems',
    rain = r.plan.kind === 'rain'
  const i = index ?? Math.floor(rows.length / 2),
    row = rows[i]
  const name = plotName(r)
  const files = {
    ...(displayPNG
      ? {}
      : {
          SVG: () =>
            ref.current?.plotly.downloadImage(ref.current.el, {
              filename: name,
              format: 'svg',
              width: 1050,
              height: 680,
            }),
        }),
    CSV: () => download(name + '.csv', csv(r.columns, rows), 'text/csv'),
    'Paper draft': () => download(name + '.md', paperText(r), 'text/markdown'),
    'Run record': () =>
      download(name + '.json', JSON.stringify(r, null, 2), 'application/json'),
  }
  return (
    <ResultFrame
      title={inNotebook ? r.provenance.source : r.title}
      label="climate figure"
    >
      <div className="dk-figure" data-id={r.output}>
        {artifact.error && (
          <p role="status">
            Python output unavailable. Showing the checked data interactively.
          </p>
        )}
        {displayPNG && <VisualNotes record={record} />}
        {displayPNG ? (
          <div className="dk-python-result">
            <img alt={r.title} src={'data:image/png;base64,' + png} />
          </div>
        ) : (
          <InteractivePlot receipt={r} rows={rows} chart={ref} />
        )}
        <div className="dk-plot-links">
          <button
            type="button"
            className="dk-link"
            onClick={() => navigate('desk/data/' + turn.id)}
          >
            <Code2 /> View code
          </button>
          {png && (
            <button
              type="button"
              className="dk-link"
              onClick={() => toggle(!interactive)}
            >
              {interactive ? 'Matplotlib' : 'Interactive'}
            </button>
          )}
          {displayPNG && (
            <a
              className="dk-link"
              download={name + '.png'}
              href={'data:image/png;base64,' + png}
            >
              Download PNG
            </a>
          )}
          {inNotebook && (
            <button
              type="button"
              className="dk-link"
              onClick={() =>
                navigate('desk/chat/' + turn.threadId + '/' + turn.id)
              }
            >
              Source chat
            </button>
          )}
        </div>
        <details>
          <summary>Code, data and methods</summary>
          <a href={r.provenance.url} target="_blank" rel="noreferrer">
            {r.provenance.source}
          </a>
          <p>{r.caption}</p>
          <p>{r.methods}</p>
          <p>
            {r.coverage}{' '}
            {r.kernel && '· ' + r.kernel.matches + ' arithmetic checks'}
          </p>
          <div className="dk-figure-files">
            <button
              type="button"
              onClick={async () => {
                try {
                  download(
                    name + '.zip',
                    await plotBundle(r, rows, coast, code),
                    'application/zip',
                  )
                } catch {
                  setError(
                    'Could not package the figure. Try downloading the CSV and Python separately.',
                  )
                }
              }}
            >
              Code + data (.zip)
            </button>
            {Object.entries(files).map(([label, save]) => (
              <button type="button" key={label} onClick={save}>
                {label}
              </button>
            ))}
          </div>
          {packError && <p role="alert">{packError}</p>}
          <p>
            Unzip the files and install requirements.txt. The Python script
            recreates the figure from the checked CSV.
          </p>
          {r.inputDigest && (
            <p>
              Run verify.py to recompute the values from the selected annual
              grid cells.
            </p>
          )}
          <pre tabIndex={0}>
            <code>{code}</code>
          </pre>
          {r.plan.kind !== 'grid' && (
            <div className="dk-figure-readout">
              <output>
                {daily
                  ? `${row[0]} · ${row[1].toFixed(3)} ${r.plan.unit} · ${row[2].toFixed(3)}% above 300 K`
                  : map
                    ? `${lat(round(row[0]))} · ${round(row[1])}°E · ${row[2].toFixed(3)} ${r.plan.unit}`
                    : `${rain ? lat(round(row[0])) : row[0]} · ${row[1].toFixed(3)} / ${row[2].toFixed(3)} ${r.plan.unit} · Δ ${row[3].toFixed(3)} ${rain ? 'mm/day' : 'K'}`}
              </output>
              <input
                type="range"
                min="0"
                max={rows.length - 1}
                value={i}
                onChange={(e) => choose(+e.target.value)}
                aria-label={
                  map
                    ? 'Inspect temperature cell'
                    : rain
                      ? 'Inspect latitude'
                      : daily
                        ? 'Inspect day'
                        : 'Inspect month'
                }
              />
            </div>
          )}
        </details>
      </div>
    </ResultFrame>
  )
}
