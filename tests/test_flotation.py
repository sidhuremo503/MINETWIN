"""Unit tests for flotation kinetics and 3-stage closed flotation circuit."""

import math

import pytest

from src.config import load_plant_config
from src.flotation.kinetics import first_order_recovery, liberation_factor_from_p80
from src.flotation.rougher import simulate_flotation_circuit


def test_first_order_recovery_formula():
    r = first_order_recovery(0.9, 0.25, 10.0)
    assert r == pytest.approx(0.9 * (1.0 - math.exp(-2.5)), rel=1e-12)
    assert first_order_recovery(0.9, 0.25, 0.0) == pytest.approx(0.0)


def test_liberation_factor_peaks_at_optimal_p80():
    assert liberation_factor_from_p80(105.0, 105.0) == pytest.approx(1.0)
    assert liberation_factor_from_p80(220.0, 105.0) < 1.0
    assert liberation_factor_from_p80(40.0, 105.0) < 1.0


def test_flotation_circuit_converges_and_conserves_cu_and_solids():
    flot_cfg = load_plant_config()["flotation_circuit"]
    res = simulate_flotation_circuit(
        fresh_solids_tph=500.0,
        head_grade_pct=0.80,
        p80_um=145.0,
        rougher_cfg=flot_cfg["rougher"],
        scavenger_cfg=flot_cfg["scavenger"],
        cleaner_cfg=flot_cfg["cleaner"],
    )
    assert res.converged is True
    assert res.solids_closure_error_pct < 1e-6
    assert res.cu_closure_error_pct < 1e-6
    assert 70.0 < res.overall_cu_recovery_pct < 98.0
    assert res.final_concentrate.cu_grade_pct > 15.0
    assert res.final_concentrate.cu_grade_pct <= 34.6 + 1e-9
    assert res.final_tailings.cu_grade_pct < 0.80
