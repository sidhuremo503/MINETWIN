/**
 * Exact client-side port of MINETWIN's Python engineering simulation equations.
 * Used automatically when the site is deployed statically (e.g. Vercel without FastAPI),
 * ensuring zero API 404 errors while conserving mass and water to < 1e-9%.
 *
 * NOTE: Mirrors config/plant_config.yaml and config/equipment_parameters.yaml verbatim.
 * All copper concentrator parameters are illustrative engineering assumptions.
 */
import type {
  DriftRecord,
  FlowsheetStage,
  FullSimulationResponse,
  OptimisationResponse,
  PlantInputs,
  PlantSummary,
  ProcessInsight,
  RecycleSweepPoint,
  TrendPoint,
} from '../types/api'

const SIZE_CLASSES_UM = [
  15, 25, 38, 53, 75, 106, 150, 212, 300, 425, 600, 850, 1180, 1700, 2360, 4750,
]

const PLANT = {
  ore_sg: 2.75,
  cu_mineral_grade_pct: 34.6,
  mill_capacity_kw: 6200,
  mill_ef: 1.0,
  mill_discharge_solids_pct: 70.0,
  max_cl_pct: 400.0,
  max_util_pct: 95.0,
  crushing_wi: 12.5,
  rom_f80_um: 120000.0,
  base_pressure_kpa: 110.0,
  sharpness_m: 3.0,
  rf: 0.28,
  optimal_p80_um: 105.0,
  conc_thick_solids_pct: 68.0,
  tail_thick_solids_pct: 58.0,
  evap_loss_pct: 6.0,
  fw_cost: 0.85,
  energy_cost: 0.11,
  reagent_cost: 3.2,
  cu_price: 9000.0,
  min_grade_pct: 22.0,
  min_recovery_pct: 80.0,
  tol_pct: 0.1,
  rougher: { t: 12, r_inf_cu: 0.88, k_cu: 0.22, r_inf_g: 0.14, k_g: 0.11 },
  scavenger: { t: 14, r_inf_cu: 0.68, k_cu: 0.15, r_inf_g: 0.12, k_g: 0.10, col: 15, froth: 10 },
  cleaner: { t: 10, r_inf_cu: 0.93, k_cu: 0.34, r_inf_g: 0.24, k_g: 0.13 },
}

