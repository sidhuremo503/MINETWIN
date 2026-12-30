"""Tests for AI chronological split, anomaly detection, soft sensor, optimisation, and API."""

import numpy as np
import pandas as pd
from fastapi.testclient import TestClient

from src.ai.anomaly_detection import detect_process_anomalies
from src.ai.explainability import compute_shap_summary
from src.ai.preprocessing import chronological_split, generate_synthetic_copper_dataset
from src.ai.soft_sensor import train_soft_sensor_suite
from src.api.main import app
from src.optimisation.constraints import evaluate_constraints
from src.optimisation.nsga2 import run_nsga2_optimisation
from src.simulation.flowsheet import PlantOperatingInputs, simulate_plant


def test_chronological_split_has_no_time_leakage():
    idx = pd.date_range("2026-01-01", periods=100, freq="1h")
    df = pd.DataFrame({"x": np.arange(100)}, index=idx)
    tr, va, te = chronological_split(df, 0.70, 0.15)
    assert tr.index.max() < va.index.min()
    assert va.index.max() < te.index.min()
    assert len(tr) + len(va) + len(te) == 100


def test_soft_sensor_and_shap_on_synthetic_copper():
    df = generate_synthetic_copper_dataset(n_samples=320, seed=7, save_path=None)
    feats = [
        "feed_rate_tph",
        "copper_grade_pct",
        "bond_work_index_kwh_t",
        "feed_f80_um",
        "actual_overflow_p80_um",
        "feed_pressure_kpa",
        "collector_gpt",
        "air_flow_m3_min",
        "froth_depth_cm",
        "pulp_ph",
        "rougher_time_min",
        "flotation_solids_pct",
    ]
    res = train_soft_sensor_suite(
        df=df,
        feature_cols=feats,
        target_col="cu_recovery_pct",
        dataset_name="test_synth",
        data_origin="simulated_physics_model",
        fast_mode=True,
    )
    assert set(res.metrics_table["Model"]) == {
        "Linear Regression",
        "Random Forest",
        "XGBoost",
        "Neural Network (MLP)",
    }
    best_r2 = float(res.metrics_table.iloc[0]["Test_R2"])
    assert best_r2 > 0.50
    imp, shap_vals, _ = compute_shap_summary(res.best_model, df[feats].iloc[-40:], max_rows=40)
    assert len(imp) == len(feats)
    assert shap_vals.shape == (40, len(feats))


def test_anomaly_detector_flags_injected_spike():
    rng = np.random.default_rng(1)
    idx = pd.date_range("2026-01-01", periods=200, freq="10min")
    df = pd.DataFrame(
        {
            "pulp_level": rng.normal(50.0, 2.0, 200),
            "air_flow": rng.normal(40.0, 1.5, 200),
        },
        index=idx,
    )
    df.iloc[180, 0] = 95.0  # injected extreme sensor spike
    report = detect_process_anomalies(df, list(df.columns), train_fraction=0.7, contamination=0.04)
    assert bool(report.df_scored["is_anomaly"].iloc[180]) is True
    assert report.df_scored["anomaly_type"].iloc[180] == "Sensor Spike / Extreme"


def test_nsga2_returns_valid_pareto_front():
    res = run_nsga2_optimisation(bond_work_index_kwh_t=14.0, copper_grade_pct=0.80, pop_size=16, n_gen=5)
    assert len(res.pareto_df) >= 1
    sim = simulate_plant(res.recommended_inputs)
    assert sim.mass_balance.passed is True
    if res.feasible_count > 0 and res.recommended_row["constraints_satisfied"]:
        assert all(g <= 1e-3 for g in evaluate_constraints(sim))


def test_fastapi_endpoints():
    client = TestClient(app)
    r_health = client.get("/health")
    assert r_health.status_code == 200
    assert r_health.json()["status"] == "ok"

    r_bond = client.post("/bond", json={"bond_work_index_kwh_t": 14.0, "f80_um": 10000.0, "p80_um": 150.0})
    assert r_bond.status_code == 200
    assert r_bond.json()["specific_energy_kwh_t"] > 9.0

    r_sim = client.post("/simulate", json={"bond_work_index_kwh_t": 16.0, "copper_grade_pct": 0.75})
    assert r_sim.status_code == 200
    body = r_sim.json()
    assert body["mass_balance_passed"] is True
    assert body["water_balance_passed"] is True
    assert body["data_origin"] == "simulated_physics_model"
