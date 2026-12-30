# MINETWIN Industrial Datasets & Data Dictionary

MINETWIN strictly separates **real published industrial datasets** from **clearly labeled synthetic simulation data**.

> **Important metallurgical principle:** Models trained on iron ore reverse-flotation data (silica impurity prediction) are **never** presented as copper recovery models.

---

## 1. Iron Ore Flotation Plant (`MiningProcess_Flotation_Plant_Database.csv`)

- **Source:** Kaggle — *Quality Prediction in a Mining Process* (`edumagalhaes/quality-prediction-in-a-mining-process`)
- **License:** CC0: Public Domain
- **Local path (gitignored):** `data/raw/iron_flotation/MiningProcess_Flotation_Plant_Database.csv` (175.3 MB)
- **Download script:** `python scripts/download_datasets.py --dataset iron`
- **Inspected shape:** **737,453 rows × 24 columns** (`2017-03-10 01:00:00` to `2017-09-09 23:00:00`)
- **Unique hourly timestamps:** 4,097 (process variables recorded ~every 20 seconds; lab assays interpolated/repeated at hourly resolution)
- **File format quirk:** Comma-delimited header and rows with **quoted European decimal commas** (e.g., `"55,2"`). Handled automatically by `detect_csv_format()` in `src/ai/preprocessing.py`.
- **Null values:** 0 across all 24 columns.
- **Role in MINETWIN:** Primary **real industrial AI soft sensor** predicting `% Silica Concentrate` between laboratory assays, resampled hourly and split chronologically.
- **Data leakage guard:** `% Iron Concentrate` is **explicitly dropped** from input features when predicting `% Silica Concentrate` because both are co-measured laboratory assays.

### Verified Data Dictionary (All 24 Columns)

| # | Exact Column Name | Role | Dtype | Min | Mean | Median | Max | Std | Notes / Typical Units |
|---|---|---|---|---:|---:|---:|---:|---:|---|
| 1 | `date` | Timestamp | str / datetime | 2017-03-10 01:00 | — | — | 2017-09-09 23:00 | — | Hourly bucket timestamp (4,097 unique) |
| 2 | `% Iron Feed` | Input | float64 | 42.74 | 56.29 | 56.08 | 65.78 | 5.16 | Feed Fe grade (%) |
| 3 | `% Silica Feed` | Input | float64 | 1.31 | 14.65 | 13.85 | 33.40 | 6.81 | Feed SiO₂ impurity (%) |
| 4 | `Starch Flow` | Input | float64 | 0.002 | 2869.14 | 3018.43 | 6300.23 | 1215.20 | Depressant reagent flow (m³/h)* |
| 5 | `Amina Flow` | Input | float64 | 241.67 | 488.14 | 504.39 | 739.54 | 91.23 | Collector reagent flow (m³/h)* |
| 6 | `Ore Pulp Flow` | Input | float64 | 376.25 | 397.58 | 399.25 | 418.64 | 9.70 | Slurry flow rate (t/h)* |
| 7 | `Ore Pulp pH` | Input | float64 | 8.75 | 9.77 | 9.80 | 10.81 | 0.39 | Pulp pH (dimensionless) |
| 8 | `Ore Pulp Density` | Input | float64 | 1.52 | 1.68 | 1.70 | 1.85 | 0.07 | Pulp specific gravity (t/m³)* |
| 9 | `Flotation Column 01 Air Flow` | Input | float64 | 175.51 | 280.15 | 299.34 | 373.87 | 29.62 | Column 1 air injection (Nm³/h)* |
| 10 | `Flotation Column 02 Air Flow` | Input | float64 | 175.16 | 277.16 | 296.22 | 375.99 | 30.15 | Column 2 air injection (Nm³/h)* |
| 11 | `Flotation Column 03 Air Flow` | Input | float64 | 176.47 | 281.08 | 298.70 | 364.35 | 28.56 | Column 3 air injection (Nm³/h)* |
| 12 | `Flotation Column 04 Air Flow` | Input | float64 | 292.20 | 299.45 | 299.81 | 305.87 | 2.57 | Column 4 air injection (Nm³/h)* |
| 13 | `Flotation Column 05 Air Flow` | Input | float64 | 286.30 | 299.92 | 299.89 | 310.27 | 3.64 | Column 5 air injection (Nm³/h)* |
| 14 | `Flotation Column 06 Air Flow` | Input | float64 | 189.93 | 292.07 | 299.48 | 370.91 | 30.22 | Column 6 air injection (Nm³/h)* |
| 15 | `Flotation Column 07 Air Flow` | Input | float64 | 185.96 | 290.75 | 299.01 | 371.59 | 28.67 | Column 7 air injection (Nm³/h)* |
| 16 | `Flotation Column 01 Level` | Input | float64 | 149.22 | 520.24 | 491.88 | 862.27 | 131.01 | Column 1 froth/pulp level (mm)* |
| 17 | `Flotation Column 02 Level` | Input | float64 | 210.75 | 522.65 | 495.96 | 828.92 | 128.17 | Column 2 froth/pulp level (mm)* |
| 18 | `Flotation Column 03 Level` | Input | float64 | 126.26 | 531.35 | 494.32 | 886.82 | 150.84 | Column 3 froth/pulp level (mm)* |
| 19 | `Flotation Column 04 Level` | Input | float64 | 162.20 | 420.32 | 411.97 | 680.36 | 91.79 | Column 4 froth/pulp level (mm)* |
| 20 | `Flotation Column 05 Level` | Input | float64 | 166.99 | 425.25 | 408.77 | 675.64 | 84.54 | Column 5 froth/pulp level (mm)* |
| 21 | `Flotation Column 06 Level` | Input | float64 | 155.84 | 429.94 | 424.66 | 698.86 | 89.86 | Column 6 froth/pulp level (mm)* |
| 22 | `Flotation Column 07 Level` | Input | float64 | 175.35 | 421.02 | 411.07 | 659.90 | 84.89 | Column 7 froth/pulp level (mm)* |
| 23 | `% Iron Concentrate` | Lab Assay (**excluded when predicting Silica**) | float64 | 62.05 | 65.05 | 65.21 | 68.01 | 1.12 | Concentrate Fe grade (%) |
| 24 | `% Silica Concentrate` | **Primary Target** | float64 | 0.60 | 2.33 | 2.00 | 5.53 | 1.13 | Concentrate SiO₂ impurity (%) |

