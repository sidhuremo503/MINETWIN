"""Particle size distribution (PSD) and ball mill grinding simulator."""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np

from .bond_law import BondResult, OreFeedCharacteristics, bond_specific_energy, solve_p80_from_energy

DEFAULT_SIZE_CLASSES_UM = np.array(
    [
        15.0,
        25.0,
        38.0,
        53.0,
        75.0,
        106.0,
        150.0,
        212.0,
        300.0,
        425.0,
        600.0,
        850.0,
        1180.0,
        1700.0,
        2360.0,
        4750.0,
    ],
    dtype=float,
)


def representative_sizes_um(upper_bounds_um: np.ndarray) -> np.ndarray:
    """Geometric mean size for each sieve interval (bottom class uses half upper bound)."""
    sizes = np.asarray(upper_bounds_um, dtype=float)
    lower = np.empty_like(sizes)
    lower[0] = sizes[0] * 0.25
    lower[1:] = sizes[:-1]
    return np.sqrt(lower * sizes)


def rosin_rammler_passing(sizes_um: np.ndarray, p80_um: float, gamma: float = 1.0) -> np.ndarray:
    """Cumulative fraction passing calibrated so F(p80_um) = 0.80 exactly."""
    if p80_um <= 0 or gamma <= 0:
        raise ValueError("p80_um and gamma must be positive")
    x63 = p80_um / ((-math.log(0.2)) ** (1.0 / gamma))
    return 1.0 - np.exp(-((np.asarray(sizes_um, dtype=float) / x63) ** gamma))


def psd_mass_fractions(upper_bounds_um: np.ndarray, p80_um: float, gamma: float = 1.0) -> np.ndarray:
    """Compute retained mass fractions across size intervals summing to 1.0.

    The final bin captures all material retained above the second-to-last screen so
    the discrete vector strictly conserves total mass (sum == 1.0).
    """
    cum = rosin_rammler_passing(upper_bounds_um, p80_um, gamma=gamma)
    fracs = np.empty_like(cum)
    fracs[0] = cum[0]
    fracs[1:-1] = np.diff(cum[:-1])
    fracs[-1] = 1.0 - cum[-2]
    fracs = np.clip(fracs, 0.0, None)
    return fracs / fracs.sum()


def compute_p_x(
    upper_bounds_um: np.ndarray,
    mass_per_class: np.ndarray,
    passing_fraction: float = 0.80,
) -> float:
    """Interpolate P_x (default P80) in log-size space from retained mass per class."""
    masses = np.asarray(mass_per_class, dtype=float)
    total = masses.sum()
    if total <= 0:
        return 0.0
    cum = np.cumsum(masses / total)
    sizes = np.asarray(upper_bounds_um, dtype=float)

    if passing_fraction <= cum[0]:
        return float(sizes[0] * (passing_fraction / max(cum[0], 1e-12)))
    idx = int(np.searchsorted(cum, passing_fraction))
    if idx >= len(sizes):
        return float(sizes[-1])
    c_lo, c_hi = cum[idx - 1], cum[idx]
    s_lo, s_hi = sizes[idx - 1], sizes[idx]
    if c_hi <= c_lo:
        return float(s_hi)
    alpha = (passing_fraction - c_lo) / (c_hi - c_lo)
    return float(math.exp(math.log(s_lo) + alpha * (math.log(s_hi) - math.log(s_lo))))


@dataclass(frozen=True)
class MillOutput:
    """Steady-state mill discharge stream and energy breakdown."""

    total_feed_solids_tph: float
    fresh_feed_solids_tph: float
    recycle_solids_tph: float
    discharge_solids_by_size_tph: np.ndarray
    discharge_water_tph: float
    discharge_solids_pct: float
    discharge_p80_um: float
    specific_energy_kwh_t: float
    power_kw: float
    power_limited: bool
    bond_result: BondResult


def simulate_ball_mill(
    ore: OreFeedCharacteristics,
    recycle_solids_by_size_tph: np.ndarray,
    size_classes_um: np.ndarray = DEFAULT_SIZE_CLASSES_UM,
    discharge_solids_pct: float = 70.0,
    efficiency_factor: float = 1.0,
    installed_capacity_kw: float = 9000.0,
    gamma: float = 1.0,
    cap_power: bool = False,
) -> MillOutput:
    """Simulate ball mill grinding with fresh ore + recycled coarse solids.

    The target product P80 adjusts if the ore is harder than design or power-capped
    (when ``cap_power=True``). Mass of every tonne of solids entering the mill is
    strictly conserved into ``discharge_solids_by_size_tph``.
    """
    recycle = np.asarray(recycle_solids_by_size_tph, dtype=float)
    total_recycle = float(recycle.sum())
    total_feed = ore.feed_rate_tph + total_recycle

    req_e = bond_specific_energy(
        ore.bond_work_index_kwh_t,
        ore.feed_f80_um,
        ore.target_p80_um,
        efficiency_factor=efficiency_factor,
    )
    req_power = req_e * ore.feed_rate_tph
    power_limited = False
    actual_p80 = ore.target_p80_um
    actual_e = req_e
    actual_power = req_power

    if cap_power and installed_capacity_kw > 0 and req_power > installed_capacity_kw:
        power_limited = True
        actual_power = installed_capacity_kw
        actual_e = installed_capacity_kw / max(ore.feed_rate_tph, 1e-9)
        actual_p80 = solve_p80_from_energy(
            ore.bond_work_index_kwh_t,
            ore.feed_f80_um,
            actual_e,
            efficiency_factor=efficiency_factor,
        )

    # Circulating load slightly coarsens single-pass discharge relative to final overflow target
    cl_ratio = total_recycle / max(ore.feed_rate_tph, 1e-9)
    single_pass_p80 = actual_p80 * (1.0 + 0.14 * min(cl_ratio, 4.0))

    # Conserve total solids mass entering the mill into the Rosin-Rammler discharge PSD
    fracs = psd_mass_fractions(size_classes_um, single_pass_p80, gamma=gamma)
    discharge_by_size = total_feed * fracs

    # Water flow needed to achieve specified mill discharge % solids
    solids_frac = discharge_solids_pct / 100.0
    discharge_water = total_feed * (1.0 - solids_frac) / solids_frac

    bond_res = BondResult(
        specific_energy_kwh_t=actual_e,
        gross_power_kw=actual_power,
        efficiency_factor=efficiency_factor,
        reduction_ratio=ore.feed_f80_um / max(actual_p80, 1e-9),
        f80_um=ore.feed_f80_um,
        p80_um=actual_p80,
        bond_work_index_kwh_t=ore.bond_work_index_kwh_t,
        throughput_tph=ore.feed_rate_tph,
        installed_capacity_kw=installed_capacity_kw,
        power_utilization_pct=(actual_power / installed_capacity_kw * 100.0)
        if installed_capacity_kw > 0
        else None,
        capacity_exceeded=req_power > installed_capacity_kw * 0.95
        if installed_capacity_kw > 0
        else False,
    )

    return MillOutput(
        total_feed_solids_tph=total_feed,
        fresh_feed_solids_tph=ore.feed_rate_tph,
        recycle_solids_tph=total_recycle,
        discharge_solids_by_size_tph=discharge_by_size,
        discharge_water_tph=discharge_water,
        discharge_solids_pct=discharge_solids_pct,
        discharge_p80_um=compute_p_x(size_classes_um, discharge_by_size, 0.80),
        specific_energy_kwh_t=actual_e,
        power_kw=actual_power,
        power_limited=power_limited,
        bond_result=bond_res,
    )
