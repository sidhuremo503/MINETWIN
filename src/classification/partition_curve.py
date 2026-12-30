"""Hydrocyclone partition curve models.

Implements the corrected Rosin-Rammler / Lynch-Rao efficiency curve with water bypass:
    E_c(d) = 1 - exp(-ln(2) * (d / d50c)^m)
    E_a(d) = R_f + (1 - R_f) * E_c(d)

At d = d50c, E_c(d50c) = 0.50 identically.
"""

from __future__ import annotations

import math

import numpy as np


def corrected_partition_curve(
    sizes_um: np.ndarray,
    d50c_um: float,
    sharpness_m: float = 3.0,
) -> np.ndarray:
    """Corrected probability (0..1) of a particle of size d reporting to underflow."""
    if d50c_um <= 0:
        raise ValueError(f"d50c_um must be > 0, got {d50c_um}")
    if sharpness_m <= 0:
        raise ValueError(f"sharpness_m must be > 0, got {sharpness_m}")
    d = np.asarray(sizes_um, dtype=float)
    return 1.0 - np.exp(-math.log(2.0) * ((d / d50c_um) ** sharpness_m))


def actual_partition_curve(
    sizes_um: np.ndarray,
    d50c_um: float,
    sharpness_m: float = 3.0,
    water_to_underflow_fraction: float = 0.28,
) -> np.ndarray:
    """Actual partition curve including hydraulic bypass of fine particles (R_f)."""
    if not (0.0 <= water_to_underflow_fraction < 1.0):
        raise ValueError(
            f"water_to_underflow_fraction must be in [0, 1), got {water_to_underflow_fraction}"
        )
    ec = corrected_partition_curve(sizes_um, d50c_um=d50c_um, sharpness_m=sharpness_m)
    return water_to_underflow_fraction + (1.0 - water_to_underflow_fraction) * ec


def operating_d50c_sensitivity(
    base_d50c_um: float,
    feed_pressure_kpa: float,
    base_pressure_kpa: float = 110.0,
    feed_solids_pct: float = 55.0,
    base_solids_pct: float = 55.0,
) -> float:
    """Empirical sensitivity adjustment of cut size to feed pressure and slurry density.

    Note: This is an illustrative trend scaling (higher pressure lowers d50c; higher
    solids % raises viscosity and coarsens d50c). It is NOT a validated Plitt model.
    """
    if feed_pressure_kpa <= 0 or base_pressure_kpa <= 0:
        raise ValueError("Feed pressure must be > 0 kPa")
    pressure_factor = (base_pressure_kpa / feed_pressure_kpa) ** 0.22
    solids_factor = math.exp(0.025 * (feed_solids_pct - base_solids_pct))
    return max(20.0, min(600.0, base_d50c_um * pressure_factor * solids_factor))
