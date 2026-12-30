"""Data loading, cleaning, leakage prevention, chronological splitting, and synthetic plant generator."""

from __future__ import annotations

from pathlib import Path
from typing import Tuple

import numpy as np
import pandas as pd

from src.config import DATA_DIR
from src.simulation.flowsheet import PlantOperatingInputs, simulate_plant

IRON_CSV_DEFAULT = (
    DATA_DIR / "raw" / "iron_flotation" / "MiningProcess_Flotation_Plant_Database.csv"
)
OPENMV_CSV_DEFAULT = DATA_DIR / "raw" / "zinc_lead_flotation" / "flotation-cell.csv"
SYNTHETIC_COPPER_CSV = DATA_DIR / "simulated" / "copper_plant_synthetic.csv"

# Laboratory assay columns in the Kaggle iron ore flotation dataset.
# When predicting one, the other MUST be dropped to prevent target leakage!
IRON_LAB_TARGETS = ("% Iron Concentrate", "% Silica Concentrate")


def detect_csv_format(path: Path) -> tuple[str, str]:
    """Detect column delimiter and decimal mark from the first two lines of a CSV."""
    with path.open("r", encoding="utf-8", errors="replace") as fh:
        header = fh.readline()
        sample = fh.readline()
    if ";" in header and header.count(";") > header.count(","):
        return ";", ","
    if sample.count(",") > header.count(","):
        return ",", ","
    return ",", "."


def load_iron_flotation_data(
    path: Path = IRON_CSV_DEFAULT,
    resample_freq: str = "1h",
    target_col: str = "% Silica Concentrate",
) -> tuple[pd.DataFrame, list[str], list[str]]:
    """Load and clean the real Kaggle CC0 iron ore flotation plant dataset.

    Returns
    -------
    df_clean : pd.DataFrame
        Chronologically sorted, resampled dataframe with datetime index.
    feature_cols : list[str]
        Sensor/process input columns with laboratory target leakage removed.
    dropped_leakage_cols : list[str]
        Laboratory columns excluded from features to avoid leaking the target.
    """
    if not path.exists():
        raise FileNotFoundError(
            f"Iron flotation dataset not found at {path}. "
            "Run scripts/download_datasets.py --dataset iron or place the Kaggle CSV there."
        )
    if target_col not in IRON_LAB_TARGETS:
        raise ValueError(f"target_col must be one of {IRON_LAB_TARGETS}, got {target_col}")

    sep, decimal = detect_csv_format(path)
    df = pd.read_csv(path, sep=sep, decimal=decimal)
    df.columns = [c.strip() for c in df.columns]

    time_col = df.columns[0]
    df[time_col] = pd.to_datetime(df[time_col], errors="coerce")
    df = df.dropna(subset=[time_col]).sort_values(time_col).set_index(time_col)

    # Convert all non-datetime columns to numeric strictly
    for col in df.columns:
        df[col] = pd.to_numeric(df[col], errors="coerce")

    df = df.dropna(how="all")
    if resample_freq:
        df = df.resample(resample_freq).mean()

    df = df.dropna(subset=[target_col])
    # Drop remaining columns that are mostly null, then drop rows with missing sensors
    df = df.dropna()

    # Remove BOTH lab columns from features so target or co-measured lab assay cannot leak
    dropped_leakage = [c for c in IRON_LAB_TARGETS if c in df.columns and c != target_col]
    feature_cols = [c for c in df.columns if c not in IRON_LAB_TARGETS]
    return df, feature_cols, dropped_leakage


def load_openmv_flotation_cell(path: Path = OPENMV_CSV_DEFAULT) -> pd.DataFrame:
    """Load the real OpenMV zinc-lead flotation cell PLC time-series CSV."""
    if not path.exists():
        raise FileNotFoundError(
            f"OpenMV flotation cell dataset not found at {path}. "
            "Run scripts/download_datasets.py --dataset openmv."
        )
    df = pd.read_csv(path)
    df.columns = [c.strip() for c in df.columns]
    time_col = df.columns[0]
    df[time_col] = pd.to_datetime(df[time_col], dayfirst=True, errors="coerce")
    df = df.dropna(subset=[time_col]).sort_values(time_col).set_index(time_col)
    for col in df.columns:
        df[col] = pd.to_numeric(df[col], errors="coerce")
    return df.dropna()


