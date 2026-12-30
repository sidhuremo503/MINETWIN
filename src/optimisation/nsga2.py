"""Multi-objective NSGA-II (pymoo) & Bayesian (Optuna) optimisation engines.

IMPORTANT: Recommendations are simulated operating scenarios for engineering review
only. They must NOT autonomously control physical plant equipment.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import optuna
import pandas as pd
from pymoo.algorithms.moo.nsga2 import NSGA2
from pymoo.core.problem import ElementwiseProblem
from pymoo.optimize import minimize
from pymoo.termination import get_termination

from src.simulation.flowsheet import PlantOperatingInputs, simulate_plant

from .constraints import evaluate_constraints, get_decision_bounds, vector_to_inputs
from .objectives import evaluate_objectives


class MineTwinProblem(ElementwiseProblem):
    """Pymoo problem connecting the integrated plant simulator to NSGA-II."""

    def __init__(
        self,
        bond_work_index_kwh_t: float = 14.0,
        copper_grade_pct: float = 0.80,
        feed_f80_um: float = 10000.0,
    ) -> None:
        bounds = get_decision_bounds()
        super().__init__(
            n_var=len(bounds.names),
            n_obj=4,
            n_ieq_constr=5,
            xl=np.array(bounds.lower, dtype=float),
            xu=np.array(bounds.upper, dtype=float),
        )
        self.bond_work_index_kwh_t = bond_work_index_kwh_t
        self.copper_grade_pct = copper_grade_pct
        self.feed_f80_um = feed_f80_um

    def _evaluate(self, x: np.ndarray, out: dict, *args, **kwargs) -> None:
        inp = vector_to_inputs(
            list(x),
            bond_work_index_kwh_t=self.bond_work_index_kwh_t,
            copper_grade_pct=self.copper_grade_pct,
            feed_f80_um=self.feed_f80_um,
        )
        res = simulate_plant(inp)
        out["F"] = evaluate_objectives(res)
        out["G"] = evaluate_constraints(res)


@dataclass
class ParetoResult:
    """Non-dominated Pareto solutions and compromise engineering recommendation."""

    pareto_df: pd.DataFrame
    recommended_row: dict
    recommended_inputs: PlantOperatingInputs
    feasible_count: int
    generations: int
    pop_size: int
    bond_work_index_kwh_t: float
    copper_grade_pct: float


def _select_compromise_index(df: pd.DataFrame) -> int:
    """Pick the feasible solution closest to the ideal point in normalized objective space."""
    cols = {
        "cu_recovery_pct": 1.0,      # higher is better
        "concentrate_grade_pct": 1.0,
        "total_specific_energy_kwh_t": -1.0,  # lower is better
        "freshwater_m3_t": -1.0,
    }
    score = np.zeros(len(df), dtype=float)
    for col, direction in cols.items():
        vals = df[col].to_numpy(dtype=float)
        span = vals.max() - vals.min()
        if span < 1e-12:
            norm = np.zeros_like(vals)
        else:
            norm = (vals.max() - vals) / span if direction > 0 else (vals - vals.min()) / span
        score += norm**2
    return int(np.argmin(score))


def run_nsga2_optimisation(
    bond_work_index_kwh_t: float = 14.0,
    copper_grade_pct: float = 0.80,
    feed_f80_um: float = 10000.0,
    pop_size: int = 36,
    n_gen: int = 20,
    seed: int = 42,
) -> ParetoResult:
    """Run NSGA-II multi-objective optimisation across the simulated plant flowsheet."""
    bounds = get_decision_bounds()
    problem = MineTwinProblem(
        bond_work_index_kwh_t=bond_work_index_kwh_t,
        copper_grade_pct=copper_grade_pct,
        feed_f80_um=feed_f80_um,
    )
    algorithm = NSGA2(pop_size=pop_size)
    termination = get_termination("n_gen", n_gen)
    opt_res = minimize(problem, algorithm, termination, seed=seed, verbose=False)

    # Fallback gracefully to lowest-violation population if tight ore spike has 0 strictly feasible solutions
    if opt_res.X is None or len(np.atleast_2d(opt_res.X)) == 0:
        pop_x = opt_res.pop.get("X")
        pop_g = opt_res.pop.get("G")
        viols = np.sum(np.maximum(pop_g, 0.0), axis=1)
        keep_idx = np.argsort(viols)[: max(10, pop_size // 2)]
        x_solutions = pop_x[keep_idx]
        feasible_flags = viols[keep_idx] <= 1e-6
    else:
        x_solutions = np.atleast_2d(opt_res.X)
        g_solutions = np.atleast_2d(opt_res.G)
        feasible_flags = np.all(g_solutions <= 1e-6, axis=1)

    rows = []
    for x_vec, is_feas in zip(x_solutions, feasible_flags):
        inp = vector_to_inputs(
            list(x_vec),
            bond_work_index_kwh_t=bond_work_index_kwh_t,
            copper_grade_pct=copper_grade_pct,
            feed_f80_um=feed_f80_um,
        )
        sim = simulate_plant(inp)
        row = {name: round(float(val), 3) for name, val in zip(bounds.names, x_vec)}
        row.update(
            {
                "cu_recovery_pct": round(sim.kpis.cu_recovery_pct, 2),
                "concentrate_grade_pct": round(sim.kpis.concentrate_grade_pct, 2),
                "total_specific_energy_kwh_t": round(sim.kpis.total_specific_energy_kwh_t, 2),
                "grinding_energy_kwh_t": round(sim.kpis.grinding_energy_kwh_t, 2),
                "freshwater_m3_t": round(sim.kpis.freshwater_m3_t, 3),
                "reagent_consumption_gpt": round(sim.kpis.reagent_consumption_gpt, 1),
                "mill_power_utilization_pct": round(sim.kpis.mill_power_utilization_pct, 1),
                "circulating_load_pct": round(sim.kpis.circulating_load_pct, 1),
                "operating_cost_usd_t": round(sim.kpis.operating_cost_usd_t, 2),
                "margin_usd_h": round(sim.kpis.margin_usd_h, 0),
                "constraints_satisfied": bool(is_feas),
            }
        )
        rows.append(row)

    df = pd.DataFrame(rows).drop_duplicates(
        subset=["cu_recovery_pct", "concentrate_grade_pct", "total_specific_energy_kwh_t"]
    ).reset_index(drop=True)

    rec_idx = _select_compromise_index(df)
    rec_row = df.iloc[rec_idx].to_dict()
    rec_inputs = vector_to_inputs(
        [float(rec_row[k]) for k in bounds.names],
        bond_work_index_kwh_t=bond_work_index_kwh_t,
        copper_grade_pct=copper_grade_pct,
        feed_f80_um=feed_f80_um,
    )
    return ParetoResult(
        pareto_df=df,
        recommended_row=rec_row,
        recommended_inputs=rec_inputs,
        feasible_count=int(df["constraints_satisfied"].sum()),
        generations=n_gen,
        pop_size=pop_size,
        bond_work_index_kwh_t=bond_work_index_kwh_t,
        copper_grade_pct=copper_grade_pct,
    )


def run_optuna_bayesian_margin(
    bond_work_index_kwh_t: float = 14.0,
    copper_grade_pct: float = 0.80,
    feed_f80_um: float = 10000.0,
    n_trials: int = 45,
    seed: int = 42,
) -> dict:
    """Single-objective Bayesian optimisation (Optuna TPE) maximizing penalized plant margin."""
    bounds = get_decision_bounds()
    optuna.logging.set_verbosity(optuna.logging.WARNING)
    sampler = optuna.samplers.TPESampler(seed=seed)
    study = optuna.create_study(direction="maximize", sampler=sampler)

    def _objective(trial: optuna.Trial) -> float:
        x = [
            trial.suggest_float(name, lo, hi)
            for name, lo, hi in zip(bounds.names, bounds.lower, bounds.upper)
        ]
        sim = simulate_plant(
            vector_to_inputs(x, bond_work_index_kwh_t, copper_grade_pct, feed_f80_um)
        )
        g = evaluate_constraints(sim)
        penalty = 2500.0 * sum(max(v, 0.0) for v in g)
        return sim.kpis.margin_usd_h - penalty

    study.optimize(_objective, n_trials=n_trials, show_progress_bar=False)
    best_x = [study.best_params[name] for name in bounds.names]
    best_sim = simulate_plant(
        vector_to_inputs(best_x, bond_work_index_kwh_t, copper_grade_pct, feed_f80_um)
    )
    return {
        "best_params": {k: round(v, 3) for k, v in study.best_params.items()},
        "best_objective_penalized": round(float(study.best_value), 1),
        "n_trials": n_trials,
        "summary": best_sim.to_summary_dict(),
    }
