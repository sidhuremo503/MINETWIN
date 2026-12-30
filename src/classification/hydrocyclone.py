"""Hydrocyclone classification unit model with strict solids & water conservation."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from src.comminution.grinding_model import (
    DEFAULT_SIZE_CLASSES_UM,
    compute_p_x,
    representative_sizes_um,
)

from .partition_curve import actual_partition_curve, corrected_partition_curve


@dataclass(frozen=True)
class HydrocycloneOutput:
    """Steady-state hydrocyclone overflow and underflow streams."""

    feed_solids_tph: float
    feed_water_tph: float
    feed_solids_pct: float
    feed_volume_m3h: float
    feed_pressure_kpa: float
    d50c_um: float
    sharpness_m: float
    water_bypass_rf: float
    overflow_solids_by_size_tph: np.ndarray
    underflow_solids_by_size_tph: np.ndarray
    overflow_solids_tph: float
    underflow_solids_tph: float
    overflow_water_tph: float
    underflow_water_tph: float
    overflow_solids_pct: float
    underflow_solids_pct: float
    overflow_p80_um: float
    underflow_p80_um: float
    solids_split_to_underflow_pct: float
    size_midpoints_um: np.ndarray
    corrected_partition: np.ndarray
    actual_partition: np.ndarray
    solids_closure_error_pct: float
    water_closure_error_pct: float


def _slurry_solids_pct(solids_tph: float, water_tph: float) -> float:
    total = solids_tph + water_tph
    return (solids_tph / total * 100.0) if total > 0 else 0.0


def simulate_hydrocyclone(
    feed_solids_by_size_tph: np.ndarray,
    feed_water_tph: float,
    d50c_um: float = 165.0,
    sharpness_m: float = 3.0,
    water_to_underflow_fraction: float = 0.28,
    feed_pressure_kpa: float = 110.0,
    ore_sg: float = 2.75,
    size_classes_um: np.ndarray = DEFAULT_SIZE_CLASSES_UM,
) -> HydrocycloneOutput:
    """Split slurry feed across size classes into overflow (fines) and underflow (coarse)."""
    feed_vec = np.asarray(feed_solids_by_size_tph, dtype=float)
    if np.any(feed_vec < 0) or feed_water_tph < 0:
        raise ValueError("Feed solids and water flows must be non-negative")
    if len(feed_vec) != len(size_classes_um):
        raise ValueError("feed_solids_by_size_tph length must match size_classes_um")

    midpoints = representative_sizes_um(size_classes_um)
    ec = corrected_partition_curve(midpoints, d50c_um=d50c_um, sharpness_m=sharpness_m)
    ea = actual_partition_curve(
        midpoints,
        d50c_um=d50c_um,
        sharpness_m=sharpness_m,
        water_to_underflow_fraction=water_to_underflow_fraction,
    )

    uf_vec = feed_vec * ea
    of_vec = feed_vec - uf_vec  # strict conservation per size class

    feed_solids = float(feed_vec.sum())
    uf_solids = float(uf_vec.sum())
    of_solids = float(of_vec.sum())

    uf_water = feed_water_tph * water_to_underflow_fraction
    of_water = feed_water_tph - uf_water

    solids_err = (
        abs((of_solids + uf_solids) - feed_solids) / max(feed_solids, 1e-12) * 100.0
    )
    water_err = (
        abs((of_water + uf_water) - feed_water_tph) / max(feed_water_tph, 1e-12) * 100.0
    )

    feed_vol = feed_solids / ore_sg + feed_water_tph  # m³/h (water density = 1.0 t/m³)

    return HydrocycloneOutput(
        feed_solids_tph=feed_solids,
        feed_water_tph=feed_water_tph,
        feed_solids_pct=_slurry_solids_pct(feed_solids, feed_water_tph),
        feed_volume_m3h=feed_vol,
        feed_pressure_kpa=feed_pressure_kpa,
        d50c_um=d50c_um,
        sharpness_m=sharpness_m,
        water_bypass_rf=water_to_underflow_fraction,
        overflow_solids_by_size_tph=of_vec,
        underflow_solids_by_size_tph=uf_vec,
        overflow_solids_tph=of_solids,
        underflow_solids_tph=uf_solids,
        overflow_water_tph=of_water,
        underflow_water_tph=uf_water,
        overflow_solids_pct=_slurry_solids_pct(of_solids, of_water),
        underflow_solids_pct=_slurry_solids_pct(uf_solids, uf_water),
        overflow_p80_um=compute_p_x(size_classes_um, of_vec, 0.80),
        underflow_p80_um=compute_p_x(size_classes_um, uf_vec, 0.80),
        solids_split_to_underflow_pct=(uf_solids / max(feed_solids, 1e-12)) * 100.0,
        size_midpoints_um=midpoints,
        corrected_partition=ec,
        actual_partition=ea,
        solids_closure_error_pct=solids_err,
        water_closure_error_pct=water_err,
    )
