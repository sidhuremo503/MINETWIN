"""Flotation stage simulators (Rougher, Scavenger, Cleaner) and integrated 3-stage circuit."""

from __future__ import annotations

from dataclasses import dataclass

from .kinetics import (
    StageKinetics,
    compute_stage_operating_adjustments,
    first_order_recovery,
    grade_pct,
)


@dataclass(frozen=True)
class FlotationStream:
    """Two-component dry-solids metallurgical stream (Cu metal + gangue)."""

    name: str
    solids_tph: float
    cu_tph: float
    gangue_tph: float
    cu_grade_pct: float

    @classmethod
    def from_components(cls, name: str, cu_tph: float, gangue_tph: float) -> "FlotationStream":
        solids = cu_tph + gangue_tph
        return cls(
            name=name,
            solids_tph=solids,
            cu_tph=cu_tph,
            gangue_tph=gangue_tph,
            cu_grade_pct=grade_pct(cu_tph, solids),
        )


@dataclass(frozen=True)
class StageResult:
    """Mass-balanced output of one flotation bank."""

    stage_name: str
    feed: FlotationStream
    concentrate: FlotationStream
    tailings: FlotationStream
    cu_recovery_pct: float
    gangue_recovery_pct: float
    mass_pull_pct: float
    enrichment_ratio: float
    closure_error_pct: float


def run_flotation_stage(feed: FlotationStream, params: StageKinetics) -> StageResult:
    """Run a single first-order flotation stage conserving Cu and gangue identically."""
    r_cu = first_order_recovery(params.r_inf_cu, params.k_cu_min_inv, params.residence_time_min)
    r_g = first_order_recovery(params.r_inf_gangue, params.k_gangue_min_inv, params.residence_time_min)

    conc_cu = feed.cu_tph * r_cu
    conc_g = feed.gangue_tph * r_g
    tail_cu = feed.cu_tph - conc_cu
    tail_g = feed.gangue_tph - conc_g

    conc = FlotationStream.from_components(f"{params.stage_name}_conc", conc_cu, conc_g)
    tail = FlotationStream.from_components(f"{params.stage_name}_tail", tail_cu, tail_g)

    err_solids = abs((conc.solids_tph + tail.solids_tph) - feed.solids_tph)
    closure_err = (err_solids / max(feed.solids_tph, 1e-12)) * 100.0
    mass_pull = (conc.solids_tph / max(feed.solids_tph, 1e-12)) * 100.0
    er = (conc.cu_grade_pct / feed.cu_grade_pct) if feed.cu_grade_pct > 0 else 0.0

    return StageResult(
        stage_name=params.stage_name,
        feed=feed,
        concentrate=conc,
        tailings=tail,
        cu_recovery_pct=r_cu * 100.0,
        gangue_recovery_pct=r_g * 100.0,
        mass_pull_pct=mass_pull,
        enrichment_ratio=er,
        closure_error_pct=closure_err,
    )


@dataclass(frozen=True)
class FlotationCircuitResult:
    """Steady-state integrated Rougher -> Scavenger + Cleaner flotation circuit."""

    fresh_feed: FlotationStream
    rougher: StageResult
    scavenger: StageResult
    cleaner: StageResult
    final_concentrate: FlotationStream
    final_tailings: FlotationStream
    overall_cu_recovery_pct: float
    overall_mass_pull_pct: float
    overall_enrichment_ratio: float
    cu_loss_in_tailings_tph: float
    cu_closure_error_pct: float
    solids_closure_error_pct: float
    iterations: int
    converged: bool


