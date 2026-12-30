"""Objective definitions for multi-objective mineral processing plant optimisation."""

from __future__ import annotations

from src.simulation.flowsheet import PlantSimulationResult

OBJECTIVE_LABELS = (
    "Maximize Recovery (% Cu)",
    "Maximize Conc. Grade (% Cu)",
    "Minimize Total Energy (kWh/t)",
    "Minimize Freshwater (m³/t)",
)


def evaluate_objectives(res: PlantSimulationResult) -> list[float]:
    """Return 4 competing objectives formulated for minimization (pymoo convention).

    f0 = -Cu recovery (%)
    f1 = -Concentrate grade (% Cu)
    f2 = +Total specific energy (kWh/t)
    f3 = +Freshwater consumption (m³/t)
    """
    return [
        -res.kpis.cu_recovery_pct,
        -res.kpis.concentrate_grade_pct,
        res.kpis.total_specific_energy_kwh_t,
        res.kpis.freshwater_m3_t,
    ]
