"""Integrated MINETWIN mineral processing plant flowsheet simulator.

Connects:
    Ore Feed -> Closed-Circuit Grinding (Ball Mill + Hydrocyclone)
             -> Overflow to Rougher/Scavenger/Cleaner Flotation Circuit
             -> Concentrate & Tailings Dewatering + External Water Balance
             -> Economics & Plant-Wide Balance Verification
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

import numpy as np

from src.comminution.bond_law import OreFeedCharacteristics, calculate_multistage_comminution
from src.config import load_equipment_config, load_plant_config
from src.flotation.rougher import FlotationCircuitResult, simulate_flotation_circuit

from .convergence import ClosedCircuitGrindingResult, solve_closed_circuit_grinding
from .mass_balance import MassBalanceCheck, check_plant_mass_balance
from .water_balance import WaterBalanceResult, compute_water_balance


@dataclass(frozen=True)
class PlantOperatingInputs:
    """User- or optimiser-controlled simulation inputs."""

    feed_rate_tph: float = 500.0
    copper_grade_pct: float = 0.80
    bond_work_index_kwh_t: float = 14.0
    feed_f80_um: float = 10000.0
    target_p80_um: float = 150.0
    moisture_pct: float = 3.5
    feed_pressure_kpa: float = 110.0
    collector_gpt: float = 35.0
    frother_gpt: float = 22.0
    air_flow_m3_min: float = 45.0
    froth_depth_cm: float = 18.0
    pulp_ph: float = 10.2
    rougher_time_min: float = 12.0
    flotation_solids_pct: float = 33.0
    recycle_efficiency: float = 0.85
    cap_mill_power: bool = False


@dataclass(frozen=True)
class PlantKPIs:
    """Headline plant performance, energy, water, and economic indicators."""

    cu_recovery_pct: float
    concentrate_grade_pct: float
    tailings_grade_pct: float
    concentrate_mass_tph: float
    tailings_mass_tph: float
    cu_produced_tph: float
    cu_lost_in_tailings_tph: float
    crushing_energy_kwh_t: float
    grinding_energy_kwh_t: float
    total_specific_energy_kwh_t: float
    grinding_power_kw: float
    mill_power_utilization_pct: float
    circulating_load_pct: float
    actual_overflow_p80_um: float
    freshwater_m3_t: float
    water_recycle_pct: float
    reagent_consumption_gpt: float
    operating_cost_usd_t: float
    operating_cost_usd_h: float
    revenue_usd_h: float
    margin_usd_h: float


@dataclass(frozen=True)
class PlantSimulationResult:
    """Complete result object returned by the integrated MINETWIN digital twin."""

    inputs: PlantOperatingInputs
    ore: OreFeedCharacteristics
    grinding: ClosedCircuitGrindingResult
    flotation: FlotationCircuitResult
    water: WaterBalanceResult
    mass_balance: MassBalanceCheck
    kpis: PlantKPIs
    data_origin: str = "simulated_physics_model"
    warnings: tuple[str, ...] = field(default_factory=tuple)

    def to_summary_dict(self) -> dict[str, Any]:
        """Flat JSON-friendly summary for API responses, optimisation, and dashboard cards."""
        return {
            "data_origin": self.data_origin,
            "feed_rate_tph": round(self.inputs.feed_rate_tph, 2),
            "copper_grade_pct": round(self.inputs.copper_grade_pct, 3),
            "bond_work_index_kwh_t": round(self.inputs.bond_work_index_kwh_t, 2),
            "target_p80_um": round(self.inputs.target_p80_um, 1),
            "actual_overflow_p80_um": round(self.kpis.actual_overflow_p80_um, 1),
            "cu_recovery_pct": round(self.kpis.cu_recovery_pct, 2),
            "concentrate_grade_pct": round(self.kpis.concentrate_grade_pct, 2),
            "tailings_grade_pct": round(self.kpis.tailings_grade_pct, 4),
            "concentrate_mass_tph": round(self.kpis.concentrate_mass_tph, 2),
            "tailings_mass_tph": round(self.kpis.tailings_mass_tph, 2),
            "cu_produced_tph": round(self.kpis.cu_produced_tph, 3),
            "cu_lost_in_tailings_tph": round(self.kpis.cu_lost_in_tailings_tph, 3),
            "grinding_energy_kwh_t": round(self.kpis.grinding_energy_kwh_t, 2),
            "total_specific_energy_kwh_t": round(self.kpis.total_specific_energy_kwh_t, 2),
            "grinding_power_kw": round(self.kpis.grinding_power_kw, 1),
            "mill_power_utilization_pct": round(self.kpis.mill_power_utilization_pct, 1),
            "circulating_load_pct": round(self.kpis.circulating_load_pct, 1),
            "freshwater_m3_t": round(self.kpis.freshwater_m3_t, 3),
            "water_recycle_pct": round(self.kpis.water_recycle_pct, 1),
            "reagent_consumption_gpt": round(self.kpis.reagent_consumption_gpt, 1),
            "operating_cost_usd_t": round(self.kpis.operating_cost_usd_t, 2),
            "margin_usd_h": round(self.kpis.margin_usd_h, 0),
            "mass_closure_error_pct": self.mass_balance.solids_closure_error_pct,
            "cu_closure_error_pct": self.mass_balance.cu_closure_error_pct,
            "water_closure_error_pct": self.water.closure_error_pct,
            "mass_balance_passed": self.mass_balance.passed,
            "water_balance_passed": self.water.passed,
            "grinding_converged": self.grinding.converged,
            "flotation_converged": self.flotation.converged,
            "warnings": list(self.warnings),
        }


def simulate_plant(
    inputs: PlantOperatingInputs | None = None,
    plant_cfg: dict[str, Any] | None = None,
    equip_cfg: dict[str, Any] | None = None,
) -> PlantSimulationResult:
    """Run the full interconnected MINETWIN plant simulation."""
    inp = inputs or PlantOperatingInputs()
    p_cfg = plant_cfg or load_plant_config()
    e_cfg = equip_cfg or load_equipment_config()

    ore_cfg = p_cfg["ore_feed"]
    grind_cfg = p_cfg["grinding_circuit"]
    cyc_cfg = p_cfg["hydrocyclone"]
    flot_cfg = p_cfg["flotation_circuit"]
    water_cfg = p_cfg["water_and_tailings"]
    econ_cfg = p_cfg["economics_and_targets"]

    ore = OreFeedCharacteristics(
        feed_rate_tph=inp.feed_rate_tph,
        copper_grade_pct=inp.copper_grade_pct,
        bond_work_index_kwh_t=inp.bond_work_index_kwh_t,
        feed_f80_um=inp.feed_f80_um,
        target_p80_um=inp.target_p80_um,
        moisture_pct=inp.moisture_pct,
        ore_sg=float(ore_cfg["ore_specific_gravity"]),
        cu_mineral_grade_pct=float(ore_cfg["copper_mineral_grade_pct"]),
    )

    size_classes = np.array(e_cfg["hydrocyclone"]["size_classes_um"], dtype=float)
    mill_cap = float(grind_cfg["mill_power_capacity_kw"])

    grinding = solve_closed_circuit_grinding(
        ore=ore,
        size_classes_um=size_classes,
        mill_discharge_solids_pct=float(grind_cfg["mill_discharge_solids_pct"]),
        mill_efficiency_factor=float(grind_cfg["mill_efficiency_factor"]),
        installed_capacity_kw=mill_cap,
        gamma=float(e_cfg["mill"]["breakage_slope_gamma"]),
        feed_pressure_kpa=inp.feed_pressure_kpa,
        base_pressure_kpa=float(cyc_cfg["feed_pressure_kpa"]),
        sharpness_m=float(cyc_cfg["sharpness_m"]),
        water_to_underflow_fraction=float(cyc_cfg["water_to_underflow_fraction"]),
        cap_power=inp.cap_mill_power,
    )

    # Overflow feeds directly into flotation circuit (true unit-to-unit coupling)
    effective_p80 = grinding.cyclone.overflow_p80_um
    flotation = simulate_flotation_circuit(
        fresh_solids_tph=grinding.cyclone.overflow_solids_tph,
        head_grade_pct=ore.copper_grade_pct,
        p80_um=effective_p80,
        rougher_cfg=flot_cfg["rougher"],
        scavenger_cfg=flot_cfg["scavenger"],
        cleaner_cfg=flot_cfg["cleaner"],
        collector_gpt=inp.collector_gpt,
        frother_gpt=inp.frother_gpt,
        air_flow_m3_min=inp.air_flow_m3_min,
        froth_depth_cm=inp.froth_depth_cm,
        pulp_ph=inp.pulp_ph,
        rougher_time_min=inp.rougher_time_min,
        flotation_solids_pct=inp.flotation_solids_pct,
        optimal_p80_um=float(e_cfg["mill"]["optimal_p80_liberation_um"]),
        cu_mineral_grade_pct=float(ore_cfg["copper_mineral_grade_pct"]),
    )

    tol = float(econ_cfg["closure_tolerance_pct"])
    mass_check = check_plant_mass_balance(
        fresh_feed_solids_tph=ore.feed_rate_tph,
        concentrate_solids_tph=flotation.final_concentrate.solids_tph,
        tailings_solids_tph=flotation.final_tailings.solids_tph,
        fresh_feed_cu_tph=ore.copper_metal_in_feed_tph,
        concentrate_cu_tph=flotation.final_concentrate.cu_tph,
        tailings_cu_tph=flotation.final_tailings.cu_tph,
        tolerance_pct=tol,
    )

    water = compute_water_balance(
        fresh_feed_solids_tph=ore.feed_rate_tph,
        ore_moisture_water_tph=ore.feed_moisture_water_tph,
        concentrate_solids_tph=flotation.final_concentrate.solids_tph,
        tailings_solids_tph=flotation.final_tailings.solids_tph,
        flotation_solids_pct=inp.flotation_solids_pct,
        concentrate_thickener_solids_pct=float(water_cfg["concentrate_thickener_solids_pct"]),
        tailings_thickener_solids_pct=float(water_cfg["tailings_thickener_solids_pct"]),
        recycle_efficiency=inp.recycle_efficiency,
        evaporation_seepage_loss_pct=float(water_cfg["evaporation_and_seepage_loss_pct"]),
        tolerance_pct=tol,
    )

    comminution = calculate_multistage_comminution(
        feed_rate_tph=ore.feed_rate_tph,
        rom_f80_um=float(grind_cfg["rom_f80_um"]),
        crushed_f80_um=ore.feed_f80_um,
        ground_p80_um=grinding.mill.bond_result.p80_um,
        crushing_wi_kwh_t=float(grind_cfg["crushing_work_index_kwh_t"]),
        grinding_wi_kwh_t=ore.bond_work_index_kwh_t,
        grinding_ef=float(grind_cfg["mill_efficiency_factor"]),
    )

    reagent_gpt = (
        inp.collector_gpt
        + inp.frother_gpt
        + float(flot_cfg["scavenger"]["collector_gpt"])
        + float(flot_cfg["scavenger"]["frother_gpt"])
    )
    e_total = comminution["total_energy_kwh_t"]
    energy_cost_h = e_total * ore.feed_rate_tph * float(econ_cfg["energy_cost_usd_kwh"])
    water_cost_h = water.freshwater_makeup_m3h * float(water_cfg["freshwater_cost_usd_m3"])
    reagent_cost_h = (reagent_gpt / 1000.0) * ore.feed_rate_tph * float(econ_cfg["reagent_cost_usd_kg"])
    op_cost_h = energy_cost_h + water_cost_h + reagent_cost_h
    op_cost_t = op_cost_h / max(ore.feed_rate_tph, 1e-12)
    revenue_h = flotation.final_concentrate.cu_tph * float(econ_cfg["copper_price_usd_t"])
    margin_h = revenue_h - op_cost_h

    mill_util = (grinding.mill.power_kw / mill_cap * 100.0) if mill_cap > 0 else 0.0
    warnings: list[str] = []
    if mill_util > float(e_cfg["mill"]["max_power_utilization_pct"]):
        warnings.append(
            f"Mill power utilization ({mill_util:.1f}%) exceeds recommended "
            f"{e_cfg['mill']['max_power_utilization_pct']:.0f}% capacity limit."
        )
    if grinding.mill.power_limited:
        warnings.append(
            f"Mill power capped at {mill_cap:.0f} kW; grind coarsened to "
            f"P80 = {grinding.mill.bond_result.p80_um:.1f} µm."
        )
    if grinding.circulating_load_pct > float(grind_cfg["max_circulating_load_pct"]):
        warnings.append(
            f"Circulating load ({grinding.circulating_load_pct:.1f}%) exceeds limit "
            f"({grind_cfg['max_circulating_load_pct']:.0f}%)."
        )
    if flotation.final_concentrate.cu_grade_pct < float(econ_cfg["min_concentrate_grade_pct"]):
        warnings.append(
            f"Concentrate grade ({flotation.final_concentrate.cu_grade_pct:.1f}% Cu) is below "
            f"target ({econ_cfg['min_concentrate_grade_pct']:.1f}% Cu)."
        )

    kpis = PlantKPIs(
        cu_recovery_pct=flotation.overall_cu_recovery_pct,
        concentrate_grade_pct=flotation.final_concentrate.cu_grade_pct,
        tailings_grade_pct=flotation.final_tailings.cu_grade_pct,
        concentrate_mass_tph=flotation.final_concentrate.solids_tph,
        tailings_mass_tph=flotation.final_tailings.solids_tph,
        cu_produced_tph=flotation.final_concentrate.cu_tph,
        cu_lost_in_tailings_tph=flotation.final_tailings.cu_tph,
        crushing_energy_kwh_t=comminution["crushing_energy_kwh_t"],
        grinding_energy_kwh_t=grinding.mill.specific_energy_kwh_t,
        total_specific_energy_kwh_t=e_total,
        grinding_power_kw=grinding.mill.power_kw,
        mill_power_utilization_pct=mill_util,
        circulating_load_pct=grinding.circulating_load_pct,
        actual_overflow_p80_um=effective_p80,
        freshwater_m3_t=water.freshwater_per_tonne_m3_t,
        water_recycle_pct=water.recycle_ratio_pct,
        reagent_consumption_gpt=reagent_gpt,
        operating_cost_usd_t=op_cost_t,
        operating_cost_usd_h=op_cost_h,
        revenue_usd_h=revenue_h,
        margin_usd_h=margin_h,
    )

    return PlantSimulationResult(
        inputs=inp,
        ore=ore,
        grinding=grinding,
        flotation=flotation,
        water=water,
        mass_balance=mass_check,
        kpis=kpis,
        data_origin=str(p_cfg["plant"]["data_origin"]),
        warnings=tuple(warnings),
    )


def default_inputs_from_config() -> PlantOperatingInputs:
    """Construct baseline operating inputs directly from config/plant_config.yaml."""
    p = load_plant_config()
    ore = p["ore_feed"]
    cyc = p["hydrocyclone"]
    r = p["flotation_circuit"]["rougher"]
    w = p["water_and_tailings"]
    return PlantOperatingInputs(
        feed_rate_tph=float(ore["feed_rate_tph"]),
        copper_grade_pct=float(ore["copper_grade_pct"]),
        bond_work_index_kwh_t=float(ore["bond_work_index_kwh_t"]),
        feed_f80_um=float(ore["feed_f80_um"]),
        target_p80_um=float(ore["target_p80_um"]),
        moisture_pct=float(ore["moisture_pct"]),
        feed_pressure_kpa=float(cyc["feed_pressure_kpa"]),
        collector_gpt=float(r["collector_gpt"]),
        frother_gpt=float(r["frother_gpt"]),
        air_flow_m3_min=float(r["air_flow_m3_min"]),
        froth_depth_cm=float(r["froth_depth_cm"]),
        pulp_ph=float(r["pulp_ph"]),
        rougher_time_min=float(r["residence_time_min"]),
        flotation_solids_pct=float(w["target_flotation_solids_pct"]),
        recycle_efficiency=float(w["process_water_recycle_efficiency"]),
    )
