# Assumptions, Limitations & Responsible Scope

Honesty about model scope is central to MINETWIN's engineering credibility.

## Physical & Simulation Limitations

1. **Hypothetical Copper Flowsheet:** Parameters in `config/plant_config.yaml` (500 t/h, 0.8% Cu, Wi = 14 kWh/t, kinetic constants, unit costs) are illustrative engineering assumptions — NOT measurements from a named operating mine.
2. **Numerical Closure ≠ Physical Accuracy:** Achieving `< 0.1%` mass and water balance closure verifies numerical conservation across the software equations only. Validating physical predictions against a real plant requires calibrated plant survey data.
3. **Simplified Comminution:** The default ball mill model applies Bond's Third Law with a Rosin-Rammler PSD rather than a fully calibrated SAG/ball mill JKSimMet-style breakage circuit. An Austin PBM module is provided as an educational extension without plant calibration.
4. **Empirical Hydrocyclone Sensitivity:** Pressure and slurry-density effects on $d_{50c}$ use an illustrative sensitivity curve rather than a geometry-validated Plitt model.
5. **Two-Component Flotation Species:** Flotation tracks elemental Cu and aggregate gangue rather than individual sulfide/oxide minerals (chalcopyrite, bornite, pyrite, quartz) or size-by-liberation classes.
6. **Water Chemistry & Froth Physics:** Dissolved ions, reagent carryover in recycled water, and gas hold-up/bubble-size hydrodynamics are not explicitly modeled.

## Data & AI Limitations

1. **No Cross-Mineral Transfer:** Iron ore reverse-flotation data (silica impurity prediction) must NOT be presented as copper recovery predictions. The two commodities differ fundamentally in mineralogy, reagents, and operating regimes.
2. **Public Copper Dataset Availability:** Both MDPI South Australian copper flotation papers reviewed (`10.3390/min14090925` and `10.3390/min14010036`) report confidential industrial data that are not publicly downloadable. Therefore, the copper recovery soft sensor trains on clearly labeled synthetic data (`simulated_physics_model`).
3. **Target Leakage Prevention:** On the real iron ore dataset, `% Iron Concentrate` is excluded when predicting `% Silica Concentrate`, and 20-second records are resampled hourly with chronological splits so constant lab assays do not leak across train and test windows.
4. **Anomaly Alerts ≠ Equipment Failure:** Isolation Forest flags unusual multivariate sensor combinations or univariate spikes; human engineering triage is required before taking action.
5. **No Autonomous Plant Control:** NSGA-II and Optuna outputs are offline scenario recommendations for review, never live DCS/PLC setpoint writes.
