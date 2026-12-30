"""Plant-level dry-solids and elemental copper mass balance verification."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class MassBalanceCheck:
    """Numerical conservation check across plant boundary."""

    fresh_feed_solids_tph: float
    concentrate_solids_tph: float
    tailings_solids_tph: float
    solids_error_tph: float
    solids_closure_error_pct: float
    fresh_feed_cu_tph: float
    concentrate_cu_tph: float
    tailings_cu_tph: float
    cu_error_tph: float
    cu_closure_error_pct: float
    tolerance_pct: float
    passed: bool


def check_plant_mass_balance(
    fresh_feed_solids_tph: float,
    concentrate_solids_tph: float,
    tailings_solids_tph: float,
    fresh_feed_cu_tph: float,
    concentrate_cu_tph: float,
    tailings_cu_tph: float,
    tolerance_pct: float = 0.1,
) -> MassBalanceCheck:
    """Verify dry-solids and elemental Cu mass conservation across plant envelope.

    NOTE: Passing < 0.1% closure demonstrates numerical conservation only — NOT
    physical accuracy against an actual operating concentrator.
    """
    solids_out = concentrate_solids_tph + tailings_solids_tph
    solids_err_tph = solids_out - fresh_feed_solids_tph
    solids_err_pct = abs(solids_err_tph) / max(fresh_feed_solids_tph, 1e-12) * 100.0

    cu_out = concentrate_cu_tph + tailings_cu_tph
    cu_err_tph = cu_out - fresh_feed_cu_tph
    cu_err_pct = abs(cu_err_tph) / max(fresh_feed_cu_tph, 1e-12) * 100.0

    passed = solids_err_pct < tolerance_pct and cu_err_pct < tolerance_pct

    return MassBalanceCheck(
        fresh_feed_solids_tph=fresh_feed_solids_tph,
        concentrate_solids_tph=concentrate_solids_tph,
        tailings_solids_tph=tailings_solids_tph,
        solids_error_tph=solids_err_tph,
        solids_closure_error_pct=solids_err_pct,
        fresh_feed_cu_tph=fresh_feed_cu_tph,
        concentrate_cu_tph=concentrate_cu_tph,
        tailings_cu_tph=tailings_cu_tph,
        cu_error_tph=cu_err_tph,
        cu_closure_error_pct=cu_err_pct,
        tolerance_pct=tolerance_pct,
        passed=passed,
    )
