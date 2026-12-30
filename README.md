# MINETWIN — AI-Powered Mineral Processing Plant Digital Twin

> **Live Demo:** [https://minetwin-one.vercel.app](https://minetwin-one.vercel.app)  
> **Simulate. Analyse. Optimise.**  
> A full-stack, physics-informed mineral processing plant digital twin combining closed-circuit engineering simulation, real industrial flotation datasets, explainable AI soft sensors, multi-objective Pareto optimisation, and a cinematic React + TypeScript + FastAPI web application.

---

## Architecture Overview

| Layer | Technology | Directory |
|---|---|---|
| **Web Frontend** | React 19, TypeScript, Tailwind CSS v4, Plotly.js, Framer Motion, Lucide Icons | `frontend/` |
| **API Backend** | FastAPI, Pydantic, Uvicorn | `src/api/main.py` |
| **Engineering Simulation** | Python, NumPy, SciPy (Bond's Law, PSD, PBM, Hydrocyclone, R-S-C Flotation, Mass & Water Balance) | `src/comminution/`, `src/classification/`, `src/flotation/`, `src/simulation/` |
| **AI & Soft Sensors** | Scikit-learn, XGBoost, Isolation Forest, SHAP (chronological splits, leakage guards) | `src/ai/` |
| **Optimisation** | pymoo (NSGA-II), Optuna (TPE Bayesian), Ore-Hardness Drift | `src/optimisation/` |
| **Automated Tests** | pytest (26 unit, conservation, AI, and API tests) | `tests/` |
| **Documentation** | Architecture, Theory, Datasets, Validation, Limitations | `docs/` |

### The 8 Website Pages
1. **Home (`/`)** — Cinematic depth-parallax hero, quick scenario launcher, capability cards, interactive vertical process ruler (`120,000 µm → 150 µm → Concentrate`), architecture showcase, and closing CTA.
2. **Plant Overview (`/overview`)** — Live operating levers, 6 headline KPIs, 24h performance chart, elemental copper loss Sankey, AI insights, and mass/water closure audit.
3. **Process Flowsheet (`/flowsheet`)** — Interactive 7-stage flowsheet (**Ore Feed → Crushing → Grinding → Hydrocyclone → Flotation → Concentrate → Tailings**) with clickable equipment inspector, PSD curves, partition curve, and stream balance table.
4. **Process Monitoring (`/monitoring`)** — Live sensor strip plus **real OpenMV zinc-lead PLC time series** (2,922 rows) and simulated copper telemetry with Isolation Forest spike vs regime-shift screening.
5. **AI Predictions (`/ai-predictions`)** — Real iron-ore silica soft sensor (Kaggle CC0, 4,097 hourly rows, `% Iron Concentrate` excluded to prevent leakage) and simulated copper recovery surrogate (`R² = 0.907`), 4-model benchmark table, actual vs predicted, residual drift, SHAP importance, and interactive estimator.
6. **Optimisation Lab (`/optimisation`)** — Multi-objective NSGA-II Pareto frontier (`pymoo`), Optuna Bayesian margin tuner, before-vs-after comparison, one-click setpoint sync, and ore-hardness drift demo (`Wi 10 → 18 kWh/t`, power-capped at 6.2 MW).
7. **Sustainability (`/sustainability`)** — Specific energy per tonne, external water balance Sankey (zero recycle double-counting), freshwater vs recycle-rate sensitivity sweep, tailings production, and Scope 2 CO₂ estimator.
8. **Reports (`/reports`)** — Downloadable JSON, CSV (streams & Pareto), Markdown, and Print/PDF exports plus verified dataset inventory.

---

## Quick Start

### 1. Backend & Python Environment
```powershell
# Activate virtual environment (or create one with Python 3.11+)
.\.venv\Scripts\Activate.ps1

# Download public industrial datasets (OpenMV + Kaggle CC0 Iron Ore)
python scripts/download_datasets.py --dataset all

# Inspect datasets and generate verified JSON profile
python scripts/inspect_datasets.py

# Train & persist soft-sensor models (real iron ore + simulated copper)
python scripts/train_models.py

# Run all 26 unit, conservation, AI, and API tests
pytest -v

# Start FastAPI backend on http://127.0.0.1:8000
uvicorn src.api.main:app --reload --port 8000
```

### 2. React + TypeScript Frontend
```powershell
cd frontend
npm install
npm run dev
# Opens http://localhost:5173 (proxies /api -> http://127.0.0.1:8000)
```

---

## Key Documentation
- [`docs/architecture.md`](docs/architecture.md) — System design & data provenance boundaries
- [`docs/engineering_theory.md`](docs/engineering_theory.md) — Governing comminution, hydrocyclone, flotation, and water-balance equations
- [`docs/datasets.md`](docs/datasets.md) — Verified 24-column Kaggle iron ore & 6-column OpenMV data dictionary + MDPI copper paper data availability
- [`docs/validation.md`](docs/validation.md) — Live test results, chronological ML benchmarks, and anomaly counts
- [`docs/limitations.md`](docs/limitations.md) — Explicit assumptions, disclaimers, and responsible scope

---

## Important Engineering Notes
- **No cross-mineral misrepresentation:** Iron-ore silica models are never described as copper recovery predictions.
- **Numerical closure ≠ physical accuracy:** `< 0.1%` closure confirms equation conservation, not calibration against an operating mine.
- **Decision support only:** Optimisation outputs recommend simulated scenarios for engineering review; MINETWIN does not autonomously control plant equipment.
- **Raw CSV exclusion:** Large public CSV files and model binaries are excluded by `.gitignore`; use `scripts/download_datasets.py` and `scripts/train_models.py` to reproduce locally.
