"""Unit tests for hydrocyclone partition curves and stream conservation."""

import numpy as np
import pytest

from src.classification.hydrocyclone import simulate_hydrocyclone
from src.classification.partition_curve import (
    actual_partition_curve,
    corrected_partition_curve,
    operating_d50c_sensitivity,
)
from src.comminution.grinding_model import DEFAULT_SIZE_CLASSES_UM, psd_mass_fractions


def test_corrected_partition_curve_midpoint_equals_half():
    d = np.array([50.0, 150.0, 450.0])
    ec = corrected_partition_curve(d, d50c_um=150.0, sharpness_m=3.0)
    assert ec[1] == pytest.approx(0.5, rel=1e-12)
    assert ec[0] < ec[1] < ec[2]


def test_actual_partition_curve_respects_water_bypass_floor():
    d = np.array([0.001, 150.0, 10000.0])
    ea = actual_partition_curve(d, d50c_um=150.0, sharpness_m=3.0, water_to_underflow_fraction=0.28)
    assert ea[0] == pytest.approx(0.28, abs=1e-6)
    assert ea[2] == pytest.approx(1.0, abs=1e-6)


def test_pressure_sensitivity_reduces_cut_size():
    d_low = operating_d50c_sensitivity(165.0, feed_pressure_kpa=80.0, base_pressure_kpa=110.0)
    d_high = operating_d50c_sensitivity(165.0, feed_pressure_kpa=160.0, base_pressure_kpa=110.0)
    assert d_high < 165.0 < d_low


def test_hydrocyclone_conserves_solids_and_water_and_classifies():
    feed = psd_mass_fractions(DEFAULT_SIZE_CLASSES_UM, p80_um=200.0) * 1000.0
    res = simulate_hydrocyclone(feed, feed_water_tph=450.0, d50c_um=165.0, water_to_underflow_fraction=0.28)
    assert res.solids_closure_error_pct < 1e-9
    assert res.water_closure_error_pct < 1e-9
    assert res.overflow_p80_um < res.underflow_p80_um
    assert res.overflow_solids_tph + res.underflow_solids_tph == pytest.approx(1000.0, rel=1e-12)
