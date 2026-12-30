import { useEffect, useState } from 'react'
import { Database, Download, FileJson, FileSpreadsheet, FileText, Printer } from 'lucide-react'
import { DataOriginBadge } from '../components/Brand'
import { usePlant } from '../context/PlantContext'
import { api } from '../lib/api'

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function ReportsPage() {
  const { inputs, simulation, lastOptimisation } = usePlant()
  const [markdown, setMarkdown] = useState('')
  const [inspection, setInspection] = useState<Record<string, unknown> | null>(null)

  useEffect(() => {
    api
      .exportReport(inputs)
      .then((res) => setMarkdown(res.markdown))
      .catch(() => {})
    api
      .datasetInspection()
      .then((res) => setInspection(res))
      .catch(() => {})
  }, [inputs])

  const exportJson = () => {
    if (!simulation) return
    const payload = {
      generated_at: new Date().toISOString(),
      inputs,
      summary: simulation.summary,
      mass_balance: simulation.mass_balance,
      water_balance: simulation.water,
      flotation_table: simulation.flotation_table,
      latest_optimisation: lastOptimisation
        ? {
            feasible_count: lastOptimisation.feasible_count,
            recommended: lastOptimisation.recommended,
          }
        : null,
    }
    triggerDownload('minetwin_report.json', JSON.stringify(payload, null, 2), 'application/json')
  }

  const exportCsvStreams = () => {
    if (!simulation) return
    const headers = ['stream', 'solids_tph', 'cu_tph', 'gangue_tph', 'cu_grade_pct']
    const rows = simulation.flotation_table.map((r) =>
      [r.stage, r.solids_tph, r.cu_tph, r.gangue_tph, r.cu_grade_pct].join(','),
    )
    triggerDownload('minetwin_mass_balance_streams.csv', [headers.join(','), ...rows].join('\n'), 'text/csv')
  }

  const exportCsvPareto = () => {
    if (!lastOptimisation || lastOptimisation.pareto_solutions.length === 0) return
    const keys = Object.keys(lastOptimisation.pareto_solutions[0])
    const rows = lastOptimisation.pareto_solutions.map((r) => keys.map((k) => String(r[k])).join(','))
    triggerDownload('minetwin_pareto_solutions.csv', [keys.join(','), ...rows].join('\n'), 'text/csv')
  }

  const ironInfo = (inspection?.iron_flotation as { rows?: number; columns_count?: number; date_min?: string; date_max?: string } | undefined) ?? {}
  const openmvInfo = (inspection?.zinc_lead_flotation as { rows?: number; columns_count?: number } | undefined) ?? {}

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 pt-24 pb-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-white/10">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E87924]">
            Reports & Exports
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mt-1.5">
            Engineering Reports, Balances & Dataset Audits
          </h1>
          <p className="text-sm text-[#9CA3AF] mt-1.5 max-w-2xl">
            Export simulation snapshots, mass and water balance tables, optimisation Pareto sets,
            or print directly to PDF.
          </p>
        </div>
        <div className="flex items-center gap-2.5 no-print">
          <DataOriginBadge origin="simulated" />
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-md border border-white/20 bg-white/[0.04] px-4 py-2 text-xs font-semibold text-white hover:border-[#E87924]/70"
          >
            <Printer className="w-4 h-4 text-[#E87924]" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Export Action Cards */}
      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 no-print">
        <button
          type="button"
          onClick={exportJson}
          className="glass-card rounded-lg p-5 text-left group"
        >
          <FileJson className="w-6 h-6 text-[#E87924] mb-3" />
          <div className="font-display text-base font-bold text-white group-hover:text-[#F59A52]">
            Simulation JSON
          </div>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Full KPIs, mass/water balances, inputs & optimisation snapshot.
          </p>
          <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#F59A52]">
            <Download className="w-3.5 h-3.5" /> Download .json
          </span>
        </button>

        <button
          type="button"
          onClick={exportCsvStreams}
          className="glass-card rounded-lg p-5 text-left group"
        >
          <FileSpreadsheet className="w-6 h-6 text-emerald-400 mb-3" />
          <div className="font-display text-base font-bold text-white group-hover:text-emerald-300">
            Mass Balance CSV
          </div>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Rougher, scavenger, cleaner, concentrate, and tailings stream flows.
          </p>
          <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
            <Download className="w-3.5 h-3.5" /> Download .csv
          </span>
        </button>

        <button
          type="button"
          onClick={() => triggerDownload('minetwin_report.md', markdown, 'text/markdown')}
          className="glass-card rounded-lg p-5 text-left group"
        >
          <FileText className="w-6 h-6 text-sky-400 mb-3" />
          <div className="font-display text-base font-bold text-white group-hover:text-sky-300">
            Markdown Report
          </div>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Clean executive engineering summary ready for GitHub or docs.
          </p>
          <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-sky-300">
            <Download className="w-3.5 h-3.5" /> Download .md
          </span>
        </button>

        <button
          type="button"
          onClick={exportCsvPareto}
          disabled={!lastOptimisation}
          className="glass-card rounded-lg p-5 text-left group disabled:opacity-45"
        >
          <FileSpreadsheet className="w-6 h-6 text-amber-400 mb-3" />
          <div className="font-display text-base font-bold text-white">
            Pareto Solutions CSV
          </div>
          <p className="text-xs text-[#9CA3AF] mt-1">
            {lastOptimisation
              ? `${lastOptimisation.pareto_solutions.length} NSGA-II solutions ready to export.`
              : 'Run NSGA-II in Optimisation Lab first to enable export.'}
          </p>
          <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-amber-300">
            <Download className="w-3.5 h-3.5" /> {lastOptimisation ? 'Download .csv' : 'Pending run'}
          </span>
        </button>
      </div>

      {/* Verified Industrial Dataset Provenance Card */}
      <div className="mt-6 glass-panel rounded-lg p-6">
        <div className="flex items-center gap-2 text-white font-display text-lg font-bold mb-4">
          <Database className="w-5 h-5 text-[#E87924]" />
          Verified Dataset Inventory
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="rounded-md border border-emerald-500/25 bg-emerald-500/6 p-4">
            <div className="text-emerald-300 font-semibold uppercase tracking-wider text-[10px]">
              Real Industrial Dataset A
            </div>
            <div className="text-sm font-bold text-white mt-1">Iron Ore Flotation (Kaggle CC0)</div>
            <div className="font-mono text-[#D1D5DB] mt-2">
              {(ironInfo.rows ?? 737453).toLocaleString()} rows × {ironInfo.columns_count ?? 24} columns
            </div>
            <div className="text-[#9CA3AF] mt-1">
              {ironInfo.date_min ?? '2017-03-10'} → {ironInfo.date_max ?? '2017-09-09'}
            </div>
          </div>

          <div className="rounded-md border border-emerald-500/25 bg-emerald-500/6 p-4">
            <div className="text-emerald-300 font-semibold uppercase tracking-wider text-[10px]">
              Real Industrial Dataset C
            </div>
            <div className="text-sm font-bold text-white mt-1">Zinc-Lead PLC Cell (OpenMV)</div>
            <div className="font-mono text-[#D1D5DB] mt-2">
              {(openmvInfo.rows ?? 2922).toLocaleString()} rows × {openmvInfo.columns_count ?? 6} columns
            </div>
            <div className="text-[#9CA3AF] mt-1">Open access · Isolation Forest screening</div>
          </div>

          <div className="rounded-md border border-[#E87924]/30 bg-[#E87924]/8 p-4">
            <div className="text-[#F59A52] font-semibold uppercase tracking-wider text-[10px]">
              Simulated Dataset
            </div>
            <div className="text-sm font-bold text-white mt-1">MINETWIN Copper Flowsheet</div>
            <div className="font-mono text-[#D1D5DB] mt-2">1,500 hourly rows · physics model</div>
            <div className="text-[#9CA3AF] mt-1">
              MDPI copper papers confirmed confidential; synthetic data explicitly tagged
            </div>
          </div>
        </div>
      </div>

      {/* Rendered Report Preview */}
      <div className="mt-6 glass-panel rounded-lg p-6">
        <h2 className="font-display text-lg font-bold text-white mb-3">
          Live Report Preview (Markdown Source)
        </h2>
        <pre className="rounded-md bg-[#0B0F17] border border-white/10 p-5 text-xs font-mono text-[#E5E7EB] overflow-x-auto whitespace-pre-wrap leading-relaxed">
          {markdown || 'Generating report preview from FastAPI backend...'}
        </pre>
      </div>
    </div>
  )
}
