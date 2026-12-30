"""MINETWIN — Ore Feed Characterisation & Bond's Third Law Calculator.

Implements Bond's Law (1952):
    E = Wi * (10 / sqrt(P80) - 10 / sqrt(F80))

Units:
    E   : specific grinding energy (kWh / tonne dry ore)
    Wi  : Bond Work Index (kWh / tonne)
    F80 : 80% passing feed particle size (µm)
    P80 : 80% passing product particle size (µm)
"""

from __future__ import annotations

import math
from dataclasses import dataclass


@dataclass(frozen=True)
class OreFeedCharacteristics:
    """Characterised fresh ore stream entering the concentrator."""

    feed_rate_tph: float          # Dry solids feed rate (t/h)
    copper_grade_pct: float       # Head grade (% Cu)
    bond_work_index_kwh_t: float  # Ore hardness, Wi (kWh/t)
    feed_f80_um: float            # Crushed feed F80 (µm)
    target_p80_um: float          # Target grind product P80 (µm)
    moisture_pct: float = 3.5     # Feed moisture content (wt%, wet basis)
    ore_sg: float = 2.75          # Solids specific gravity (t/m³)
    cu_mineral_grade_pct: float = 34.6  # Chalcopyrite Cu content (% Cu)

    def __post_init__(self) -> None:
        if self.feed_rate_tph < 0:
            raise ValueError(f"feed_rate_tph must be >= 0, got {self.feed_rate_tph}")
        if not (0.0 <= self.copper_grade_pct <= 100.0):
            raise ValueError(f"copper_grade_pct must be in [0, 100], got {self.copper_grade_pct}")
        if self.bond_work_index_kwh_t <= 0:
            raise ValueError(f"bond_work_index_kwh_t must be > 0, got {self.bond_work_index_kwh_t}")
        if self.feed_f80_um <= 0 or self.target_p80_um <= 0:
            raise ValueError("Particle sizes F80 and P80 must both be > 0 µm")
        if self.target_p80_um >= self.feed_f80_um:
            raise ValueError(
                f"Product P80 ({self.target_p80_um} µm) must be smaller than "
                f"feed F80 ({self.feed_f80_um} µm)"
            )
        if not (0.0 <= self.moisture_pct < 100.0):
            raise ValueError(f"moisture_pct must be in [0, 100), got {self.moisture_pct}")
        if self.ore_sg <= 0:
            raise ValueError(f"ore_sg must be > 0, got {self.ore_sg}")

    @property
    def wet_feed_rate_tph(self) -> float:
        """Total wet ore mass rate including moisture (t/h)."""
        return self.feed_rate_tph / (1.0 - self.moisture_pct / 100.0)

    @property
    def feed_moisture_water_tph(self) -> float:
        """Water entering with fresh ore moisture (t/h = m³/h)."""
        return self.wet_feed_rate_tph - self.feed_rate_tph

    @property
    def copper_metal_in_feed_tph(self) -> float:
        """Contained elemental copper entering the plant (t Cu/h)."""
        return self.feed_rate_tph * (self.copper_grade_pct / 100.0)

    @property
    def gangue_in_feed_tph(self) -> float:
        """Non-copper mass entering the plant (t/h dry solids)."""
        return self.feed_rate_tph - self.copper_metal_in_feed_tph

    @property
    def reduction_ratio(self) -> float:
        """Size reduction ratio R = F80 / P80."""
        return self.feed_f80_um / self.target_p80_um


@dataclass(frozen=True)
class BondResult:
    """Output of a Bond's Law specific energy and power calculation."""

    specific_energy_kwh_t: float
    gross_power_kw: float
    efficiency_factor: float
    reduction_ratio: float
    f80_um: float
    p80_um: float
    bond_work_index_kwh_t: float
    throughput_tph: float
    installed_capacity_kw: float | None = None
    power_utilization_pct: float | None = None
    capacity_exceeded: bool = False


