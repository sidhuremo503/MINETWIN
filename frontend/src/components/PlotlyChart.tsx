import { useEffect, useRef } from 'react'
import Plotly from 'plotly.js-dist-min'

interface PlotlyChartProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any[]
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  layout?: Record<string, any>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  config?: Record<string, any>
  height?: number
  className?: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onClick?: (event: any) => void
}

export const DARK_LAYOUT_BASE = {
  paper_bgcolor: 'rgba(0,0,0,0)',
  plot_bgcolor: 'rgba(0,0,0,0)',
  font: { color: '#E5E7EB', family: 'Inter, system-ui, sans-serif', size: 12 },
  margin: { l: 48, r: 22, t: 32, b: 40 },
  xaxis: {
    gridcolor: 'rgba(255,255,255,0.07)',
    zerolinecolor: 'rgba(255,255,255,0.12)',
    tickfont: { color: '#9CA3AF', size: 11 },
  },
  yaxis: {
    gridcolor: 'rgba(255,255,255,0.07)',
    zerolinecolor: 'rgba(255,255,255,0.12)',
    tickfont: { color: '#9CA3AF', size: 11 },
  },
  legend: {
    orientation: 'h' as const,
    yanchor: 'bottom' as const,
    y: 1.03,
    xanchor: 'left' as const,
    x: 0,
    font: { color: '#D1D5DB', size: 11 },
    bgcolor: 'rgba(0,0,0,0)',
  },
  hoverlabel: {
    bgcolor: '#111827',
    bordercolor: 'rgba(232,121,36,0.55)',
    font: { color: '#F5F6F8', size: 12 },
  },
}

export function PlotlyChart({ data, layout, config, height = 310, className = '', onClick }: PlotlyChartProps) {
  const ref = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return

    const mergedLayout = {
      ...DARK_LAYOUT_BASE,
      ...layout,
      height,
      xaxis: { ...DARK_LAYOUT_BASE.xaxis, ...(layout?.xaxis ?? {}) },
      yaxis: { ...DARK_LAYOUT_BASE.yaxis, ...(layout?.yaxis ?? {}) },
      margin: { ...DARK_LAYOUT_BASE.margin, ...(layout?.margin ?? {}) },
      legend: { ...DARK_LAYOUT_BASE.legend, ...(layout?.legend ?? {}) },
    }
    const mergedConfig = {
      displayModeBar: false,
      responsive: true,
      ...config,
    }

    void Plotly.react(el, data, mergedLayout, mergedConfig)

    if (onClick) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ;(el as any).on?.('plotly_click', onClick)
    }

    const observer = new ResizeObserver(() => {
      if (ref.current) {
        Plotly.Plots.resize(ref.current)
      }
    })
    observer.observe(el)

    return () => {
      observer.disconnect()
    }
  }, [data, layout, config, height, onClick])

  useEffect(() => {
    return () => {
      if (ref.current) {
        Plotly.purge(ref.current)
      }
    }
  }, [])

  return <div ref={ref} style={{ height }} className={`w-full ${className}`} />
}