def simulate_flotation_circuit(
    fresh_solids_tph: float,
    head_grade_pct: float,
    p80_um: float,
    rougher_cfg: dict,
    scavenger_cfg: dict,
    cleaner_cfg: dict,
    collector_gpt: float | None = None,
    frother_gpt: float | None = None,
    air_flow_m3_min: float | None = None,
    froth_depth_cm: float | None = None,
    pulp_ph: float | None = None,
    rougher_time_min: float | None = None,
    flotation_solids_pct: float = 33.0,
    optimal_p80_um: float = 105.0,
    cu_mineral_grade_pct: float = 34.6,
    tol: float = 1e-11,
    max_iter: int = 300,
) -> FlotationCircuitResult:
    """Solve the closed Rougher-Scavenger-Cleaner flotation circuit.

    Topology:
        Fresh feed + Scavenger conc + Cleaner tail -> Rougher
        Rougher conc -> Cleaner -> Final concentrate (+ Cleaner tail -> Rougher)
        Rougher tail -> Scavenger -> Final tailings (+ Scavenger conc -> Rougher)
    """
    col_gpt = collector_gpt if collector_gpt is not None else float(rougher_cfg["collector_gpt"])
    air = air_flow_m3_min if air_flow_m3_min is not None else float(rougher_cfg["air_flow_m3_min"])
    froth = froth_depth_cm if froth_depth_cm is not None else float(rougher_cfg["froth_depth_cm"])
    ph = pulp_ph if pulp_ph is not None else float(rougher_cfg["pulp_ph"])
    r_time = rougher_time_min if rougher_time_min is not None else float(rougher_cfg["residence_time_min"])
    _ = frother_gpt  # reserved for future froth stability extension

    adj = compute_stage_operating_adjustments(
        p80_um=p80_um,
        collector_gpt=col_gpt,
        air_flow_m3_min=air,
        froth_depth_cm=froth,
        pulp_ph=ph,
        flotation_solids_pct=flotation_solids_pct,
        optimal_p80_um=optimal_p80_um,
    )

    def _clip_prob(v: float) -> float:
        return max(0.005, min(0.995, v))

    r_params = StageKinetics(
        stage_name="rougher",
        residence_time_min=r_time,
        r_inf_cu=_clip_prob(float(rougher_cfg["r_inf_cu"]) * adj["cu_r_inf_mult"]),
        k_cu_min_inv=max(0.01, float(rougher_cfg["k_cu_min_inv"]) * adj["cu_k_mult"]),
        r_inf_gangue=_clip_prob(float(rougher_cfg["r_inf_gangue"]) * adj["gangue_r_inf_mult"]),
        k_gangue_min_inv=max(0.005, float(rougher_cfg["k_gangue_min_inv"]) * adj["gangue_k_mult"]),
    )
    s_params = StageKinetics(
        stage_name="scavenger",
        residence_time_min=float(scavenger_cfg["residence_time_min"]),
        r_inf_cu=_clip_prob(float(scavenger_cfg["r_inf_cu"]) * adj["cu_r_inf_mult"]),
        k_cu_min_inv=max(0.01, float(scavenger_cfg["k_cu_min_inv"]) * adj["cu_k_mult"]),
        r_inf_gangue=_clip_prob(float(scavenger_cfg["r_inf_gangue"]) * adj["gangue_r_inf_mult"]),
        k_gangue_min_inv=max(0.005, float(scavenger_cfg["k_gangue_min_inv"]) * adj["gangue_k_mult"]),
    )
    c_params = StageKinetics(
        stage_name="cleaner",
        residence_time_min=float(cleaner_cfg["residence_time_min"]),
        r_inf_cu=_clip_prob(float(cleaner_cfg["r_inf_cu"]) * (0.5 + 0.5 * adj["cu_r_inf_mult"])),
        k_cu_min_inv=max(0.01, float(cleaner_cfg["k_cu_min_inv"]) * adj["cu_k_mult"]),
        r_inf_gangue=_clip_prob(float(cleaner_cfg["r_inf_gangue"]) * adj["gangue_r_inf_mult"]),
        k_gangue_min_inv=max(0.005, float(cleaner_cfg["k_gangue_min_inv"])),
    )

    fresh_cu = fresh_solids_tph * (head_grade_pct / 100.0)
    fresh_g = fresh_solids_tph - fresh_cu
    fresh = FlotationStream.from_components("flotation_feed", fresh_cu, fresh_g)

    # Iterative successive substitution on recycle streams (Scavenger conc + Cleaner tail)
    scav_conc = FlotationStream.from_components("scavenger_conc", 0.0, 0.0)
    clean_tail = FlotationStream.from_components("cleaner_tail", 0.0, 0.0)
    converged = False
    iters = 0

    for it in range(1, max_iter + 1):
        iters = it
        r_feed = FlotationStream.from_components(
            "rougher_feed",
            fresh.cu_tph + scav_conc.cu_tph + clean_tail.cu_tph,
            fresh.gangue_tph + scav_conc.gangue_tph + clean_tail.gangue_tph,
        )
        r_res = run_flotation_stage(r_feed, r_params)
        s_res = run_flotation_stage(r_res.tailings, s_params)
        c_res = run_flotation_stage(r_res.concentrate, c_params)

        delta = (
            abs(s_res.concentrate.cu_tph - scav_conc.cu_tph)
            + abs(s_res.concentrate.gangue_tph - scav_conc.gangue_tph)
            + abs(c_res.tailings.cu_tph - clean_tail.cu_tph)
            + abs(c_res.tailings.gangue_tph - clean_tail.gangue_tph)
        )
        scav_conc = s_res.concentrate
        clean_tail = c_res.tailings
        if delta / max(fresh.solids_tph, 1e-12) < tol:
            converged = True
            break

    final_conc = FlotationStream.from_components(
        "final_concentrate", c_res.concentrate.cu_tph, c_res.concentrate.gangue_tph
    )
    final_tail = FlotationStream.from_components(
        "final_tailings", s_res.tailings.cu_tph, s_res.tailings.gangue_tph
    )

    # Guard physical mineralogy sanity: elemental Cu cannot exceed pure chalcopyrite grade
    if final_conc.cu_grade_pct > cu_mineral_grade_pct and final_conc.cu_tph > 0:
        min_solids = final_conc.cu_tph / (cu_mineral_grade_pct / 100.0)
        shift_g = min_solids - final_conc.solids_tph
        if shift_g <= final_tail.gangue_tph:
            final_conc = FlotationStream.from_components(
                "final_concentrate", final_conc.cu_tph, final_conc.gangue_tph + shift_g
            )
            final_tail = FlotationStream.from_components(
                "final_tailings", final_tail.cu_tph, final_tail.gangue_tph - shift_g
            )

    solids_err = (
        abs((final_conc.solids_tph + final_tail.solids_tph) - fresh.solids_tph)
        / max(fresh.solids_tph, 1e-12)
        * 100.0
    )
    cu_err = (
        abs((final_conc.cu_tph + final_tail.cu_tph) - fresh.cu_tph)
        / max(fresh.cu_tph, 1e-12)
        * 100.0
    )
    overall_rec = (final_conc.cu_tph / max(fresh.cu_tph, 1e-12)) * 100.0
    mass_pull = (final_conc.solids_tph / max(fresh.solids_tph, 1e-12)) * 100.0
    er = (final_conc.cu_grade_pct / fresh.cu_grade_pct) if fresh.cu_grade_pct > 0 else 0.0

    return FlotationCircuitResult(
        fresh_feed=fresh,
        rougher=r_res,
        scavenger=s_res,
        cleaner=c_res,
        final_concentrate=final_conc,
        final_tailings=final_tail,
        overall_cu_recovery_pct=overall_rec,
        overall_mass_pull_pct=mass_pull,
        overall_enrichment_ratio=er,
        cu_loss_in_tailings_tph=final_tail.cu_tph,
        cu_closure_error_pct=cu_err,
        solids_closure_error_pct=solids_err,
        iterations=iters,
        converged=converged,
    )