def bond_specific_energy(
    bond_work_index_kwh_t: float,
    f80_um: float,
    p80_um: float,
    efficiency_factor: float = 1.0,
) -> float:
    """Calculate specific grinding energy (kWh/t) using Bond's Third Law.

    Parameters
    ----------
    bond_work_index_kwh_t:
        Bond Work Index Wi (kWh/t). Typical copper ores range ~10–20 kWh/t.
    f80_um:
        80% passing feed particle size (µm).
    p80_um:
        80% passing product particle size (µm).
    efficiency_factor:
        Combined Bond operating efficiency factor EF (>= 1.0 increases energy).
    """
    if bond_work_index_kwh_t <= 0:
        raise ValueError(f"Wi must be > 0, got {bond_work_index_kwh_t}")
    if f80_um <= 0 or p80_um <= 0:
        raise ValueError("F80 and P80 must be > 0 µm")
    if p80_um >= f80_um:
        raise ValueError(f"P80 ({p80_um} µm) must be < F80 ({f80_um} µm)")
    if efficiency_factor <= 0:
        raise ValueError(f"efficiency_factor must be > 0, got {efficiency_factor}")

    raw_e = bond_work_index_kwh_t * (10.0 / math.sqrt(p80_um) - 10.0 / math.sqrt(f80_um))
    return raw_e * efficiency_factor


def solve_p80_from_energy(
    bond_work_index_kwh_t: float,
    f80_um: float,
    specific_energy_kwh_t: float,
    efficiency_factor: float = 1.0,
) -> float:
    """Invert Bond's Law to estimate achievable P80 (µm) given available specific energy."""
    if bond_work_index_kwh_t <= 0 or f80_um <= 0 or specific_energy_kwh_t <= 0:
        raise ValueError("Wi, F80, and specific_energy_kwh_t must all be > 0")
    if efficiency_factor <= 0:
        raise ValueError("efficiency_factor must be > 0")

    inv_sqrt_p80 = (specific_energy_kwh_t / (efficiency_factor * bond_work_index_kwh_t)) / 10.0 + (
        1.0 / math.sqrt(f80_um)
    )
    return 1.0 / (inv_sqrt_p80**2)


def calculate_bond_grinding(
    ore: OreFeedCharacteristics,
    efficiency_factor: float = 1.0,
    installed_capacity_kw: float | None = None,
    max_utilization_pct: float = 95.0,
) -> BondResult:
    """Compute grinding energy, required power, and motor utilization for an ore feed."""
    e_kwh_t = bond_specific_energy(
        bond_work_index_kwh_t=ore.bond_work_index_kwh_t,
        f80_um=ore.feed_f80_um,
        p80_um=ore.target_p80_um,
        efficiency_factor=efficiency_factor,
    )
    power_kw = e_kwh_t * ore.feed_rate_tph
    utilization = None
    exceeded = False
    if installed_capacity_kw is not None and installed_capacity_kw > 0:
        utilization = (power_kw / installed_capacity_kw) * 100.0
        exceeded = utilization > max_utilization_pct

    return BondResult(
        specific_energy_kwh_t=e_kwh_t,
        gross_power_kw=power_kw,
        efficiency_factor=efficiency_factor,
        reduction_ratio=ore.reduction_ratio,
        f80_um=ore.feed_f80_um,
        p80_um=ore.target_p80_um,
        bond_work_index_kwh_t=ore.bond_work_index_kwh_t,
        throughput_tph=ore.feed_rate_tph,
        installed_capacity_kw=installed_capacity_kw,
        power_utilization_pct=utilization,
        capacity_exceeded=exceeded,
    )


def calculate_multistage_comminution(
    feed_rate_tph: float,
    rom_f80_um: float,
    crushed_f80_um: float,
    ground_p80_um: float,
    crushing_wi_kwh_t: float,
    grinding_wi_kwh_t: float,
    grinding_ef: float = 1.0,
) -> dict[str, float]:
    """Estimate combined crushing + grinding energy and power using Bond's Law."""
    e_crush = bond_specific_energy(crushing_wi_kwh_t, rom_f80_um, crushed_f80_um, 1.0)
    e_grind = bond_specific_energy(grinding_wi_kwh_t, crushed_f80_um, ground_p80_um, grinding_ef)
    total_e = e_crush + e_grind
    return {
        "crushing_energy_kwh_t": e_crush,
        "grinding_energy_kwh_t": e_grind,
        "total_energy_kwh_t": total_e,
        "crushing_power_kw": e_crush * feed_rate_tph,
        "grinding_power_kw": e_grind * feed_rate_tph,
        "total_power_kw": total_e * feed_rate_tph,
    }
