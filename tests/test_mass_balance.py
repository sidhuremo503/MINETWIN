"""Integration tests for closed-circuit grinding, mass balance, water balance, and plant flowsheet."""

import pytest

from src.optimisation.ore_drift import simulate_ore_hardness_drift
from src.simulation.flowsheet import PlantOperatingInputs, simulate_plant


@pytest.mark.parametrize(
    "wi,grade,p80,recycle_eff",
    [
        (10.0, 0.95, 110.0, 0.70),
        (14.0, 0.80, 150.0, 0.85),
        (18.0, 0.65, 175.0, 0.92),
        (21.0, 0.58, 195.0, 0.80),
    ],
)
def test_integrated_plant_mass_and_water_closure_under_0_1_pct(wi, grade, p80, recycle_eff):
    res = simulate_plant(
        PlantOperatingInputs(
            bond_work_index_kwh_t=wi,
            copper_grade_pct=grade,
            target_p80_um=p80,
            recycle_efficiency=recycle_eff,
        )
    )
    assert res.grinding.converged is True
    assert res.flotation.converged is True
    assert res.mass_balance.solids_closure_error_pct < 0.1
    assert res.mass_balance.cu_closure_error_pct < 0.1
    assert res.water.closure_error_pct < 0.1
    assert res.mass_balance.passed is True
    assert res.water.passed is True


def test_higher_recycle_efficiency_lowers_freshwater_demand():
    low = simulate_plant(PlantOperatingInputs(recycle_efficiency=0.60))
    high = simulate_plant(PlantOperatingInputs(recycle_efficiency=0.92))
    assert high.kpis.freshwater_m3_t < low.kpis.freshwater_m3_t
    assert high.water.passed and low.water.passed


def test_ore_hardness_drift_increases_energy_and_coarsens_when_power_capped():
    base = PlantOperatingInputs(target_p80_um=125.0)
    df = simulate_ore_hardness_drift(
        initial_wi=10.0, final_wi=18.0, n_steps=12, cap_mill_power=True, base_inputs=base
    )
    assert len(df) == 12
    assert df["bond_work_index_kwh_t"].iloc[-1] > df["bond_work_index_kwh_t"].iloc[0]
    assert df["grinding_energy_kwh_t"].iloc[-1] > df["grinding_energy_kwh_t"].iloc[0]
    assert bool(df["power_limited"].iloc[-1]) is True
    assert df["actual_overflow_p80_um"].iloc[-1] > df["actual_overflow_p80_um"].iloc[0]
    assert df["cu_recovery_pct"].iloc[-1] < df["cu_recovery_pct"].iloc[0]
