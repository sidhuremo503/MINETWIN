"""Plant-wide external water balance and tailings management model.

Avoids double-counting internal recycled process water:
    External IN  = Ore moisture water + Freshwater makeup
    External OUT = Water in shipped concentrate + Water locked in TSF tailings
                   + Evaporation/seepage losses + Unrecovered thickener/TSF bleed

Internal loop:
    Total process water demanded by flotation slurry = External IN + Recycled water
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class WaterBalanceResult:
    """Water flows (m³/h, assuming water density = 1.0 t/m³) and sustainability KPIs."""

    ore_moisture_m3h: float
    freshwater_makeup_m3h: float
    recycled_process_water_m3h: float
    total_process_water_m3h: float
    water_in_concentrate_m3h: float
    water_in_tsf_tailings_m3h: float
    evaporation_seepage_loss_m3h: float
    unrecovered_bleed_loss_m3h: float
    total_external_in_m3h: float
    total_external_out_m3h: float
    closure_error_pct: float
    freshwater_per_tonne_m3_t: float
    total_water_per_tonne_m3_t: float
    recycle_ratio_pct: float
    tailings_solids_tph: float
    passed: bool


def _water_from_solids_pct(solids_tph: float, solids_pct: float) -> float:
    frac = solids_pct / 100.0
    if not (0.0 < frac < 1.0):
        raise ValueError(f"solids_pct must be in (0, 100), got {solids_pct}")
    return solids_tph * (1.0 - frac) / frac


def compute_water_balance(
    fresh_feed_solids_tph: float,
    ore_moisture_water_tph: float,
    concentrate_solids_tph: float,
    tailings_solids_tph: float,
    flotation_solids_pct: float = 33.0,
    concentrate_thickener_solids_pct: float = 68.0,
    tailings_thickener_solids_pct: float = 58.0,
    recycle_efficiency: float = 0.85,
    evaporation_seepage_loss_pct: float = 6.0,
    tolerance_pct: float = 0.1,
) -> WaterBalanceResult:
    """Compute steady-state external & internal water balance without double-counting recycle."""
    if not (0.0 <= recycle_efficiency <= 0.98):
        raise ValueError(f"recycle_efficiency must be in [0, 0.98], got {recycle_efficiency}")
    if not (0.0 <= evaporation_seepage_loss_pct <= 50.0):
        raise ValueError(
            f"evaporation_seepage_loss_pct must be in [0, 50], got {evaporation_seepage_loss_pct}"
        )

    total_slurry_water = _water_from_solids_pct(fresh_feed_solids_tph, flotation_solids_pct)
    w_conc_shipped = _water_from_solids_pct(concentrate_solids_tph, concentrate_thickener_solids_pct)
    w_tail_locked = _water_from_solids_pct(tailings_solids_tph, tailings_thickener_solids_pct)

    # Water separated in thickeners / TSF supernatant (before evaporation/seepage)
    w_supernatant = max(0.0, total_slurry_water - w_conc_shipped - w_tail_locked)
    w_evap_loss = w_supernatant * (evaporation_seepage_loss_pct / 100.0)
    w_available_for_recycle = w_supernatant - w_evap_loss

    w_recycled = w_available_for_recycle * recycle_efficiency
    # Ensure recycled water cannot exceed process demand minus incoming ore moisture
    max_usable_recycle = max(0.0, total_slurry_water - ore_moisture_water_tph)
    w_recycled = min(w_recycled, max_usable_recycle)
    w_unrecovered = w_available_for_recycle - w_recycled

    w_fresh = max(0.0, total_slurry_water - ore_moisture_water_tph - w_recycled)

    total_ext_in = ore_moisture_water_tph + w_fresh
    total_ext_out = w_conc_shipped + w_tail_locked + w_evap_loss + w_unrecovered
    closure_err = abs(total_ext_out - total_ext_in) / max(total_ext_in, 1e-12) * 100.0

    return WaterBalanceResult(
        ore_moisture_m3h=ore_moisture_water_tph,
        freshwater_makeup_m3h=w_fresh,
        recycled_process_water_m3h=w_recycled,
        total_process_water_m3h=total_slurry_water,
        water_in_concentrate_m3h=w_conc_shipped,
        water_in_tsf_tailings_m3h=w_tail_locked,
        evaporation_seepage_loss_m3h=w_evap_loss,
        unrecovered_bleed_loss_m3h=w_unrecovered,
        total_external_in_m3h=total_ext_in,
        total_external_out_m3h=total_ext_out,
        closure_error_pct=closure_err,
        freshwater_per_tonne_m3_t=w_fresh / max(fresh_feed_solids_tph, 1e-12),
        total_water_per_tonne_m3_t=total_slurry_water / max(fresh_feed_solids_tph, 1e-12),
        recycle_ratio_pct=(w_recycled / max(total_slurry_water, 1e-12)) * 100.0,
        tailings_solids_tph=tailings_solids_tph,
        passed=closure_err < tolerance_pct,
    )