*\*Engineering units marked with an asterisk follow standard Kaggle/plant conventions; the raw CSV header itself does not carry unit strings.*

---

## 2. Zinc-Lead Flotation Cell PLC Dataset (`flotation-cell.csv`)

- **Source:** OpenMV.net — [Flotation Cell](https://www.openmv.net/info/flotation-cell) (Kevin Dunn)
- **License:** Open access, no usage restrictions
- **Local path (gitignored):** `data/raw/zinc_lead_flotation/flotation-cell.csv` (301.2 KB)
- **Inspected shape:** **2,922 rows × 6 columns** (`15/12/2004 19:57:01` to `16/12/2004 21:12:15`, `dayfirst=True`)
- **Null values:** 0 across all 6 columns.
- **Role in MINETWIN:** Real PLC sensor time-series monitoring and Isolation Forest anomaly detection.

| # | Exact Column Name | Min | Mean | Median | Max | Std | Notes |
|---|---|---:|---:|---:|---:|---:|---|
| 1 | `Date and time` | 2004-12-15 19:57 | — | — | 2004-12-16 21:12 | — | DD/MM/YYYY HH:MM:SS (~30 s intervals) |
| 2 | `Feed rate` | 192.86 | 331.84 | 331.66 | 450.92 | 19.49 | Cell feed rate (plant units) |
| 3 | `Upstream pH` | 9.74 | 10.84 | 10.81 | 11.73 | 0.27 | Upstream slurry pH |
| 4 | `CuSO4 added` | 0.21 | 6.48 | 7.05 | 14.27 | 2.60 | Copper sulphate activator dosing |
| 5 | `Pulp level` | 17.13 | 29.38 | 29.29 | 48.72 | 4.10 | Flotation cell pulp level |
| 6 | `Air flow rate` | 2.77 | 2.80 | 2.80 | 2.81 | 0.005 | Low-variance aeration setpoint (12 unique values) |

---

## 3. Published Copper Rougher Flotation Papers (Data Availability Verified)

| Paper | DOI | Verified Data Availability |
|---|---|---|
| Effective Outlier Detection for Ensuring Data Quality in Flotation Data Modelling Using ML (2024) | `10.3390/min14090925` | *"Data are not available for confidentiality reasons."* |
| Prediction and Optimisation of Copper Recovery in the Rougher Flotation Circuit (2023) | `10.3390/min14010036` | BHP Olympic Dam operational dataset; commercial confidentiality restrictions apply. Raw CSV not publicly released. |

---

## 4. Synthetic Copper Concentrator Dataset (`data/simulated/copper_plant_synthetic.csv`)

- **Origin tag:** `simulated_physics_model` (generated by `scripts/train_models.py` via `src/simulation/flowsheet.py`)
- **Size:** 1,500 simulated hourly rows with drifting Bond Work Index, head grade, and operating setpoints + Gaussian recovery measurement noise ($\sigma = 0.65\%$).
- **Purpose:** Powers the copper recovery surrogate soft-sensor demonstration and SHAP feature-attribution walkthrough — explicitly labeled as **simulated** throughout the UI and metadata JSON.
