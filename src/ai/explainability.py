"""Explainable AI helper using SHAP for tree-based soft sensors."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd


def compute_shap_summary(
    model: Any,
    x_sample: pd.DataFrame,
    max_rows: int = 250,
) -> tuple[pd.DataFrame, np.ndarray, float]:
    """Compute global mean |SHAP| importance and per-row SHAP matrix.

    Falls back gracefully to standardized permutation-like sensitivity if a
    non-tree model (e.g. MLP) is passed to avoid expensive KernelExplainer stalls.
    """
    sample = x_sample.iloc[-max_rows:] if len(x_sample) > max_rows else x_sample
    cols = list(sample.columns)

    try:
        import shap

        if hasattr(model, "get_booster") or model.__class__.__name__ in (
            "RandomForestRegressor",
            "XGBRegressor",
            "ExtraTreesRegressor",
        ):
            explainer = shap.TreeExplainer(model)
            shap_values = np.asarray(explainer.shap_values(sample), dtype=float)
            base_val = float(np.atleast_1d(explainer.expected_value)[0])
        elif hasattr(model, "named_steps") and "model" in model.named_steps:
            # Scaled Ridge / linear pipeline
            scaler = model.named_steps["scaler"]
            est = model.named_steps["model"]
            if hasattr(est, "coef_"):
                z = scaler.transform(sample)
                shap_values = z * est.coef_
                base_val = float(est.intercept_)
            else:
                raise TypeError("Non-linear pipeline requires KernelExplainer")
        else:
            raise TypeError("Model not supported by TreeExplainer")
    except Exception:
        # Lightweight finite-difference perturbation fallback (never crashes UI)
        base_preds = model.predict(sample)
        base_val = float(np.mean(base_preds))
        shap_values = np.zeros((len(sample), len(cols)), dtype=float)
        medians = sample.median()
        for j, col in enumerate(cols):
            perturbed = sample.copy()
            perturbed[col] = medians[col]
            shap_values[:, j] = base_preds - model.predict(perturbed)

    importance = (
        pd.DataFrame(
            {
                "Feature": cols,
                "Mean_Abs_SHAP": np.mean(np.abs(shap_values), axis=0),
                "Mean_Signed_SHAP": np.mean(shap_values, axis=0),
            }
        )
        .sort_values("Mean_Abs_SHAP", ascending=False)
        .reset_index(drop=True)
    )
    return importance, shap_values, base_val
