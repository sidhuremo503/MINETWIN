import { useEffect, useState } from 'react'
import { Droplets, Factory, Leaf, Zap } from 'lucide-react'
import { DataOriginBadge } from '../components/Brand'
import { AnimatedCounter } from '../components/AnimatedCounter'
import { PlotlyChart } from '../components/PlotlyChart'
import { usePlant } from '../context/PlantContext'
import { api } from '../lib/api'
import type { RecycleSweepPoint } from '../types/api'

export function SustainabilityPage() {
  const { inputs, updateInput, simulation } = usePlant()
  const [gridFactor, setGridFactor] = useState(0.42) // kg CO2 / kWh illustrative default
  const [sweep, setSweep] = useState<RecycleSweepPoint[]>([])

  useEffect(() => {
    api
      .recycleSweep(inputs)
      .then((res) => setSweep(res.sweep))
      .catch(() => {})
  }, [inputs])

  const w = simulation?.water
  const k = simulation?.summary
  const co2PerTonne = (k?.total_specific_energy_kwh_t ?? 0) * gridFactor
  const co2PerTonneCu =
    k && k.cu_produced_tph > 0
      ? ((k.total_specific_energy_kwh_t * k.feed_rate_tph * gridFactor) / 1000) / k.cu_produced_tph
      : 0

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 pt-24 pb-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-white/10">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">
            Sustainability & Water Balance
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mt-1.5">
            Energy, Water Reuse, Tailings & Carbon Intensity
          </h1>
          <p className="text-sm text-[#9CA3AF] mt-1.5 max-w-2xl">
            Tracks external freshwater makeup separately from internal thickener/TSF water recycling
            so recycled water is never double-counted.
          </p>
        </div>
        <DataOriginBadge origin="simulated" />
      </div>

      {/* Key sustainability controls */}
      <div className="mt-6 glass-panel rounded-lg p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
        <label className="space-y-1.5">
          <div className="flex justify-between text-xs text-[#9CA3AF]">
            <span>Process Water Recycle Efficiency</span>
            <span className="font-mono text-white">{Math.round(inputs.recycle_efficiency * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.5}
            max={0.94}
            step={0.01}
            value={inputs.recycle_efficiency}
            onChange={(e) => updateInput('recycle_efficiency', Number(e.target.value))}
            className="w-full"
          />
        </label>
        <label className="space-y-1.5">
          <div className="flex justify-between text-xs text-[#9CA3AF]">
            <span>Grid Emission Factor (Illustrative Scope 2)</span>
            <span className="font-mono text-white">{gridFactor.toFixed(2)} kg CO₂/kWh</span>
          </div>
          <input
            type="range"
            min={0.05}
            max={0.95}
            step={0.01}
            value={gridFactor}
            onChange={(e) => setGridFactor(Number(e.target.value))}
            className="w-full"
          />
        </label>
      </div>

      {/* KPI Cards */}
      <div className="mt-6 grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="glass-card rounded-lg p-5">
          <div className="text-xs uppercase text-[#9CA3AF] flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-amber-400" /> Energy / t Ore
          </div>
          <div className="font-display text-2xl font-bold text-white mt-2">
            <AnimatedCounter value={k?.total_specific_energy_kwh_t ?? 0} decimals={2} suffix=" kWh/t" />
          </div>
        </div>
        <div className="glass-card rounded-lg p-5">
          <div className="text-xs uppercase text-[#9CA3AF] flex items-center gap-1.5">
            <Droplets className="w-4 h-4 text-sky-400" /> Freshwater / t
          </div>
          <div className="font-display text-2xl font-bold text-white mt-2">
            <AnimatedCounter value={w?.freshwater_per_tonne_m3_t ?? 0} decimals={3} suffix=" m³/t" />
          </div>
        </div>
        <div className="glass-card rounded-lg p-5">
          <div className="text-xs uppercase text-[#9CA3AF] flex items-center gap-1.5">
            <Leaf className="w-4 h-4 text-emerald-400" /> Recycle Ratio
          </div>
          <div className="font-display text-2xl font-bold text-emerald-300 mt-2">
            <AnimatedCounter value={w?.recycle_ratio_pct ?? 0} decimals={1} suffix="%" />
          </div>
        </div>
        <div className="glass-card rounded-lg p-5">
          <div className="text-xs uppercase text-[#9CA3AF] flex items-center gap-1.5">
            <Factory className="w-4 h-4 text-[#9CA3AF]" /> Tailings Solids
          </div>
          <div className="font-display text-2xl font-bold text-white mt-2">
            <AnimatedCounter value={w?.tailings_solids_tph ?? 0} decimals={1} suffix=" t/h" />
          </div>
        </div>
        <div className="glass-card rounded-lg p-5">
          <div className="text-xs uppercase text-[#9CA3AF]">Indirect CO₂</div>
          <div className="font-display text-2xl font-bold text-[#F59A52] mt-2">
            <AnimatedCounter value={co2PerTonne} decimals={2} suffix=" kg/t" />
          </div>
          <div className="text-[11px] font-mono text-[#9CA3AF] mt-1">{co2PerTonneCu.toFixed(2)} t CO₂ / t Cu</div>
        </div>
      </div>

      {/* Water Balance Sankey & Recycle Sensitivity */}
      <div className="mt-6 grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 glass-panel rounded-lg p-6">
          <h2 className="font-display text-lg font-bold text-white">External & Internal Water Balance (m³/h)</h2>
          <p className="text-xs text-[#9CA3AF] mb-2">
            External closure error: {w?.closure_error_pct.toExponential(2)}% · Recycled water stays inside control volume
          </p>
          {w && (
            <PlotlyChart
              height={340}
              data={[
                {
                  type: 'sankey',
                  node: {
                    pad: 14,
                    thickness: 16,
                    line: { color: 'rgba(255,255,255,0.2)', width: 0.7 },
                    label: [
                      `Freshwater Makeup (${w.freshwater_makeup_m3h.toFixed(0)} m³/h)`,
                      `Ore Moisture (${w.ore_moisture_m3h.toFixed(0)} m³/h)`,
                      `Recycled Water (${w.recycled_process_water_m3h.toFixed(0)} m³/h)`,
                      `Process Slurry (${w.total_process_water_m3h.toFixed(0)} m³/h)`,
                      `Conc. Water (${w.water_in_concentrate_m3h.toFixed(0)} m³/h)`,
                      `TSF Locked (${w.water_in_tsf_tailings_m3h.toFixed(0)} m³/h)`,
                      `Evap./Seepage (${w.evaporation_seepage_loss_m3h.toFixed(0)} m³/h)`,
                      `Unrecovered Bleed (${w.unrecovered_bleed_loss_m3h.toFixed(0)} m³/h)`,
                    ],
                    color: ['#3B9EFF', '#94A3B8', '#22C55E', '#38BDF8', '#E87924', '#F59E0B', '#F43F5E', '#64748B'],
                  },
                  link: {
                    source: [0, 1, 2, 3, 3, 3, 3],
                    target: [3, 3, 3, 4, 5, 6, 7],
                    value: [
                      Math.max(w.freshwater_makeup_m3h, 0.1),
                      Math.max(w.ore_moisture_m3h, 0.1),
                      Math.max(w.recycled_process_water_m3h, 0.1),
                      Math.max(w.water_in_concentrate_m3h, 0.1),
                      Math.max(w.water_in_tsf_tailings_m3h, 0.1),
                      Math.max(w.evaporation_seepage_loss_m3h, 0.1),
                      Math.max(w.unrecovered_bleed_loss_m3h, 0.1),
                    ],
                    color: [
                      'rgba(59,158,255,0.5)',
                      'rgba(148,163,184,0.42)',
                      'rgba(34,197,94,0.52)',
                      'rgba(232,121,36,0.45)',
                      'rgba(245,158,11,0.42)',
                      'rgba(244,63,94,0.42)',
                      'rgba(100,116,139,0.4)',
                    ],
                  },
                },
              ]}
              layout={{ margin: { l: 10, r: 10, t: 18, b: 14 } }}
            />
          )}
        </div>

        <div className="xl:col-span-5 glass-panel rounded-lg p-6">
          <h2 className="font-display text-lg font-bold text-white">Freshwater Demand vs Recycle Rate</h2>
          <p className="text-xs text-[#9CA3AF] mb-2">
            Sensitivity sweep showing makeup water saved as thickener recycle improves
          </p>
          <PlotlyChart
            height={340}
            data={[
              {
                x: sweep.map((s) => s.recycle_efficiency_pct),
                y: sweep.map((s) => s.freshwater_m3_t),
                name: 'Freshwater (m³/t ore)',
                type: 'scatter',
                mode: 'lines+markers',
                line: { color: '#38BDF8', width: 2.6 },
                fill: 'tozeroy',
                fillcolor: 'rgba(56,189,248,0.12)',
              },
            ]}
            layout={{
              xaxis: { title: { text: 'Thickener / TSF Recycle Efficiency (%)' } },
              yaxis: { title: { text: 'Freshwater Makeup (m³/t)' } },
            }}
          />
        </div>
      </div>

      {/* Sustainability Trends from 24h profile */}
      {simulation && (
        <div className="mt-6 glass-panel rounded-lg p-6">
          <h3 className="font-display text-lg font-bold text-white mb-2">
            24-Hour Specific Energy & Freshwater Trend (Simulated)
          </h3>
          <PlotlyChart
            height={280}
            data={[
              {
                x: simulation.trend_24h.map((d) => d.time_label),
                y: simulation.trend_24h.map((d) => d.total_energy_kwh_t),
                name: 'Total Energy (kWh/t)',
                type: 'scatter',
                mode: 'lines+markers',
                line: { color: '#E87924', width: 2.4 },
              },
              {
                x: simulation.trend_24h.map((d) => d.time_label),
                y: simulation.trend_24h.map((d) => d.freshwater_m3_t),
                name: 'Freshwater (m³/t)',
                yaxis: 'y2',
                type: 'scatter',
                mode: 'lines',
                line: { color: '#38BDF8', width: 2.2 },
              },
            ]}
            layout={{
              margin: { l: 52, r: 66, t: 30, b: 42 },
              yaxis: { title: { text: 'kWh / t', standoff: 10 } },
              yaxis2: { title: { text: 'm³ / t', standoff: 12, font: { color: '#9CA3AF' } }, overlaying: 'y', side: 'right', showgrid: false, tickfont: { color: '#9CA3AF' } },
            }}
          />
        </div>
      )}
    </div>
  )
}
