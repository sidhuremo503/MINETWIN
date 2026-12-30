import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Droplets,
  Gauge,
  Info,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  Zap,
} from 'lucide-react'
import { DataOriginBadge } from '../components/Brand'
import { AnimatedCounter } from '../components/AnimatedCounter'
import { PlotlyChart } from '../components/PlotlyChart'
import { usePlant } from '../context/PlantContext'

export function OverviewPage() {
  const { inputs, updateInput, resetInputs, simulation, loading, error } = usePlant()
  const [windowHrs, setWindowHrs] = useState<6 | 12 | 24>(24)

  const k = simulation?.summary
  const bk = simulation?.baseline

  const trendSlice = useMemo(() => {
    if (!simulation) return []
    return simulation.trend_24h.slice(-windowHrs)
  }, [simulation, windowHrs])

  const delta = (val?: number, base?: number, decimals = 2, suffix = '', invert = false) => {
    if (val === undefined || base === undefined) return null
    const d = val - base
    if (Math.abs(d) < 0.005) return <span className="text-xs text-[#9CA3AF]">0.00{suffix} vs base</span>
    const good = invert ? d < 0 : d > 0
    return (
      <span className={`text-xs font-medium ${good ? 'text-emerald-400' : 'text-rose-400'}`}>
        {d > 0 ? '▲' : '▼'} {d > 0 ? '+' : ''}
        {d.toFixed(decimals)}
        {suffix} vs base
      </span>
    )
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 pt-24 pb-16">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-white/10">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E87924]">
            Plant Overview
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mt-1.5">
            Operational Performance Dashboard
          </h1>
          <p className="text-sm text-[#9CA3AF] mt-1.5 max-w-2xl">
            Live connected plant model evaluating recovery, tailings losses, specific energy,
            water balance, and operating cost trade-offs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <DataOriginBadge origin="simulated" />
          {k?.mass_balance_passed && k?.water_balance_passed && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Closure &lt; 0.1% ({k.mass_closure_error_pct.toExponential(1)}%)
            </span>
          )}
          <button
            type="button"
            onClick={resetInputs}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-gray-200 hover:border-[#E87924]/60 hover:text-white"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset baseline
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-6 rounded-md border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error} — Start FastAPI backend with{' '}
          <code className="font-mono text-xs">uvicorn src.api.main:app --port 8000</code>
        </div>
      )}

      {/* Quick Live Control Bar */}
      <div className="mt-6 glass-panel rounded-lg p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-5 items-center">
        <label className="space-y-1.5">
          <div className="flex justify-between text-xs text-[#9CA3AF]">
            <span>Feed Rate</span>
            <span className="font-mono text-white">{inputs.feed_rate_tph.toFixed(0)} t/h</span>
          </div>
          <input
            type="range"
            min={300}
            max={620}
            step={10}
            value={inputs.feed_rate_tph}
            onChange={(e) => updateInput('feed_rate_tph', Number(e.target.value))}
            className="w-full"
          />
        </label>

        <label className="space-y-1.5">
          <div className="flex justify-between text-xs text-[#9CA3AF]">
            <span>Head Grade</span>
            <span className="font-mono text-white">{inputs.copper_grade_pct.toFixed(2)}% Cu</span>
          </div>
          <input
            type="range"
            min={0.4}
            max={1.3}
            step={0.02}
            value={inputs.copper_grade_pct}
            onChange={(e) => updateInput('copper_grade_pct', Number(e.target.value))}
            className="w-full"
          />
        </label>

        <label className="space-y-1.5">
          <div className="flex justify-between text-xs text-[#9CA3AF]">
            <span>Hardness (Wi)</span>
            <span className="font-mono text-white">{inputs.bond_work_index_kwh_t.toFixed(1)} kWh/t</span>
          </div>
          <input
            type="range"
            min={9}
            max={22}
            step={0.5}
            value={inputs.bond_work_index_kwh_t}
            onChange={(e) => updateInput('bond_work_index_kwh_t', Number(e.target.value))}
            className="w-full"
          />
        </label>

        <label className="space-y-1.5">
          <div className="flex justify-between text-xs text-[#9CA3AF]">
            <span>Target P80</span>
            <span className="font-mono text-white">{inputs.target_p80_um.toFixed(0)} µm</span>
          </div>
          <input
            type="range"
            min={80}
            max={220}
            step={5}
            value={inputs.target_p80_um}
            onChange={(e) => updateInput('target_p80_um', Number(e.target.value))}
            className="w-full"
          />
        </label>

        <label className="space-y-1.5">
          <div className="flex justify-between text-xs text-[#9CA3AF]">
            <span>Water Recycle</span>
            <span className="font-mono text-white">{Math.round(inputs.recycle_efficiency * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.55}
            max={0.94}
            step={0.01}
            value={inputs.recycle_efficiency}
            onChange={(e) => updateInput('recycle_efficiency', Number(e.target.value))}
            className="w-full"
          />
        </label>

        <label className="flex items-center gap-2.5 text-xs text-gray-200 cursor-pointer select-none justify-self-start lg:justify-self-end">
          <input
            type="checkbox"
            checked={inputs.cap_mill_power}
            onChange={(e) => updateInput('cap_mill_power', e.target.checked)}
            className="h-4 w-4 accent-[#E87924]"
          />
          <span>Enforce 6.2 MW motor cap</span>
        </label>
      </div>

      {/* Warnings */}
      {k && k.warnings.length > 0 && (
        <div className="mt-4 space-y-2">
          {k.warnings.map((w) => (
            <div
              key={w}
              className="flex items-center gap-2.5 rounded-md border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
              {w}
            </div>
          ))}
        </div>
      )}

      {/* 6 Core Requested KPI Cards */}
      <div className="mt-6 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="glass-card rounded-lg p-5">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#9CA3AF]">
            Feed Rate <Gauge className="w-4 h-4 text-[#E87924]" />
          </div>
          <div className="font-display text-2xl font-bold text-white mt-2">
            <AnimatedCounter value={k?.feed_rate_tph ?? 0} decimals={0} suffix=" t/h" />
          </div>
          <div className="mt-1">{delta(k?.feed_rate_tph, bk?.feed_rate_tph, 0, ' t/h')}</div>
        </div>

        <div className="glass-card rounded-lg p-5">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#9CA3AF]">
            Copper Grade <TrendingUp className="w-4 h-4 text-[#E87924]" />
          </div>
          <div className="font-display text-2xl font-bold text-white mt-2">
            <AnimatedCounter value={k?.copper_grade_pct ?? 0} decimals={2} suffix="%" />
          </div>
          <div className="mt-1">{delta(k?.copper_grade_pct, bk?.copper_grade_pct, 2, '%')}</div>
        </div>

        <div className="glass-card rounded-lg p-5">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#9CA3AF]">
            Cu Recovery <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="font-display text-2xl font-bold text-white mt-2">
            <AnimatedCounter value={k?.cu_recovery_pct ?? 0} decimals={2} suffix="%" />
          </div>
          <div className="mt-1">{delta(k?.cu_recovery_pct, bk?.cu_recovery_pct, 2, '%')}</div>
        </div>

        <div className="glass-card rounded-lg p-5">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#9CA3AF]">
            Conc. Grade <ShieldCheck className="w-4 h-4 text-sky-400" />
          </div>
          <div className="font-display text-2xl font-bold text-white mt-2">
            <AnimatedCounter value={k?.concentrate_grade_pct ?? 0} decimals={2} suffix="%" />
          </div>
          <div className="mt-1">{delta(k?.concentrate_grade_pct, bk?.concentrate_grade_pct, 2, '%')}</div>
        </div>

        <div className="glass-card rounded-lg p-5">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#9CA3AF]">
            Grinding Energy <Zap className="w-4 h-4 text-amber-400" />
          </div>
          <div className="font-display text-2xl font-bold text-white mt-2">
            <AnimatedCounter value={k?.grinding_energy_kwh_t ?? 0} decimals={2} suffix=" kWh/t" />
          </div>
          <div className="mt-1">{delta(k?.grinding_energy_kwh_t, bk?.grinding_energy_kwh_t, 2, '', true)}</div>
        </div>

        <div className="glass-card rounded-lg p-5">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#9CA3AF]">
            Freshwater <Droplets className="w-4 h-4 text-sky-400" />
          </div>
          <div className="font-display text-2xl font-bold text-white mt-2">
            <AnimatedCounter value={k?.freshwater_m3_t ?? 0} decimals={3} suffix=" m³/t" />
          </div>
          <div className="mt-1">{delta(k?.freshwater_m3_t, bk?.freshwater_m3_t, 3, '', true)}</div>
        </div>
      </div>

      {/* Main Charts Row */}
      <div className="mt-6 grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 glass-panel rounded-lg p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
            <div>
              <h2 className="font-display text-lg font-bold text-white">Plant Performance Trend</h2>
              <p className="text-xs text-[#9CA3AF]">Simulated hourly operating profile anchored on active inputs</p>
            </div>
            <div className="inline-flex rounded-md border border-white/10 bg-[#0B0F17] p-0.5">
              {([6, 12, 24] as const).map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setWindowHrs(h)}
                  className={`px-3 py-1 text-xs font-medium rounded-sm transition ${
                    windowHrs === h ? 'bg-[#E87924] text-white' : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {h}h
                </button>
              ))}
            </div>
          </div>

          <PlotlyChart
            height={300}
            data={[
              {
                x: trendSlice.map((r) => r.time_label),
                y: trendSlice.map((r) => r.cu_recovery_pct),
                name: 'Cu Recovery (%)',
                type: 'scatter',
                mode: 'lines+markers',
                line: { color: '#E87924', width: 2.5 },
                marker: { size: 5, color: '#E87924' },
                fill: 'tozeroy',
                fillcolor: 'rgba(232,121,36,0.12)',
              },
              {
                x: trendSlice.map((r) => r.time_label),
                y: trendSlice.map((r) => (r.feed_rate_tph / 620) * 100),
                customdata: trendSlice.map((r) => r.feed_rate_tph),
                hovertemplate: '%{customdata:.0f} t/h<extra>Throughput</extra>',
                name: 'Throughput Index (% of 620 t/h)',
                type: 'scatter',
                mode: 'lines+markers',
                line: { color: '#3B9EFF', width: 2.2 },
                marker: { size: 4, color: '#3B9EFF' },
                fill: 'tozeroy',
                fillcolor: 'rgba(59,158,255,0.09)',
              },
            ]}
            layout={{ yaxis: { range: [45, 102] }, margin: { l: 44, r: 34, t: 32, b: 42 } }}
          />
        </div>

        <div className="xl:col-span-5 glass-panel rounded-lg p-6">
          <h2 className="font-display text-lg font-bold text-white">Copper Loss & Recovery Map</h2>
          <p className="text-xs text-[#9CA3AF] mb-2">Elemental Cu distribution across flotation streams (t/h Cu)</p>
          {simulation && (
            <PlotlyChart
              height={300}
              data={[
                {
                  type: 'sankey',
                  node: {
                    pad: 14,
                    thickness: 16,
                    line: { color: 'rgba(255,255,255,0.2)', width: 0.7 },
                    label: simulation.cu_sankey.labels,
                    color: ['#E87924', '#475569', '#22C55E', '#F43F5E', '#16A34A', '#3B9EFF', '#F59E0B', '#E11D48'],
                  },
                  link: {
                    source: simulation.cu_sankey.sources,
                    target: simulation.cu_sankey.targets,
                    value: simulation.cu_sankey.values,
                    color: [
                      'rgba(232,121,36,0.42)',
                      'rgba(34,197,94,0.45)',
                      'rgba(244,63,94,0.35)',
                      'rgba(34,197,94,0.65)',
                      'rgba(245,158,11,0.38)',
                      'rgba(59,158,255,0.4)',
                      'rgba(244,63,94,0.62)',
                    ],
                  },
                },
              ]}
              layout={{ margin: { l: 10, r: 10, t: 18, b: 12 } }}
            />
          )}
        </div>
      </div>

      {/* Bottom Row: Process Insights + Status & Audit */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-panel rounded-lg p-6">
          <h2 className="font-display text-lg font-bold text-white mb-4">AI-Generated Process Insights</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {simulation?.insights.map((ins) => {
              const color =
                ins.severity === 'alert'
                  ? 'border-rose-500/35 bg-rose-500/10'
                  : ins.severity === 'warning'
                    ? 'border-amber-500/35 bg-amber-500/10'
                    : ins.severity === 'healthy'
                      ? 'border-emerald-500/30 bg-emerald-500/8'
                      : 'border-white/10 bg-white/[0.03]'
              return (
                <div key={ins.title} className={`rounded-md border p-4 ${color}`}>
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-[#9CA3AF]">
                    <Info className="w-3.5 h-3.5 text-[#E87924]" />
                    {ins.category}
                  </div>
                  <div className="text-sm font-semibold text-white mt-1.5">{ins.title}</div>
                  <p className="text-xs text-[#D1D5DB] mt-1 leading-relaxed">{ins.detail}</p>
                </div>
              )
            })}
          </div>
        </div>

        <div className="lg:col-span-5 glass-panel rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-bold text-white">Balance & Economics Audit</h2>
            <span className="text-[11px] font-mono text-emerald-400">
              {loading ? 'RECOMPUTING...' : 'CONVERGED'}
            </span>
          </div>
          {simulation && (
            <div className="space-y-2.5 text-sm">
              {[
                ['Dry Solids Closure Error', `${simulation.mass_balance.solids_closure_error_pct.toExponential(2)}%`],
                ['Copper Metal Closure Error', `${simulation.mass_balance.cu_closure_error_pct.toExponential(2)}%`],
                ['External Water Closure Error', `${simulation.water.closure_error_pct.toExponential(2)}%`],
                ['Overflow P80 (Actual)', `${simulation.summary.actual_overflow_p80_um.toFixed(1)} µm`],
                ['Circulating Load', `${simulation.summary.circulating_load_pct.toFixed(1)}%`],
                ['Mill Power Utilization', `${simulation.summary.mill_power_utilization_pct.toFixed(1)}% (${simulation.summary.grinding_power_kw.toLocaleString()} kW)`],
                ['Operating Cost (Assumed)', `$${simulation.summary.operating_cost_usd_t.toFixed(2)} / t`],
                ['Indicative Plant Margin', `$${simulation.summary.margin_usd_h.toLocaleString()} / h`],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between py-1.5 border-b border-white/8 last:border-0">
                  <span className="text-[#9CA3AF] text-xs">{label}</span>
                  <span className="font-mono text-xs text-white font-medium">{value}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