def chronological_split(
    df: pd.DataFrame,
    train_ratio: float = 0.70,
    val_ratio: float = 0.15,
) -> Tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Split a time-indexed dataframe chronologically (NO random shuffling)."""
    if not (0.0 < train_ratio < 1.0) or not (0.0 <= val_ratio < 1.0):
        raise ValueError("Invalid split ratios")
    if train_ratio + val_ratio >= 1.0:
        raise ValueError("train_ratio + val_ratio must be < 1.0")

    n = len(df)
    train_end = int(n * train_ratio)
    val_end = int(n * (train_ratio + val_ratio))
    return df.iloc[:train_end].copy(), df.iloc[train_end:val_end].copy(), df.iloc[val_end:].copy()


def generate_synthetic_copper_dataset(
    n_samples: int = 1500,
    seed: int = 42,
    save_path: Path | None = SYNTHETIC_COPPER_CSV,
    noise_std_recovery: float = 0.65,
) -> pd.DataFrame:
    """Generate clearly labeled SYNTHETIC copper plant data using the physics flowsheet.

    IMPORTANT: This dataset is simulated from engineering equations (data_origin =
    'simulated_physics_model'). It is NOT measured plant data.
    """
    rng = np.random.default_rng(seed)
    timestamps = pd.date_range("2026-01-01", periods=n_samples, freq="1h")
    rows = []

    for i, ts in enumerate(timestamps):
        # Smoothly drifting ore hardness & grade to mimic real geometallurgical domains
        drift = np.sin(2.0 * np.pi * i / 360.0)
        wi = float(np.clip(14.0 + 4.2 * drift + rng.normal(0.0, 0.9), 9.0, 21.5))
        head_cu = float(np.clip(0.80 - 0.14 * drift + rng.normal(0.0, 0.05), 0.45, 1.25))
        inp = PlantOperatingInputs(
            feed_rate_tph=float(rng.uniform(350.0, 600.0)),
            copper_grade_pct=head_cu,
            bond_work_index_kwh_t=wi,
            feed_f80_um=float(rng.uniform(9000.0, 12000.0)),
            target_p80_um=float(rng.uniform(85.0, 210.0)),
            feed_pressure_kpa=float(rng.uniform(80.0, 150.0)),
            collector_gpt=float(rng.uniform(18.0, 65.0)),
            frother_gpt=float(rng.uniform(12.0, 38.0)),
            air_flow_m3_min=float(rng.uniform(30.0, 62.0)),
            froth_depth_cm=float(rng.uniform(12.0, 27.0)),
            pulp_ph=float(rng.uniform(9.2, 11.0)),
            rougher_time_min=float(rng.uniform(8.5, 19.0)),
            flotation_solids_pct=float(rng.uniform(28.0, 38.0)),
            recycle_efficiency=float(rng.uniform(0.70, 0.92)),
        )
        res = simulate_plant(inp)
        noisy_rec = float(
            np.clip(res.kpis.cu_recovery_pct + rng.normal(0.0, noise_std_recovery), 0.0, 100.0)
        )
        rows.append(
            {
                "timestamp": ts,
                "data_origin": "simulated_physics_model",
                "feed_rate_tph": inp.feed_rate_tph,
                "copper_grade_pct": inp.copper_grade_pct,
                "bond_work_index_kwh_t": inp.bond_work_index_kwh_t,
                "feed_f80_um": inp.feed_f80_um,
                "target_p80_um": inp.target_p80_um,
                "actual_overflow_p80_um": res.kpis.actual_overflow_p80_um,
                "feed_pressure_kpa": inp.feed_pressure_kpa,
                "collector_gpt": inp.collector_gpt,
                "frother_gpt": inp.frother_gpt,
                "air_flow_m3_min": inp.air_flow_m3_min,
                "froth_depth_cm": inp.froth_depth_cm,
                "pulp_ph": inp.pulp_ph,
                "rougher_time_min": inp.rougher_time_min,
                "flotation_solids_pct": inp.flotation_solids_pct,
                "recycle_efficiency": inp.recycle_efficiency,
                "grinding_energy_kwh_t": res.kpis.grinding_energy_kwh_t,
                "circulating_load_pct": res.kpis.circulating_load_pct,
                "concentrate_grade_pct": res.kpis.concentrate_grade_pct,
                "freshwater_m3_t": res.kpis.freshwater_m3_t,
                "cu_recovery_pct": noisy_rec,
            }
        )

    df = pd.DataFrame(rows).set_index("timestamp")
    if save_path is not None:
        save_path.parent.mkdir(parents=True, exist_ok=True)
        df.to_csv(save_path)
    return df
