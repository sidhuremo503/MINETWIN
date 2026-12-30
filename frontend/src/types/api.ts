export interface PlantInputs {
  feed_rate_tph: number
  copper_grade_pct: number
  bond_work_index_kwh_t: number
  feed_f80_um: number
  target_p80_um: number
  moisture_pct: number
  feed_pressure_kpa: number
  collector_gpt: number
  frother_gpt: number
  air_flow_m3_min: number
  froth_depth_cm: number
  pulp_ph: number
  rougher_time_min: number
  flotation_solids_pct: number
  recycle_efficiency: number
  cap_mill_power: boolean
}

export interface PlantSummary {
  data_origin: string
  feed_rate_tph: number
  copper_grade_pct: number
  bond_work_index_kwh_t: number
  target_p80_um: number
  actual_overflow_p80_um: number
  cu_recovery_pct: number
  concentrate_grade_pct: number
  tailings_grade_pct: number
  concentrate_mass_tph: number
  tailings_mass_tph: number
  cu_produced_tph: number
  cu_lost_in_tailings_tph: number
  grinding_energy_kwh_t: number
  total_specific_energy_kwh_t: number
  grinding_power_kw: number
  mill_power_utilization_pct: number
  circulating_load_pct: number
  freshwater_m3_t: number
  water_recycle_pct: number
  reagent_consumption_gpt: number
  operating_cost_usd_t: number
  margin_usd_h: number
  mass_closure_error_pct: number
  cu_closure_error_pct: number
  water_closure_error_pct: number
  mass_balance_passed: boolean
  water_balance_passed: boolean
  grinding_converged: boolean
  flotation_converged: boolean
  warnings: string[]
}

export interface FlowsheetStage {
  id: string
  step: number
  name: string
  category: string
  status: 'healthy' | 'warning' | 'alert'
  solids_tph: number
  water_tph: number
  grade_pct: number
  summary: string
  equation: string
  params: Record<string, string>
  outputs: string[]
}

export interface TrendPoint {
  time_label: string
  hour: number
  feed_rate_tph: number
  cu_recovery_pct: number
  concentrate_grade_pct: number
  grinding_energy_kwh_t: number
  total_energy_kwh_t: number
  freshwater_m3_t: number
  bond_work_index_kwh_t: number
}

export interface ProcessInsight {
  category: string
  severity: 'healthy' | 'warning' | 'alert' | 'info'
  title: string
  detail: string
}

export interface FullSimulationResponse {
  summary: PlantSummary
  baseline: PlantSummary
  stages: FlowsheetStage[]
  psd: {
    sizes_um: number[]
    mill_discharge_pct: number[]
    overflow_pct: number[]
    underflow_pct: number[]
    pbm_feed_p80_um: number
    pbm_prod_p80_um: number
  }
  partition: {
    midpoints_um: number[]
    corrected_pct: number[]
    actual_pct: number[]
    d50c_um: number
    rf: number
  }
  convergence_history: number[]
  flotation_table: Array<{
    stage: string
    solids_tph: number
    cu_tph: number
    gangue_tph: number
    cu_grade_pct: number
  }>
  cu_sankey: {
    labels: string[]
    sources: number[]
    targets: number[]
    values: number[]
  }
  water: {
    ore_moisture_m3h: number
    freshwater_makeup_m3h: number
    recycled_process_water_m3h: number
    total_process_water_m3h: number
    water_in_concentrate_m3h: number
    water_in_tsf_tailings_m3h: number
    evaporation_seepage_loss_m3h: number
    unrecovered_bleed_loss_m3h: number
    total_external_in_m3h: number
    total_external_out_m3h: number
    closure_error_pct: number
    freshwater_per_tonne_m3_t: number
    total_water_per_tonne_m3_t: number
    recycle_ratio_pct: number
    tailings_solids_tph: number
    passed: boolean
  }
  mass_balance: {
    fresh_feed_solids_tph: number
    concentrate_solids_tph: number
    tailings_solids_tph: number
    solids_closure_error_pct: number
    fresh_feed_cu_tph: number
    concentrate_cu_tph: number
    tailings_cu_tph: number
    cu_closure_error_pct: number
    passed: boolean
  }
  trend_24h: TrendPoint[]
  insights: ProcessInsight[]
}

export interface MonitoringResponse {
  data_origin: string
  source_label: string
  total_rows: number
  anomaly_count: number
  anomaly_pct: number
  sensor_spike_count: number
  process_regime_count: number
  channels: string[]
  disclaimer: string
  series: Array<Record<string, string | number | boolean>>
  top_anomalies: Array<Record<string, string | number | boolean>>
}

export interface SoftSensorMetric {
  Model: string
  Val_MAE: number
  Val_RMSE: number
  Val_R2: number
  Test_MAE: number
  Test_RMSE: number
  Test_R2: number
}

export interface ShapEntry {
  Feature: string
  Mean_Abs_SHAP: number
  Mean_Signed_SHAP: number
}

export interface AIModelBundle {
  dataset_name: string
  data_origin: string
  target_col: string
  feature_cols: string[]
  dropped_leakage_cols: string[]
  best_model_name: string
  metrics: SoftSensorMetric[]
  train_period: [string, string]
  test_period: [string, string]
  n_train: number
  n_val: number
  n_test: number
  test_index_sample: string[]
  y_test_sample: number[]
  y_pred_sample: number[]
  importance: ShapEntry[]
  feature_medians: Record<string, number>
  feature_ranges: Record<string, [number, number]>
}

export interface OptimisationResponse {
  note: string
  feasible_count: number
  baseline: PlantSummary
  recommended: Record<string, number | boolean>
  pareto_solutions: Array<Record<string, number | boolean>>
}

export interface DriftRecord {
  hour: number
  bond_work_index_kwh_t: number
  copper_grade_pct: number
  grinding_energy_kwh_t: number
  grinding_power_kw: number
  mill_power_utilization_pct: number
  actual_overflow_p80_um: number
  cu_recovery_pct: number
  concentrate_grade_pct: number
  cu_lost_in_tailings_tph: number
  operating_cost_usd_t: number
  margin_usd_h: number
  power_limited: boolean
}

export interface RecycleSweepPoint {
  recycle_efficiency_pct: number
  freshwater_m3_t: number
  freshwater_makeup_m3h: number
  recycled_m3h: number
  water_closure_error_pct: number
}
