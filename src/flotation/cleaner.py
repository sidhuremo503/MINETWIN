"""Convenience re-export for Cleaner stage helper."""

from .kinetics import StageKinetics
from .rougher import FlotationStream, StageResult, run_flotation_stage


def simulate_cleaner(feed: FlotationStream, cfg: dict) -> StageResult:
    """Run a standalone cleaner flotation stage."""
    params = StageKinetics(
        stage_name="cleaner",
        residence_time_min=float(cfg["residence_time_min"]),
        r_inf_cu=float(cfg["r_inf_cu"]),
        k_cu_min_inv=float(cfg["k_cu_min_inv"]),
        r_inf_gangue=float(cfg["r_inf_gangue"]),
        k_gangue_min_inv=float(cfg["k_gangue_min_inv"]),
    )
    return run_flotation_stage(feed, params)
