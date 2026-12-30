import { useEffect, useState } from 'react'
import { ArrowRight, CheckCircle2, Info, Play, Sparkles } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { DataOriginBadge } from '../components/Brand'
import { PlotlyChart } from '../components/PlotlyChart'
import { usePlant } from '../context/PlantContext'
import { api } from '../lib/api'
import type { DriftRecord, OptimisationResponse } from '../types/api'

export function OptimisationPage() {
  const { inputs, setInputs, lastOptimisation, setLastOptimisation } = usePlant()
  const navigate = useNavigate()

  const [wi, setWi] = useState(inputs.bond_work_index_kwh_t)
  const [grade, setGrade] = useState(inputs.copper_grade_pct)
  const [popSize, setPopSize] = useState(28)
  const [nGen, setNGen] = useState(12)
  const [running, setRunning] = useState(false)
  const [optunaRunning, setOptunaRunning] = useState(false)
  const [optunaRes, setOptunaRes] = useState<Record<string, unknown> | null>(null)
  const [drift, setDrift] = useState<DriftRecord[]>([])
  const [xAxis, setXAxis] = useState('total_specific_energy_kwh_t')
  const [yAxis, setYAxis] = useState('cu_recovery_pct')
  const [colorAxis, setColorAxis] = useState('concentrate_grade_pct')
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    api
      .runOreDrift({
        initial_wi: 10.0,
        final_wi: 18.0,
        initial_grade_pct: 0.85,
        final_grade_pct: 0.72,
        target_p80_um: 125.0,
        cap_mill_power: true,
        n_steps: 24,
      })
      .then((res) => setDrift(res.records))
      .catch(() => {})
  }, [])

  const handleRunNSGA2 = async () => {
    setRunning(true)
    setErr(null)
    try {
      const res = await api.runOptimisation({
        bond_work_index_kwh_t: wi,
        copper_grade_pct: grade,
        feed_f80_um: inputs.feed_f80_um,
        pop_size: popSize,
        n_gen: nGen,
      })
      setLastOptimisation(res)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'NSGA-II failed')
    } finally {
      setRunning(false)
    }
  }

  const handleRunOptuna = async () => {
    setOptunaRunning(true)
    setErr(null)
    try {
      const res = await api.runOptuna({
        bond_work_index_kwh_t: wi,
        copper_grade_pct: grade,
        feed_f80_um: inputs.feed_f80_um,
        n_trials: 35,
      })
      setOptunaRes(res as unknown as Record<string, unknown>)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Optuna failed')
    } finally {
      setOptunaRunning(false)
    }
  }

  const handleApplyRecommended = (opt: OptimisationResponse) => {
    const r = opt.recommended
    setInputs((prev) => ({
      ...prev,
      bond_work_index_kwh_t: wi,
      copper_grade_pct: grade,
      feed_rate_tph: Number(r.feed_rate_tph),
      target_p80_um: Number(r.target_p80_um),
      collector_gpt: Number(r.collector_gpt),
      air_flow_m3_min: Number(r.air_flow_m3_min),
      froth_depth_cm: Number(r.froth_depth_cm),
      rougher_time_min: Number(r.rougher_time_min),
      flotation_solids_pct: Number(r.flotation_solids_pct),
      recycle_efficiency: Number(r.recycle_efficiency),
    }))
    navigate('/overview')
  }

  const opt = lastOptimisation

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 pt-24 pb-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-white/10">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E87924]">
            Optimisation Lab
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mt-1.5">
            Multi-Objective NSGA-II & Ore-Hardness Drift
          </h1>
          <p className="text-sm text-[#9CA3AF] mt-1.5 max-w-2xl">
            Balance competing objectives — recovery, concentrate grade, grinding energy, and
            freshwater consumption — under physical equipment and mass-balance constraints.
          </p>
        </div>
        <DataOriginBadge origin="simulated" label="Decision Support Only · Simulated" />
      </div>

      <div className="mt-4 flex items-center gap-2.5 rounded-md border border-amber-500/30 bg-amber-500/8 px-4 py-2.5 text-xs text-amber-200">
        <Info className="w-4 h-4 shrink-0 text-amber-400" />
        Optimisation outputs recommend simulated operating conditions for engineering review only.
        MINETWIN does not directly control real plant equipment.
      </div>

      {/* Controls */}
      <div className="mt-6 glass-panel rounded-lg p-6 grid grid-cols-1 md:grid-cols-12 gap-5 items-end">
        <label className="md:col-span-3 space-y-1.5">
          <div className="flex justify-between text-xs text-[#9CA3AF]">
            <span>Ore Hardness (Wi)</span>
            <span className="font-mono text-white">{wi.toFixed(1)} kWh/t</span>
          </div>
          <input type="range" min={10} max={21} step={0.5} value={wi} onChange={(e) => setWi(Number(e.target.value))} className="w-full" />
        </label>
        <label className="md:col-span-2 space-y-1.5">
          <div className="flex justify-between text-xs text-[#9CA3AF]">
            <span>Feed Grade</span>
            <span className="font-mono text-white">{grade.toFixed(2)}% Cu</span>
          </div>
          <input type="range" min={0.5} max={1.1} step={0.02} value={grade} onChange={(e) => setGrade(Number(e.target.value))} className="w-full" />
        </label>
        <label className="md:col-span-2 space-y-1.5">
          <div className="flex justify-between text-xs text-[#9CA3AF]">
            <span>Pop. Size</span>
            <span className="font-mono text-white">{popSize}</span>
          </div>
          <input type="range" min={16} max={48} step={4} value={popSize} onChange={(e) => setPopSize(Number(e.target.value))} className="w-full" />
        </label>
        <label className="md:col-span-2 space-y-1.5">
          <div className="flex justify-between text-xs text-[#9CA3AF]">
            <span>Generations</span>
            <span className="font-mono text-white">{nGen}</span>
          </div>
          <input type="range" min={6} max={24} step={2} value={nGen} onChange={(e) => setNGen(Number(e.target.value))} className="w-full" />
        </label>
        <div className="md:col-span-3 flex gap-2.5">
          <button
            type="button"
            disabled={running}
            onClick={() => void handleRunNSGA2()}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-md bg-[#D66818] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#E87924] disabled:opacity-60 transition"
          >
            <Play className="w-4 h-4" />
            {running ? 'Running...' : 'Run NSGA-II'}
          </button>
          <button
            type="button"
            disabled={optunaRunning}
            onClick={() => void handleRunOptuna()}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-white/20 bg-white/[0.04] px-3.5 py-2.5 text-xs font-semibold text-white hover:border-[#E87924]/70 disabled:opacity-60 transition"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#E87924]" />
            {optunaRunning ? '...' : 'Optuna'}
          </button>
        </div>
      </div>

      {err && <div className="mt-4 rounded-md border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200">{err}</div>}

      {/* Pareto Results + Before/After Comparison */}
      {opt && (
        <div className="mt-6 grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-7 glass-panel rounded-lg p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Pareto Frontier ({opt.pareto_solutions.length} non-dominated · {opt.feasible_count} feasible)
                </h2>
                <p className="text-xs text-[#9CA3AF]">Star marks balanced compromise closest to the ideal point</p>
              </div>
              <div className="flex gap-2 text-xs">
                <select value={xAxis} onChange={(e) => setXAxis(e.target.value)} className="rounded bg-[#0B0F17] border border-white/15 px-2 py-1 text-white">
                  <option value="total_specific_energy_kwh_t">X: Total Energy</option>
                  <option value="freshwater_m3_t">X: Freshwater</option>
                  <option value="reagent_consumption_gpt">X: Reagents</option>
                </select>
                <select value={yAxis} onChange={(e) => setYAxis(e.target.value)} className="rounded bg-[#0B0F17] border border-white/15 px-2 py-1 text-white">
                  <option value="cu_recovery_pct">Y: Recovery %</option>
                  <option value="concentrate_grade_pct">Y: Conc. Grade %</option>
                  <option value="margin_usd_h">Y: Margin $/h</option>
                </select>
                <select value={colorAxis} onChange={(e) => setColorAxis(e.target.value)} className="rounded bg-[#0B0F17] border border-white/15 px-2 py-1 text-white">
                  <option value="concentrate_grade_pct">Color: Grade %</option>
                  <option value="freshwater_m3_t">Color: Freshwater</option>
                </select>
              </div>
            </div>

            <PlotlyChart
              height={360}
              data={[
                {
                  x: opt.pareto_solutions.map((r) => Number(r[xAxis])),
                  y: opt.pareto_solutions.map((r) => Number(r[yAxis])),
                  mode: 'markers',
                  type: 'scatter',
                  name: 'Pareto Front',
                  marker: {
                    size: 11,
                    color: opt.pareto_solutions.map((r) => Number(r[colorAxis])),
                    colorscale: [
                      [0, '#22C55E'],
                      [0.5, '#3B9EFF'],
                      [1, '#E87924'],
                    ],
                    showscale: true,
                    colorbar: { title: { text: colorAxis, font: { size: 10, color: '#9CA3AF' } }, tickfont: { color: '#9CA3AF' } },
                    line: { color: 'rgba(255,255,255,0.45)', width: 1 },
                  },
                },
                {
                  x: [Number(opt.recommended[xAxis])],
                  y: [Number(opt.recommended[yAxis])],
                  mode: 'markers',
                  type: 'scatter',
                  name: 'Recommended Compromise',
                  marker: { size: 18, symbol: 'star', color: '#E87924', line: { color: '#fff', width: 1.5 } },
                },
              ]}
              layout={{
                xaxis: { title: { text: xAxis } },
                yaxis: { title: { text: yAxis } },
              }}
            />
          </div>

          <div className="xl:col-span-5 glass-panel rounded-lg p-6 flex flex-col justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2 mb-4">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                Before vs Recommended Scenario
              </h2>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-left uppercase text-[#9CA3AF]">
                    <th className="py-2 pr-2">Metric</th>
                    <th className="py-2 px-2 text-right">Baseline</th>
                    <th className="py-2 pl-2 text-right">Recommended</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6 font-mono">
                  {[
                    ['Cu Recovery (%)', `${opt.baseline.cu_recovery_pct.toFixed(2)}%`, `${Number(opt.recommended.cu_recovery_pct).toFixed(2)}%`],
                    ['Conc. Grade (% Cu)', `${opt.baseline.concentrate_grade_pct.toFixed(2)}%`, `${Number(opt.recommended.concentrate_grade_pct).toFixed(2)}%`],
                    ['Total Energy (kWh/t)', opt.baseline.total_specific_energy_kwh_t.toFixed(2), Number(opt.recommended.total_specific_energy_kwh_t).toFixed(2)],
                    ['Freshwater (m³/t)', opt.baseline.freshwater_m3_t.toFixed(3), Number(opt.recommended.freshwater_m3_t).toFixed(3)],
                    ['Reagents (g/t)', opt.baseline.reagent_consumption_gpt.toFixed(1), Number(opt.recommended.reagent_consumption_gpt).toFixed(1)],
                    ['Target P80 (µm)', opt.baseline.target_p80_um.toFixed(0), Number(opt.recommended.target_p80_um).toFixed(0)],
                    ['Feed Rate (t/h)', opt.baseline.feed_rate_tph.toFixed(0), Number(opt.recommended.feed_rate_tph).toFixed(0)],
                    ['Margin ($/h)', `$${opt.baseline.margin_usd_h.toLocaleString()}`, `$${Number(opt.recommended.margin_usd_h).toLocaleString()}`],
                  ].map(([m, b, rec]) => (
                    <tr key={m}>
                      <td className="py-2 pr-2 font-sans text-gray-300">{m}</td>
                      <td className="py-2 px-2 text-right text-[#9CA3AF]">{b}</td>
                      <td className="py-2 pl-2 text-right text-[#F59A52] font-semibold">{rec}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <button
              type="button"
              onClick={() => handleApplyRecommended(opt)}
              className="mt-5 w-full inline-flex items-center justify-center gap-2 rounded-md border border-[#E87924]/70 bg-[#E87924]/18 px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#E87924] transition"
            >
              Load recommended setpoints into Overview <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {optunaRes && (
        <div className="mt-6 glass-panel rounded-lg p-5">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#E87924] mb-1">
            Optuna Bayesian Single-Objective Margin Result (35 trials)
          </div>
          <div className="text-sm text-white font-mono">
            Best penalized objective: ${Number(optunaRes.best_objective_penalized).toLocaleString()} / h
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {Object.entries(optunaRes.best_params as Record<string, number>).map(([k, v]) => (
              <span key={k} className="rounded bg-[#0B0F17] border border-white/10 px-2.5 py-1 text-[11px] font-mono text-gray-200">
                {k}: <strong className="text-[#F59A52]">{v}</strong>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Ore-Hardness Drift Demo */}
      <div className="mt-6 glass-panel rounded-lg p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              Ore-Hardness Drift Scenario (Wi 10 → 18 kWh/t, Power-Capped at 6.2 MW)
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              Demonstrates how harder ore consumes grinding capacity, coarsens overflow P80, and
              reduces copper recovery until operating setpoints are adapted.
            </p>
          </div>
          <DataOriginBadge origin="simulated" label="Hypothetical Drift Demo" />
        </div>

        {drift.length > 0 && (
          <PlotlyChart
            height={360}
            data={[
              {
                x: drift.map((d) => d.hour),
                y: drift.map((d) => d.bond_work_index_kwh_t),
                name: 'Bond Wi (kWh/t)',
                type: 'scatter',
                mode: 'lines',
                line: { color: '#F59E0B', width: 2.4 },
              },
              {
                x: drift.map((d) => d.hour),
                y: drift.map((d) => d.grinding_energy_kwh_t),
                name: 'Grinding Energy (kWh/t)',
                type: 'scatter',
                mode: 'lines',
                line: { color: '#E87924', width: 2.4, dash: 'dash' },
              },
              {
                x: drift.map((d) => d.hour),
                y: drift.map((d) => d.cu_recovery_pct),
                name: 'Cu Recovery (%)',
                yaxis: 'y2',
                type: 'scatter',
                mode: 'lines',
                line: { color: '#22C55E', width: 2.6 },
              },
              {
                x: drift.map((d) => d.hour),
                y: drift.map((d) => d.actual_overflow_p80_um),
                name: 'Overflow P80 (µm)',
                yaxis: 'y2',
                type: 'scatter',
                mode: 'lines',
                line: { color: '#3B9EFF', width: 2.2 },
              },
            ]}
            layout={{
              margin: { l: 56, r: 72, t: 34, b: 44 },
              xaxis: { title: { text: 'Simulated Operating Hour' } },
              yaxis: { title: { text: 'Wi / Energy (kWh/t)', standoff: 10 }, range: [6, 20] },
              yaxis2: {
                title: { text: 'Recovery (%) / P80 (µm)', standoff: 14, font: { color: '#9CA3AF' } },
                overlaying: 'y',
                side: 'right',
                showgrid: false,
                tickfont: { color: '#9CA3AF' },
              },
            }}
          />
        )}
      </div>
    </div>
  )
}
