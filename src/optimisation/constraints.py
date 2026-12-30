"""Decision variable bounds and process constraint helpers for plant optimisation."""

from __future__ import annotations

from dataclasses import dataclass

from src.config import load_equipment_config, load_plant_config
from src.simulation.flowsheet import PlantOperatingInputs, PlantSimulationResult


@dataclass(frozen=True)
class OptimisationBounds:
    """Ordered lower/upper bounds for the 8 simulated plant decision variables."""

    names: tuple[str, ...]
    lower: tuple[float, ...]
    upper: tuple[float, ...]


def get_decision_bounds() -> OptimisationBounds:
    """Load decision bounds from config/equipment_parameters.yaml."""
    b = load_equipment_config()["optimisation_decision_bounds"]
    ordered = [
        "feed_rate_tph",
        "target_p80_um",
        "collector_gpt",
        "air_flow_m3_min",
        "froth_depth_cm",
        "rougher_time_min",
        "flotation_solids_pct",
        "recycle_efficiency",
    ]
    return OptimisationBounds(
        names=tuple(ordered),
        lower=tuple(float(b[k][0]) for k in ordered),
        upper=tuple(float(b[k][1]) for k in ordered),
    )


def vector_to_inputs(
    x: list[float],
    bond_work_index_kwh_t: float = 14.0,
    copper_grade_pct: float = 0.80,
    feed_f80_um: float = 10000.0,
    cap_mill_power: bool = False,
) -> PlantOperatingInputs:
    """Map an 8-element optimiser vector into a PlantOperatingInputs object."""
    return PlantOperatingInputs(
        feed_rate_tph=float(x[0]),
        target_p80_um=float(x[1]),
        collector_gpt=float(x[2]),
        air_flow_m3_min=float(x[3]),
        froth_depth_cm=float(x[4]),
        rougher_time_min=float(x[5]),
        flotation_solids_pct=float(x[6]),
        recycle_efficiency=float(x[7]),
        bond_work_index_kwh_t=bond_work_index_kwh_t,
        copper_grade_pct=copper_grade_pct,
        feed_f80_um=feed_f80_um,
        cap_mill_power=cap_mill_power,
    )


def evaluate_constraints(res: PlantSimulationResult) -> list[float]:
    """Return inequality constraints in pymoo convention (g <= 0 means feasible).

    Constraints:
        g0: Mill power utilization (%) - max_power_utilization_pct <= 0
        g1: Circulating load (%) - max_circulating_load_pct <= 0
        g2: min_concentrate_grade_pct - Concentrate grade (% Cu) <= 0
        g3: min_recovery_pct - Cu recovery (%) <= 0
        g4: Mass balance closure error (%) - tolerance (%) <= 0
    """
    p_cfg = load_plant_config()
    e_cfg = load_equipment_config()
    max_util = float(e_cfg["mill"]["max_power_utilization_pct"])
    max_cl = float(p_cfg["grinding_circuit"]["max_circulating_load_pct"])
    min_grade = float(p_cfg["economics_and_targets"]["min_concentrate_grade_pct"])
    min_rec = float(p_cfg["economics_and_targets"]["min_recovery_pct"])
    tol = float(p_cfg["economics_and_targets"]["closure_tolerance_pct"])

    return [
        res.kpis.mill_power_utilization_pct - max_util,
        res.kpis.circulating_load_pct - max_cl,
        min_grade - res.kpis.concentrate_grade_pct,
        min_rec - res.kpis.cu_recovery_pct,
        res.mass_balance.solids_closure_error_pct - tol,
    ]
