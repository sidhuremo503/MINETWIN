import { useState } from 'react'
import { ArrowRight, CheckCircle2, Info, RotateCcw, Settings2 } from 'lucide-react'
import { DataOriginBadge } from '../components/Brand'
import { PlotlyChart } from '../components/PlotlyChart'
import { usePlant } from '../context/PlantContext'

function UnitGlyph({ id }: { id: string }) {
  const stroke = '#E87924'
  switch (id) {
    case 'ore_feed':
      return (
        <svg viewBox="0 0 48 48" className="w-10 h-10" fill="none">
          <polygon points="8,38 18,22 28,26 36,18 42,38" fill="#5C3420" stroke={stroke} strokeWidth="1.5" />
          <polygon points="18,22 24,14 33,20 28,26" fill="#C86D31" />
        </svg>
      )
    case 'crushing':
      return (
        <svg viewBox="0 0 48 48" className="w-10 h-10" fill="none">
          <rect x="8" y="10" width="32" height="28" rx="3" fill="#1E293B" stroke="#9CA3AF" strokeWidth="1.5" />
          <path d="M15 16L24 32L33 16" stroke={stroke} strokeWidth="2.5" strokeLinejoin="round" />
        </svg>
      )
    case 'grinding':
      return (
        <svg viewBox="0 0 48 48" className="w-10 h-10" fill="none">
          <rect x="7" y="15" width="34" height="18" rx="4" fill="#1E293B" stroke="#9CA3AF" strokeWidth="1.5" />
          <line x1="7" y1="24" x2="41" y2="24" stroke={stroke} strokeWidth="2" />
          <circle cx="24" cy="24" r="5" fill="#0B0F17" stroke={stroke} strokeWidth="1.8" />
        </svg>
      )
    case 'hydrocyclone':
      return (
        <svg viewBox="0 0 48 48" className="w-10 h-10" fill="none">
          <rect x="17" y="9" width="14" height="10" fill="#1E293B" stroke="#9CA3AF" strokeWidth="1.5" />
          <polygon points="17,19 31,19 26,40 22,40" fill="#334155" stroke={stroke} strokeWidth="1.5" />
          <line x1="24" y1="4" x2="24" y2="9" stroke="#3B9EFF" strokeWidth="2.5" />
        </svg>
      )
    case 'flotation':
      return (
        <svg viewBox="0 0 48 48" className="w-10 h-10" fill="none">
          <rect x="10" y="16" width="28" height="24" rx="2" fill="#1E293B" stroke="#9CA3AF" strokeWidth="1.5" />
          <ellipse cx="24" cy="16" rx="14" ry="4" fill="#F59A52" fillOpacity="0.4" stroke={stroke} strokeWidth="1.5" />
          <line x1="24" y1="6" x2="24" y2="30" stroke="#E5E7EB" strokeWidth="2" />
        </svg>
      )
    case 'concentrate':
      return (
        <svg viewBox="0 0 48 48" className="w-10 h-10" fill="none">
          <polygon points="24,10 8,38 40,38" fill="#B85D25" stroke="#F6B274" strokeWidth="1.5" />
        </svg>
      )
    default:
      return (
        <svg viewBox="0 0 48 48" className="w-10 h-10" fill="none">
          <polygon points="24,14 8,38 40,38" fill="#334155" stroke="#9CA3AF" strokeWidth="1.5" />
        </svg>
      )
  }
}

