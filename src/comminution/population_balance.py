"""Advanced extension: Austin-style Population Balance Model (PBM) for ball milling.

Solves the steady-state perfectly mixed ball mill mass balance:
    p = [I + tau * S * (I - B)]^-1 * f

Note: Parameters are illustrative literature-style defaults for educational exploration.
Not calibrated to a specific operating mill.
"""

from __future__ import annotations

import numpy as np

from .grinding_model import DEFAULT_SIZE_CLASSES_UM, representative_sizes_um


def selection_function(
    sizes_um: np.ndarray,
    a_rate: float = 0.85,
    alpha: float = 1.05,
    x_max_um: float = 1800.0,
    mu: float = 2.5,
) -> np.ndarray:
    """Austin breakage rate function S(x) (1/min) with abnormal coarse-size roll-off."""
    x = np.asarray(sizes_um, dtype=float)
    q = 1.0 / (1.0 + (x / x_max_um) ** mu)
    return a_rate * ((x / 1000.0) ** alpha) * q


def breakage_matrix(
    sizes_um: np.ndarray,
    phi: float = 0.55,
    gamma_b: float = 0.85,
    beta: float = 3.2,
) -> np.ndarray:
    """Lower-triangular breakage distribution matrix B (columns sum to 1)."""
    x = np.asarray(sizes_um, dtype=float)
    n = len(x)
    # Index 0 is finest, index n-1 is coarsest -> material breaks from j to i <= j
    b = np.zeros((n, n), dtype=float)
    for j in range(n):
        if j == 0:
            b[0, 0] = 1.0
            continue
        cum = np.zeros(j + 1, dtype=float)
        for i in range(j):
            ratio = x[i] / x[j]
            cum[i] = phi * (ratio**gamma_b) + (1.0 - phi) * (ratio**beta)
        # Convert cumulative passing into individual daughter fractions
        daughter = np.zeros(j + 1, dtype=float)
        daughter[0] = cum[0]
        for i in range(1, j):
            daughter[i] = max(cum[i] - cum[i - 1], 0.0)
        daughter[j] = 0.0  # parent fraction leaves class j upon breakage
        s = daughter.sum()
        if s > 0:
            b[: j + 1, j] = daughter / s
        else:
            b[0, j] = 1.0
    return b


def solve_steady_state_pbm(
    feed_by_size_tph: np.ndarray,
    residence_time_min: float,
    upper_bounds_um: np.ndarray = DEFAULT_SIZE_CLASSES_UM,
    a_rate: float = 0.85,
) -> np.ndarray:
    """Compute steady-state mill product PSD (t/h per class), strictly conserving total mass."""
    f = np.asarray(feed_by_size_tph, dtype=float)
    if residence_time_min < 0:
        raise ValueError("residence_time_min must be >= 0")
    x = representative_sizes_um(upper_bounds_um)
    s = np.diag(selection_function(x, a_rate=a_rate))
    b = breakage_matrix(x)
    n = len(f)
    # Balance for class i: p_i + tau*S_i*p_i - sum_{j>i} tau*b_ij*S_j*p_j = f_i
    mat = np.eye(n) + residence_time_min * (np.eye(n) - b) @ s
    p = np.linalg.solve(mat, f)
    p = np.clip(p, 0.0, None)
    # Eliminate floating-point drift on total mass balance
    if p.sum() > 0 and f.sum() > 0:
        p = p * (f.sum() / p.sum())
    return p
