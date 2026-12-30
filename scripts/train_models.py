"""Train and persist MINETWIN AI soft-sensor models.

Runs:
1. Synthetic copper recovery soft sensor (clearly labeled 'simulated_physics_model')
   — saved as models/copper_synthetic_model.joblib
2. Real iron ore silica soft sensor (if Kaggle CSV is present in data/raw/iron_flotation/)
   — saved as models/iron_silica_model.joblib
   — keeps % Iron Concentrate OUT of features to prevent laboratory target leakage.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from src.ai.anomaly_detection import detect_process_anomalies
from src.ai.preprocessing import (
    IRON_CSV_DEFAULT,
    OPENMV_CSV_DEFAULT,
    SYNTHETIC_COPPER_CSV,
    generate_synthetic_copper_dataset,
    load_iron_flotation_data,
    load_openmv_flotation_cell,
)
from src.ai.soft_sensor import save_soft_sensor_bundle, train_soft_sensor_suite
from src.config import DATA_DIR, MODELS_DIR


def train_copper_synthetic(fast_mode: bool = True) -> None:
    print("\n=== [1/3] Synthetic Copper Plant Dataset & Surrogate Soft Sensor ===")
    df = generate_synthetic_copper_dataset(
        n_samples=1500, seed=42, save_path=SYNTHETIC_COPPER_CSV
    )
    feature_cols = [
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
        feature_cols=feature_cols,
        target_col="cu_recovery_pct",
        dataset_name="MINETWIN Synthetic Copper Flowsheet (1,500 simulated hours)",
        data_origin="simulated_physics_model",
        dropped_leakage_cols=["concentrate_grade_pct", "freshwater_m3_t", "grinding_energy_kwh_t"],
        fast_mode=fast_mode,
    )
    print(res.metrics_table.to_string(index=False))
    path = save_soft_sensor_bundle(res, "copper_synthetic")
    print(f"[SAVED] {path} (best: {res.best_model_name})")


def train_iron_real(fast_mode: bool = True) -> None:
    print("\n=== [2/3] Real Iron Ore Flotation Soft Sensor (% Silica Concentrate) ===")
    if not IRON_CSV_DEFAULT.exists():
        print(
            f"[SKIP] Real iron flotation CSV not found at {IRON_CSV_DEFAULT}. "
            "Run scripts/download_datasets.py --dataset iron (or place Kaggle CSV manually)."
        )
        return
    df, feature_cols, dropped_leakage = load_iron_flotation_data(
        IRON_CSV_DEFAULT, resample_freq="1h", target_col="% Silica Concentrate"
    )
    print(f"Loaded {len(df):,} hourly rows | {len(feature_cols)} features | dropped leakage: {dropped_leakage}")
    res = train_soft_sensor_suite(
        df=df,
        feature_cols=feature_cols,
        target_col="% Silica Concentrate",
        dataset_name="Kaggle CC0 Iron Ore Flotation Plant (hourly resampled, Mar–Sep 2017)",
        data_origin="real_industrial_iron_ore",
        dropped_leakage_cols=dropped_leakage,
        fast_mode=fast_mode,
    )
    print(res.metrics_table.to_string(index=False))
    path = save_soft_sensor_bundle(res, "iron_silica")
    print(f"[SAVED] {path} (best: {res.best_model_name})")


def analyze_openmv() -> None:
    print("\n=== [3/3] Real OpenMV Zinc-Lead PLC Anomaly Screening ===")
    if not OPENMV_CSV_DEFAULT.exists():
        print(f"[SKIP] OpenMV CSV not found at {OPENMV_CSV_DEFAULT}.")
        return
    df = load_openmv_flotation_cell(OPENMV_CSV_DEFAULT)
    report = detect_process_anomalies(df, feature_cols=list(df.columns), contamination=0.04)
    summary = {
        "data_origin": "real_industrial_zinc_lead_plc",
        "rows": report.total_rows,
        "anomaly_count": report.anomaly_count,
        "anomaly_pct": round(report.anomaly_pct, 2),
        "sensor_spike_count": report.sensor_spike_count,
        "process_regime_count": report.process_regime_count,
        "disclaimer": report.disclaimer,
    }
    out = DATA_DIR / "processed" / "openmv_anomaly_summary.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))
    print(f"[SAVED] {out}")


def main() -> int:
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    train_copper_synthetic(fast_mode=True)
    train_iron_real(fast_mode=True)
    analyze_openmv()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
