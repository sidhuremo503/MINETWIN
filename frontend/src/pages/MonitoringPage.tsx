import { useEffect, useState } from 'react'
import { Activity, AlertTriangle, Info, ShieldCheck } from 'lucide-react'
import { DataOriginBadge } from '../components/Brand'
import { PlotlyChart } from '../components/PlotlyChart'
import { usePlant } from '../context/PlantContext'
import { api } from '../lib/api'
import type { MonitoringResponse } from '../types/api'

export function MonitoringPage() {
  const { simulation, inputs } = usePlant()
  const [source, setSource] = useState<'openmv' | 'copper'>('openmv')
  const [contamination, setContamination] = useState(0.04)
  const [injectSpikes, setInjectSpikes] = useState(true)
  const [data, setData] = useState<MonitoringResponse | null>(null)
  const [selectedChannel, setSelectedChannel] = useState('')
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setErr(null)
    const req =
      source === 'openmv'
        ? api.monitorOpenMV(contamination)
        : api.monitorCopper(contamination, injectSpikes)
    req
      .then((res) => {
        if (!active) return
        setData(res)
        setSelectedChannel((prev) => (prev && res.channels.includes(prev) ? prev : res.channels[0] ?? ''))
      })
      .catch((e) => {
        if (active) setErr(e instanceof Error ? e.message : 'Failed to load monitoring data')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [source, contamination, injectSpikes])

  const k = simulation?.summary
  const spikes = data?.series.filter((r) => r.anomaly_type === 'Sensor Spike / Extreme') ?? []
  const shifts = data?.series.filter((r) => r.anomaly_type === 'Process Regime Shift') ?? []

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 pt-24 pb-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-white/10">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E87924]">
            Process Monitoring & Anomaly Detection
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mt-1.5">
            Sensor Telemetry & Isolation Forest Screening
          </h1>
          <p className="text-sm text-[#9CA3AF] mt-1.5 max-w-2xl">
            Monitor plant sensor health alongside real PLC measurements from an industrial
            zinc-lead flotation cell, separating sensor spikes from multivariate regime shifts.
          </p>
        </div>
        <DataOriginBadge
          origin={source === 'openmv' ? 'real' : 'simulated'}
          label={source === 'openmv' ? 'Real OpenMV PLC Data' : 'Simulated Copper Telemetry'}
        />
      </div>

      {/* Live Simulated Copper Plant Sensor Strip (all requested monitoring signals) */}
      <div className="mt-6 grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
        {[
          { label: 'Feed Throughput', val: `${k?.feed_rate_tph.toFixed(0) ?? 500} t/h`, ok: true },
          { label: 'Pulp Solids', val: `${inputs.flotation_solids_pct.toFixed(1)}%`, ok: true },
          { label: 'Feed Grade', val: `${k?.copper_grade_pct.toFixed(2) ?? 0.8}% Cu`, ok: true },
          { label: 'Grinding Energy', val: `${k?.grinding_energy_kwh_t.toFixed(2) ?? 10.0} kWh/t`, ok: (k?.mill_power_utilization_pct ?? 80) < 95 },
          { label: 'Cyclone Pressure', val: `${inputs.feed_pressure_kpa.toFixed(0)} kPa`, ok: true },
          { label: 'Flotation Air', val: `${inputs.air_flow_m3_min.toFixed(0)} m³/min`, ok: true },
          { label: 'Reagents', val: `${k?.reagent_consumption_gpt.toFixed(0) ?? 82} g/t`, ok: true },
        ].map((item) => (
          <div key={item.label} className="glass-card rounded-md p-3.5">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#9CA3AF]">
              <span>{item.label}</span>
              <span className={`h-2 w-2 rounded-full ${item.ok ? 'bg-emerald-400' : 'bg-amber-400'}`} />
            </div>
            <div className="font-mono text-base font-semibold text-white mt-1.5">{item.val}</div>
          </div>
        ))}
      </div>

      {/* Source & Sensitivity Controls */}
      <div className="mt-6 glass-panel rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex rounded-md border border-white/12 bg-[#0B0F17] p-1">
          <button
            type="button"
            onClick={() => setSource('openmv')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-sm transition ${
              source === 'openmv' ? 'bg-[#E87924] text-white' : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            Real Zinc-Lead PLC (OpenMV · 2,922 rows)
          </button>
          <button
            type="button"
            onClick={() => setSource('copper')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-sm transition ${
              source === 'copper' ? 'bg-[#E87924] text-white' : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            Simulated Copper Telemetry
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-6">
          <label className="flex items-center gap-3 text-xs text-[#9CA3AF]">
            <span>Contamination:</span>
            <input
              type="range"
              min={0.01}
              max={0.12}
              step={0.01}
              value={contamination}
              onChange={(e) => setContamination(Number(e.target.value))}
              className="w-28"
            />
            <span className="font-mono text-white">{(contamination * 100).toFixed(0)}%</span>
          </label>

          {source === 'copper' && (
            <label className="flex items-center gap-2 text-xs text-gray-200 cursor-pointer">
              <input
                type="checkbox"
                checked={injectSpikes}
                onChange={(e) => setInjectSpikes(e.target.checked)}
                className="accent-[#E87924]"
              />
              Inject synthetic sensor spikes
            </label>
          )}
        </div>
      </div>

      {err && (
        <div className="mt-4 rounded-md border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {err}
        </div>
      )}

      {data && (
        <>
          <div className="mt-4 flex items-center gap-2.5 rounded-md border border-sky-500/25 bg-sky-500/8 px-4 py-2.5 text-xs text-sky-200">
            <Info className="w-4 h-4 shrink-0 text-sky-400" />
            <span>{data.disclaimer}</span>
          </div>

          <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-card rounded-lg p-5">
              <div className="text-xs uppercase tracking-wider text-[#9CA3AF] flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[#E87924]" /> Records Screened
              </div>
              <div className="font-display text-3xl font-bold text-white mt-2">
                {data.total_rows.toLocaleString()}
              </div>
            </div>
            <div className="glass-card rounded-lg p-5">
              <div className="text-xs uppercase tracking-wider text-[#9CA3AF] flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" /> Total Flagged
              </div>
              <div className="font-display text-3xl font-bold text-white mt-2">
                {data.anomaly_count}{' '}
                <span className="text-sm font-mono text-amber-300">({data.anomaly_pct}%)</span>
              </div>
            </div>
            <div className="glass-card rounded-lg p-5">
              <div className="text-xs uppercase tracking-wider text-[#9CA3AF]">Sensor Spikes (&gt;4σ)</div>
              <div className="font-display text-3xl font-bold text-rose-400 mt-2">
                {data.sensor_spike_count}
              </div>
            </div>
            <div className="glass-card rounded-lg p-5">
              <div className="text-xs uppercase tracking-wider text-[#9CA3AF] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-sky-400" /> Regime Shifts
              </div>
              <div className="font-display text-3xl font-bold text-sky-300 mt-2">
                {data.process_regime_count}
              </div>
            </div>
          </div>

          <div className="mt-6 glass-panel rounded-lg p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Time-Series Anomaly Trend
                </h2>
                <p className="text-xs text-[#9CA3AF]">{data.source_label}</p>
              </div>
              <select
                value={selectedChannel}
                onChange={(e) => setSelectedChannel(e.target.value)}
                className="rounded-md border border-white/15 bg-[#0B0F17] px-3 py-1.5 text-xs text-white outline-none focus:border-[#E87924]"
              >
                {data.channels.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>

            {selectedChannel && (
              <PlotlyChart
                height={340}
                data={[
                  {
                    x: data.series.map((r) => String(r.timestamp)),
                    y: data.series.map((r) => Number(r[selectedChannel])),
                    name: selectedChannel,
                    type: 'scatter',
                    mode: 'lines',
                    line: { color: '#3B9EFF', width: 1.8 },
                  },
                  ...(shifts.length > 0
                    ? [
                        {
                          x: shifts.map((r) => String(r.timestamp)),
                          y: shifts.map((r) => Number(r[selectedChannel])),
                          name: 'Process Regime Shift',
                          type: 'scatter',
                          mode: 'markers',
                          marker: { color: '#F59E0B', size: 7, symbol: 'diamond' },
                        },
                      ]
                    : []),
                  ...(spikes.length > 0
                    ? [
                        {
                          x: spikes.map((r) => String(r.timestamp)),
                          y: spikes.map((r) => Number(r[selectedChannel])),
                          name: 'Sensor Spike / Extreme',
                          type: 'scatter',
                          mode: 'markers',
                          marker: { color: '#F43F5E', size: 9, symbol: 'x' },
                        },
                      ]
                    : []),
                ]}
                layout={{ yaxis: { title: { text: selectedChannel } } }}
              />
            )}
          </div>

          <div className="mt-6 glass-panel rounded-lg p-6 overflow-x-auto">
            <h3 className="font-display text-lg font-bold text-white mb-3">
              Top Flagged Anomaly Events {loading && <span className="text-xs text-[#9CA3AF]">(updating...)</span>}
            </h3>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-white/10 text-left uppercase tracking-wider text-[#9CA3AF]">
                  <th className="py-2 pr-4">Timestamp</th>
                  <th className="py-2 px-3">Classification</th>
                  <th className="py-2 px-3">Top Sensor</th>
                  <th className="py-2 px-3 text-right">Max |z-score|</th>
                  <th className="py-2 pl-3 text-right">Anomaly Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6 font-mono">
                {data.top_anomalies.slice(0, 12).map((row, idx) => (
                  <tr key={`${String(row.timestamp)}-${idx}`} className="hover:bg-white/[0.02]">
                    <td className="py-2 pr-4 text-gray-300">{String(row.timestamp)}</td>
                    <td className="py-2 px-3 font-sans">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          row.anomaly_type === 'Sensor Spike / Extreme'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/35'
                            : 'bg-amber-500/18 text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        {String(row.anomaly_type)}
                      </span>
                    </td>
                    <td className="py-2 px-3 font-sans text-white">{String(row.top_contributing_sensor)}</td>
                    <td className="py-2 px-3 text-right text-gray-300">{Number(row.max_abs_zscore).toFixed(2)}</td>
                    <td className="py-2 pl-3 text-right text-[#F59A52]">{Number(row.anomaly_score).toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
