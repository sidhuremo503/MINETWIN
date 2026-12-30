import type {
  AIModelBundle,
  DriftRecord,
  FullSimulationResponse,
  MonitoringResponse,
  OptimisationResponse,
  PlantInputs,
  RecycleSweepPoint,
} from '../types/api'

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

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`API ${res.status}: ${text || res.statusText}`)
  }
  return res.json() as Promise<T>
}

export const api = {
  health: () => fetchJson<{ status: string; version: string; plant_name: string }>('/api/health'),
  simulateFull: (inputs: PlantInputs) =>
    fetchJson<FullSimulationResponse>('/api/simulate-full', {
      method: 'POST',
      body: JSON.stringify(inputs),
    }),
  monitorOpenMV: (contamination: number) =>
    fetchJson<MonitoringResponse>(`/api/monitoring/openmv?contamination=${contamination}`),
  monitorCopper: (contamination: number, inject_spikes: boolean) =>
    fetchJson<MonitoringResponse>('/api/monitoring/copper', {
      method: 'POST',
      body: JSON.stringify({ contamination, inject_spikes }),
    }),
  getAIModels: () => fetchJson<{ models: Record<string, AIModelBundle> }>('/api/ai/models'),
  predictSoftSensor: (slug: string, features: Record<string, number>) =>
    fetchJson<{ slug: string; target_col: string; model_name: string; prediction: number; data_origin: string }>(
      `/api/ai/predict/${slug}`,
      { method: 'POST', body: JSON.stringify({ features }) },
    ),
  runOptimisation: (params: {
    bond_work_index_kwh_t: number
    copper_grade_pct: number
    feed_f80_um: number
    pop_size: number
    n_gen: number
  }) =>
    fetchJson<OptimisationResponse>('/api/optimise', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  runOptuna: (params: {
    bond_work_index_kwh_t: number
    copper_grade_pct: number
    feed_f80_um: number
    n_trials: number
  }) =>
    fetchJson<{
      best_params: Record<string, number>
      best_objective_penalized: number
      n_trials: number
      summary: Record<string, number | string | boolean>
      note: string
    }>('/api/optimise/optuna', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  runOreDrift: (params: {
    initial_wi: number
    final_wi: number
    initial_grade_pct: number
    final_grade_pct: number
    target_p80_um: number
    cap_mill_power: boolean
    n_steps?: number
  }) =>
    fetchJson<{ data_origin: string; records: DriftRecord[] }>('/api/ore-drift', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  recycleSweep: (inputs: PlantInputs) =>
    fetchJson<{ sweep: RecycleSweepPoint[] }>('/api/sustainability/recycle-sweep', {
      method: 'POST',
      body: JSON.stringify(inputs),
    }),
  exportReport: (inputs: PlantInputs) =>
    fetchJson<{
      summary: Record<string, unknown>
      markdown: string
      flotation_table: Array<Record<string, unknown>>
    }>('/api/reports/export', {
      method: 'POST',
      body: JSON.stringify({ simulation: inputs, include_drift: true }),
    }),
  datasetInspection: () => fetchJson<Record<string, unknown>>('/api/datasets/inspection'),
}
