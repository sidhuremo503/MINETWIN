"""Ore-hardness drift scenario simulator (interview demonstration core workflow)."""

from __future__ import annotations

import pandas as pd

from src.simulation.flowsheet import PlantOperatingInputs, simulate_plant


def simulate_ore_hardness_drift(
    initial_wi: float = 10.0,
    final_wi: float = 18.0,
    initial_grade_pct: float = 0.85,
    final_grade_pct: float = 0.72,
    n_steps: int = 24,
    cap_mill_power: bool = True,
    base_inputs: PlantOperatingInputs | None = None,
) -> pd.DataFrame:
    """Simulate a progressive shift in ore hardness (Bond Wi) and feed grade over time.

    Demonstrates:
        - Rising specific grinding energy as Wi increases from 10 -> 18 kWh/t.
        - Power ceiling & resulting grind coarsening when ``cap_mill_power=True``.
        - Cascading liberation loss affecting flotation recovery and copper lost in tailings.
    """
    base = base_inputs or PlantOperatingInputs()
    rows = []
    for i in range(n_steps):
        frac = i / max(n_steps - 1, 1)
        # Logistic S-curve transition centered mid-shift for clear before/after visual
        sigmoid = 1.0 / (1.0 + pow(2.718281828, -9.0 * (frac - 0.5)))
        wi = initial_wi + (final_wi - initial_wi) * sigmoid
        grade = initial_grade_pct + (final_grade_pct - initial_grade_pct) * sigmoid
        inp = PlantOperatingInputs(
            feed_rate_tph=base.feed_rate_tph,
            copper_grade_pct=grade,
            bond_work_index_kwh_t=wi,
            feed_f80_um=base.feed_f80_um,
            target_p80_um=base.target_p80_um,
            moisture_pct=base.moisture_pct,
            feed_pressure_kpa=base.feed_pressure_kpa,
            collector_gpt=base.collector_gpt,
            frother_gpt=base.frother_gpt,
            air_flow_m3_min=base.air_flow_m3_min,
            froth_depth_cm=base.froth_depth_cm,
            pulp_ph=base.pulp_ph,
            rougher_time_min=base.rougher_time_min,
            flotation_solids_pct=base.flotation_solids_pct,
            recycle_efficiency=base.recycle_efficiency,
            cap_mill_power=cap_mill_power,
        )
        sim = simulate_plant(inp)
        rows.append(
            {
                "hour": i,
                "bond_work_index_kwh_t": round(wi, 2),
                "copper_grade_pct": round(grade, 3),
                "grinding_energy_kwh_t": round(sim.kpis.grinding_energy_kwh_t, 2),
                "grinding_power_kw": round(sim.kpis.grinding_power_kw, 1),
                "mill_power_utilization_pct": round(sim.kpis.mill_power_utilization_pct, 1),
                "actual_overflow_p80_um": round(sim.kpis.actual_overflow_p80_um, 1),
                "cu_recovery_pct": round(sim.kpis.cu_recovery_pct, 2),
                "concentrate_grade_pct": round(sim.kpis.concentrate_grade_pct, 2),
                "cu_lost_in_tailings_tph": round(sim.kpis.cu_lost_in_tailings_tph, 3),
                "operating_cost_usd_t": round(sim.kpis.operating_cost_usd_t, 2),
                "margin_usd_h": round(sim.kpis.margin_usd_h, 0),
                "power_limited": sim.grinding.mill.power_limited,
            }
        )
    return pd.DataFrame(rows)
