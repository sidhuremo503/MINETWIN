"""FastAPI backend exposing MINETWIN simulation, monitoring, AI, optimisation, and report endpoints."""

from __future__ import annotations

import json
from functools import lru_cache
from typing import Any

import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from src import __version__
from src.ai.anomaly_detection import detect_process_anomalies
from src.ai.explainability import compute_shap_summary
from src.ai.preprocessing import (
    IRON_CSV_DEFAULT,
    OPENMV_CSV_DEFAULT,
    SYNTHETIC_COPPER_CSV,
    generate_synthetic_copper_dataset,
    load_iron_flotation_data,
    load_openmv_flotation_cell,
)
from src.ai.soft_sensor import load_soft_sensor_bundle
from src.comminution.bond_law import bond_specific_energy
from src.comminution.grinding_model import DEFAULT_SIZE_CLASSES_UM, compute_p_x, psd_mass_fractions
from src.comminution.population_balance import solve_steady_state_pbm
from src.config import DATA_DIR, load_equipment_config, load_plant_config
from src.optimisation.nsga2 import run_nsga2_optimisation, run_optuna_bayesian_margin
from src.optimisation.ore_drift import simulate_ore_hardness_drift
from src.simulation.flowsheet import (
    PlantOperatingInputs,
    PlantSimulationResult,
    default_inputs_from_config,
    simulate_plant,
)

app = FastAPI(
    title="MINETWIN Digital Twin API",
    version=__version__,
    description=(
        "Physics-informed mineral processing simulation, real & simulated AI soft sensors, "
        "anomaly detection, SHAP explainability, and multi-objective optimisation service."
    ),
)

# Local development CORS (restrict origins in production deployments)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class BondRequest(BaseModel):
    bond_work_index_kwh_t: float = Field(14.0, gt=0)
    f80_um: float = Field(10000.0, gt=0)
    p80_um: float = Field(150.0, gt=0)
    feed_rate_tph: float = Field(500.0, ge=0)
    efficiency_factor: float = Field(1.0, gt=0)


class SimulateRequest(BaseModel):
    feed_rate_tph: float = Field(500.0, ge=10.0, le=1200.0)
    copper_grade_pct: float = Field(0.80, gt=0.0, le=10.0)
    bond_work_index_kwh_t: float = Field(14.0, gt=2.0, le=40.0)
    feed_f80_um: float = Field(10000.0, gt=500.0, le=50000.0)
    target_p80_um: float = Field(150.0, gt=25.0, le=500.0)
    moisture_pct: float = Field(3.5, ge=0.0, le=25.0)
    feed_pressure_kpa: float = Field(110.0, gt=20.0, le=300.0)
    collector_gpt: float = Field(35.0, ge=0.0, le=150.0)
    frother_gpt: float = Field(22.0, ge=0.0, le=100.0)
    air_flow_m3_min: float = Field(45.0, ge=10.0, le=120.0)
    froth_depth_cm: float = Field(18.0, ge=5.0, le=45.0)
    pulp_ph: float = Field(10.2, ge=6.0, le=13.0)
    rougher_time_min: float = Field(12.0, ge=2.0, le=40.0)
    flotation_solids_pct: float = Field(33.0, ge=15.0, le=55.0)
    recycle_efficiency: float = Field(0.85, ge=0.0, le=0.98)
    cap_mill_power: bool = False


class OptimiseRequest(BaseModel):
    bond_work_index_kwh_t: float = Field(14.0, gt=2.0, le=35.0)
    copper_grade_pct: float = Field(0.80, gt=0.05, le=5.0)
    feed_f80_um: float = Field(10000.0, gt=500.0, le=50000.0)
    pop_size: int = Field(28, ge=12, le=100)
    n_gen: int = Field(12, ge=4, le=80)


class OptunaRequest(BaseModel):
    bond_work_index_kwh_t: float = Field(14.0, gt=2.0, le=35.0)
    copper_grade_pct: float = Field(0.80, gt=0.05, le=5.0)
    feed_f80_um: float = Field(10000.0, gt=500.0, le=50000.0)
    n_trials: int = Field(40, ge=10, le=150)


class DriftRequest(BaseModel):
    initial_wi: float = Field(10.0, gt=2.0, le=35.0)
    final_wi: float = Field(18.0, gt=2.0, le=35.0)
    initial_grade_pct: float = Field(0.85, gt=0.05, le=5.0)
    final_grade_pct: float = Field(0.72, gt=0.05, le=5.0)
    n_steps: int = Field(24, ge=4, le=72)
    target_p80_um: float = Field(150.0, gt=50.0, le=300.0)
    cap_mill_power: bool = True


class CopperMonitorRequest(BaseModel):
    contamination: float = Field(0.04, ge=0.01, le=0.15)
    inject_spikes: bool = True


class PredictRequest(BaseModel):
    features: dict[str, float]


class ReportExportRequest(BaseModel):
    simulation: SimulateRequest
    include_drift: bool = True


