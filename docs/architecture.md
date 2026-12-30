# MINETWIN System Architecture

MINETWIN is structured as a modular, physics-informed mineral processing digital twin separating numerical simulation, machine learning soft sensors, multi-objective optimisation, API serving, and interactive visualization.

```mermaid
flowchart LR
    ORE["Ore Feed & Characterisation\n(t/h, % Cu, Wi, F80, moisture)"] --> MILL["Ball Mill Grinding\n(Bond's Law + PSD)"]
    MILL --> CYC["Hydrocyclone Cluster\n(Partition Curve + Rf Bypass)"]
    CYC -- "Underflow (Coarse Recycle)" --> MILL
    CYC -- "Overflow (Fines)" --> RGH["Rougher Flotation"]
    RGH -- "Rougher Conc." --> CLN["Cleaner Flotation"]
    RGH -- "Rougher Tail" --> SCV["Scavenger Flotation"]
    SCV -- "Scavenger Conc." --> RGH
    CLN -- "Cleaner Tail" --> RGH
    CLN -- "Final Concentrate" --> DEW["Thickeners & Water Balance"]
    SCV -- "Final Tailings" --> DEW
    DEW -- "Recycled Process Water" --> CYC
    RGH --> AI["AI Soft Sensor & Anomaly Engine\n(XGBoost, Isolation Forest, SHAP)"]
    AI --> OPT["NSGA-II & Optuna Optimiser\n(Pareto Trade-Offs)"]
    OPT --> UI["FastAPI + 6-Page Streamlit Dashboard"]
```

## Key Architectural Principles

1. **True Unit-to-Unit Coupling:** The hydrocyclone overflow stream feeds directly into the rougher-scavenger-cleaner flotation circuit, while cyclone underflow returns to the ball mill until the circulating load converges.
2. **Strict Data Provenance Separation:**
   - **Real industrial iron ore data** (`MiningProcess_Flotation_Plant_Database.csv`, CC0) powers the concentrate silica soft sensor (`models/iron_silica_model.joblib`).
   - **Real industrial zinc-lead PLC data** (`flotation-cell.csv`, OpenMV) powers sensor monitoring and anomaly screening.
   - **Hypothetical copper plant data** (`data/simulated/copper_plant_synthetic.csv`) is explicitly tagged `data_origin = "simulated_physics_model"` and never described as measured plant data.
3. **Numerical vs Physical Validation:** Mass and water balance closure targets (`< 0.1%`) confirm conservation across unit boundaries; physical accuracy against an operating concentrator requires plant-specific calibration.
4. **Decision Support Only:** Optimisation results are simulated operating recommendations for engineering review — MINETWIN does not autonomously actuate plant equipment.

## Module Layout

| Layer | Directory | Responsibility |
| --- | --- | --- |
| Comminution | `src/comminution/` | Bond's Third Law, Rosin-Rammler PSD, ball mill power limit, Austin PBM extension |
| Classification | `src/classification/` | Corrected & actual partition curves, water bypass, hydrocyclone stream split |
| Flotation | `src/flotation/` | First-order kinetics, liberation/operating modifiers, rougher-scavenger-cleaner solver |
| Plant Balance | `src/simulation/` | Closed-circuit grinding convergence, dry-solids/Cu mass balance, external water balance |
| AI Engine | `src/ai/` | CSV auto-detection, leakage guard, chronological split, 4-model soft sensor, Isolation Forest, SHAP |
| Optimisation | `src/optimisation/` | Process constraints, 4-objective NSGA-II (`pymoo`), Bayesian margin tuning (`optuna`), ore drift |
| Serving | `src/api/main.py` | FastAPI REST service (`/health`, `/bond`, `/simulate`, `/optimise`, `/ore-drift`, `/models/{slug}`) |
| Interface | `dashboard/` | 6-page interactive Streamlit dashboard |
