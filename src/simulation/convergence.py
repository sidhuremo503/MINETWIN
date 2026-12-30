"""Closed-circuit grinding convergence solver (Ball Mill <-> Hydrocyclone)."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from src.classification.hydrocyclone import HydrocycloneOutput, simulate_hydrocyclone
from src.classification.partition_curve import operating_d50c_sensitivity
from src.comminution.bond_law import OreFeedCharacteristics
from src.comminution.grinding_model import (
    DEFAULT_SIZE_CLASSES_UM,
    MillOutput,
    simulate_ball_mill,
)


@dataclass(frozen=True)
class ClosedCircuitGrindingResult:
    """Converged steady-state grinding + hydrocyclone circuit solution."""

    mill: MillOutput
    cyclone: HydrocycloneOutput
    circulating_load_pct: float
    iterations: int
    converged: bool
    final_relative_residual: float
    history_circulating_load_pct: tuple[float, ...]
    solids_closure_error_pct: float
    water_closure_error_pct: float


def solve_closed_circuit_grinding(
    ore: OreFeedCharacteristics,
    size_classes_um: np.ndarray = DEFAULT_SIZE_CLASSES_UM,
    mill_discharge_solids_pct: float = 70.0,
    mill_efficiency_factor: float = 1.0,
    installed_capacity_kw: float = 9000.0,
    gamma: float = 1.0,
    feed_pressure_kpa: float = 110.0,
    base_pressure_kpa: float = 110.0,
    sharpness_m: float = 3.0,
    water_to_underflow_fraction: float = 0.28,
    cap_power: bool = False,
    tol: float = 1e-6,
    damping: float = 0.55,
    max_iter: int = 120,
) -> ClosedCircuitGrindingResult:
    """Converge closed-circuit ball mill + hydrocyclone loop using damped Wegstein-like relaxation.

    Circulating load is defined strictly on a dry-solids basis:
        CL (%) = (Cyclone Underflow Solids / Fresh Feed Solids) * 100
    """
    n = len(size_classes_um)
    recycle_vec = np.zeros(n, dtype=float)
    cl_history: list[float] = []
    converged = False
    rel_res = float("inf")
    iters = 0

    for it in range(1, max_iter + 1):
        iters = it
        mill_out = simulate_ball_mill(
            ore=ore,
            recycle_solids_by_size_tph=recycle_vec,
            size_classes_um=size_classes_um,
            discharge_solids_pct=mill_discharge_solids_pct,
            efficiency_factor=mill_efficiency_factor,
            installed_capacity_kw=installed_capacity_kw,
            gamma=gamma,
            cap_power=cap_power,
        )

        # Calibrate corrected cut size so cyclone overflow P80 tracks Bond target P80
        # while maintaining a realistic industrial ball-mill circulating load (~180-260%)
        base_d50c = mill_out.bond_result.p80_um * 1.58
        d50c = operating_d50c_sensitivity(
            base_d50c_um=base_d50c,
            feed_pressure_kpa=feed_pressure_kpa,
            base_pressure_kpa=base_pressure_kpa,
            feed_solids_pct=mill_out.discharge_solids_pct,
            base_solids_pct=mill_discharge_solids_pct,
        )

        cyc_out = simulate_hydrocyclone(
            feed_solids_by_size_tph=mill_out.discharge_solids_by_size_tph,
            feed_water_tph=mill_out.discharge_water_tph,
            d50c_um=d50c,
            sharpness_m=sharpness_m,
            water_to_underflow_fraction=water_to_underflow_fraction,
            feed_pressure_kpa=feed_pressure_kpa,
            ore_sg=ore.ore_sg,
            size_classes_um=size_classes_um,
        )

        new_recycle = cyc_out.underflow_solids_by_size_tph
        diff = float(np.linalg.norm(new_recycle - recycle_vec, ord=1))
        rel_res = diff / max(ore.feed_rate_tph, 1e-12)
        cl_pct = (cyc_out.underflow_solids_tph / max(ore.feed_rate_tph, 1e-12)) * 100.0
        cl_history.append(cl_pct)

        if rel_res < tol:
            converged = True
            break

        recycle_vec = (1.0 - damping) * recycle_vec + damping * new_recycle

    # Global external solids closure: fresh feed vs cyclone overflow
    solids_err = (
        abs(cyc_out.overflow_solids_tph - ore.feed_rate_tph)
        / max(ore.feed_rate_tph, 1e-12)
        * 100.0
    )
    # Internal water closure across hydrocyclone
    water_err = cyc_out.water_closure_error_pct
    cl_final = (cyc_out.underflow_solids_tph / max(ore.feed_rate_tph, 1e-12)) * 100.0

    return ClosedCircuitGrindingResult(
        mill=mill_out,
        cyclone=cyc_out,
        circulating_load_pct=cl_final,
        iterations=iters,
        converged=converged,
        final_relative_residual=rel_res,
        history_circulating_load_pct=tuple(cl_history),
        solids_closure_error_pct=solids_err,
        water_closure_error_pct=water_err,
    )
