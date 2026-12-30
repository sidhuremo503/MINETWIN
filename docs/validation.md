# MINETWIN Validation Report

All validation results below were generated against the live codebase using `pytest` and `scripts/train_models.py`.

> **Important distinction:** `< 0.1%` mass and water balance closure verifies **numerical conservation** inside the mathematical equations — NOT physical accuracy against a named operating mine.

## 1. Automated Software & Engineering Tests (`pytest`)

- **Command:** `.venv/Scripts/pytest.exe tests -v`
- **Result:** **26 / 26 passed**

| Suite | Checks Covered | Result |
|---|---|---|
| `tests/test_bond_law.py` | Hand-calculated Bond's Law energy, inversion round-trip, hardness monotonicity, invalid size guards, wet/dry feed properties, multistage comminution sum, PSD conservation, ball-mill motor cap, Austin PBM mass conservation & size reduction | **8/8 PASS** |
| `tests/test_hydrocyclone.py` | Corrected partition midpoint $E_c(d_{50c}) = 0.50$, actual bypass floor $R_f$, pressure sensitivity on $d_{50c}$, solids & water conservation | **4/4 PASS** |
| `tests/test_flotation.py` | First-order kinetic recovery $R(t)=R_\infty(1-e^{-kt})$, liberation peak at optimal $P_{80}$, 3-stage closed-circuit convergence & elemental Cu / solids conservation | **3/3 PASS** |
| `tests/test_mass_balance.py` | Closed-circuit plant closure across 4 hardness/grade/recycle regimes (`Wi = 10, 14, 18, 21`), recycle efficiency lowering freshwater makeup, ore-hardness drift coarsening $P_{80}$ and dropping recovery under 6.2 MW power cap | **6/6 PASS** |
| `tests/test_ai.py` | Chronological split with zero time leakage, 4-model soft sensor suite + SHAP attribution, Isolation Forest spike detection, NSGA-II Pareto feasibility & constraints, FastAPI endpoints | **5/5 PASS** |

## 2. AI Soft-Sensor Benchmarks (Chronological Splits Only)

### A. Real Iron Ore Flotation Plant — `% Silica Concentrate` (Kaggle CC0)
- **Data:** 737,453 raw rows → **4,097 hourly resampled rows**, 21 input features (`% Iron Concentrate` **excluded** to prevent laboratory target leakage).
- **Split:** Chronological train / val / test (Mar–Sep 2017).

| Model | Val MAE | Val RMSE | Val R² | Test MAE | Test RMSE | Test R² |
|---|---:|---:|---:|---:|---:|---:|
| **Random Forest** *(selected)* | **0.7698** | **0.9948** | **0.0764** | **0.9188** | **1.1328** | **0.1055** |
| XGBoost | 0.7575 | 1.0112 | 0.0456 | 0.9337 | 1.1528 | 0.0737 |
| Linear Regression | 0.8308 | 1.1058 | -0.1412 | 1.0124 | 1.3586 | -0.2867 |
| Neural Network (MLP) | 0.9285 | 1.1929 | -0.3281 | 1.0805 | 1.3707 | -0.3096 |

*Finding:* Without co-measured `% Iron Concentrate` and without random shuffling, substantial regime drift between early and late 2017 explains the modest test R².

### B. Synthetic Copper Flowsheet Surrogate — `cu_recovery_pct` (`simulated_physics_model`)
- **Data:** 1,500 hourly simulated rows ($\sigma = 0.65\%$ recovery noise).

| Model | Val MAE | Val RMSE | Val R² | Test MAE | Test RMSE | Test R² |
|---|---:|---:|---:|---:|---:|---:|
| **Neural Network (MLP)** *(selected)* | **0.7511** | **0.9212** | **0.9373** | **0.8515** | **1.0494** | **0.9070** |
| XGBoost | 0.8438 | 1.1196 | 0.9074 | 0.8626 | 1.1432 | 0.8896 |
| Random Forest | 0.9714 | 1.3290 | 0.8695 | 1.0451 | 1.3750 | 0.8403 |
| Linear Regression | 1.6280 | 2.0388 | 0.6928 | 1.7143 | 2.1444 | 0.6116 |

## 3. Real OpenMV Zinc-Lead PLC Anomaly Screening
- **Data:** 2,922 rows × 6 columns (`15/12/2004` – `16/12/2004`, `dayfirst=True`).
- **Flagged (4% contamination):** 110 rows (3.76%) — 7 univariate sensor spikes (`|z| > 4σ`) and 103 multivariate process regime shifts.
