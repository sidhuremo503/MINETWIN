"""First-order flotation kinetics and response-surface parameter adjustments.

Core kinetic equation:
    R(t) = R_inf * (1 - exp(-k * t))

All adjustment curves are transparent illustrative engineering assumptions
designed for scenario exploration, NOT calibrated to a specific operating mine.
"""

from __future__ import annotations

import math
from dataclasses import dataclass


@dataclass(frozen=True)
class StageKinetics:
    """First-order kinetic parameters for a single flotation stage."""

    stage_name: str
    residence_time_min: float
    r_inf_cu: float
    k_cu_min_inv: float
    r_inf_gangue: float
    k_gangue_min_inv: float


def first_order_recovery(r_inf: float, k_min_inv: float, time_min: float) -> float:
    """Compute fractional recovery R(t) = R_inf * (1 - exp(-k * t)), bounded in [0, 1]."""
    if not (0.0 <= r_inf <= 1.0):
        raise ValueError(f"r_inf must be in [0, 1], got {r_inf}")
    if k_min_inv < 0.0:
        raise ValueError(f"k_min_inv must be >= 0, got {k_min_inv}")
    if time_min < 0.0:
        raise ValueError(f"time_min must be >= 0, got {time_min}")
    return float(max(0.0, min(1.0, r_inf * (1.0 - math.exp(-k_min_inv * time_min)))))


def liberation_factor_from_p80(p80_um: float, optimal_p80_um: float = 105.0) -> float:
    """Bell-shaped liberation/sliming multiplier on Cu ultimate recovery R_inf.

    - Coarser than optimal P80 -> locked sulfide particles reduce recovery.
    - Too fine (< optimal P80) -> mild over-grinding / sliming penalty.
    """
    if p80_um <= 0:
        raise ValueError("p80_um must be > 0")
    if p80_um >= optimal_p80_um:
        delta = (p80_um - optimal_p80_um) / 140.0
        return float(max(0.62, 1.0 - 0.34 * (delta**1.35)))
    delta = (optimal_p80_um - p80_um) / 100.0
    return float(max(0.82, 1.0 - 0.16 * (delta**1.4)))


def compute_stage_operating_adjustments(
    p80_um: float,
    collector_gpt: float,
    air_flow_m3_min: float,
    froth_depth_cm: float,
    pulp_ph: float,
    flotation_solids_pct: float,
    optimal_p80_um: float = 105.0,
) -> dict[str, float]:
    """Compute transparent dimensionless multipliers for Cu and gangue kinetics."""
    lib_mult = liberation_factor_from_p80(p80_um, optimal_p80_um=optimal_p80_um)

    # Collector improves Cu rate constant k with diminishing returns (reference: 35 g/t)
    collector_k_mult = 0.72 + 0.56 * (collector_gpt / (collector_gpt + 22.0)) / (35.0 / 57.0)
    collector_k_mult = max(0.55, min(1.38, collector_k_mult))
    # Excess collector slightly promotes gangue entrainment/activation
    collector_gangue_mult = 1.0 + 0.008 * max(collector_gpt - 35.0, 0.0)

    # Air flow boosts flotation rate up to a flooding optimum (reference: 45 m³/min)
    air_ratio = air_flow_m3_min / 45.0
    air_k_mult = max(0.65, min(1.22, air_ratio**0.55 - 0.14 * max(air_ratio - 1.15, 0.0) ** 2))
    air_gangue_mult = max(0.70, min(1.55, air_ratio**0.75))

    # Deeper froth improves selectivity (less gangue) with mild Cu recovery penalty (ref: 18 cm)
    froth_diff = froth_depth_cm - 18.0
    froth_cu_mult = max(0.86, min(1.06, 1.0 - 0.0065 * froth_diff))
    froth_gangue_mult = max(0.42, min(1.65, math.exp(-0.048 * froth_diff)))

    # pH peak near 10.2 for chalcopyrite / pyrite depression
    ph_cu_mult = max(0.80, 1.0 - 0.055 * ((pulp_ph - 10.2) ** 2))
    ph_gangue_mult = max(0.75, 1.0 + 0.14 * max(9.6 - pulp_ph, 0.0))

    # Pulp density effect (optimal around 32–34 wt% solids)
    solids_diff = flotation_solids_pct - 33.0
    solids_k_mult = max(0.82, 1.0 - 0.012 * (solids_diff**1.6 if solids_diff > 0 else (-solids_diff) ** 1.4))
    solids_gangue_mult = max(0.78, 1.0 + 0.022 * solids_diff)

    return {
        "cu_r_inf_mult": lib_mult * ph_cu_mult,
        "cu_k_mult": collector_k_mult * air_k_mult * froth_cu_mult * solids_k_mult,
        "gangue_r_inf_mult": air_gangue_mult * froth_gangue_mult * ph_gangue_mult,
        "gangue_k_mult": collector_gangue_mult * solids_gangue_mult,
    }


def grade_pct(cu_tph: float, total_solids_tph: float) -> float:
    """Elemental copper grade (% Cu)."""
    if total_solids_tph <= 0:
        return 0.0
    return (cu_tph / total_solids_tph) * 100.0