def _cum_pct(vec: np.ndarray) -> list[float]:
    s = float(vec.sum())
    if s <= 0:
        return [0.0] * len(vec)
    return [round(float(v), 2) for v in np.cumsum(vec / s) * 100.0]


def _build_insights(sim: PlantSimulationResult, base: PlantSimulationResult) -> list[dict[str, str]]:
    k = sim.kpis
    bk = base.kpis
    insights: list[dict[str, str]] = []
    p80_gap = k.actual_overflow_p80_um - 105.0
    if p80_gap > 25:
        insights.append(
            {
                "category": "Liberation",
                "severity": "warning",
                "title": f"Grind P80 is {p80_gap:.0f} µm coarser than peak liberation",
                "detail": (
                    f"Overflow P80 ({k.actual_overflow_p80_um:.1f} µm) limits sulfide liberation. "
                    "Explore lower target P80 or higher cyclone pressure in the Optimisation Lab."
                ),
            }
        )
    else:
        insights.append(
            {
                "category": "Liberation",
                "severity": "healthy",
                "title": f"Grind size balanced near liberation window ({k.actual_overflow_p80_um:.0f} µm)",
                "detail": "Particle size distribution supports high rougher copper kinetics without excessive sliming.",
            }
        )

    if k.mill_power_utilization_pct > 90:
        insights.append(
            {
                "category": "Comminution",
                "severity": "alert",
                "title": f"Ball mill utilization high ({k.mill_power_utilization_pct:.1f}%)",
                "detail": "Hard ore or high throughput is pushing grinding power near installed motor limits (6,200 kW).",
            }
        )
    else:
        insights.append(
            {
                "category": "Comminution",
                "severity": "healthy",
                "title": f"Grinding motor headroom available ({100 - k.mill_power_utilization_pct:.1f}%)",
                "detail": f"Bond Law draw is {k.grinding_power_kw:,.0f} kW ({k.grinding_energy_kwh_t:.2f} kWh/t).",
            }
        )

    fw_diff = k.freshwater_m3_t - bk.freshwater_m3_t
    insights.append(
        {
            "category": "Sustainability",
            "severity": "healthy" if fw_diff <= 0.01 else "warning",
            "title": f"Water recycle ratio at {k.water_recycle_pct:.1f}%",
            "detail": (
                f"External freshwater makeup is {k.freshwater_m3_t:.3f} m³/t "
                f"({fw_diff:+.3f} m³/t vs baseline) with {sim.water.closure_error_pct:.2e}% balance error."
            ),
        }
    )
    insights.append(
        {
            "category": "Mineral Loss",
            "severity": "info",
            "title": f"{k.cu_lost_in_tailings_tph:.3f} t/h Cu currently reporting to tailings",
            "detail": (
                f"Final tailings grade is {k.tailings_grade_pct:.4f}% Cu across "
                f"{k.tailings_mass_tph:.1f} t/h dry solids."
            ),
        }
    )
    return insights


def _build_recent_trend(inp: PlantOperatingInputs, hours: int = 24) -> list[dict[str, Any]]:
    rng = np.random.default_rng(17)
    rows = []
    for i in range(hours):
        wave = float(np.sin(2.0 * np.pi * i / max(hours, 12)) * 0.7)
        wi = float(np.clip(inp.bond_work_index_kwh_t + wave + rng.normal(0, 0.2), 8.5, 22.0))
        fr = float(np.clip(inp.feed_rate_tph + np.cos(2.0 * np.pi * i / 14.0) * 16.0 + rng.normal(0, 4.0), 280.0, 620.0))
        r = simulate_plant(
            PlantOperatingInputs(
                feed_rate_tph=fr,
                copper_grade_pct=inp.copper_grade_pct,
                bond_work_index_kwh_t=wi,
                feed_f80_um=inp.feed_f80_um,
                target_p80_um=inp.target_p80_um,
                moisture_pct=inp.moisture_pct,
                feed_pressure_kpa=inp.feed_pressure_kpa,
                collector_gpt=inp.collector_gpt,
                frother_gpt=inp.frother_gpt,
                air_flow_m3_min=inp.air_flow_m3_min,
                froth_depth_cm=inp.froth_depth_cm,
                pulp_ph=inp.pulp_ph,
                rougher_time_min=inp.rougher_time_min,
                flotation_solids_pct=inp.flotation_solids_pct,
                recycle_efficiency=inp.recycle_efficiency,
                cap_mill_power=inp.cap_mill_power,
            )
        )
        rows.append(
            {
                "time_label": f"{i:02d}:00",
                "hour": i,
                "feed_rate_tph": round(fr, 1),
                "cu_recovery_pct": round(r.kpis.cu_recovery_pct, 2),
                "concentrate_grade_pct": round(r.kpis.concentrate_grade_pct, 2),
                "grinding_energy_kwh_t": round(r.kpis.grinding_energy_kwh_t, 2),
                "total_energy_kwh_t": round(r.kpis.total_specific_energy_kwh_t, 2),
                "freshwater_m3_t": round(r.kpis.freshwater_m3_t, 3),
                "bond_work_index_kwh_t": round(wi, 2),
            }
        )
    return rows


