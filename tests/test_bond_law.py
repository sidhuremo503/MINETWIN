"""Unit tests for Bond's Third Law, OreFeedCharacteristics, and ball mill grinding."""

import math

import numpy as np
import pytest

from src.comminution.bond_law import (
    OreFeedCharacteristics,
    bond_specific_energy,
    calculate_bond_grinding,
    calculate_multistage_comminution,
    solve_p80_from_energy,
)
from src.comminution.grinding_model import (
    DEFAULT_SIZE_CLASSES_UM,
    compute_p_x,
    psd_mass_fractions,
    simulate_ball_mill,
)
from src.comminution.population_balance import solve_steady_state_pbm


def test_bond_law_hand_calculated():
    # Wi=14, F80=10000, P80=150 -> E = 14 * (10/sqrt(150) - 10/sqrt(10000))
    expected = 14.0 * (10.0 / math.sqrt(150.0) - 10.0 / 100.0)
    actual = bond_specific_energy(14.0, 10000.0, 150.0)
    assert math.isclose(actual, expected, rel_tol=1e-12)


def test_bond_law_inversion_roundtrip():
    wi, f80, p80 = 15.5, 11000.0, 120.0
    e = bond_specific_energy(wi, f80, p80, efficiency_factor=1.12)
    p80_back = solve_p80_from_energy(wi, f80, e, efficiency_factor=1.12)
    assert math.isclose(p80_back, p80, rel_tol=1e-9)


def test_bond_law_hardness_increases_energy():
    e_soft = bond_specific_energy(10.0, 10000.0, 150.0)
    e_hard = bond_specific_energy(18.0, 10000.0, 150.0)
    assert e_hard == pytest.approx(e_soft * 1.8)


def test_bond_law_rejects_invalid_sizes():
    with pytest.raises(ValueError):
        bond_specific_energy(14.0, 150.0, 150.0)
    with pytest.raises(ValueError):
        bond_specific_energy(14.0, 100.0, 200.0)
    with pytest.raises(ValueError):
        bond_specific_energy(-1.0, 10000.0, 150.0)


def test_ore_feed_properties_and_power():
    ore = OreFeedCharacteristics(
        feed_rate_tph=500.0,
        copper_grade_pct=0.8,
        bond_work_index_kwh_t=14.0,
        feed_f80_um=10000.0,
        target_p80_um=150.0,
        moisture_pct=5.0,
    )
    assert ore.copper_metal_in_feed_tph == pytest.approx(4.0)
    assert ore.gangue_in_feed_tph == pytest.approx(496.0)
    assert ore.wet_feed_rate_tph == pytest.approx(500.0 / 0.95)
    res = calculate_bond_grinding(ore, installed_capacity_kw=9000.0)
    assert res.gross_power_kw == pytest.approx(res.specific_energy_kwh_t * 500.0)
    assert 0 < res.power_utilization_pct < 100


def test_multistage_comminution_sums_correctly():
    out = calculate_multistage_comminution(500.0, 120000.0, 10000.0, 150.0, 12.5, 14.0)
    assert out["total_energy_kwh_t"] == pytest.approx(
        out["crushing_energy_kwh_t"] + out["grinding_energy_kwh_t"]
    )
    assert out["total_power_kw"] == pytest.approx(out["total_energy_kwh_t"] * 500.0)


def test_psd_mass_conservation_and_ball_mill_power_cap():
    fracs = psd_mass_fractions(DEFAULT_SIZE_CLASSES_UM, p80_um=150.0, gamma=1.0)
    assert np.isclose(fracs.sum(), 1.0, atol=1e-12)
    assert compute_p_x(DEFAULT_SIZE_CLASSES_UM, fracs, 0.80) == pytest.approx(150.0, rel=0.05)

    hard_ore = OreFeedCharacteristics(
        feed_rate_tph=550.0,
        copper_grade_pct=0.7,
        bond_work_index_kwh_t=22.0,
        feed_f80_um=12000.0,
        target_p80_um=100.0,
    )
    mill = simulate_ball_mill(
        hard_ore,
        recycle_solids_by_size_tph=np.zeros(len(DEFAULT_SIZE_CLASSES_UM)),
        installed_capacity_kw=9000.0,
        cap_power=True,
    )
    assert mill.power_limited is True
    assert mill.power_kw == pytest.approx(9000.0)
    assert mill.bond_result.p80_um > 100.0
    assert mill.discharge_solids_by_size_tph.sum() == pytest.approx(550.0, rel=1e-12)


def test_pbm_conserves_mass_and_reduces_size():
    f = psd_mass_fractions(DEFAULT_SIZE_CLASSES_UM, p80_um=1200.0, gamma=1.1) * 500.0
    p = solve_steady_state_pbm(f, residence_time_min=4.0)
    assert p.sum() == pytest.approx(500.0, rel=1e-10)
    assert compute_p_x(DEFAULT_SIZE_CLASSES_UM, p, 0.80) < compute_p_x(DEFAULT_SIZE_CLASSES_UM, f, 0.80)
