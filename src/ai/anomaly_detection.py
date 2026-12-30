"""Isolation Forest anomaly detection with sensor-spike vs process-regime triage.

IMPORTANT: An anomaly flag indicates an unusual measurement or multivariate
combination relative to historical baseline data. It is NOT proof of equipment failure.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler


@dataclass
class AnomalyReport:
    """Output of anomaly screening across a time-series dataframe."""

    df_scored: pd.DataFrame
    total_rows: int
    anomaly_count: int
    anomaly_pct: float
    sensor_spike_count: int
    process_regime_count: int
    feature_cols: list[str]
    disclaimer: str = (
        "An anomaly alert indicates readings outside learned operating patterns — "
        "it is NOT proof of equipment failure and requires engineering review."
    )


class ProcessAnomalyDetector:
    """Multivariate Isolation Forest detector with univariate spike/sensor diagnostics."""

    def __init__(
        self,
        contamination: float = 0.04,
        zscore_spike_threshold: float = 4.0,
        random_state: int = 42,
    ) -> None:
        self.contamination = contamination
        self.zscore_spike_threshold = zscore_spike_threshold
        self.random_state = random_state
        self._scaler = StandardScaler()
        self._iso = IsolationForest(
            contamination=contamination,
            n_estimators=200,
            random_state=random_state,
        )
        self._feature_cols: list[str] = []
        self._means: np.ndarray | None = None
        self._stds: np.ndarray | None = None

    def fit(self, df: pd.DataFrame, feature_cols: list[str]) -> "ProcessAnomalyDetector":
        self._feature_cols = list(feature_cols)
        vals = df[self._feature_cols].to_numpy(dtype=float)
        scaled = self._scaler.fit_transform(vals)
        self._means = np.mean(vals, axis=0)
        self._stds = np.where(np.std(vals, axis=0) < 1e-12, 1.0, np.std(vals, axis=0))
        self._iso.fit(scaled)
        return self

    def score(self, df: pd.DataFrame) -> AnomalyReport:
        if self._means is None or self._stds is None:
            raise RuntimeError("Detector must be fitted before scoring.")
        vals = df[self._feature_cols].to_numpy(dtype=float)
        scaled = self._scaler.transform(vals)
        preds = self._iso.predict(scaled)  # -1 = anomaly, +1 = normal
        # Invert decision_function so higher score means more anomalous
        anomaly_score = -self._iso.decision_function(scaled)

        zscores = np.abs((vals - self._means) / self._stds)
        max_z = np.max(zscores, axis=1)
        worst_idx = np.argmax(zscores, axis=1)
        worst_feature = [self._feature_cols[i] for i in worst_idx]

        labels = []
        for is_anom, mz in zip(preds == -1, max_z):
            if not is_anom:
                labels.append("Normal")
            elif mz >= self.zscore_spike_threshold:
                labels.append("Sensor Spike / Extreme")
            else:
                labels.append("Process Regime Shift")

        scored = df.copy()
        scored["anomaly_score"] = anomaly_score
        scored["is_anomaly"] = preds == -1
        scored["max_abs_zscore"] = max_z
        scored["top_contributing_sensor"] = worst_feature
        scored["anomaly_type"] = labels

        total = len(scored)
        n_anom = int(scored["is_anomaly"].sum())
        n_spike = int((scored["anomaly_type"] == "Sensor Spike / Extreme").sum())
        n_regime = int((scored["anomaly_type"] == "Process Regime Shift").sum())

        return AnomalyReport(
            df_scored=scored,
            total_rows=total,
            anomaly_count=n_anom,
            anomaly_pct=(n_anom / max(total, 1)) * 100.0,
            sensor_spike_count=n_spike,
            process_regime_count=n_regime,
            feature_cols=list(self._feature_cols),
        )


def detect_process_anomalies(
    df: pd.DataFrame,
    feature_cols: list[str],
    train_fraction: float = 0.70,
    contamination: float = 0.04,
) -> AnomalyReport:
    """Fit on early chronological window and score entire dataset for anomalies."""
    split_idx = max(20, int(len(df) * train_fraction))
    detector = ProcessAnomalyDetector(contamination=contamination)
    detector.fit(df.iloc[:split_idx], feature_cols)
    return detector.score(df)
