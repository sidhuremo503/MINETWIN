"""Central configuration loader for MINETWIN."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml

PROJECT_ROOT = Path(__file__).resolve().parent.parent
CONFIG_DIR = PROJECT_ROOT / "config"
DATA_DIR = PROJECT_ROOT / "data"
MODELS_DIR = PROJECT_ROOT / "models"


def _load_yaml(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as fh:
        return yaml.safe_load(fh)


@lru_cache(maxsize=1)
def load_plant_config() -> dict[str, Any]:
    """Load hypothetical copper plant configuration."""
    return _load_yaml(CONFIG_DIR / "plant_config.yaml")


@lru_cache(maxsize=1)
def load_equipment_config() -> dict[str, Any]:
    """Load equipment parameters, size classes, drift scenarios, and optimiser bounds."""
    return _load_yaml(CONFIG_DIR / "equipment_parameters.yaml")
