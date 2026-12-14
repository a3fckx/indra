import React, { useId, useState } from 'react'
import { MessageCirclePlus } from 'lucide-react'

// Interpolate between samples with a shared tangent at each point. Set the
// tangent to zero at extrema and never draw across missing intervals.
function trace(ids, x, y) {
  const delta = ids.slice(1).map((i, j) => y(i) - y(ids[j]))
  function tangent(j) {
    const a = delta[j - 1],
      b = delta[j]
    if (!j) return b
    if (j === delta.length) return a
    return a * b > 0 ? (2 * a * b) / (a + b) : 0
  }
  let path = 'M' + x(ids[0]) + ' ' + y(ids[0])
  for (let j = 1; j < ids.length; j++) {
    const i = ids[j],
      prev = ids[j - 1],
      w = (x(i) - x(prev)) / 3
    path +=
      ' C' +
      (x(prev) + w) +
      ' ' +
      (y(prev) + tangent(j - 1) / 3) +
      ' ' +
      (x(i) - w) +
      ' ' +
      (y(i) - tangent(j) / 3) +
      ' ' +
      x(i) +
      ' ' +
      y(i)
  }
  return path
}

export function SeriesCurve({
  points,
  label,
  unit,
  small = false,
  ask,
  caption = 'Largest gap',
}) {
  const [hover, select] = useState(null)
  const id = useId().replace(/[^a-z0-9_-]/gi, '')
  const values = points.map((p) => p[1])
  const hi = Math.max(0, ...values),
    lo = Math.min(0, ...values)
  const groups = points.reduce((all, [, , seq], i) => {
    if (!i || (seq !== undefined && seq !== points[i - 1][2] + 1)) all.push([])
    all.at(-1).push(i)
    return all
  }, [])
  const x = (i) => 6 + (i * 488) / Math.max(points.length - 1, 1)
  const scale = (v) => 87 - (78 * (v - lo)) / (hi - lo || 1)
  const y = (i) => scale(values[i])
  const index =
    hover != null && hover < points.length
      ? hover
      : values.indexOf(Math.max(...values))
  const point = points[index]
  const toIndex = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return Math.max(
      0,
      Math.min(
        points.length - 1,
        Math.round(
          ((((e.clientX - rect.left) * 500) / rect.width - 6) / 488) *
            (points.length - 1),
        ),
      ),
    )
  }
  const valueText = point[0] + ' · ' + Number(point[1].toFixed(9)) + ' ' + unit
  return (
    <div className={small ? 'dk-mini' : 'dk-curve'}>
      <div className={small ? undefined : 'dk-chart-area'}>
        {!small && (
          <div className="dk-scale" aria-hidden="true">
            <span>{Number(hi.toPrecision(3))}</span>
            {lo !== 0 && hi !== 0 && scale(0) > 26 && scale(0) < 70 && (
              <span style={{ top: (scale(0) * 100) / 96 + '%' }}>0</span>
            )}
            <span>{Number(lo.toPrecision(3))}</span>
          </div>
        )}
        <svg
          viewBox="0 0 500 96"
          preserveAspectRatio="none"
          aria-label={label}
          {...(small
            ? { role: 'img' }
            : {
                role: 'slider',
                tabIndex: 0,
                'aria-valuemin': 0,
                'aria-valuemax': points.length - 1,
                'aria-valuenow': index,
                'aria-valuetext': valueText,
                onKeyDown: (e) => {
                  const next = {
                    ArrowLeft: index - 1,
                    ArrowRight: index + 1,
                    Home: 0,
                    End: points.length - 1,
                  }[e.key]
                  if (next != null) {
                    e.preventDefault()
                    select(Math.max(0, Math.min(points.length - 1, next)))
                  }
                },
                onPointerMove: (e) => {
                  if (e.pointerType === 'mouse' || e.buttons === 1)
                    select(toIndex(e))
                },
                onPointerDown: (e) => select(toIndex(e)),
              })}
        >
          <defs>
            <linearGradient id={id + 'stroke'}>
              <stop stopColor="var(--fern-text)" />
              <stop offset="1" stopColor="var(--ai)" />
            </linearGradient>
            <linearGradient id={id + 'fill'} x2="0" y2="1">
              <stop stopColor="var(--fern)" stopOpacity=".22" />
              <stop offset="1" stopColor="var(--glacier)" stopOpacity=".03" />
            </linearGradient>
          </defs>
          {!small &&
            [9, 48, 87].map((n) => (
              <path
                key={n}
                d={'M6 ' + n + 'H494'}
                stroke="var(--line)"
                strokeDasharray="3 5"
              />
            ))}
          <path d={'M6 ' + scale(0) + 'H494'} stroke="var(--line-strong)" />
          {groups.map((ids) => {
            const d = trace(ids, x, y)
            return (
              <g key={ids[0]}>
                <path
                  d={
                    d +
                    ' L' +
                    x(ids.at(-1)) +
                    ' ' +
                    scale(0) +
                    ' L' +
                    x(ids[0]) +
                    ' ' +
                    scale(0) +
                    ' Z'
                  }
                  fill={'url(#' + id + 'fill)'}
                />
                <path
                  d={d}
                  stroke={'url(#' + id + 'stroke)'}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={small ? 1.35 : 2}
                  vectorEffect="non-scaling-stroke"
                  fill="none"
                />
              </g>
            )
          })}
          {!small && (
            <g>
              <path
                d={'M' + x(index) + ' 6 V90'}
                stroke="var(--ink-muted)"
                strokeDasharray="3 3"
              />
              {/* Round caps stay circular when the plot stretches to fit the screen. */}
              <g strokeLinecap="round">
                {[
                  ['var(--field)', 12],
                  ['var(--fern-text)', 8],
                ].map(([stroke, width]) => (
                  <path
                    key={stroke}
                    d={'M' + x(index) + ' ' + y(index) + 'h0'}
                    stroke={stroke}
                    strokeWidth={width}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </g>
            </g>
          )}
        </svg>
      </div>
      {!small && (
        <>
          <div className="dk-axis">
            {groups.map((g) => (
              <span key={g[0]}>
                {points[g[0]][0]} – {points[g.at(-1)][0]}
              </span>
            ))}
          </div>
          <div className="dk-line dk-meta">
            <span>
              {hover == null ? caption + ' · ' : ''}
              {valueText}
            </span>
            {ask && (
              <button
                type="button"
                className="dk-link"
                onClick={() => ask(point[0])}
              >
                <MessageCirclePlus aria-hidden="true" /> Add {point[0]} to chat
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
