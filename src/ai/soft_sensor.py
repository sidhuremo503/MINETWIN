"""AI soft sensors for concentrate quality (real iron ore) and simulated copper recovery.

Compares four models on strictly chronological splits:
    1. Linear Regression (baseline)
    2. Random Forest Regressor
    3. XGBoost Regressor
    4. Multi-Layer Perceptron (Neural Network comparison via scikit-learn)
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import TransformedTargetRegressor
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.neural_network import MLPRegressor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from xgboost import XGBRegressor

from src.config import MODELS_DIR

from .preprocessing import chronological_split


@dataclass
class SoftSensorResult:
    """Comparison results and fitted best model bundle from a soft-sensor training run."""

    dataset_name: str
    data_origin: str
    target_col: str
    feature_cols: list[str]
    dropped_leakage_cols: list[str]
    metrics_table: pd.DataFrame
    best_model_name: str
    best_model: Any
    test_index: list[str]
    y_test: list[float]
    y_pred_best: list[float]
    train_period: tuple[str, str]
    test_period: tuple[str, str]
    n_train: int
    n_val: int
    n_test: int


def _regression_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float]:
    rmse = float(np.sqrt(mean_squared_error(y_true, y_pred)))
    return {
        "MAE": float(mean_absolute_error(y_true, y_pred)),
        "RMSE": rmse,
        "R2": float(r2_score(y_true, y_pred)),
    }


def build_candidate_models(random_state: int = 42, fast_mode: bool = False) -> dict[str, Any]:
    """Instantiate the four soft-sensor candidate regressors."""
    n_trees = 120 if fast_mode else 250
    return {
        "Linear Regression": Pipeline(
            [("scaler", StandardScaler()), ("model", Ridge(alpha=1.0))]
        ),
        "Random Forest": RandomForestRegressor(
            n_estimators=n_trees,
            max_depth=14,
            min_samples_leaf=3,
            n_jobs=-1,
            random_state=random_state,
        ),
        "XGBoost": XGBRegressor(
            n_estimators=n_trees,
            max_depth=6,
            learning_rate=0.05,
            subsample=0.85,
            colsample_bytree=0.85,
            random_state=random_state,
            n_jobs=-1,
            verbosity=0,
        ),
        "Neural Network (MLP)": TransformedTargetRegressor(
            regressor=Pipeline(
                [
                    ("scaler", StandardScaler()),
                    (
                        "model",
                        MLPRegressor(
                            hidden_layer_sizes=(64, 32),
                            learning_rate_init=0.005,
                            max_iter=350 if fast_mode else 500,
                            early_stopping=True,
                            random_state=random_state,
                        ),
                    ),
                ]
            ),
            transformer=StandardScaler(),
        ),
    }


def train_soft_sensor_suite(
    df: pd.DataFrame,
    feature_cols: list[str],
    target_col: str,
    dataset_name: str,
    data_origin: str,
    dropped_leakage_cols: list[str] | None = None,
    train_ratio: float = 0.70,
    val_ratio: float = 0.15,
    random_state: int = 42,
    fast_mode: bool = False,
) -> SoftSensorResult:
    """Train & benchmark four regression models on a chronological time-series split."""
    train_df, val_df, test_df = chronological_split(df, train_ratio=train_ratio, val_ratio=val_ratio)

    x_train = train_df[feature_cols]
    y_train = train_df[target_col].to_numpy(dtype=float)
    x_val = val_df[feature_cols]
    y_val = val_df[target_col].to_numpy(dtype=float)
    x_test = test_df[feature_cols]
    y_test = test_df[target_col].to_numpy(dtype=float)

    candidates = build_candidate_models(random_state=random_state, fast_mode=fast_mode)
    records = []
    fitted: dict[str, Any] = {}
    preds_test: dict[str, np.ndarray] = {}

    for name, model in candidates.items():
        model.fit(x_train, y_train)
        val_pred = model.predict(x_val)
        test_pred = model.predict(x_test)
        val_m = _regression_metrics(y_val, val_pred)
        test_m = _regression_metrics(y_test, test_pred)
        records.append(
            {
                "Model": name,
                "Val_MAE": round(val_m["MAE"], 4),
                "Val_RMSE": round(val_m["RMSE"], 4),
                "Val_R2": round(val_m["R2"], 4),
                "Test_MAE": round(test_m["MAE"], 4),
                "Test_RMSE": round(test_m["RMSE"], 4),
                "Test_R2": round(test_m["R2"], 4),
            }
        )
        fitted[name] = model
        preds_test[name] = test_pred

    metrics_df = pd.DataFrame(records).sort_values("Val_RMSE").reset_index(drop=True)
    best_name = str(metrics_df.iloc[0]["Model"])

    return SoftSensorResult(
        dataset_name=dataset_name,
        data_origin=data_origin,
        target_col=target_col,
        feature_cols=list(feature_cols),
        dropped_leakage_cols=list(dropped_leakage_cols or []),
        metrics_table=metrics_df,
        best_model_name=best_name,
        best_model=fitted[best_name],
        test_index=[str(idx) for idx in test_df.index],
        y_test=[float(v) for v in y_test],
        y_pred_best=[float(v) for v in preds_test[best_name]],
        train_period=(str(train_df.index.min()), str(train_df.index.max())),
        test_period=(str(test_df.index.min()), str(test_df.index.max())),
        n_train=len(train_df),
        n_val=len(val_df),
        n_test=len(test_df),
    )


def save_soft_sensor_bundle(result: SoftSensorResult, slug: str, out_dir: Path = MODELS_DIR) -> Path:
    """Persist trained model and full audit metadata (origin, splits, leakage guard, metrics)."""
    out_dir.mkdir(parents=True, exist_ok=True)
    model_path = out_dir / f"{slug}_model.joblib"
    meta_path = out_dir / f"{slug}_metadata.json"

    joblib.dump(result.best_model, model_path)
    meta = {
        "dataset_name": result.dataset_name,
        "data_origin": result.data_origin,
        "target_col": result.target_col,
        "feature_cols": result.feature_cols,
        "dropped_leakage_cols": result.dropped_leakage_cols,
        "best_model_name": result.best_model_name,
        "metrics": result.metrics_table.to_dict(orient="records"),
        "train_period": list(result.train_period),
        "test_period": list(result.test_period),
        "n_train": result.n_train,
        "n_val": result.n_val,
        "n_test": result.n_test,
        "test_index_sample": result.test_index[-300:],
        "y_test_sample": result.y_test[-300:],
        "y_pred_sample": result.y_pred_best[-300:],
    }
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return model_path


def load_soft_sensor_bundle(slug: str, out_dir: Path = MODELS_DIR) -> tuple[Any, dict[str, Any]]:
    """Load persisted soft-sensor model and metadata."""
    model_path = out_dir / f"{slug}_model.joblib"
    meta_path = out_dir / f"{slug}_metadata.json"
    if not model_path.exists() or not meta_path.exists():
        raise FileNotFoundError(f"Soft sensor bundle '{slug}' not found in {out_dir}")
    model = joblib.load(model_path)
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    return model, meta