def _serialize_full_simulation(sim: PlantSimulationResult, base: PlantSimulationResult) -> dict[str, Any]:
    equip_cfg = load_equipment_config()
    size_classes = np.array(equip_cfg["hydrocyclone"]["size_classes_um"], dtype=float)
    fl = sim.flotation
    gr = sim.grinding
    w = sim.water
    mb = sim.mass_balance

    # Build rich 7-stage flowsheet equipment dictionary for interactive inspection
    stages = [
        {
            "id": "ore_feed",
            "step": 1,
            "name": "Ore Feed & Characterisation",
            "category": "Feed",
            "status": "healthy",
            "solids_tph": round(sim.ore.feed_rate_tph, 2),
            "water_tph": round(sim.ore.feed_moisture_water_tph, 2),
            "grade_pct": round(sim.ore.copper_grade_pct, 3),
            "summary": f"{sim.ore.feed_rate_tph:.0f} t/h dry | {sim.ore.copper_grade_pct:.2f}% Cu | Wi {sim.ore.bond_work_index_kwh_t:.1f} kWh/t",
            "equation": "Wet feed = Dry feed / (1 - moisture/100); Cu metal = F × grade",
            "params": {
                "Dry solids feed": f"{sim.ore.feed_rate_tph:.1f} t/h",
                "Wet ROM feed": f"{sim.ore.wet_feed_rate_tph:.1f} t/h",
                "Moisture water": f"{sim.ore.feed_moisture_water_tph:.1f} m³/h",
                "Contained Cu": f"{sim.ore.copper_metal_in_feed_tph:.3f} t/h Cu",
                "Bond Work Index": f"{sim.ore.bond_work_index_kwh_t:.2f} kWh/t",
                "Crushed F80": f"{sim.ore.feed_f80_um:,.0f} µm",
            },
            "outputs": ["Crushing"],
        },
        {
            "id": "crushing",
            "step": 2,
            "name": "Crushing Stage",
            "category": "Comminution",
            "status": "healthy",
            "solids_tph": round(sim.ore.feed_rate_tph, 2),
            "water_tph": round(sim.ore.feed_moisture_water_tph, 2),
            "grade_pct": round(sim.ore.copper_grade_pct, 3),
            "summary": f"ROM → {sim.ore.feed_f80_um/1000:.1f} mm | {sim.kpis.crushing_energy_kwh_t:.2f} kWh/t",
            "equation": "E_crush = Wi_crush × (10/√F80_crushed - 10/√F80_ROM)",
            "params": {
                "ROM F80": "120,000 µm",
                "Product F80": f"{sim.ore.feed_f80_um:,.0f} µm",
                "Specific energy": f"{sim.kpis.crushing_energy_kwh_t:.2f} kWh/t",
                "Power draw": f"{sim.kpis.crushing_energy_kwh_t * sim.ore.feed_rate_tph:,.0f} kW",
                "Dry solids": f"{sim.ore.feed_rate_tph:.1f} t/h",
            },
            "outputs": ["Grinding"],
        },
        {
            "id": "grinding",
            "step": 3,
            "name": "Ball Mill Grinding",
            "category": "Comminution",
            "status": "warning" if sim.kpis.mill_power_utilization_pct > 90 else "healthy",
            "solids_tph": round(gr.mill.total_feed_solids_tph, 2),
            "water_tph": round(gr.mill.discharge_water_tph, 2),
            "grade_pct": round(sim.ore.copper_grade_pct, 3),
            "summary": f"{gr.mill.power_kw:,.0f} kW ({sim.kpis.mill_power_utilization_pct:.1f}%) | CL {gr.circulating_load_pct:.0f}%",
            "equation": "E = Wi × (10/√P80 - 10/√F80) × EF",
            "params": {
                "Fresh + recycle solids": f"{gr.mill.total_feed_solids_tph:.1f} t/h",
                "Recycle solids": f"{gr.mill.recycle_solids_tph:.1f} t/h",
                "Discharge solids": f"{gr.mill.discharge_solids_pct:.1f}%",
                "Bond specific energy": f"{gr.mill.specific_energy_kwh_t:.2f} kWh/t",
                "Mill power draw": f"{gr.mill.power_kw:,.0f} kW / 6,200 kW",
                "Motor capped": "Yes" if gr.mill.power_limited else "No",
            },
            "outputs": ["Hydrocyclone Classification"],
        },
        {
            "id": "hydrocyclone",
            "step": 4,
            "name": "Hydrocyclone Classification",
            "category": "Classification",
            "status": "healthy" if gr.converged else "warning",
            "solids_tph": round(gr.cyclone.feed_solids_tph, 2),
            "water_tph": round(gr.cyclone.feed_water_tph, 2),
            "grade_pct": round(sim.ore.copper_grade_pct, 3),
            "summary": f"d50c {gr.cyclone.d50c_um:.0f} µm | OF P80 {gr.cyclone.overflow_p80_um:.0f} µm",
            "equation": "Ec(d) = 1 - exp(-ln(2)·(d/d50c)^m); Ea(d) = Rf + (1-Rf)·Ec(d)",
            "params": {
                "Feed pressure": f"{gr.cyclone.feed_pressure_kpa:.0f} kPa",
                "Corrected cut d50c": f"{gr.cyclone.d50c_um:.1f} µm",
                "Water bypass Rf": f"{gr.cyclone.water_bypass_rf:.2f}",
                "Overflow solids (to flot.)": f"{gr.cyclone.overflow_solids_tph:.1f} t/h",
                "Underflow solids (recycle)": f"{gr.cyclone.underflow_solids_tph:.1f} t/h",
                "Overflow P80": f"{gr.cyclone.overflow_p80_um:.1f} µm",
                "Underflow P80": f"{gr.cyclone.underflow_p80_um:.1f} µm",
                "Circulating load": f"{gr.circulating_load_pct:.1f}% ({gr.iterations} iters)",
            },
            "outputs": ["Flotation", "Ball Mill Recycle"],
        },
        {
            "id": "flotation",
            "step": 5,
            "name": "Flotation Circuit (R-S-C)",
            "category": "Separation",
            "status": "healthy" if fl.converged else "warning",
            "solids_tph": round(fl.rougher.feed.solids_tph, 2),
            "water_tph": round(w.total_process_water_m3h, 2),
            "grade_pct": round(fl.rougher.feed.cu_grade_pct, 3),
            "summary": f"Rec {fl.overall_cu_recovery_pct:.1f}% | ER {fl.overall_enrichment_ratio:.1f}×",
            "equation": "R(t) = R_inf · (1 - exp(-k·t)) across Rougher, Scavenger & Cleaner",
            "params": {
                "Rougher feed (incl. recycle)": f"{fl.rougher.feed.solids_tph:.1f} t/h",
                "Overall Cu recovery": f"{fl.overall_cu_recovery_pct:.2f}%",
                "Rougher recovery": f"{fl.rougher.cu_recovery_pct:.2f}%",
                "Scavenger recovery": f"{fl.scavenger.cu_recovery_pct:.2f}%",
                "Cleaner recovery": f"{fl.cleaner.cu_recovery_pct:.2f}%",
                "Collector dosage": f"{sim.inputs.collector_gpt:.1f} g/t",
                "Air flow / Froth depth": f"{sim.inputs.air_flow_m3_min:.0f} m³/min | {sim.inputs.froth_depth_cm:.0f} cm",
                "Pulp pH": f"{sim.inputs.pulp_ph:.1f}",
            },
            "outputs": ["Concentrate Production", "Tailings Management"],
        },
        {
            "id": "concentrate",
            "step": 6,
            "name": "Concentrate Production",
            "category": "Product",
            "status": "healthy" if fl.final_concentrate.cu_grade_pct >= 22.0 else "warning",
            "solids_tph": round(fl.final_concentrate.solids_tph, 2),
            "water_tph": round(w.water_in_concentrate_m3h, 2),
            "grade_pct": round(fl.final_concentrate.cu_grade_pct, 2),
            "summary": f"{fl.final_concentrate.solids_tph:.1f} t/h @ {fl.final_concentrate.cu_grade_pct:.1f}% Cu",
            "equation": "Grade (%) = 100 × Cu_conc / Solids_conc (dewatered to 68% solids)",
            "params": {
                "Concentrate solids": f"{fl.final_concentrate.solids_tph:.2f} t/h",
                "Elemental Cu produced": f"{fl.final_concentrate.cu_tph:.3f} t/h Cu",
                "Concentrate grade": f"{fl.final_concentrate.cu_grade_pct:.2f}% Cu",
                "Mass pull": f"{fl.overall_mass_pull_pct:.2f}%",
                "Thickened water shipped": f"{w.water_in_concentrate_m3h:.2f} m³/h",
            },
            "outputs": [],
        },
        {
            "id": "tailings",
            "step": 7,
            "name": "Tailings & Water Recovery",
            "category": "Sustainability",
            "status": "healthy" if w.passed else "warning",
            "solids_tph": round(fl.final_tailings.solids_tph, 2),
            "water_tph": round(w.water_in_tsf_tailings_m3h, 2),
            "grade_pct": round(fl.final_tailings.cu_grade_pct, 4),
            "summary": f"{fl.final_tailings.solids_tph:.1f} t/h | {fl.final_tailings.cu_tph:.3f} t/h Cu lost",
            "equation": "External W_in = W_conc + W_TSF + W_evap + W_unrecovered (recycle internal)",
            "params": {
                "Tailings dry solids": f"{fl.final_tailings.solids_tph:.1f} t/h",
                "Tailings grade": f"{fl.final_tailings.cu_grade_pct:.4f}% Cu",
                "Cu lost to tailings": f"{fl.final_tailings.cu_tph:.3f} t/h Cu",
                "TSF locked water": f"{w.water_in_tsf_tailings_m3h:.1f} m³/h",
                "Recycled process water": f"{w.recycled_process_water_m3h:.1f} m³/h",
                "Freshwater makeup": f"{w.freshwater_makeup_m3h:.1f} m³/h",
            },
            "outputs": ["Process Water Recycle"],
        },
    ]

    pbm_feed = psd_mass_fractions(DEFAULT_SIZE_CLASSES_UM, p80_um=1400.0, gamma=1.1) * sim.ore.feed_rate_tph
    pbm_prod = solve_steady_state_pbm(pbm_feed, residence_time_min=3.5)

    return {
        "summary": sim.to_summary_dict(),
        "baseline": base.to_summary_dict(),
        "stages": stages,
        "psd": {
            "sizes_um": [float(v) for v in size_classes],
            "mill_discharge_pct": _cum_pct(gr.mill.discharge_solids_by_size_tph),
            "overflow_pct": _cum_pct(gr.cyclone.overflow_solids_by_size_tph),
            "underflow_pct": _cum_pct(gr.cyclone.underflow_solids_by_size_tph),
            "pbm_feed_p80_um": round(compute_p_x(DEFAULT_SIZE_CLASSES_UM, pbm_feed, 0.80), 1),
            "pbm_prod_p80_um": round(compute_p_x(DEFAULT_SIZE_CLASSES_UM, pbm_prod, 0.80), 1),
        },
        "partition": {
            "midpoints_um": [round(float(v), 2) for v in gr.cyclone.size_midpoints_um],
            "corrected_pct": [round(float(v) * 100.0, 2) for v in gr.cyclone.corrected_partition],
            "actual_pct": [round(float(v) * 100.0, 2) for v in gr.cyclone.actual_partition],
            "d50c_um": round(gr.cyclone.d50c_um, 1),
            "rf": round(gr.cyclone.water_bypass_rf, 3),
        },
        "convergence_history": [round(float(v), 2) for v in gr.history_circulating_load_pct],
        "flotation_table": [
            {
                "stage": label,
                "solids_tph": round(st_obj.solids_tph, 2),
                "cu_tph": round(st_obj.cu_tph, 4),
                "gangue_tph": round(st_obj.gangue_tph, 2),
                "cu_grade_pct": round(st_obj.cu_grade_pct, 3),
            }
            for label, st_obj in [
                ("Fresh Flotation Feed", fl.fresh_feed),
                ("Rougher Feed (incl. recycle)", fl.rougher.feed),
                ("Rougher Concentrate", fl.rougher.concentrate),
                ("Rougher Tailings", fl.rougher.tailings),
                ("Scavenger Conc. (recycle)", fl.scavenger.concentrate),
                ("Cleaner Tailings (recycle)", fl.cleaner.tailings),
                ("Final Concentrate", fl.final_concentrate),
                ("Final Tailings", fl.final_tailings),
            ]
        ],
        "cu_sankey": {
            "labels": [
                f"Ore Feed ({fl.fresh_feed.cu_tph:.2f} t/h)",
                "Rougher Feed",
                "Rougher Conc.",
                "Rougher Tail",
                f"Final Conc. ({fl.final_concentrate.cu_tph:.2f} t/h)",
                "Scav. Conc. (Recycle)",
                "Cleaner Tail (Recycle)",
                f"Tailings Loss ({fl.final_tailings.cu_tph:.2f} t/h)",
            ],
            "sources": [0, 1, 1, 2, 2, 3, 3],
            "targets": [1, 2, 3, 4, 6, 5, 7],
            "values": [
                round(fl.fresh_feed.cu_tph, 4),
                round(fl.rougher.concentrate.cu_tph, 4),
                round(fl.rougher.tailings.cu_tph, 4),
                round(fl.final_concentrate.cu_tph, 4),
                round(fl.cleaner.tailings.cu_tph, 4),
                round(fl.scavenger.concentrate.cu_tph, 4),
                round(fl.final_tailings.cu_tph, 4),
            ],
        },
        "water": {
            "ore_moisture_m3h": round(w.ore_moisture_m3h, 2),
            "freshwater_makeup_m3h": round(w.freshwater_makeup_m3h, 2),
            "recycled_process_water_m3h": round(w.recycled_process_water_m3h, 2),
            "total_process_water_m3h": round(w.total_process_water_m3h, 2),
            "water_in_concentrate_m3h": round(w.water_in_concentrate_m3h, 2),
            "water_in_tsf_tailings_m3h": round(w.water_in_tsf_tailings_m3h, 2),
            "evaporation_seepage_loss_m3h": round(w.evaporation_seepage_loss_m3h, 2),
            "unrecovered_bleed_loss_m3h": round(w.unrecovered_bleed_loss_m3h, 2),
            "total_external_in_m3h": round(w.total_external_in_m3h, 2),
            "total_external_out_m3h": round(w.total_external_out_m3h, 2),
            "closure_error_pct": w.closure_error_pct,
            "freshwater_per_tonne_m3_t": round(w.freshwater_per_tonne_m3_t, 3),
            "total_water_per_tonne_m3_t": round(w.total_water_per_tonne_m3_t, 3),
            "recycle_ratio_pct": round(w.recycle_ratio_pct, 1),
            "tailings_solids_tph": round(w.tailings_solids_tph, 1),
            "passed": w.passed,
        },
        "mass_balance": {
            "fresh_feed_solids_tph": round(mb.fresh_feed_solids_tph, 3),
            "concentrate_solids_tph": round(mb.concentrate_solids_tph, 3),
            "tailings_solids_tph": round(mb.tailings_solids_tph, 3),
            "solids_closure_error_pct": mb.solids_closure_error_pct,
            "fresh_feed_cu_tph": round(mb.fresh_feed_cu_tph, 4),
            "concentrate_cu_tph": round(mb.concentrate_cu_tph, 4),
            "tailings_cu_tph": round(mb.tailings_cu_tph, 4),
            "cu_closure_error_pct": mb.cu_closure_error_pct,
            "passed": mb.passed,
        },
        "trend_24h": _build_recent_trend(sim.inputs, hours=24),
        "insights": _build_insights(sim, base),
    }


