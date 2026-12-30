"""Inspect downloaded industrial datasets and emit a verified JSON profile & Markdown summary."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
IRON_CSV = ROOT / "data" / "raw" / "iron_flotation" / "MiningProcess_Flotation_Plant_Database.csv"
OPENMV_CSV = ROOT / "data" / "raw" / "zinc_lead_flotation" / "flotation-cell.csv"
OUT_JSON = ROOT / "data" / "processed" / "dataset_inspection.json"


def inspect_iron_dataset(path: Path) -> dict:
    # The Kaggle iron ore CSV uses European decimal commas with comma column separator
    # in the original upload — verify delimiter from the header line first.
    first_line = path.open("r", encoding="utf-8", errors="replace").readline()
    sep = ";" if ";" in first_line and first_line.count(";") > first_line.count(",") else ","
    second_line = ""
    with path.open("r", encoding="utf-8", errors="replace") as fh:
        fh.readline()
        second_line = fh.readline()
    # If values contain commas inside fields (e.g. "55,2") with comma separator, detect carefully
    decimal = "," if sep == ";" else "."
    if sep == "," and second_line.count(",") > first_line.count(","):
        # Original file quirks: comma-delimited header, decimal commas inside numbers? Let pandas infer or test.
        decimal = ","
    df = pd.read_csv(path, sep=sep, decimal=decimal)
    cols = []
    for c in df.columns:
        s = df[c]
        info = {
            "name": c,
            "dtype": str(s.dtype),
            "null_count": int(s.isna().sum()),
            "null_pct": round(float(s.isna().mean() * 100.0), 4),
            "nunique": int(s.nunique(dropna=True)),
        }
        if pd.api.types.is_numeric_dtype(s):
            info.update(
                {
                    "min": float(s.min()),
                    "mean": float(s.mean()),
                    "median": float(s.median()),
                    "max": float(s.max()),
                    "std": float(s.std()),
                }
            )
        else:
            info["sample_first"] = str(s.dropna().iloc[0]) if s.notna().any() else None
            info["sample_last"] = str(s.dropna().iloc[-1]) if s.notna().any() else None
        cols.append(info)

    # Check exact timestamp range & frequency
    time_col = df.columns[0]
    ts = pd.to_datetime(df[time_col], errors="coerce")
    return {
        "file": str(path.relative_to(ROOT)),
        "separator_detected": sep,
        "decimal_detected": decimal,
        "rows": int(len(df)),
        "columns_count": int(len(df.columns)),
        "date_min": str(ts.min()) if ts.notna().any() else None,
        "date_max": str(ts.max()) if ts.notna().any() else None,
        "unique_timestamps": int(ts.nunique(dropna=True)),
        "columns": cols,
    }


def inspect_openmv_dataset(path: Path) -> dict:
    df = pd.read_csv(path)
    cols = []
    for c in df.columns:
        s = df[c]
        info = {
            "name": c,
            "dtype": str(s.dtype),
            "null_count": int(s.isna().sum()),
            "null_pct": round(float(s.isna().mean() * 100.0), 4),
            "nunique": int(s.nunique(dropna=True)),
        }
        if pd.api.types.is_numeric_dtype(s):
            info.update(
                {
                    "min": float(s.min()),
                    "mean": float(s.mean()),
                    "median": float(s.median()),
                    "max": float(s.max()),
                    "std": float(s.std()),
                }
            )
        else:
            info["sample_first"] = str(s.dropna().iloc[0]) if s.notna().any() else None
            info["sample_last"] = str(s.dropna().iloc[-1]) if s.notna().any() else None
        cols.append(info)
    return {
        "file": str(path.relative_to(ROOT)),
        "rows": int(len(df)),
        "columns_count": int(len(df.columns)),
        "columns": cols,
    }


def main() -> int:
    report = {}
    if IRON_CSV.exists():
        print(f"Inspecting iron flotation dataset: {IRON_CSV}")
        report["iron_flotation"] = inspect_iron_dataset(IRON_CSV)
        print(
            f"  -> {report['iron_flotation']['rows']:,} rows x "
            f"{report['iron_flotation']['columns_count']} cols"
        )
    else:
        print(f"[MISSING] {IRON_CSV}")
        report["iron_flotation"] = {"status": "not_downloaded"}

    if OPENMV_CSV.exists():
        print(f"Inspecting OpenMV zinc-lead dataset: {OPENMV_CSV}")
        report["zinc_lead_flotation"] = inspect_openmv_dataset(OPENMV_CSV)
        print(
            f"  -> {report['zinc_lead_flotation']['rows']:,} rows x "
            f"{report['zinc_lead_flotation']['columns_count']} cols"
        )
    else:
        print(f"[MISSING] {OPENMV_CSV}")
        report["zinc_lead_flotation"] = {"status": "not_downloaded"}

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"Wrote inspection report to {OUT_JSON}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