export function FlowsheetPage() {
  const { inputs, updateInput, resetInputs, simulation } = usePlant()
  const [selectedId, setSelectedId] = useState<string>('grinding')

  const selectedStage =
    simulation?.stages.find((s) => s.id === selectedId) ?? simulation?.stages[2]

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 pt-24 pb-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-white/10">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E87924]">
            Interactive Process Flowsheet
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mt-1.5">
            Closed-Circuit Mineral Processing Flowsheet
          </h1>
          <p className="text-sm text-[#9CA3AF] mt-1.5 max-w-2xl">
            Click any processing unit below to inspect its governing equation, live stream flows,
            and coupled upstream/downstream connections.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <DataOriginBadge origin="simulated" />
          <button
            type="button"
            onClick={resetInputs}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-gray-200 hover:border-[#E87924]/60"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>
      </div>

      {/* Interactive 7-Stage Connected Diagram */}
      <div className="mt-8 glass-panel rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="text-xs uppercase tracking-widest text-[#9CA3AF] font-semibold">
            7-Stage Integrated Flowsheet (Select a unit to inspect)
          </div>
          <div className="text-xs font-mono text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Recycle loops converged ({simulation?.convergence_history.length ?? 0} grinding iters)
          </div>
        </div>

        <div className="flex items-stretch gap-2 overflow-x-auto pb-3">
          {simulation?.stages.map((st, idx) => {
            const active = st.id === selectedStage?.id
            return (
              <div key={st.id} className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedId(st.id)}
                  className={`w-[168px] text-left rounded-md border p-4 transition-all ${
                    active
                      ? 'border-[#E87924] bg-[#E87924]/15 shadow-[0_0_24px_rgba(232,121,36,0.22)]'
                      : 'border-white/10 bg-[#111827]/75 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-[10px] font-semibold text-[#E87924]">
                      0{st.step}
                    </span>
                    <span
                      className={`h-2 w-2 rounded-full ${
                        st.status === 'healthy' ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                    />
                  </div>
                  <div className="mb-2">
                    <UnitGlyph id={st.id} />
                  </div>
                  <div className="font-display text-sm font-bold text-white leading-tight">
                    {st.name}
                  </div>
                  <div className="mt-2 font-mono text-[11px] text-[#9CA3AF]">
                    {st.solids_tph.toFixed(1)} t/h
                  </div>
                  <div className="text-[11px] text-[#D1D5DB] mt-0.5 truncate">{st.summary}</div>
                </button>
                {idx < simulation.stages.length - 1 && (
                  <ArrowRight className="w-4 h-4 text-[#E87924]/70 shrink-0" />
                )}
              </div>
            )
          })}
        </div>

        {/* Recycle legend */}
        <div className="mt-2 pt-3 border-t border-white/8 flex flex-wrap gap-5 text-[11px] text-[#9CA3AF]">
          <span>
            <strong className="text-[#F59A52]">Recycle Loop 1:</strong> Hydrocyclone Underflow → Ball Mill
            ({simulation?.summary.circulating_load_pct.toFixed(1)}% circulating load)
          </span>
          <span>
            <strong className="text-sky-400">Recycle Loop 2:</strong> Scavenger Conc. + Cleaner Tail → Rougher Feed
          </span>
          <span>
            <strong className="text-emerald-400">Recycle Loop 3:</strong> Thickener / TSF Water → Process Slurry Makeup
          </span>
        </div>
      </div>

      {/* Selected Equipment Inspector + Operating Tuning */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-panel rounded-lg p-6">
          {selectedStage && (
            <>
              <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
                <div className="flex items-center gap-3.5">
                  <UnitGlyph id={selectedStage.id} />
                  <div>
                    <div className="font-mono text-xs text-[#E87924] uppercase tracking-widest">
                      Stage 0{selectedStage.step} · {selectedStage.category}
                    </div>
                    <h2 className="font-display text-2xl font-bold text-white">{selectedStage.name}</h2>
                  </div>
                </div>
                <span className="rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] text-emerald-300 uppercase font-medium">
                  {selectedStage.status}
                </span>
              </div>

              <div className="mt-4 rounded-md border border-white/10 bg-[#0B0F17] px-4 py-3 font-mono text-xs text-[#F59A52]">
                {selectedStage.equation}
              </div>

              <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-3">
                {Object.entries(selectedStage.params).map(([k, v]) => (
                  <div key={k} className="rounded-md border border-white/8 bg-white/[0.02] p-3">
                    <div className="text-[11px] text-[#9CA3AF]">{k}</div>
                    <div className="font-mono text-sm font-semibold text-white mt-0.5">{v}</div>
                  </div>
                ))}
              </div>
              {selectedStage.outputs.length > 0 && (
                <div className="mt-4 text-xs text-[#9CA3AF] flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-[#E87924]" />
                  Connected downstream to: <strong className="text-white">{selectedStage.outputs.join(', ')}</strong>
                </div>
              )}
            </>
          )}
        </div>

        <div className="lg:col-span-5 glass-panel rounded-lg p-6">
          <div className="flex items-center gap-2 text-white font-display text-lg font-bold mb-4">
            <Settings2 className="w-4 h-4 text-[#E87924]" />
            Unit Operating Parameters
          </div>
          <div className="space-y-4">
            {[
              { key: 'feed_pressure_kpa' as const, label: 'Cyclone Pressure (kPa)', min: 65, max: 185, step: 5 },
              { key: 'collector_gpt' as const, label: 'Collector Dosage (g/t)', min: 15, max: 75, step: 1 },
              { key: 'air_flow_m3_min' as const, label: 'Flotation Air Flow (m³/min)', min: 25, max: 70, step: 1 },
              { key: 'froth_depth_cm' as const, label: 'Froth Depth (cm)', min: 10, max: 30, step: 1 },
              { key: 'pulp_ph' as const, label: 'Slurry pH', min: 8.5, max: 11.5, step: 0.1 },
              { key: 'rougher_time_min' as const, label: 'Rougher Residence Time (min)', min: 6, max: 22, step: 0.5 },
            ].map((ctrl) => (
              <label key={ctrl.key} className="block space-y-1.5">
                <div className="flex justify-between text-xs text-[#9CA3AF]">
                  <span>{ctrl.label}</span>
                  <span className="font-mono text-white">{inputs[ctrl.key]}</span>
                </div>
                <input
                  type="range"
                  min={ctrl.min}
                  max={ctrl.max}
                  step={ctrl.step}
                  value={inputs[ctrl.key]}
                  onChange={(e) => updateInput(ctrl.key, Number(e.target.value))}
                  className="w-full"
                />
              </label>
            ))}
          </div>
        </div>
      </div>

      {/* PSD & Partition Curves */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel rounded-lg p-6">
          <h3 className="font-display text-lg font-bold text-white mb-1">
            Particle Size Distribution (Cumulative % Passing)
          </h3>
          <p className="text-xs text-[#9CA3AF] mb-2">
            PBM Extension preview: {simulation?.psd.pbm_feed_p80_um} µm → {simulation?.psd.pbm_prod_p80_um} µm
          </p>
          {simulation && (
            <PlotlyChart
              height={310}
              data={[
                {
                  x: simulation.psd.sizes_um,
                  y: simulation.psd.overflow_pct,
                  name: 'Cyclone Overflow (Flotation Feed)',
                  type: 'scatter',
                  mode: 'lines+markers',
                  line: { color: '#E87924', width: 2.6 },
                },
                {
                  x: simulation.psd.sizes_um,
                  y: simulation.psd.mill_discharge_pct,
                  name: 'Ball Mill Discharge',
                  type: 'scatter',
                  mode: 'lines+markers',
                  line: { color: '#3B9EFF', width: 2, dash: 'dot' },
                },
                {
                  x: simulation.psd.sizes_um,
                  y: simulation.psd.underflow_pct,
                  name: 'Cyclone Underflow (Recycle)',
                  type: 'scatter',
                  mode: 'lines+markers',
                  line: { color: '#9CA3AF', width: 2 },
                },
              ]}
              layout={{
                xaxis: { type: 'log', title: { text: 'Sieve Upper Size (µm)' } },
                yaxis: { title: { text: 'Passing (%)' }, range: [0, 102] },
                shapes: [
                  {
                    type: 'line',
                    x0: 15,
                    x1: 4750,
                    y0: 80,
                    y1: 80,
                    line: { color: 'rgba(255,255,255,0.3)', dash: 'dash', width: 1 },
                  },
                ],
              }}
            />
          )}
        </div>

        <div className="glass-panel rounded-lg p-6">
          <h3 className="font-display text-lg font-bold text-white mb-1">
            Hydrocyclone Partition Curve (% to Underflow)
          </h3>
          <p className="text-xs text-[#9CA3AF] mb-2">
            Corrected cut d50c = {simulation?.partition.d50c_um} µm | Water bypass Rf = {simulation?.partition.rf}
          </p>
          {simulation && (
            <PlotlyChart
              height={310}
              data={[
                {
                  x: simulation.partition.midpoints_um,
                  y: simulation.partition.corrected_pct,
                  name: 'Corrected Ec(d)',
                  type: 'scatter',
                  mode: 'lines+markers',
                  line: { color: '#3B9EFF', width: 2.3 },
                },
                {
                  x: simulation.partition.midpoints_um,
                  y: simulation.partition.actual_pct,
                  name: 'Actual Ea(d) incl. Rf Bypass',
                  type: 'scatter',
                  mode: 'lines+markers',
                  line: { color: '#E87924', width: 2.6 },
                },
              ]}
              layout={{
                xaxis: { type: 'log', title: { text: 'Particle Size (µm)' } },
                yaxis: { title: { text: 'To Underflow (%)' }, range: [0, 103] },
              }}
            />
          )}
        </div>
      </div>

      {/* Flotation Stage Mass Balance Table */}
      <div className="mt-6 glass-panel rounded-lg p-6 overflow-x-auto">
        <h3 className="font-display text-lg font-bold text-white mb-4">
          Flotation Circuit Stream Table (Rougher · Scavenger · Cleaner)
        </h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-white/10 text-left text-xs uppercase tracking-wider text-[#9CA3AF]">
              <th className="py-2.5 pr-4">Stream</th>
              <th className="py-2.5 px-4 text-right">Dry Solids (t/h)</th>
              <th className="py-2.5 px-4 text-right">Cu Metal (t/h)</th>
              <th className="py-2.5 px-4 text-right">Gangue (t/h)</th>
              <th className="py-2.5 pl-4 text-right">Grade (% Cu)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6 font-mono text-xs">
            {simulation?.flotation_table.map((row) => (
              <tr key={row.stage} className="hover:bg-white/[0.02]">
                <td className="py-2.5 pr-4 font-sans text-gray-200 font-medium">{row.stage}</td>
                <td className="py-2.5 px-4 text-right text-white">{row.solids_tph.toFixed(2)}</td>
                <td className="py-2.5 px-4 text-right text-[#F59A52]">{row.cu_tph.toFixed(4)}</td>
                <td className="py-2.5 px-4 text-right text-[#9CA3AF]">{row.gangue_tph.toFixed(2)}</td>
                <td className="py-2.5 pl-4 text-right text-white">{row.cu_grade_pct.toFixed(3)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
