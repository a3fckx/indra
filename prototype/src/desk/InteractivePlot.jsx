import React, { useEffect, useRef, useState } from 'react'
import { plotSpec } from './plot-spec.mjs'
import coast from './coast.json'

// Load the cartesian renderer only when a figure is opened. Reuse its plot
// for zoom, expansion and theme changes, without querying rows again.
export function InteractivePlot({ receipt, rows, chart, specFor = plotSpec }) {
  const host = useRef(null)
  const [error, fail] = useState('')
  useEffect(() => {
    const el = host.current
    let disposed = false,
      plotly,
      width = 0,
      theme,
      raf
    const draw = async () => {
      if (disposed || !plotly || !el.clientWidth) return
      const nextTheme = document.documentElement.dataset.theme
      if (width === el.clientWidth && nextTheme === theme) return
      const resizeOnly =
        width && theme === nextTheme && width < 490 === el.clientWidth < 490
      width = el.clientWidth
      theme = nextTheme
      if (resizeOnly) return plotly.Plots.resize(el)
      const styles = getComputedStyle(el)
      const spec = specFor(
        receipt,
        rows,
        coast,
        (k) => styles.getPropertyValue('--' + k).trim(),
        width < 490,
      )
      await plotly.react(el, spec.data, spec.layout, {
        displaylogo: false,
        displayModeBar: 'hover',
        scrollZoom: false,
        modeBarButtonsToRemove: [
          'toImage',
          'select2d',
          'lasso2d',
          'autoScale2d',
        ],
      })
      if (!disposed) {
        chart.current = { el, plotly }
        el.dataset.ready = 'true'
      }
    }
    const error = () => {
      if (!disposed)
        fail(
          'Interactive plot unavailable. Download the plotted values or Python below.',
        )
    }
    const schedule = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => draw().catch(error))
    }
    const resize = new ResizeObserver(schedule)
    resize.observe(el)
    const observer = new MutationObserver(schedule)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    })
    import('plotly.js-cartesian-dist-min')
      .then((module) => {
        if (disposed) return
        plotly = module.default
        schedule()
      })
      .catch(error)
    return () => {
      disposed = true
      resize.disconnect()
      observer.disconnect()
      cancelAnimationFrame(raf)
      chart.current = null
      if (plotly) plotly.purge(el)
    }
  }, [receipt.output, rows, chart, specFor])
  return error ? (
    <p role="alert">{error}</p>
  ) : (
    <div
      className="dk-plotly"
      ref={host}
      role="img"
      aria-label={receipt.title + '. ' + receipt.caption}
    />
  )
}
