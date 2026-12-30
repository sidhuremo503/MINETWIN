"""Download public industrial datasets used by MINETWIN.

Datasets:
1. OpenMV Zinc-Lead Flotation Cell PLC Dataset (open access, direct HTTPS CSV)
   Source: https://www.openmv.net/info/flotation-cell
   File:   data/raw/zinc_lead_flotation/flotation-cell.csv

2. Iron Ore Flotation Plant Database — Kaggle CC0 Public Domain
   Source: https://www.kaggle.com/datasets/edumagalhaes/quality-prediction-in-a-mining-process
   File:   data/raw/iron_flotation/MiningProcess_Flotation_Plant_Database.csv

Note:
- The two South Australian copper flotation MDPI papers (10.3390/min14090925 and
  10.3390/min14010036) rely on confidential industrial data and are NOT publicly
  downloadable. MINETWIN does NOT fabricate or substitute iron ore predictions as
  copper recovery.
"""

from __future__ import annotations

import argparse
import sys
import zipfile
from pathlib import Path
from typing import Optional

import requests

ROOT = Path(__file__).resolve().parent.parent
DATA_RAW = ROOT / "data" / "raw"

OPENMV_URL = "https://openmv.net/file/flotation-cell.csv"
OPENMV_DEST = DATA_RAW / "zinc_lead_flotation" / "flotation-cell.csv"

KAGGLE_DATASET_SLUG = "edumagalhaes/quality-prediction-in-a-mining-process"
KAGGLE_API_URL = (
    f"https://www.kaggle.com/api/v1/datasets/download/{KAGGLE_DATASET_SLUG}"
)
IRON_DIR = DATA_RAW / "iron_flotation"
IRON_ZIP = IRON_DIR / "quality-prediction-in-a-mining-process.zip"
IRON_CSV = IRON_DIR / "MiningProcess_Flotation_Plant_Database.csv"


def _stream_download(url: str, dest: Path, timeout: int = 120) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    with requests.get(url, stream=True, timeout=timeout, allow_redirects=True) as resp:
        resp.raise_for_status()
        with dest.open("wb") as fh:
            for chunk in resp.iter_content(chunk_size=1024 * 256):
                if chunk:
                    fh.write(chunk)
    return dest


def download_openmv(force: bool = False) -> Path:
    if OPENMV_DEST.exists() and not force:
        print(f"[SKIP] OpenMV dataset already exists: {OPENMV_DEST}")
        return OPENMV_DEST
    print(f"[DOWNLOAD] OpenMV zinc-lead flotation cell -> {OPENMV_DEST}")
    _stream_download(OPENMV_URL, OPENMV_DEST, timeout=60)
    size_kb = OPENMV_DEST.stat().st_size / 1024.0
    print(f"[OK] Saved {size_kb:.1f} KB to {OPENMV_DEST}")
    return OPENMV_DEST


def download_iron_flotation(force: bool = False) -> Optional[Path]:
    IRON_DIR.mkdir(parents=True, exist_ok=True)
    if IRON_CSV.exists() and not force:
        print(f"[SKIP] Iron flotation CSV already exists: {IRON_CSV}")
        return IRON_CSV

    print(f"[DOWNLOAD] Kaggle CC0 iron ore flotation dataset -> {IRON_ZIP}")
    try:
        _stream_download(KAGGLE_API_URL, IRON_ZIP, timeout=300)
    except requests.HTTPError as exc:
        print(
            f"[WARN] Kaggle direct download returned HTTP {exc.response.status_code}. "
            "If Kaggle requires authentication in your region/network, download "
            f"manually from https://www.kaggle.com/datasets/{KAGGLE_DATASET_SLUG} "
            f"and place MiningProcess_Flotation_Plant_Database.csv inside {IRON_DIR}"
        )
        return None
    except requests.RequestException as exc:
        print(f"[WARN] Could not reach Kaggle: {exc}")
        return None

    # Verify it is actually a zip archive (not an HTML login page)
    if not zipfile.is_zipfile(IRON_ZIP):
        print(
            "[WARN] Downloaded file is not a valid zip archive "
            "(Kaggle may require sign-in). Removing partial file."
        )
        IRON_ZIP.unlink(missing_ok=True)
        return None

    print(f"[EXTRACT] Extracting {IRON_ZIP} -> {IRON_DIR}")
    with zipfile.ZipFile(IRON_ZIP, "r") as zf:
        zf.extractall(IRON_DIR)
    IRON_ZIP.unlink(missing_ok=True)

    if IRON_CSV.exists():
        size_mb = IRON_CSV.stat().st_size / (1024.0 * 1024.0)
        print(f"[OK] Extracted {size_mb:.1f} MB -> {IRON_CSV}")
        return IRON_CSV

    csvs = list(IRON_DIR.glob("*.csv"))
    if csvs:
        print(f"[OK] Extracted CSV(s): {[p.name for p in csvs]}")
        return csvs[0]
    print("[WARN] Archive extracted but no CSV found.")
    return None


def main() -> int:
    parser = argparse.ArgumentParser(description="Download MINETWIN public datasets.")
    parser.add_argument(
        "--dataset",
        choices=["all", "openmv", "iron"],
        default="all",
        help="Which dataset(s) to download.",
    )
    parser.add_argument("--force", action="store_true", help="Re-download existing files.")
    args = parser.parse_args()

    if args.dataset in ("all", "openmv"):
        download_openmv(force=args.force)
    if args.dataset in ("all", "iron"):
        download_iron_flotation(force=args.force)
    return 0


if __name__ == "__main__":
    sys.exit(main())