@lru_cache(maxsize=4)
def _cached_shap_for_model(slug: str) -> dict[str, Any]:
    model, meta = load_soft_sensor_bundle(slug)
    feats = meta["feature_cols"]
    if slug == "iron_silica" and IRON_CSV_DEFAULT.exists():
        df, _, _ = load_iron_flotation_data(IRON_CSV_DEFAULT, resample_freq="1h")
        x_sample = df[feats].iloc[-220:]
        medians = {c: round(float(df[c].median()), 3) for c in feats}
        ranges = {c: [round(float(df[c].quantile(0.05)), 3), round(float(df[c].quantile(0.95)), 3)] for c in feats}
    else:
        if SYNTHETIC_COPPER_CSV.exists():
            df = pd.read_csv(SYNTHETIC_COPPER_CSV, index_col=0, parse_dates=True)
        else:
            df = generate_synthetic_copper_dataset(n_samples=600, seed=42, save_path=SYNTHETIC_COPPER_CSV)
        x_sample = df[feats].iloc[-220:]
        medians = {c: round(float(df[c].median()), 3) for c in feats}
        ranges = {c: [round(float(df[c].quantile(0.05)), 3), round(float(df[c].quantile(0.95)), 3)] for c in feats}

    imp_df, _, _ = compute_shap_summary(model, x_sample, max_rows=200)
    return {
        "importance": imp_df.round(5).to_dict(orient="records"),
        "feature_medians": medians,
        "feature_ranges": ranges,
    }


