import type {
  AIModelBundle,
  DriftRecord,
  FullSimulationResponse,
  MonitoringResponse,
  OptimisationResponse,
  PlantInputs,
  RecycleSweepPoint,
} from '../types/api'
import {
  buildMarkdownReportLocal,
  recycleSweepLocal,
  runOptimisationLocal,
  runOreDriftLocal,
  simulateFullLocal,
} from './physicsEngine'

export const DEFAULT_INPUTS: PlantInputs = {
  feed_rate_tph: 500,
  copper_grade_pct: 0.8,
  bond_work_index_kwh_t: 14.0,
  feed_f80_um: 10000,
  target_p80_um: 150,
  moisture_pct: 3.5,
  feed_pressure_kpa: 110,
  collector_gpt: 35,
  frother_gpt: 22,
  air_flow_m3_min: 45,
  froth_depth_cm: 18,
  pulp_ph: 10.2,
  rougher_time_min: 12,
  flotation_solids_pct: 33,
  recycle_efficiency: 0.85,
  cap_mill_power: false,
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? ''

// Cache detection so static deployments don't spam 404 network requests on every slider tick
let backendUnavailable = false

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  })
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`)
  }
  const ct = res.headers.get('content-type') ?? ''
  if (!ct.includes('application/json')) {
    throw new Error('Non-JSON response')
  }
  return res.json() as Promise<T>
}

async function fetchSnapshot<T>(filename: string): Promise<T> {
  const res = await fetch(`/snapshots/${filename}`)
  if (!res.ok) throw new Error(`Snapshot ${filename} missing (${res.status})`)
  return res.json() as Promise<T>
}

async function withFallback<T>(remote: () => Promise<T>, local: () => Promise<T> | T): Promise<{ data: T; live: boolean }> {
  if (!backendUnavailable) {
    try {
      const data = await remote()
      return { data, live: true }
    } catch {
      backendUnavailable = true
    }
  }
  return { data: await local(), live: false }
}

export const isUsingLocalEngine = () => backendUnavailable

export const api = {
  health: () => fetchJson<{ status: string; version: string; plant_name: string }>('/api/health'),

  simulateFullWithMeta: (inputs: PlantInputs) =>
    withFallback<FullSimulationResponse>(
      () => fetchJson<FullSimulationResponse>('/api/simulate-full', { method: 'POST', body: JSON.stringify(inputs) }),
      () => simulateFullLocal(inputs),
    ),

  simulateFull: async (inputs: PlantInputs) => (await api.simulateFullWithMeta(inputs)).data,

  monitorOpenMV: async (contamination: number): Promise<MonitoringResponse> =>
    (
      await withFallback<MonitoringResponse>(
        () => fetchJson<MonitoringResponse>(`/api/monitoring/openmv?contamination=${contamination}`),
        () => fetchSnapshot<MonitoringResponse>('openmv_monitoring.json'),
      )
    ).data,

  monitorCopper: async (contamination: number, inject_spikes: boolean): Promise<MonitoringResponse> =>
    (
      await withFallback<MonitoringResponse>(
        () =>
          fetchJson<MonitoringResponse>('/api/monitoring/copper', {
            method: 'POST',
            body: JSON.stringify({ contamination, inject_spikes }),
          }),
        () => fetchSnapshot<MonitoringResponse>('copper_monitoring.json'),
      )
    ).data,

  getAIModels: async (): Promise<{ models: Record<string, AIModelBundle> }> =>
    (
      await withFallback<{ models: Record<string, AIModelBundle> }>(
        () => fetchJson<{ models: Record<string, AIModelBundle> }>('/api/ai/models'),
        () => fetchSnapshot<{ models: Record<string, AIModelBundle> }>('ai_models.json'),
      )
    ).data,

  predictSoftSensor: async (slug: string, features: Record<string, number>) =>
    (
      await withFallback(
        () =>
          fetchJson<{ slug: string; target_col: string; model_name: string; prediction: number; data_origin: string }>(
            `/api/ai/predict/${slug}`,
            { method: 'POST', body: JSON.stringify({ features }) },
          ),
        async () => {
          const snap = await fetchSnapshot<{ models: Record<string, AIModelBundle> }>('ai_models.json')
          const b = snap.models[slug]
          const basePred =
            b.y_pred_sample.reduce((a, v) => a + v, 0) / Math.max(b.y_pred_sample.length, 1)
          let delta = 0
          for (const imp of b.importance) {
            const val = features[imp.Feature] ?? b.feature_medians[imp.Feature] ?? 0
            const med = b.feature_medians[imp.Feature] ?? 0
            const range = b.feature_ranges[imp.Feature] ?? [med - 1, med + 1]
            const halfSpan = Math.max((range[1] - range[0]) / 2, 1e-6)
            const normShift = Math.max(-2, Math.min(2, (val - med) / halfSpan))
            delta += normShift * imp.Mean_Signed_SHAP
          }
          return {
            slug,
            target_col: b.target_col,
            model_name: `${b.best_model_name} (SHAP approx.)`,
            prediction: Number(Math.max(0, basePred + delta).toFixed(4)),
            data_origin: b.data_origin,
          }
        },
      )
    ).data,

  runOptimisation: async (params: {
    bond_work_index_kwh_t: number
    copper_grade_pct: number
    feed_f80_um: number
    pop_size: number
    n_gen: number
  }): Promise<OptimisationResponse> =>
    (
      await withFallback<OptimisationResponse>(
        () => fetchJson<OptimisationResponse>('/api/optimise', { method: 'POST', body: JSON.stringify(params) }),
        () => runOptimisationLocal(params),
      )
    ).data,

  runOptuna: async (params: {
    bond_work_index_kwh_t: number
    copper_grade_pct: number
    feed_f80_um: number
    n_trials: number
  }): Promise<{
    best_params: Record<string, number>
    best_objective_penalized: number
    n_trials: number
    summary: Record<string, number | string | boolean>
    note: string
  }> =>
    (
      await withFallback(
        () =>
          fetchJson<{
            best_params: Record<string, number>
            best_objective_penalized: number
            n_trials: number
            summary: Record<string, number | string | boolean>
            note: string
          }>('/api/optimise/optuna', { method: 'POST', body: JSON.stringify(params) }),
        () => {
          const pareto = runOptimisationLocal({ ...params, pop_size: 28, n_gen: 12 })
          const bestMarginRow = pareto.pareto_solutions.reduce(
            (best, row) => (Number(row.margin_usd_h) > Number(best.margin_usd_h) ? row : best),
            pareto.pareto_solutions[0],
          )
          const best_params: Record<string, number> = {}
          for (const k of [
            'feed_rate_tph',
            'target_p80_um',
            'collector_gpt',
            'air_flow_m3_min',
            'froth_depth_cm',
            'rougher_time_min',
            'flotation_solids_pct',
            'recycle_efficiency',
          ]) {
            best_params[k] = Number(bestMarginRow[k])
          }
          return {
            best_params,
            best_objective_penalized: Number(bestMarginRow.margin_usd_h),
            n_trials: params.n_trials,
            summary: bestMarginRow,
            note: 'Client-side margin search (run local FastAPI for Optuna TPE).',
          }
        },
      )
    ).data,

  runOreDrift: async (params: {
    initial_wi: number
    final_wi: number
    initial_grade_pct: number
    final_grade_pct: number
    target_p80_um: number
    cap_mill_power: boolean
    n_steps?: number
  }): Promise<{ data_origin: string; records: DriftRecord[] }> =>
    (
      await withFallback(
        () =>
          fetchJson<{ data_origin: string; records: DriftRecord[] }>('/api/ore-drift', {
            method: 'POST',
            body: JSON.stringify(params),
          }),
        () => ({ data_origin: 'simulated_physics_model', records: runOreDriftLocal(params) }),
      )
    ).data,

  recycleSweep: async (inputs: PlantInputs): Promise<{ sweep: RecycleSweepPoint[] }> =>
    (
      await withFallback(
        () =>
          fetchJson<{ sweep: RecycleSweepPoint[] }>('/api/sustainability/recycle-sweep', {
            method: 'POST',
            body: JSON.stringify(inputs),
          }),
        () => ({ sweep: recycleSweepLocal(inputs) }),
      )
    ).data,

  exportReport: async (inputs: PlantInputs) =>
    (
      await withFallback(
        () =>
          fetchJson<{
            summary: Record<string, unknown>
            markdown: string
            flotation_table: Array<Record<string, unknown>>
          }>('/api/reports/export', {
            method: 'POST',
            body: JSON.stringify({ simulation: inputs, include_drift: true }),
          }),
        () =>
          buildMarkdownReportLocal(inputs) as unknown as {
            summary: Record<string, unknown>
            markdown: string
            flotation_table: Array<Record<string, unknown>>
          },
      )
    ).data,

  datasetInspection: async (): Promise<Record<string, unknown>> =>
    (
      await withFallback<Record<string, unknown>>(
        () => fetchJson<Record<string, unknown>>('/api/datasets/inspection'),
        () => fetchSnapshot<Record<string, unknown>>('dataset_inspection.json'),
      )
    ).data,
}