const DEFAULT_BASE_INPUTS: PlantInputs = {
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

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

function bondSpecificEnergy(wi: number, f80: number, p80: number, ef = 1.0): number {
  return wi * (10 / Math.sqrt(p80) - 10 / Math.sqrt(f80)) * ef
}

function solveP80FromEnergy(wi: number, f80: number, e: number, ef = 1.0): number {
  const invSqrt = e / (ef * wi * 10) + 1 / Math.sqrt(f80)
  return 1 / (invSqrt * invSqrt)
}

function midpoints(sizes: number[]): number[] {
  return sizes.map((s, i) => Math.sqrt((i === 0 ? s * 0.25 : sizes[i - 1]) * s))
}

function psdMassFractions(sizes: number[], p80: number, gamma = 1.0): number[] {
  const x63 = p80 / Math.pow(-Math.log(0.2), 1 / gamma)
  const cum = sizes.map((s) => 1 - Math.exp(-Math.pow(s / x63, gamma)))
  const fracs = cum.map((c, i) => {
    if (i === 0) return c
    if (i === sizes.length - 1) return 1 - cum[i - 2]
    return c - cum[i - 1]
  })
  const pos = fracs.map((v) => Math.max(0, v))
  const total = pos.reduce((a, b) => a + b, 0) || 1
  return pos.map((v) => v / total)
}

function computePX(sizes: number[], masses: number[], frac = 0.8): number {
  const total = masses.reduce((a, b) => a + b, 0)
  if (total <= 0) return 0
  let running = 0
  const cum = masses.map((m) => {
    running += m / total
    return running
  })
  if (frac <= cum[0]) return sizes[0] * (frac / Math.max(cum[0], 1e-12))
  for (let i = 1; i < sizes.length; i++) {
    if (frac <= cum[i]) {
      const span = cum[i] - cum[i - 1]
      if (span <= 0) return sizes[i]
      const a = (frac - cum[i - 1]) / span
      return Math.exp(Math.log(sizes[i - 1]) + a * (Math.log(sizes[i]) - Math.log(sizes[i - 1])))
    }
  }
  return sizes[sizes.length - 1]
}

function cumPct(vec: number[]): number[] {
  const s = vec.reduce((a, b) => a + b, 0) || 1
  let acc = 0
  return vec.map((v) => {
    acc += (v / s) * 100
    return Number(acc.toFixed(2))
  })
}

function waterFromSolidsPct(solids: number, pct: number): number {
  const f = pct / 100
  return (solids * (1 - f)) / f
}

function firstOrderRecovery(rInf: number, k: number, t: number): number {
  return clamp(rInf * (1 - Math.exp(-k * t)), 0, 1)
}

function liberationFactor(p80: number): number {
  const opt = PLANT.optimal_p80_um
  if (p80 >= opt) return Math.max(0.62, 1 - 0.34 * Math.pow((p80 - opt) / 140, 1.35))
  return Math.max(0.82, 1 - 0.16 * Math.pow((opt - p80) / 100, 1.4))
}

function runRaw(inp: PlantInputs) {
  const moistureWater = inp.feed_rate_tph / (1 - inp.moisture_pct / 100) - inp.feed_rate_tph
  const wetFeed = inp.feed_rate_tph + moistureWater
  const feedCu = inp.feed_rate_tph * (inp.copper_grade_pct / 100)

  // Closed-circuit grinding convergence
  const mids = midpoints(SIZE_CLASSES_UM)
  let recycleVec = new Array<number>(SIZE_CLASSES_UM.length).fill(0)
  const clHist: number[] = []
  let converged = false
  let millDischargeVec: number[] = []
  let ofVec: number[] = []
  let ufVec: number[] = []
  let ec: number[] = []
  let ea: number[] = []
  let d50c = inp.target_p80_um * 1.58
  let actualE = 0
  let actualPower = 0
  let actualP80 = inp.target_p80_um
  let powerLimited = false
  let dischargeWater = 0
  let ufSolids = 0
  let ofSolids = 0
  let ufP80 = 0
  let ofP80 = 0
  let totalMillFeed = inp.feed_rate_tph

  for (let it = 0; it < 120; it++) {
    const totalRec = recycleVec.reduce((a, b) => a + b, 0)
    totalMillFeed = inp.feed_rate_tph + totalRec
    const reqE = bondSpecificEnergy(inp.bond_work_index_kwh_t, inp.feed_f80_um, inp.target_p80_um, PLANT.mill_ef)
    const reqP = reqE * inp.feed_rate_tph
    powerLimited = false
    actualE = reqE
    actualPower = reqP
    actualP80 = inp.target_p80_um
    if (inp.cap_mill_power && reqP > PLANT.mill_capacity_kw) {
      powerLimited = true
      actualPower = PLANT.mill_capacity_kw
      actualE = actualPower / Math.max(inp.feed_rate_tph, 1e-9)
      actualP80 = solveP80FromEnergy(inp.bond_work_index_kwh_t, inp.feed_f80_um, actualE, PLANT.mill_ef)
    }

    const clRatio = totalRec / Math.max(inp.feed_rate_tph, 1e-9)
    const singlePassP80 = actualP80 * (1 + 0.14 * Math.min(clRatio, 4))
    millDischargeVec = psdMassFractions(SIZE_CLASSES_UM, singlePassP80, 1.0).map((f) => f * totalMillFeed)
    dischargeWater = waterFromSolidsPct(totalMillFeed, PLANT.mill_discharge_solids_pct)

    const pFactor = Math.pow(PLANT.base_pressure_kpa / inp.feed_pressure_kpa, 0.22)
    d50c = clamp(actualP80 * 1.58 * pFactor, 20, 600)
    ec = mids.map((d) => 1 - Math.exp(-Math.LN2 * Math.pow(d / d50c, PLANT.sharpness_m)))
    ea = ec.map((v) => PLANT.rf + (1 - PLANT.rf) * v)
    ufVec = millDischargeVec.map((m, i) => m * ea[i])
    ofVec = millDischargeVec.map((m, i) => m - ufVec[i])
    ufSolids = ufVec.reduce((a, b) => a + b, 0)
    ofSolids = ofVec.reduce((a, b) => a + b, 0)
    const clPct = (ufSolids / Math.max(inp.feed_rate_tph, 1e-12)) * 100
    clHist.push(Number(clPct.toFixed(2)))
    const diff = ufVec.reduce((acc, v, i) => acc + Math.abs(v - recycleVec[i]), 0)
    if (diff / Math.max(inp.feed_rate_tph, 1e-12) < 1e-6) {
      converged = true
      break
    }
    recycleVec = recycleVec.map((v, i) => 0.45 * v + 0.55 * ufVec[i])
  }

  ofP80 = computePX(SIZE_CLASSES_UM, ofVec, 0.8)
  ufP80 = computePX(SIZE_CLASSES_UM, ufVec, 0.8)
  const clFinal = (ufSolids / Math.max(inp.feed_rate_tph, 1e-12)) * 100

  // Flotation kinetic adjustments
  const lib = liberationFactor(ofP80)
  const colK = clamp(0.72 + (0.56 * (inp.collector_gpt / (inp.collector_gpt + 22))) / (35 / 57), 0.55, 1.38)
  const colG = 1 + 0.008 * Math.max(inp.collector_gpt - 35, 0)
  const airRatio = inp.air_flow_m3_min / 45
  const airK = clamp(Math.pow(airRatio, 0.55) - 0.14 * Math.pow(Math.max(airRatio - 1.15, 0), 2), 0.65, 1.22)
  const airG = clamp(Math.pow(airRatio, 0.75), 0.7, 1.55)
  const fDiff = inp.froth_depth_cm - 18
  const frothCu = clamp(1 - 0.0065 * fDiff, 0.86, 1.06)
  const frothG = clamp(Math.exp(-0.048 * fDiff), 0.42, 1.65)
  const phCu = Math.max(0.8, 1 - 0.055 * Math.pow(inp.pulp_ph - 10.2, 2))
  const phG = Math.max(0.75, 1 + 0.14 * Math.max(9.6 - inp.pulp_ph, 0))
  const sDiff = inp.flotation_solids_pct - 33
  const sK = Math.max(0.82, 1 - 0.012 * Math.pow(Math.abs(sDiff), sDiff > 0 ? 1.6 : 1.4))
  const sG = Math.max(0.78, 1 + 0.022 * sDiff)

  const cuRMult = lib * phCu
  const cuKMult = colK * airK * frothCu * sK
  const gRMult = airG * frothG * phG
  const gKMult = colG * sG

  const rCuR = firstOrderRecovery(clamp(PLANT.rougher.r_inf_cu * cuRMult, 0.005, 0.995), Math.max(0.01, PLANT.rougher.k_cu * cuKMult), inp.rougher_time_min)
  const rGR = firstOrderRecovery(clamp(PLANT.rougher.r_inf_g * gRMult, 0.005, 0.995), Math.max(0.005, PLANT.rougher.k_g * gKMult), inp.rougher_time_min)
  const rCuS = firstOrderRecovery(clamp(PLANT.scavenger.r_inf_cu * cuRMult, 0.005, 0.995), Math.max(0.01, PLANT.scavenger.k_cu * cuKMult), PLANT.scavenger.t)
  const rGS = firstOrderRecovery(clamp(PLANT.scavenger.r_inf_g * gRMult, 0.005, 0.995), Math.max(0.005, PLANT.scavenger.k_g * gKMult), PLANT.scavenger.t)
  const rCuC = firstOrderRecovery(clamp(PLANT.cleaner.r_inf_cu * (0.5 + 0.5 * cuRMult), 0.005, 0.995), Math.max(0.01, PLANT.cleaner.k_cu * cuKMult), PLANT.cleaner.t)
  const rGC = firstOrderRecovery(clamp(PLANT.cleaner.r_inf_g * gRMult, 0.005, 0.995), Math.max(0.005, PLANT.cleaner.k_g), PLANT.cleaner.t)

  const fCu = ofSolids * (inp.copper_grade_pct / 100)
  const fG = ofSolids - fCu

  // Exact closed-circuit flotation balance
  const denomCu = 1 - rCuS * (1 - rCuR) - (1 - rCuC) * rCuR
  const denomG = 1 - rGS * (1 - rGR) - (1 - rGC) * rGR
  const mCu = fCu / denomCu
  const mG = fG / denomG
  const rConcCu = rCuR * mCu
  const rConcG = rGR * mG
  const rTailCu = mCu - rConcCu
  const rTailG = mG - rConcG
  const sConcCu = rCuS * rTailCu
  const sConcG = rGS * rTailG
  const cTailCu = (1 - rCuC) * rConcCu
  const cTailG = (1 - rGC) * rConcG

  const cCu = rCuC * rConcCu
  let cG = rGC * rConcG
  const tCu = rTailCu - sConcCu
  let tG = rTailG - sConcG

  // Stoichiometric chalcopyrite ceiling
  if (cCu / Math.max(cCu + cG, 1e-12) * 100 > PLANT.cu_mineral_grade_pct && cCu > 0) {
    const minSol = cCu / (PLANT.cu_mineral_grade_pct / 100)
    const shift = minSol - (cCu + cG)
    if (shift <= tG) {
      cG += shift
      tG -= shift
    }
  }

  const concSol = cCu + cG
  const tailSol = tCu + tG
  const concGrade = (cCu / Math.max(concSol, 1e-12)) * 100
  const tailGrade = (tCu / Math.max(tailSol, 1e-12)) * 100
  const recPct = (cCu / Math.max(fCu, 1e-12)) * 100
  const massPullPct = (concSol / Math.max(ofSolids, 1e-12)) * 100
  const er = concGrade / Math.max(inp.copper_grade_pct, 1e-12)

  // External water balance (zero recycle double-counting)
  const wTotal = waterFromSolidsPct(inp.feed_rate_tph, inp.flotation_solids_pct)
  const wConc = waterFromSolidsPct(concSol, PLANT.conc_thick_solids_pct)
  const wTail = waterFromSolidsPct(tailSol, PLANT.tail_thick_solids_pct)
  const wSup = Math.max(0, wTotal - wConc - wTail)
  const wEvap = wSup * (PLANT.evap_loss_pct / 100)
  const wAvail = wSup - wEvap
  const wRec = Math.min(wAvail * inp.recycle_efficiency, Math.max(0, wTotal - moistureWater))
  const wBleed = wAvail - wRec
  const wFresh = Math.max(0, wTotal - moistureWater - wRec)
  const wExtIn = moistureWater + wFresh
  const wExtOut = wConc + wTail + wEvap + wBleed
  const wErrPct = (Math.abs(wExtOut - wExtIn) / Math.max(wExtIn, 1e-12)) * 100

  const solErrPct = (Math.abs(concSol + tailSol - inp.feed_rate_tph) / Math.max(inp.feed_rate_tph, 1e-12)) * 100
  const cuErrPct = (Math.abs(cCu + tCu - feedCu) / Math.max(feedCu, 1e-12)) * 100

  const eCrush = bondSpecificEnergy(PLANT.crushing_wi, PLANT.rom_f80_um, inp.feed_f80_um, 1.0)
  const eTotal = eCrush + actualE
  const reagentGpt = inp.collector_gpt + inp.frother_gpt + PLANT.scavenger.col + PLANT.scavenger.froth
  const opCostH = eTotal * inp.feed_rate_tph * PLANT.energy_cost + wFresh * PLANT.fw_cost + (reagentGpt / 1000) * inp.feed_rate_tph * PLANT.reagent_cost
  const opCostT = opCostH / Math.max(inp.feed_rate_tph, 1e-12)
  const marginH = cCu * PLANT.cu_price - opCostH
  const millUtil = (actualPower / PLANT.mill_capacity_kw) * 100

  const warnings: string[] = []
  if (millUtil > PLANT.max_util_pct) warnings.push(`Mill power utilization (${millUtil.toFixed(1)}%) exceeds ${PLANT.max_util_pct}% capacity limit.`)
  if (powerLimited) warnings.push(`Mill power capped at ${PLANT.mill_capacity_kw} kW; grind coarsened to P80 = ${actualP80.toFixed(1)} µm.`)
  if (clFinal > PLANT.max_cl_pct) warnings.push(`Circulating load (${clFinal.toFixed(1)}%) exceeds limit (${PLANT.max_cl_pct}%).`)
  if (concGrade < PLANT.min_grade_pct) warnings.push(`Concentrate grade (${concGrade.toFixed(1)}% Cu) is below target (${PLANT.min_grade_pct}% Cu).`)

  const summary: PlantSummary = {
    data_origin: 'simulated_physics_model',
    feed_rate_tph: Number(inp.feed_rate_tph.toFixed(2)),
    copper_grade_pct: Number(inp.copper_grade_pct.toFixed(3)),
    bond_work_index_kwh_t: Number(inp.bond_work_index_kwh_t.toFixed(2)),
    target_p80_um: Number(inp.target_p80_um.toFixed(1)),
    actual_overflow_p80_um: Number(ofP80.toFixed(1)),
    cu_recovery_pct: Number(recPct.toFixed(2)),
    concentrate_grade_pct: Number(concGrade.toFixed(2)),
    tailings_grade_pct: Number(tailGrade.toFixed(4)),
    concentrate_mass_tph: Number(concSol.toFixed(2)),
    tailings_mass_tph: Number(tailSol.toFixed(2)),
    cu_produced_tph: Number(cCu.toFixed(3)),
    cu_lost_in_tailings_tph: Number(tCu.toFixed(3)),
    grinding_energy_kwh_t: Number(actualE.toFixed(2)),
    total_specific_energy_kwh_t: Number(eTotal.toFixed(2)),
    grinding_power_kw: Number(actualPower.toFixed(1)),
    mill_power_utilization_pct: Number(millUtil.toFixed(1)),
    circulating_load_pct: Number(clFinal.toFixed(1)),
    freshwater_m3_t: Number((wFresh / Math.max(inp.feed_rate_tph, 1e-12)).toFixed(3)),
    water_recycle_pct: Number(((wRec / Math.max(wTotal, 1e-12)) * 100).toFixed(1)),
    reagent_consumption_gpt: Number(reagentGpt.toFixed(1)),
    operating_cost_usd_t: Number(opCostT.toFixed(2)),
    margin_usd_h: Math.round(marginH),
    mass_closure_error_pct: solErrPct,
    cu_closure_error_pct: cuErrPct,
    water_closure_error_pct: wErrPct,
    mass_balance_passed: solErrPct < PLANT.tol_pct && cuErrPct < PLANT.tol_pct,
    water_balance_passed: wErrPct < PLANT.tol_pct,
    grinding_converged: converged,
    flotation_converged: true,
    warnings,
  }

  return {
    summary,
    moistureWater,
    wetFeed,
    feedCu,
    eCrush,
    totalMillFeed,
    recycleSolids: totalMillFeed - inp.feed_rate_tph,
    dischargeWater,
    powerLimited,
    ofSolids,
    ufSolids,
    ofP80,
    ufP80,
    d50c,
    mids,
    ec,
    ea,
    millDischargeVec,
    ofVec,
    ufVec,
    clHist,
    mCu,
    mG,
    fCu,
    fG,
    rConcCu,
    rConcG,
    rTailCu,
    rTailG,
    sConcCu,
    sConcG,
    cTailCu,
    cTailG,
    cCu,
    cG,
    tCu,
    tG,
    concSol,
    tailSol,
    concGrade,
    tailGrade,
    recPct,
    massPullPct,
    er,
    rCuR,
    rCuS,
    rCuC,
    wTotal,
    wConc,
    wTail,
    wEvap,
    wRec,
    wBleed,
    wFresh,
    wExtIn,
    wExtOut,
    wErrPct,
  }
}

export function simulateFullLocal(inp: PlantInputs): FullSimulationResponse {
  const r = runRaw(inp)
  const baseR = runRaw(DEFAULT_BASE_INPUTS)
  const k = r.summary
  const bk = baseR.summary

  const stages: FlowsheetStage[] = [
    {
      id: 'ore_feed',
      step: 1,
      name: 'Ore Feed & Characterisation',
      category: 'Feed',
      status: 'healthy',
      solids_tph: k.feed_rate_tph,
      water_tph: Number(r.moistureWater.toFixed(2)),
      grade_pct: k.copper_grade_pct,
      summary: `${inp.feed_rate_tph.toFixed(0)} t/h dry | ${inp.copper_grade_pct.toFixed(2)}% Cu | Wi ${inp.bond_work_index_kwh_t.toFixed(1)} kWh/t`,
      equation: 'Wet feed = Dry feed / (1 - moisture/100); Cu metal = F × grade',
      params: {
        'Dry solids feed': `${inp.feed_rate_tph.toFixed(1)} t/h`,
        'Wet ROM feed': `${r.wetFeed.toFixed(1)} t/h`,
        'Moisture water': `${r.moistureWater.toFixed(1)} m³/h`,
        'Contained Cu': `${r.feedCu.toFixed(3)} t/h Cu`,
        'Bond Work Index': `${inp.bond_work_index_kwh_t.toFixed(2)} kWh/t`,
        'Crushed F80': `${inp.feed_f80_um.toLocaleString()} µm`,
      },
      outputs: ['Crushing'],
    },
    {
      id: 'crushing',
      step: 2,
      name: 'Crushing Stage',
      category: 'Comminution',
      status: 'healthy',
      solids_tph: k.feed_rate_tph,
      water_tph: Number(r.moistureWater.toFixed(2)),
      grade_pct: k.copper_grade_pct,
      summary: `ROM → ${(inp.feed_f80_um / 1000).toFixed(1)} mm | ${r.eCrush.toFixed(2)} kWh/t`,
      equation: 'E_crush = Wi_crush × (10/√F80_crushed - 10/√F80_ROM)',
      params: {
        'ROM F80': '120,000 µm',
        'Product F80': `${inp.feed_f80_um.toLocaleString()} µm`,
        'Specific energy': `${r.eCrush.toFixed(2)} kWh/t`,
        'Power draw': `${Math.round(r.eCrush * inp.feed_rate_tph).toLocaleString()} kW`,
        'Dry solids': `${inp.feed_rate_tph.toFixed(1)} t/h`,
      },
      outputs: ['Grinding'],
    },
    {
      id: 'grinding',
      step: 3,
      name: 'Ball Mill Grinding',
      category: 'Comminution',
      status: k.mill_power_utilization_pct > 90 ? 'warning' : 'healthy',
      solids_tph: Number(r.totalMillFeed.toFixed(2)),
      water_tph: Number(r.dischargeWater.toFixed(2)),
      grade_pct: k.copper_grade_pct,
      summary: `${k.grinding_power_kw.toLocaleString()} kW (${k.mill_power_utilization_pct.toFixed(1)}%) | CL ${k.circulating_load_pct.toFixed(0)}%`,
      equation: 'E = Wi × (10/√P80 - 10/√F80) × EF',
      params: {
        'Fresh + recycle solids': `${r.totalMillFeed.toFixed(1)} t/h`,
        'Recycle solids': `${r.recycleSolids.toFixed(1)} t/h`,
        'Discharge solids': `${PLANT.mill_discharge_solids_pct.toFixed(1)}%`,
        'Bond specific energy': `${k.grinding_energy_kwh_t.toFixed(2)} kWh/t`,
        'Mill power draw': `${k.grinding_power_kw.toLocaleString()} kW / 6,200 kW`,
        'Motor capped': r.powerLimited ? 'Yes' : 'No',
      },
      outputs: ['Hydrocyclone Classification'],
    },
    {
      id: 'hydrocyclone',
      step: 4,
      name: 'Hydrocyclone Classification',
      category: 'Classification',
      status: k.grinding_converged ? 'healthy' : 'warning',
      solids_tph: Number(r.totalMillFeed.toFixed(2)),
      water_tph: Number(r.dischargeWater.toFixed(2)),
      grade_pct: k.copper_grade_pct,
      summary: `d50c ${r.d50c.toFixed(0)} µm | OF P80 ${r.ofP80.toFixed(0)} µm`,
      equation: 'Ec(d) = 1 - exp(-ln(2)·(d/d50c)^m); Ea(d) = Rf + (1-Rf)·Ec(d)',
      params: {
        'Feed pressure': `${inp.feed_pressure_kpa.toFixed(0)} kPa`,
        'Corrected cut d50c': `${r.d50c.toFixed(1)} µm`,
        'Water bypass Rf': `${PLANT.rf.toFixed(2)}`,
        'Overflow solids (to flot.)': `${r.ofSolids.toFixed(1)} t/h`,
        'Underflow solids (recycle)': `${r.ufSolids.toFixed(1)} t/h`,
        'Overflow P80': `${r.ofP80.toFixed(1)} µm`,
        'Underflow P80': `${r.ufP80.toFixed(1)} µm`,
        'Circulating load': `${k.circulating_load_pct.toFixed(1)}% (${r.clHist.length} iters)`,
      },
      outputs: ['Flotation', 'Ball Mill Recycle'],
    },
    {
      id: 'flotation',
      step: 5,
      name: 'Flotation Circuit (R-S-C)',
      category: 'Separation',
      status: 'healthy',
      solids_tph: Number((r.mCu + r.mG).toFixed(2)),
      water_tph: Number(r.wTotal.toFixed(2)),
      grade_pct: Number(((r.mCu / Math.max(r.mCu + r.mG, 1e-12)) * 100).toFixed(3)),
      summary: `Rec ${r.recPct.toFixed(1)}% | ER ${r.er.toFixed(1)}×`,
      equation: 'R(t) = R_inf · (1 - exp(-k·t)) across Rougher, Scavenger & Cleaner',
      params: {
        'Rougher feed (incl. recycle)': `${(r.mCu + r.mG).toFixed(1)} t/h`,
        'Overall Cu recovery': `${r.recPct.toFixed(2)}%`,
        'Rougher recovery': `${(r.rCuR * 100).toFixed(2)}%`,
        'Scavenger recovery': `${(r.rCuS * 100).toFixed(2)}%`,
        'Cleaner recovery': `${(r.rCuC * 100).toFixed(2)}%`,
        'Collector dosage': `${inp.collector_gpt.toFixed(1)} g/t`,
        'Air flow / Froth depth': `${inp.air_flow_m3_min.toFixed(0)} m³/min | ${inp.froth_depth_cm.toFixed(0)} cm`,
        'Pulp pH': `${inp.pulp_ph.toFixed(1)}`,
      },
      outputs: ['Concentrate Production', 'Tailings Management'],
    },
    {
      id: 'concentrate',
      step: 6,
      name: 'Concentrate Production',
      category: 'Product',
      status: r.concGrade >= 22 ? 'healthy' : 'warning',
      solids_tph: Number(r.concSol.toFixed(2)),
      water_tph: Number(r.wConc.toFixed(2)),
      grade_pct: Number(r.concGrade.toFixed(2)),
      summary: `${r.concSol.toFixed(1)} t/h @ ${r.concGrade.toFixed(1)}% Cu`,
      equation: 'Grade (%) = 100 × Cu_conc / Solids_conc (dewatered to 68% solids)',
      params: {
        'Concentrate solids': `${r.concSol.toFixed(2)} t/h`,
        'Elemental Cu produced': `${r.cCu.toFixed(3)} t/h Cu`,
        'Concentrate grade': `${r.concGrade.toFixed(2)}% Cu`,
        'Mass pull': `${r.massPullPct.toFixed(2)}%`,
        'Thickened water shipped': `${r.wConc.toFixed(2)} m³/h`,
      },
      outputs: [],
    },
    {
      id: 'tailings',
      step: 7,
      name: 'Tailings & Water Recovery',
      category: 'Sustainability',
      status: r.wErrPct < 0.1 ? 'healthy' : 'warning',
      solids_tph: Number(r.tailSol.toFixed(2)),
      water_tph: Number(r.wTail.toFixed(2)),
      grade_pct: Number(r.tailGrade.toFixed(4)),
      summary: `${r.tailSol.toFixed(1)} t/h | ${r.tCu.toFixed(3)} t/h Cu lost`,
      equation: 'External W_in = W_conc + W_TSF + W_evap + W_unrecovered (recycle internal)',
      params: {
        'Tailings dry solids': `${r.tailSol.toFixed(1)} t/h`,
        'Tailings grade': `${r.tailGrade.toFixed(4)}% Cu`,
        'Cu lost to tailings': `${r.tCu.toFixed(3)} t/h Cu`,
        'TSF locked water': `${r.wTail.toFixed(1)} m³/h`,
        'Recycled process water': `${r.wRec.toFixed(1)} m³/h`,
        'Freshwater makeup': `${r.wFresh.toFixed(1)} m³/h`,
      },
      outputs: ['Process Water Recycle'],
    },
  ]

  const trend_24h: TrendPoint[] = Array.from({ length: 24 }, (_, i) => {
    const wave = Math.sin((2 * Math.PI * i) / 24) * 0.7
    const wi = clamp(inp.bond_work_index_kwh_t + wave, 8.5, 22)
    const fr = clamp(inp.feed_rate_tph + Math.cos((2 * Math.PI * i) / 14) * 16, 280, 620)
    const tr = runRaw({ ...inp, bond_work_index_kwh_t: wi, feed_rate_tph: fr }).summary
    return {
      time_label: `${String(i).padStart(2, '0')}:00`,
      hour: i,
      feed_rate_tph: Number(fr.toFixed(1)),
      cu_recovery_pct: tr.cu_recovery_pct,
      concentrate_grade_pct: tr.concentrate_grade_pct,
      grinding_energy_kwh_t: tr.grinding_energy_kwh_t,
      total_energy_kwh_t: tr.total_specific_energy_kwh_t,
      freshwater_m3_t: tr.freshwater_m3_t,
      bond_work_index_kwh_t: Number(wi.toFixed(2)),
    }
  })

  const p80Gap = k.actual_overflow_p80_um - 105
  const fwDiff = k.freshwater_m3_t - bk.freshwater_m3_t
  const insights: ProcessInsight[] = [
    p80Gap > 25
      ? {
          category: 'Liberation',
          severity: 'warning',
          title: `Grind P80 is ${p80Gap.toFixed(0)} µm coarser than peak liberation`,
          detail: `Overflow P80 (${k.actual_overflow_p80_um.toFixed(1)} µm) limits sulfide liberation. Try lower target P80 or higher cyclone pressure.`,
        }
      : {
          category: 'Liberation',
          severity: 'healthy',
          title: `Grind size balanced near liberation window (${k.actual_overflow_p80_um.toFixed(0)} µm)`,
          detail: 'Particle size distribution supports strong rougher copper kinetics without excessive sliming.',
        },
    k.mill_power_utilization_pct > 90
      ? {
          category: 'Comminution',
          severity: 'alert',
          title: `Ball mill utilization high (${k.mill_power_utilization_pct.toFixed(1)}%)`,
          detail: 'Hard ore or high throughput is pushing grinding power near the 6,200 kW motor limit.',
        }
      : {
          category: 'Comminution',
          severity: 'healthy',
          title: `Grinding motor headroom available (${(100 - k.mill_power_utilization_pct).toFixed(1)}%)`,
          detail: `Bond Law draw is ${k.grinding_power_kw.toLocaleString()} kW (${k.grinding_energy_kwh_t.toFixed(2)} kWh/t).`,
        },
    {
      category: 'Sustainability',
      severity: fwDiff <= 0.01 ? 'healthy' : 'warning',
      title: `Water recycle ratio at ${k.water_recycle_pct.toFixed(1)}%`,
      detail: `External freshwater makeup is ${k.freshwater_m3_t.toFixed(3)} m³/t (${fwDiff >= 0 ? '+' : ''}${fwDiff.toFixed(3)} m³/t vs baseline).`,
    },
    {
      category: 'Mineral Loss',
      severity: 'info',
      title: `${k.cu_lost_in_tailings_tph.toFixed(3)} t/h Cu currently reporting to tailings`,
      detail: `Final tailings grade is ${k.tailings_grade_pct.toFixed(4)}% Cu across ${k.tailings_mass_tph.toFixed(1)} t/h dry solids.`,
    },
  ]

  return {
    summary: k,
    baseline: bk,
    stages,
    psd: {
      sizes_um: SIZE_CLASSES_UM,
      mill_discharge_pct: cumPct(r.millDischargeVec),
      overflow_pct: cumPct(r.ofVec),
      underflow_pct: cumPct(r.ufVec),
      pbm_feed_p80_um: 1400,
      pbm_prod_p80_um: 185,
    },
    partition: {
      midpoints_um: r.mids.map((v) => Number(v.toFixed(2))),
      corrected_pct: r.ec.map((v) => Number((v * 100).toFixed(2))),
      actual_pct: r.ea.map((v) => Number((v * 100).toFixed(2))),
      d50c_um: Number(r.d50c.toFixed(1)),
      rf: PLANT.rf,
    },
    convergence_history: r.clHist,
    flotation_table: [
      { stage: 'Fresh Flotation Feed', solids_tph: Number(r.ofSolids.toFixed(2)), cu_tph: Number(r.fCu.toFixed(4)), gangue_tph: Number(r.fG.toFixed(2)), cu_grade_pct: Number(((r.fCu / Math.max(r.ofSolids, 1e-12)) * 100).toFixed(3)) },
      { stage: 'Rougher Feed (incl. recycle)', solids_tph: Number((r.mCu + r.mG).toFixed(2)), cu_tph: Number(r.mCu.toFixed(4)), gangue_tph: Number(r.mG.toFixed(2)), cu_grade_pct: Number(((r.mCu / Math.max(r.mCu + r.mG, 1e-12)) * 100).toFixed(3)) },
      { stage: 'Rougher Concentrate', solids_tph: Number((r.rConcCu + r.rConcG).toFixed(2)), cu_tph: Number(r.rConcCu.toFixed(4)), gangue_tph: Number(r.rConcG.toFixed(2)), cu_grade_pct: Number(((r.rConcCu / Math.max(r.rConcCu + r.rConcG, 1e-12)) * 100).toFixed(3)) },
      { stage: 'Rougher Tailings', solids_tph: Number((r.rTailCu + r.rTailG).toFixed(2)), cu_tph: Number(r.rTailCu.toFixed(4)), gangue_tph: Number(r.rTailG.toFixed(2)), cu_grade_pct: Number(((r.rTailCu / Math.max(r.rTailCu + r.rTailG, 1e-12)) * 100).toFixed(3)) },
      { stage: 'Scavenger Conc. (recycle)', solids_tph: Number((r.sConcCu + r.sConcG).toFixed(2)), cu_tph: Number(r.sConcCu.toFixed(4)), gangue_tph: Number(r.sConcG.toFixed(2)), cu_grade_pct: Number(((r.sConcCu / Math.max(r.sConcCu + r.sConcG, 1e-12)) * 100).toFixed(3)) },
      { stage: 'Cleaner Tailings (recycle)', solids_tph: Number((r.cTailCu + r.cTailG).toFixed(2)), cu_tph: Number(r.cTailCu.toFixed(4)), gangue_tph: Number(r.cTailG.toFixed(2)), cu_grade_pct: Number(((r.cTailCu / Math.max(r.cTailCu + r.cTailG, 1e-12)) * 100).toFixed(3)) },
      { stage: 'Final Concentrate', solids_tph: Number(r.concSol.toFixed(2)), cu_tph: Number(r.cCu.toFixed(4)), gangue_tph: Number(r.cG.toFixed(2)), cu_grade_pct: Number(r.concGrade.toFixed(3)) },
      { stage: 'Final Tailings', solids_tph: Number(r.tailSol.toFixed(2)), cu_tph: Number(r.tCu.toFixed(4)), gangue_tph: Number(r.tG.toFixed(2)), cu_grade_pct: Number(r.tailGrade.toFixed(3)) },
    ],
    cu_sankey: {
      labels: [
        `Ore Feed (${r.fCu.toFixed(2)} t/h)`,
        'Rougher Feed',
        'Rougher Conc.',
        'Rougher Tail',
        `Final Conc. (${r.cCu.toFixed(2)} t/h)`,
        'Scav. Conc. (Recycle)',
        'Cleaner Tail (Recycle)',
        `Tailings Loss (${r.tCu.toFixed(2)} t/h)`,
      ],
      sources: [0, 1, 1, 2, 2, 3, 3],
      targets: [1, 2, 3, 4, 6, 5, 7],
      values: [
        Number(r.fCu.toFixed(4)),
        Number(r.rConcCu.toFixed(4)),
        Number(r.rTailCu.toFixed(4)),
        Number(r.cCu.toFixed(4)),
        Number(r.cTailCu.toFixed(4)),
        Number(r.sConcCu.toFixed(4)),
        Number(r.tCu.toFixed(4)),
      ],
    },
    water: {
      ore_moisture_m3h: Number(r.moistureWater.toFixed(2)),
      freshwater_makeup_m3h: Number(r.wFresh.toFixed(2)),
      recycled_process_water_m3h: Number(r.wRec.toFixed(2)),
      total_process_water_m3h: Number(r.wTotal.toFixed(2)),
      water_in_concentrate_m3h: Number(r.wConc.toFixed(2)),
      water_in_tsf_tailings_m3h: Number(r.wTail.toFixed(2)),
      evaporation_seepage_loss_m3h: Number(r.wEvap.toFixed(2)),
      unrecovered_bleed_loss_m3h: Number(r.wBleed.toFixed(2)),
      total_external_in_m3h: Number(r.wExtIn.toFixed(2)),
      total_external_out_m3h: Number(r.wExtOut.toFixed(2)),
      closure_error_pct: r.wErrPct,
      freshwater_per_tonne_m3_t: k.freshwater_m3_t,
      total_water_per_tonne_m3_t: Number((r.wTotal / Math.max(inp.feed_rate_tph, 1e-12)).toFixed(3)),
      recycle_ratio_pct: k.water_recycle_pct,
      tailings_solids_tph: k.tailings_mass_tph,
      passed: r.wErrPct < PLANT.tol_pct,
    },
    mass_balance: {
      fresh_feed_solids_tph: Number(inp.feed_rate_tph.toFixed(3)),
      concentrate_solids_tph: Number(r.concSol.toFixed(3)),
      tailings_solids_tph: Number(r.tailSol.toFixed(3)),
      solids_closure_error_pct: k.mass_closure_error_pct,
      fresh_feed_cu_tph: Number(r.feedCu.toFixed(4)),
      concentrate_cu_tph: Number(r.cCu.toFixed(4)),
      tailings_cu_tph: Number(r.tCu.toFixed(4)),
      cu_closure_error_pct: k.cu_closure_error_pct,
      passed: k.mass_balance_passed,
    },
    trend_24h,
    insights,
  }
}

export function runOreDriftLocal(params: {
  initial_wi: number
  final_wi: number
  initial_grade_pct: number
  final_grade_pct: number
  target_p80_um: number
  cap_mill_power: boolean
  n_steps?: number
}): DriftRecord[] {
  const n = params.n_steps ?? 24
  return Array.from({ length: n }, (_, i) => {
    const frac = i / Math.max(n - 1, 1)
    const sig = 1 / (1 + Math.exp(-9 * (frac - 0.5)))
    const wi = params.initial_wi + (params.final_wi - params.initial_wi) * sig
    const grade = params.initial_grade_pct + (params.final_grade_pct - params.initial_grade_pct) * sig
    const r = runRaw({
      ...DEFAULT_BASE_INPUTS,
      bond_work_index_kwh_t: wi,
      copper_grade_pct: grade,
      target_p80_um: params.target_p80_um,
      cap_mill_power: params.cap_mill_power,
    })
    return {
      hour: i,
      bond_work_index_kwh_t: Number(wi.toFixed(2)),
      copper_grade_pct: Number(grade.toFixed(3)),
      grinding_energy_kwh_t: r.summary.grinding_energy_kwh_t,
      grinding_power_kw: r.summary.grinding_power_kw,
      mill_power_utilization_pct: r.summary.mill_power_utilization_pct,
      actual_overflow_p80_um: r.summary.actual_overflow_p80_um,
      cu_recovery_pct: r.summary.cu_recovery_pct,
      concentrate_grade_pct: r.summary.concentrate_grade_pct,
      cu_lost_in_tailings_tph: r.summary.cu_lost_in_tailings_tph,
      operating_cost_usd_t: r.summary.operating_cost_usd_t,
      margin_usd_h: r.summary.margin_usd_h,
      power_limited: r.powerLimited,
    }
  })
}

export function recycleSweepLocal(inp: PlantInputs): RecycleSweepPoint[] {
  const out: RecycleSweepPoint[] = []
  for (let i = 0; i < 15; i++) {
    const eff = 0.5 + (0.44 * i) / 14
    const r = runRaw({ ...inp, recycle_efficiency: eff })
    out.push({
      recycle_efficiency_pct: Number((eff * 100).toFixed(1)),
      freshwater_m3_t: r.summary.freshwater_m3_t,
      freshwater_makeup_m3h: Number(r.wFresh.toFixed(1)),
      recycled_m3h: Number(r.wRec.toFixed(1)),
      water_closure_error_pct: r.wErrPct,
    })
  }
  return out
}

export function runOptimisationLocal(params: {
  bond_work_index_kwh_t: number
  copper_grade_pct: number
  feed_f80_um: number
  pop_size: number
  n_gen: number
}): OptimisationResponse {
  // Deterministic pseudo-random sampling + exact non-dominated Pareto filtering
  let seed = 42
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const nEval = Math.min(480, Math.max(200, params.pop_size * params.n_gen))
  const candidates: Array<Record<string, number | boolean>> = []
  for (let i = 0; i < nEval; i++) {
    const inp: PlantInputs = {
      ...DEFAULT_BASE_INPUTS,
      bond_work_index_kwh_t: params.bond_work_index_kwh_t,
      copper_grade_pct: params.copper_grade_pct,
      feed_f80_um: params.feed_f80_um,
      feed_rate_tph: Number((350 + rand() * 250).toFixed(1)),
      target_p80_um: Number((80 + rand() * 130).toFixed(1)),
      collector_gpt: Number((15 + rand() * 55).toFixed(1)),
      air_flow_m3_min: Number((28 + rand() * 37).toFixed(1)),
      froth_depth_cm: Number((12 + rand() * 16).toFixed(1)),
      rougher_time_min: Number((8 + rand() * 12).toFixed(1)),
      flotation_solids_pct: Number((28 + rand() * 10).toFixed(1)),
      recycle_efficiency: Number((0.65 + rand() * 0.27).toFixed(3)),
    }
    const r = runRaw(inp)
    const s = r.summary
    const feasible =
      s.mill_power_utilization_pct <= PLANT.max_util_pct &&
      s.circulating_load_pct <= PLANT.max_cl_pct &&
      s.concentrate_grade_pct >= PLANT.min_grade_pct &&
      s.cu_recovery_pct >= PLANT.min_recovery_pct &&
      s.mass_balance_passed
    candidates.push({
      feed_rate_tph: inp.feed_rate_tph,
      target_p80_um: inp.target_p80_um,
      collector_gpt: inp.collector_gpt,
      air_flow_m3_min: inp.air_flow_m3_min,
      froth_depth_cm: inp.froth_depth_cm,
      rougher_time_min: inp.rougher_time_min,
      flotation_solids_pct: inp.flotation_solids_pct,
      recycle_efficiency: inp.recycle_efficiency,
      cu_recovery_pct: s.cu_recovery_pct,
      concentrate_grade_pct: s.concentrate_grade_pct,
      total_specific_energy_kwh_t: s.total_specific_energy_kwh_t,
      grinding_energy_kwh_t: s.grinding_energy_kwh_t,
      freshwater_m3_t: s.freshwater_m3_t,
      reagent_consumption_gpt: s.reagent_consumption_gpt,
      mill_power_utilization_pct: s.mill_power_utilization_pct,
      circulating_load_pct: s.circulating_load_pct,
      operating_cost_usd_t: s.operating_cost_usd_t,
      margin_usd_h: s.margin_usd_h,
      constraints_satisfied: feasible,
    })
  }

  const pool = candidates.filter((c) => Boolean(c.constraints_satisfied))
  const working = pool.length >= 6 ? pool : candidates
  const front = working.filter((a, i) =>
    !working.some((b, j) => {
      if (i === j) return false
      const betterOrEq =
        Number(b.cu_recovery_pct) >= Number(a.cu_recovery_pct) &&
        Number(b.concentrate_grade_pct) >= Number(a.concentrate_grade_pct) &&
        Number(b.total_specific_energy_kwh_t) <= Number(a.total_specific_energy_kwh_t) &&
        Number(b.freshwater_m3_t) <= Number(a.freshwater_m3_t)
      const strictly =
        Number(b.cu_recovery_pct) > Number(a.cu_recovery_pct) ||
        Number(b.concentrate_grade_pct) > Number(a.concentrate_grade_pct) ||
        Number(b.total_specific_energy_kwh_t) < Number(a.total_specific_energy_kwh_t) ||
        Number(b.freshwater_m3_t) < Number(a.freshwater_m3_t)
      return betterOrEq && strictly
    }),
  ).slice(0, 45)

  const pick = (rows: Array<Record<string, number | boolean>>) => {
    const keys: Array<[string, number]> = [
      ['cu_recovery_pct', 1],
      ['concentrate_grade_pct', 1],
      ['total_specific_energy_kwh_t', -1],
      ['freshwater_m3_t', -1],
    ]
    let bestIdx = 0
    let bestScore = Infinity
    rows.forEach((row, i) => {
      let score = 0
      for (const [k, dir] of keys) {
        const vals = rows.map((x) => Number(x[k]))
        const lo = Math.min(...vals)
        const hi = Math.max(...vals)
        const span = hi - lo || 1
        const norm = dir > 0 ? (hi - Number(row[k])) / span : (Number(row[k]) - lo) / span
        score += norm * norm
      }
      if (score < bestScore) {
        bestScore = score
        bestIdx = i
      }
    })
    return rows[bestIdx]
  }

  const baseline = runRaw({
    ...DEFAULT_BASE_INPUTS,
    bond_work_index_kwh_t: params.bond_work_index_kwh_t,
    copper_grade_pct: params.copper_grade_pct,
    feed_f80_um: params.feed_f80_um,
  }).summary

  return {
    note: 'Client-side Pareto trade-off search (for engineering review only; run local FastAPI for pymoo NSGA-II).',
    feasible_count: front.filter((r) => Boolean(r.constraints_satisfied)).length,
    baseline,
    recommended: pick(front),
    pareto_solutions: front,
  }
}

export function buildMarkdownReportLocal(inp: PlantInputs): {
  summary: PlantSummary
  markdown: string
  flotation_table: FullSimulationResponse['flotation_table']
} {
  const full = simulateFullLocal(inp)
  const s = full.summary
  const lines = [
    '# MINETWIN Engineering Simulation Report',
    '',
    `> **Data Origin:** \`${s.data_origin}\` (illustrative parameters — not a named operating mine)`,
    '',
    '## Headline KPIs',
    `- **Feed Rate:** ${s.feed_rate_tph.toFixed(1)} t/h dry solids (${s.copper_grade_pct.toFixed(2)}% Cu, Wi = ${s.bond_work_index_kwh_t.toFixed(1)} kWh/t)`,
    `- **Copper Recovery:** ${s.cu_recovery_pct.toFixed(2)}%`,
    `- **Concentrate Grade:** ${s.concentrate_grade_pct.toFixed(2)}% Cu (${s.concentrate_mass_tph.toFixed(2)} t/h)`,
    `- **Tailings Cu Loss:** ${s.cu_lost_in_tailings_tph.toFixed(3)} t/h Cu (${s.tailings_grade_pct.toFixed(4)}% Cu across ${s.tailings_mass_tph.toFixed(1)} t/h)`,
    `- **Total Specific Energy:** ${s.total_specific_energy_kwh_t.toFixed(2)} kWh/t (Grinding: ${s.grinding_energy_kwh_t.toFixed(2)} kWh/t, ${s.grinding_power_kw.toLocaleString()} kW)`,
    `- **Freshwater Makeup:** ${s.freshwater_m3_t.toFixed(3)} m³/t (Recycle Ratio: ${s.water_recycle_pct.toFixed(1)}%)`,
    `- **Operating Cost:** $${s.operating_cost_usd_t.toFixed(2)}/t | Margin: $${s.margin_usd_h.toLocaleString()}/h`,
    '',
    '## Numerical Conservation Audit',
    `- **Dry Solids Closure Error:** \`${s.mass_closure_error_pct.toExponential(2)}%\` (Target < 0.1%: ${s.mass_balance_passed ? 'PASS' : 'FAIL'})`,
    `- **Elemental Cu Closure Error:** \`${s.cu_closure_error_pct.toExponential(2)}%\``,
    `- **External Water Closure Error:** \`${s.water_closure_error_pct.toExponential(2)}%\` (Target < 0.1%: ${s.water_balance_passed ? 'PASS' : 'FAIL'})`,
    '',
    '_Note: Numerical conservation verifies software equation consistency only, not physical plant calibration._',
  ]
  return { summary: s, markdown: lines.join('\n'), flotation_table: full.flotation_table }
}
