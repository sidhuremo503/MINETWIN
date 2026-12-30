# Engineering Theory & Governing Equations

All equations below are implemented verbatim in `src/`. Parameter defaults live in `config/plant_config.yaml` and `config/equipment_parameters.yaml`.

## 1. Bond's Third Law (Comminution Energy)

$$E = W_i \left(\frac{10}{\sqrt{P_{80}}} - \frac{10}{\sqrt{F_{80}}}\right) \times EF$$

- $E$: specific grinding energy ($\text{kWh/t}$ dry solids)
- $W_i$: Bond Work Index ($\text{kWh/t}$), representing ore hardness
- $F_{80}, P_{80}$: 80% passing feed and product sizes ($\mu\text{m}$)
- $EF$: Bond operating efficiency factor (default $1.0$)
- Gross power draw: $P = E \times \dot{m}_{\text{fresh}}$ ($\text{kW}$)

Multi-stage comminution sums crushing ($\text{ROM} \to F_{80}$) and grinding ($F_{80} \to P_{80}$). When `cap_mill_power=True` and required power exceeds installed capacity ($9{,}000\,\text{kW}$), Bond's equation is inverted to calculate the coarsened product $P_{80}$.

## 2. Particle Size Distribution & Population Balance Extension

The baseline grinding model uses a Rosin-Rammler cumulative passing curve calibrated so $F(P_{80}) = 0.80$ identically:

$$F(x) = 1 - \exp\!\left[-\left(\frac{x}{x_{63.2}}\right)^{\gamma}\right], \quad x_{63.2} = \frac{P_{80}}{(-\ln 0.2)^{1/\gamma}}$$

An advanced steady-state matrix Population Balance Model (`src/comminution/population_balance.py`) is also included:

$$\mathbf{p} = \left[\mathbf{I} + \tau (\mathbf{I} - \mathbf{B})\mathbf{S}\right]^{-1}\mathbf{f}$$

using Austin-type selection rates $S_i$ and a Broadbent-Callcott breakage matrix $\mathbf{B}$.

## 3. Hydrocyclone Partition Curve

Corrected partition to underflow follows the Lynch-Rao / Rosin-Rammler form:

$$E_c(d) = 1 - \exp\!\left[-\ln(2)\left(\frac{d}{d_{50c}}\right)^m\right]$$

so $E_c(d_{50c}) = 0.50$. Accounting for hydraulic water/fines bypass fraction $R_f$:

$$E_a(d) = R_f + (1 - R_f) E_c(d)$$

Cut-size shifts with feed pressure and slurry solids percent use an illustrative empirical sensitivity relation (`operating_d50c_sensitivity`), NOT an uncalibrated Plitt equation claim.

## 4. Closed-Circuit Circulating Load

Dry-solids circulating load:

$$CL = \frac{U}{F} \times 100\%$$

where $U$ is hydrocyclone underflow dry solids ($\text{t/h}$) and $F$ is fresh ore dry solids ($\text{t/h}$). Damped successive substitution repeats mill + cyclone calculations until $\|U^{(k+1)} - U^{(k)}\|_1 / F < 10^{-6}$.

## 5. First-Order Flotation Kinetics & Closed 3-Stage Circuit

For both copper metal and gangue across rougher, scavenger, and cleaner banks:

$$R(t) = R_{\infty}\left(1 - e^{-kt}\right)$$

Effective $R_{\infty}$ and $k$ respond transparently to cyclone overflow $P_{80}$ (liberation vs sliming), collector dosage, aeration rate, froth depth, pulp pH, and solids percent.

Circuit topology:
- Fresh feed + Scavenger concentrate + Cleaner tailings $\to$ **Rougher**
- Rougher concentrate $\to$ **Cleaner** $\to$ Final concentrate (+ Cleaner tailings recycle)
- Rougher tailings $\to$ **Scavenger** $\to$ Final tailings (+ Scavenger concentrate recycle)

## 6. External Water Balance (No Recycle Double-Counting)

Across the plant boundary:

$$W_{\text{ore moisture}} + W_{\text{fresh makeup}} = W_{\text{concentrate}} + W_{\text{TSF tailings}} + W_{\text{evap/seepage}} + W_{\text{unrecovered}}$$

Internal recycled thickener/TSF water satisfies:

$$W_{\text{process total}} = W_{\text{ore moisture}} + W_{\text{fresh makeup}} + W_{\text{recycled}}$$

Because recycled water stays inside the control volume, it is never double-counted in the external balance.

## 7. Multi-Objective Optimisation (NSGA-II)

$$\min_{\mathbf{x}} \left[-R(\mathbf{x}),\;-G(\mathbf{x}),\;E_{\text{total}}(\mathbf{x}),\;W_{\text{fresh}}(\mathbf{x})\right]$$

subject to mill power utilization $\le 95\%$, circulating load $\le 400\%$, concentrate grade $\ge 22\%\text{ Cu}$, recovery $\ge 80\%$, and mass closure error $< 0.1\%$.