@app.get("/health")
@app.get("/api/health")
def health() -> dict[str, Any]:
    cfg = load_plant_config()
    return {
        "status": "ok",
        "service": "MINETWIN API",
        "version": __version__,
        "plant_name": cfg["plant"]["name"],
        "data_origin": cfg["plant"]["data_origin"],
    }


@app.get("/api/config")
def get_config() -> dict[str, Any]:
    return {
        "plant": load_plant_config(),
        "equipment": load_equipment_config(),
        "default_inputs": default_inputs_from_config().__dict__,
    }


@app.post("/bond")
@app.post("/api/bond")
def compute_bond(req: BondRequest) -> dict[str, float]:
    try:
        e = bond_specific_energy(
            bond_work_index_kwh_t=req.bond_work_index_kwh_t,
            f80_um=req.f80_um,
            p80_um=req.p80_um,
            efficiency_factor=req.efficiency_factor,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {
        "specific_energy_kwh_t": round(e, 4),
        "gross_power_kw": round(e * req.feed_rate_tph, 2),
        "reduction_ratio": round(req.f80_um / req.p80_um, 2),
    }


@app.post("/simulate")
def simulate(req: SimulateRequest) -> dict[str, Any]:
    try:
        res = simulate_plant(PlantOperatingInputs(**req.model_dump()))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return res.to_summary_dict()


@app.post("/api/simulate-full")
def simulate_full(req: SimulateRequest) -> dict[str, Any]:
    try:
        sim = simulate_plant(PlantOperatingInputs(**req.model_dump()))
        base = simulate_plant(default_inputs_from_config())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _serialize_full_simulation(sim, base)


@app.get("/api/monitoring/openmv")
def monitor_openmv(contamination: float = Query(0.04, ge=0.01, le=0.15)) -> dict[str, Any]:
    if not OPENMV_CSV_DEFAULT.exists():
        raise HTTPException(status_code=404, detail="OpenMV dataset not downloaded.")
    df = load_openmv_flotation_cell(OPENMV_CSV_DEFAULT)
    report = detect_process_anomalies(df, list(df.columns), contamination=contamination)
    scored = report.df_scored
    # Keep all anomalies + uniform stride of normals for snappy plotting
    step = max(1, len(scored) // 320)
    keep_mask = scored["is_anomaly"] | (np.arange(len(scored)) % step == 0)
    sub = scored[keep_mask].copy()
    sub["timestamp"] = [str(ts) for ts in sub.index]
    return {
        "data_origin": "real_industrial_zinc_lead_plc",
        "source_label": "OpenMV Zinc-Lead Flotation Cell PLC (Real Industrial Data, 2004)",
        "total_rows": report.total_rows,
        "anomaly_count": report.anomaly_count,
        "anomaly_pct": round(report.anomaly_pct, 2),
        "sensor_spike_count": report.sensor_spike_count,
        "process_regime_count": report.process_regime_count,
        "channels": report.feature_cols,
        "disclaimer": report.disclaimer,
        "series": sub.round(4).to_dict(orient="records"),
        "top_anomalies": (
            scored[scored["is_anomaly"]]
            .assign(timestamp=lambda d: [str(ts) for ts in d.index])
            .sort_values("anomaly_score", ascending=False)
            .head(20)
            .round(4)
            .to_dict(orient="records")
        ),
    }


@app.post("/api/monitoring/copper")
def monitor_copper(req: CopperMonitorRequest) -> dict[str, Any]:
    if SYNTHETIC_COPPER_CSV.exists():
        df = pd.read_csv(SYNTHETIC_COPPER_CSV, index_col=0, parse_dates=True)
    else:
        df = generate_synthetic_copper_dataset(n_samples=600, seed=42, save_path=SYNTHETIC_COPPER_CSV)
    channels = [
        "feed_rate_tph",
        "bond_work_index_kwh_t",
        "actual_overflow_p80_um",
        "air_flow_m3_min",
        "froth_depth_cm",
        "cu_recovery_pct",
    ]
    work = df[channels].tail(360).copy()
    if req.inject_spikes and len(work) > 80:
        work.iloc[-25, work.columns.get_loc("air_flow_m3_min")] = 96.0
        work.iloc[-55, work.columns.get_loc("feed_rate_tph")] = 195.0
    report = detect_process_anomalies(work, channels, contamination=req.contamination)
    scored = report.df_scored.copy()
    scored["timestamp"] = [str(ts) for ts in scored.index]
    return {
        "data_origin": "simulated_physics_model",
        "source_label": "MINETWIN Synthetic Copper Telemetry (Simulated Physics Model)",
        "total_rows": report.total_rows,
        "anomaly_count": report.anomaly_count,
        "anomaly_pct": round(report.anomaly_pct, 2),
        "sensor_spike_count": report.sensor_spike_count,
        "process_regime_count": report.process_regime_count,
        "channels": report.feature_cols,
        "disclaimer": report.disclaimer,
        "series": scored.round(4).to_dict(orient="records"),
        "top_anomalies": (
            scored[scored["is_anomaly"]]
            .sort_values("anomaly_score", ascending=False)
            .head(20)
            .round(4)
            .to_dict(orient="records")
        ),
    }


@app.get("/api/ai/models")
def list_ai_models() -> dict[str, Any]:
    out: dict[str, Any] = {}
    for slug in ("iron_silica", "copper_synthetic"):
        try:
            _, meta = load_soft_sensor_bundle(slug)
            shap_info = _cached_shap_for_model(slug)
            out[slug] = {**meta, **shap_info}
        except FileNotFoundError:
            continue
    return {"models": out}


@app.post("/api/ai/predict/{slug}")
def predict_soft_sensor(slug: str, req: PredictRequest) -> dict[str, Any]:
    try:
        model, meta = load_soft_sensor_bundle(slug)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    feats = meta["feature_cols"]
    missing = [c for c in feats if c not in req.features]
    if missing:
        raise HTTPException(status_code=400, detail=f"Missing features: {missing}")
    row_df = pd.DataFrame([[req.features[c] for c in feats]], columns=feats)
    pred = float(model.predict(row_df)[0])
    return {
        "slug": slug,
        "target_col": meta["target_col"],
        "data_origin": meta["data_origin"],
        "model_name": meta["best_model_name"],
        "prediction": round(pred, 4),
    }


@app.get("/models/{slug}")
def model_metadata(slug: str) -> dict[str, Any]:
    try:
        _, meta = load_soft_sensor_bundle(slug)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return meta


@app.get("/api/datasets/inspection")
def dataset_inspection() -> dict[str, Any]:
    path = DATA_DIR / "processed" / "dataset_inspection.json"
    if not path.exists():
        return {}
    return json.loads(path.read_text(encoding="utf-8"))


@app.post("/optimise")
@app.post("/api/optimise")
def optimise(req: OptimiseRequest) -> dict[str, Any]:
    res = run_nsga2_optimisation(
        bond_work_index_kwh_t=req.bond_work_index_kwh_t,
        copper_grade_pct=req.copper_grade_pct,
        feed_f80_um=req.feed_f80_um,
        pop_size=req.pop_size,
        n_gen=req.n_gen,
    )
    baseline = simulate_plant(
        PlantOperatingInputs(
            bond_work_index_kwh_t=req.bond_work_index_kwh_t,
            copper_grade_pct=req.copper_grade_pct,
            feed_f80_um=req.feed_f80_um,
        )
    )
    return {
        "note": "Simulated recommendations for engineering review only — NOT autonomous plant control.",
        "feasible_count": res.feasible_count,
        "baseline": baseline.to_summary_dict(),
        "recommended": res.recommended_row,
        "pareto_solutions": res.pareto_df.to_dict(orient="records"),
    }


@app.post("/api/optimise/optuna")
def optimise_optuna(req: OptunaRequest) -> dict[str, Any]:
    res = run_optuna_bayesian_margin(
        bond_work_index_kwh_t=req.bond_work_index_kwh_t,
        copper_grade_pct=req.copper_grade_pct,
        feed_f80_um=req.feed_f80_um,
        n_trials=req.n_trials,
    )
    res["note"] = "Single-objective Bayesian margin tuning for engineering review only."
    return res


@app.post("/ore-drift")
@app.post("/api/ore-drift")
def ore_drift(req: DriftRequest) -> dict[str, Any]:
    df = simulate_ore_hardness_drift(
        initial_wi=req.initial_wi,
        final_wi=req.final_wi,
        initial_grade_pct=req.initial_grade_pct,
        final_grade_pct=req.final_grade_pct,
        n_steps=req.n_steps,
        cap_mill_power=req.cap_mill_power,
        base_inputs=PlantOperatingInputs(target_p80_um=req.target_p80_um),
    )
    return {
        "data_origin": "simulated_physics_model",
        "records": df.to_dict(orient="records"),
    }


@app.post("/api/sustainability/recycle-sweep")
def recycle_sweep(req: SimulateRequest) -> dict[str, Any]:
    rows = []
    for eff in np.linspace(0.50, 0.94, 15):
        data = req.model_dump()
        data["recycle_efficiency"] = float(eff)
        sim = simulate_plant(PlantOperatingInputs(**data))
        rows.append(
            {
                "recycle_efficiency_pct": round(float(eff) * 100.0, 1),
                "freshwater_m3_t": round(sim.water.freshwater_per_tonne_m3_t, 3),
                "freshwater_makeup_m3h": round(sim.water.freshwater_makeup_m3h, 1),
                "recycled_m3h": round(sim.water.recycled_process_water_m3h, 1),
                "water_closure_error_pct": sim.water.closure_error_pct,
            }
        )
    return {"sweep": rows}


@app.post("/api/reports/export")
def export_report(req: ReportExportRequest) -> dict[str, Any]:
    sim = simulate_plant(PlantOperatingInputs(**req.simulation.model_dump()))
    s = sim.to_summary_dict()
    lines = [
        "# MINETWIN Engineering Simulation Report",
        "",
        f"> **Data Origin:** `{s['data_origin']}` (illustrative parameters — not a named operating mine)",
        "",
        "## Headline KPIs",
        f"- **Feed Rate:** {s['feed_rate_tph']:.1f} t/h dry solids ({s['copper_grade_pct']:.2f}% Cu, Wi = {s['bond_work_index_kwh_t']:.1f} kWh/t)",
        f"- **Copper Recovery:** {s['cu_recovery_pct']:.2f}%",
        f"- **Concentrate Grade:** {s['concentrate_grade_pct']:.2f}% Cu ({s['concentrate_mass_tph']:.2f} t/h)",
        f"- **Tailings Cu Loss:** {s['cu_lost_in_tailings_tph']:.3f} t/h Cu ({s['tailings_grade_pct']:.4f}% Cu across {s['tailings_mass_tph']:.1f} t/h)",
        f"- **Total Specific Energy:** {s['total_specific_energy_kwh_t']:.2f} kWh/t (Grinding: {s['grinding_energy_kwh_t']:.2f} kWh/t, {s['grinding_power_kw']:,.0f} kW)",
        f"- **Freshwater Makeup:** {s['freshwater_m3_t']:.3f} m³/t (Recycle Ratio: {s['water_recycle_pct']:.1f}%)",
        f"- **Operating Cost:** ${s['operating_cost_usd_t']:.2f}/t | Margin: ${s['margin_usd_h']:,.0f}/h",
        "",
        "## Numerical Conservation Audit",
        f"- **Dry Solids Closure Error:** `{s['mass_closure_error_pct']:.2e}%` (Target < 0.1%: {'PASS' if s['mass_balance_passed'] else 'FAIL'})",
        f"- **Elemental Cu Closure Error:** `{s['cu_closure_error_pct']:.2e}%`",
        f"- **External Water Closure Error:** `{s['water_closure_error_pct']:.2e}%` (Target < 0.1%: {'PASS' if s['water_balance_passed'] else 'FAIL'})",
        "",
        "_Note: Numerical conservation verifies software equation consistency only, not physical plant calibration._",
    ]
    return {
        "summary": s,
        "markdown": "\n".join(lines),
        "flotation_table": _serialize_full_simulation(
            sim, simulate_plant(default_inputs_from_config())
        )["flotation_table"],
    }
