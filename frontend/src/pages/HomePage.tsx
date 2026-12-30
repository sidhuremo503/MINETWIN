import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion, useScroll, useTransform } from 'framer-motion'
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Cpu,
  Droplets,
  Gauge,
  Leaf,
  Network,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Zap,
} from 'lucide-react'
import { DataOriginBadge } from '../components/Brand'
import { AnimatedCounter } from '../components/AnimatedCounter'
import { usePlant } from '../context/PlantContext'

const ORE_DOMAINS = [
  { id: 'soft', label: 'Soft High-Grade', wi: 10.0, grade: 0.95, f80: 9500 },
  { id: 'baseline', label: 'Baseline Medium', wi: 14.0, grade: 0.80, f80: 10000 },
  { id: 'hard', label: 'Hard Low-Grade', wi: 18.0, grade: 0.65, f80: 11000 },
  { id: 'extreme', label: 'Extreme Hardness', wi: 21.0, grade: 0.58, f80: 12000 },
]

const PROCESS_STAGES = [
  {
    code: '01',
    sizeMarker: '120,000 µm',
    pct: 0,
    title: 'ORE FEED',
    subtitle: 'ROM Characterisation',
    desc: 'Fresh dry solids rate, copper head grade, moisture content, and Bond Work Index enter the plant boundary and establish the elemental Cu inventory.',
    route: '/flowsheet',
    statLabel: 'Default Feed',
    statVal: '500 t/h · 0.80% Cu',
  },
  {
    code: '02',
    sizeMarker: '10,000 µm',
    pct: 22,
    title: 'CRUSHING',
    subtitle: 'Primary & Secondary Reduction',
    desc: 'Run-of-mine rock is reduced 12× from 120 mm to 10 mm mill feed F80, quantifying upstream comminution energy via Bond’s Third Law.',
    route: '/flowsheet',
    statLabel: 'Reduction Ratio',
    statVal: '12.0× · ~0.89 kWh/t',
  },
  {
    code: '03',
    sizeMarker: '237 µm cut',
    pct: 44,
    title: 'GRINDING',
    subtitle: 'Closed-Circuit Ball Mill',
    desc: 'Fresh ore combines with cyclone underflow recycle inside a power-monitored ball mill. When ore hardens, energy climbs and motor caps trigger realistic P80 coarsening.',
    route: '/flowsheet',
    statLabel: 'Installed Motor',
    statVal: '6,200 kW Cap',
  },
  {
    code: '04',
    sizeMarker: '150 µm P80',
    pct: 64,
    title: 'CLASSIFICATION',
    subtitle: 'Hydrocyclone Cluster',
    desc: 'Lynch-Rao corrected partition curves plus hydraulic bypass Rf send fines to flotation while returning coarse particles until circulating load converges below 1e-6.',
    route: '/flowsheet',
    statLabel: 'Cut Curve',
    statVal: 'Ec(d50c) = 50%',
  },
  {
    code: '05',
    sizeMarker: '25.7% Cu',
    pct: 84,
    title: 'FLOTATION',
    subtitle: 'Rougher · Scavenger · Cleaner',
    desc: 'Two-species first-order kinetics couple liberation, collector dosage, air flow, froth depth, and pH across closed recycle banks targeting >87% recovery and >22% Cu grade.',
    route: '/optimisation',
    statLabel: 'Circuit Topology',
    statVal: '3-Stage Closed Loop',
  },
  {
    code: '06',
    sizeMarker: '0.07% Cu',
    pct: 100,
    title: 'TAILINGS & WATER',
    subtitle: 'Thickening & External Balance',
    desc: 'Tracks valuable copper lost to tailings alongside TSF-locked water and evaporation — isolating internal recycled process water so it is never double-counted.',
    route: '/sustainability',
    statLabel: 'Balance Closure',
    statVal: '< 0.1% Numerical',
  },
]

const CAPABILITY_CARDS = [
  {
    tag: 'Physics Simulation',
    title: 'Closed-Circuit Flowsheet',
    meta: '7 units · Bond + Hydrocyclone + R-S-C',
    metric: '< 0.1%',
    metricLabel: 'Closure error',
    to: '/flowsheet',
    accent: 'from-[#2A1F1C] via-[#1A2433] to-[#0D131D]',
  },
  {
    tag: 'Real PLC Data',
    title: 'Sensor Monitoring',
    meta: 'OpenMV Zinc-Lead · 2,922 PLC rows',
    metric: '110',
    metricLabel: 'Flags screened',
    to: '/monitoring',
    accent: 'from-[#16292B] via-[#152230] to-[#0D131D]',
  },
  {
    tag: 'Explainable AI',
    title: 'Soft Sensors & SHAP',
    meta: 'Iron Ore CC0 · 737k rows · Leakage-free',
    metric: '4 Models',
    metricLabel: 'Chronological eval',
    to: '/ai-predictions',
    accent: 'from-[#1A2438] via-[#182032] to-[#0D131D]',
  },
  {
    tag: 'NSGA-II + Optuna',
    title: 'Optimisation Lab',
    meta: '4 competing objectives · Ore-drift demo',
    metric: 'Pareto',
    metricLabel: 'Trade-off frontier',
    to: '/optimisation',
    accent: 'from-[#2C2118] via-[#1A2130] to-[#0D131D]',
  },
  {
    tag: 'Sustainability',
    title: 'Water & Tailings',
    meta: 'External balance · Zero double-count',
    metric: '85% Eff.',
    metricLabel: 'Supernatant recycle',
    to: '/sustainability',
    accent: 'from-[#142721] via-[#14202B] to-[#0D131D]',
  },
]

const ARCHITECTURE_LAYERS = [
  {
    title: 'Ore Characterisation & Comminution',
    tag: 'Bond’s Law + PBM',
    desc: 'Links dry throughput, head grade, moisture, and Bond Work Index to crushing + grinding energy and Rosin-Rammler PSD — plus an optional Austin matrix PBM extension.',
    spec: 'src/comminution/',
  },
  {
    title: 'Classification & Circulating Load Solver',
    tag: 'Lynch-Rao Partition',
    desc: 'Iteratively couples ball mill discharge and hydrocyclone underflow recycle using damped successive substitution until relative residual drops below 1×10⁻⁶.',
    spec: 'src/classification/',
  },
  {
    title: 'Three-Stage Flotation Kinetics',
    tag: 'Rougher · Scavenger · Cleaner',
    desc: 'Tracks copper metal and gangue mass independently so enrichment ratio, concentrate grade, and tailings losses strictly satisfy elemental mass conservation.',
    spec: 'src/flotation/',
  },
  {
    title: 'Dual-Origin AI Soft Sensor Suite',
    tag: 'XGBoost · RF · MLP · SHAP',
    desc: 'Strictly separates real public iron-ore silica prediction (Kaggle CC0, % Iron Concentrate removed) from clearly labeled simulated copper recovery surrogates.',
    spec: 'src/ai/',
  },
  {
    title: 'Multi-Objective Optimisation Engine',
    tag: 'pymoo NSGA-II · Optuna TPE',
    desc: 'Explores recovery, grade, specific energy, and freshwater trade-offs under motor power, circulating load, and grade constraints — for engineering review only.',
    spec: 'src/optimisation/',
  },
]

export function HomePage() {
  const { inputs, setInputs, simulation } = usePlant()
  const navigate = useNavigate()
  const heroRef = useRef<HTMLDivElement | null>(null)
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  })
  const titleY = useTransform(scrollYProgress, [0, 1], [0, 150])
  const titleOpacity = useTransform(scrollYProgress, [0, 0.75], [1, 0.15])
  const bgScale = useTransform(scrollYProgress, [0, 1], [1, 1.09])

  const [scenarioDomain, setScenarioDomain] = useState('baseline')
  const [scenarioFeed, setScenarioFeed] = useState(inputs.feed_rate_tph)
  const [scenarioP80, setScenarioP80] = useState(inputs.target_p80_um)
  const [scenarioRecycle, setScenarioRecycle] = useState(Math.round(inputs.recycle_efficiency * 100))
  const [activeStageIdx, setActiveStageIdx] = useState(0)
  const [hoveredArchIdx, setHoveredArchIdx] = useState(0)

  const k = simulation?.summary
  const selectedDomain = useMemo(
    () => ORE_DOMAINS.find((d) => d.id === scenarioDomain) ?? ORE_DOMAINS[1],
    [scenarioDomain],
  )

  const handleLaunchScenario = () => {
    setInputs((prev) => ({
      ...prev,
      bond_work_index_kwh_t: selectedDomain.wi,
      copper_grade_pct: selectedDomain.grade,
      feed_f80_um: selectedDomain.f80,
      feed_rate_tph: scenarioFeed,
      target_p80_um: scenarioP80,
      recycle_efficiency: scenarioRecycle / 100,
    }))
    navigate('/overview')
  }

  const activeStage = PROCESS_STAGES[activeStageIdx]

  return (
    <div className="bg-[#0B0F17] text-[#F5F6F8]">
      {/* ============ SECTION 1: CINEMATIC DEPTH-LAYERED HERO ============ */}
      <section ref={heroRef} className="relative min-h-[100svh] w-full overflow-hidden flex flex-col justify-between">
        {/* Background dusk open-pit copper mine & concentrator */}
        <motion.div style={{ scale: bgScale }} className="absolute inset-0">
          <svg
            viewBox="0 0 1600 900"
            preserveAspectRatio="xMidYMid slice"
            className="h-full w-full"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="hSky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0D1626" />
                <stop offset="32%" stopColor="#1E304D" />
                <stop offset="56%" stopColor="#65534E" />
                <stop offset="68%" stopColor="#C86D31" />
                <stop offset="76%" stopColor="#F5B263" />
                <stop offset="100%" stopColor="#0B0F17" />
              </linearGradient>
              <radialGradient id="hSun" cx="62%" cy="62%" r="36%">
                <stop offset="0%" stopColor="#FFF4D2" stopOpacity="0.95" />
                <stop offset="22%" stopColor="#F7A149" stopOpacity="0.58" />
                <stop offset="55%" stopColor="#B84E21" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#0B0F17" stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect width="1600" height="900" fill="url(#hSky)" />
            <ellipse cx="990" cy="545" rx="700" ry="330" fill="url(#hSun)" />
            <circle cx="990" cy="500" r="46" fill="#FFF0C8" opacity="0.86" />
            <ellipse cx="320" cy="215" rx="310" ry="32" fill="#475569" opacity="0.2" />
            <ellipse cx="1260" cy="190" rx="350" ry="36" fill="#3B4A61" opacity="0.18" />
            <path
              d="M0,515 L140,468 L290,486 L440,445 L620,492 L780,478 L960,452 L1140,482 L1330,432 L1490,464 L1600,442 L1600,660 L0,660 Z"
              fill="#1E2738"
              opacity="0.92"
            />
          </svg>
        </motion.div>

        {/* Subtle grid blueprint overlay */}
        <div className="absolute inset-0 grid-blueprint opacity-35 pointer-events-none" />

        {/* Depth-layered monumental display title behind the foreground mine rim */}
        <motion.div
          style={{ y: titleY, opacity: titleOpacity }}
          className="relative z-10 flex flex-col items-center text-center pt-28 sm:pt-32 px-6"
        >
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#0B0F17]/55 px-4 py-1.5 text-xs font-medium tracking-[0.18em] uppercase text-[#F59A52] backdrop-blur-md"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Copper Processing Digital Twin
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 36 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
            className="font-display font-bold uppercase tracking-[0.06em] text-white leading-[0.88] text-[clamp(3.8rem,13vw,10.5rem)] drop-shadow-[0_18px_48px_rgba(0,0,0,0.55)]"
          >
            MINETWIN
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.16 }}
            className="mt-4 font-display text-lg sm:text-2xl font-medium tracking-[0.16em] uppercase text-[#F5F6F8]/95"
          >
            Simulate <span className="text-[#E87924] mx-1.5">·</span> Analyse{' '}
            <span className="text-[#E87924] mx-1.5">·</span> Optimise
          </motion.p>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.28 }}
            className="mt-4 max-w-2xl text-sm sm:text-base text-[#D1D5DB] leading-relaxed"
          >
            An AI-powered digital twin for mineral processing plants integrating closed-circuit
            physics simulation, real industrial datasets, SHAP explainability, and multi-objective
            Pareto optimisation.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.38 }}
            className="mt-7 flex flex-wrap items-center justify-center gap-3"
          >
            <Link
              to="/overview"
              className="inline-flex items-center gap-2 rounded-md bg-[#D66818] px-6 py-3 text-sm font-semibold text-white shadow-[0_10px_28px_rgba(232,121,36,0.35)] transition hover:bg-[#E87924]"
            >
              Explore Dashboard
              <ArrowRight className="w-4 h-4" />
            </Link>
            <a
              href="#technology"
              className="inline-flex items-center gap-2 rounded-md border border-white/25 bg-[#0B0F17]/50 px-6 py-3 text-sm font-semibold text-white backdrop-blur-md transition hover:border-[#E87924]/70 hover:bg-[#172337]/70"
            >
              Discover Technology
            </a>
          </motion.div>
        </motion.div>

        {/* Foreground terraced pit & concentrator cutout silhouette overlapping headline bottom */}
        <div className="pointer-events-none relative z-20 -mt-12 sm:-mt-20 w-full">
          <svg
            viewBox="0 0 1600 320"
            preserveAspectRatio="xMidYMax slice"
            className="block w-full h-[180px] sm:h-[250px] lg:h-[290px]"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="fgLeft" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#3B2D32" />
                <stop offset="100%" stopColor="#0D131D" />
              </linearGradient>
              <linearGradient id="fgRight" x1="1" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4A3834" />
                <stop offset="100%" stopColor="#0B0F17" />
              </linearGradient>
            </defs>
            <path d="M0,78 L310,98 L585,134 L735,172 L590,260 L0,310 Z" fill="url(#fgLeft)" />
            <path d="M0,116 L335,136 L595,174" stroke="#855843" strokeWidth="3.5" fill="none" opacity="0.52" />
            <path d="M0,158 L350,178 L545,214" stroke="#6E4A39" strokeWidth="4" fill="none" opacity="0.48" />
            <path d="M0,204 L310,226 L490,265" stroke="#53382D" strokeWidth="5" fill="none" opacity="0.45" />

            <path d="M1600,66 L1220,94 L885,148 L745,184 L960,280 L1600,320 Z" fill="url(#fgRight)" />
            <path d="M1600,110 L1195,136 L868,186" stroke="#8E6146" strokeWidth="3.5" fill="none" opacity="0.44" />
            <path d="M1600,154 L1175,182 L848,228" stroke="#614537" strokeWidth="4.5" fill="none" opacity="0.45" />

            {/* Concentrator steel complex */}
            <g fill="#0E1520" stroke="#35465F" strokeWidth="1.2">
              <rect x="1150" y="34" width="182" height="122" />
              <rect x="1182" y="2" width="118" height="32" />
              <rect x="1044" y="54" width="70" height="102" />
              <rect x="1060" y="22" width="40" height="32" />
              <line x1="1112" y1="72" x2="1154" y2="38" stroke="#5C6F8C" strokeWidth="6" />
              <line x1="1332" y1="64" x2="1484" y2="128" stroke="#5C6F8C" strokeWidth="7" />
              <line x1="1384" y1="88" x2="1384" y2="168" stroke="#384961" strokeWidth="4" />
              <line x1="1434" y1="110" x2="1434" y2="176" stroke="#384961" strokeWidth="4" />
              <rect x="1352" y="118" width="96" height="46" rx="3" />
              <rect x="1486" y="56" width="38" height="102" />
              <rect x="1530" y="72" width="38" height="86" />
            </g>
            <g fill="#FBBF24" opacity="0.9">
              <circle cx="1078" cy="36" r="2.8" />
              <circle cx="1202" cy="18" r="2.8" />
              <circle cx="1244" cy="18" r="2.8" />
              <circle cx="1282" cy="18" r="2.8" />
              <circle cx="1216" cy="64" r="3" />
              <circle cx="1268" cy="64" r="3" />
              <circle cx="1312" cy="92" r="2.5" />
            </g>
            {/* Haul truck */}
            <g transform="translate(760,152) scale(0.95)">
              <rect x="0" y="18" width="46" height="16" rx="2" fill="#D99829" />
              <polygon points="4,-2 44,2 40,18 0,18" fill="#E3A83B" />
              <rect x="34" y="6" width="10" height="8" rx="1" fill="#1E293B" />
              <circle cx="12" cy="36" r="8" fill="#111827" stroke="#374151" strokeWidth="2" />
              <circle cx="38" cy="36" r="8" fill="#111827" stroke="#374151" strokeWidth="2" />
              <circle cx="48" cy="24" r="2.6" fill="#FEF08A" />
            </g>
            <path d="M0,255 L260,268 L620,285 L980,270 L1320,265 L1600,250 L1600,320 L0,320 Z" fill="#0B0F17" />
          </svg>
        </div>

        {/* Anchored Quick-Scenario Launcher (inspired by reference filter bar) */}
        <div className="relative z-30 w-full bg-[#0B0F17] border-t border-white/10">
          <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 py-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div>
                <div className="text-[11px] font-semibold tracking-[0.18em] uppercase text-[#E87924]">
                  Quick Scenario Launcher
                </div>
                <div className="font-display text-lg font-semibold text-white mt-0.5">
                  Configure an ore domain & enter the digital twin
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:flex items-center gap-3">
                <label className="rounded-md border border-white/12 bg-[#111827] px-3.5 py-2.5 min-w-[165px]">
                  <span className="block text-[10px] uppercase tracking-wider text-[#9CA3AF]">Ore Domain</span>
                  <select
                    value={scenarioDomain}
                    onChange={(e) => setScenarioDomain(e.target.value)}
                    className="w-full bg-transparent text-sm font-medium text-white outline-none mt-0.5"
                  >
                    {ORE_DOMAINS.map((d) => (
                      <option key={d.id} value={d.id} className="bg-[#111827] text-white">
                        {d.label} ({d.wi} kWh/t)
                      </option>
                    ))}
                  </select>
                </label>

                <label className="rounded-md border border-white/12 bg-[#111827] px-3.5 py-2.5 min-w-[125px]">
                  <span className="block text-[10px] uppercase tracking-wider text-[#9CA3AF]">Feed (t/h)</span>
                  <input
                    type="number"
                    min={250}
                    max={650}
                    step={10}
                    value={scenarioFeed}
                    onChange={(e) => setScenarioFeed(Number(e.target.value))}
                    className="w-full bg-transparent text-sm font-mono font-medium text-white outline-none mt-0.5"
                  />
                </label>

                <label className="rounded-md border border-white/12 bg-[#111827] px-3.5 py-2.5 min-w-[120px]">
                  <span className="block text-[10px] uppercase tracking-wider text-[#9CA3AF]">Target P80 (µm)</span>
                  <input
                    type="number"
                    min={75}
                    max={220}
                    step={5}
                    value={scenarioP80}
                    onChange={(e) => setScenarioP80(Number(e.target.value))}
                    className="w-full bg-transparent text-sm font-mono font-medium text-white outline-none mt-0.5"
                  />
                </label>

                <label className="rounded-md border border-white/12 bg-[#111827] px-3.5 py-2.5 min-w-[120px]">
                  <span className="block text-[10px] uppercase tracking-wider text-[#9CA3AF]">Recycle (%)</span>
                  <input
                    type="number"
                    min={50}
                    max={94}
                    step={1}
                    value={scenarioRecycle}
                    onChange={(e) => setScenarioRecycle(Number(e.target.value))}
                    className="w-full bg-transparent text-sm font-mono font-medium text-white outline-none mt-0.5"
                  />
                </label>

                <button
                  type="button"
                  onClick={handleLaunchScenario}
                  className="col-span-2 sm:col-span-4 lg:col-span-1 inline-flex h-[54px] w-full lg:w-[54px] items-center justify-center rounded-md bg-[#D66818] text-white transition hover:bg-[#E87924] shadow-[0_8px_24px_rgba(232,121,36,0.35)]"
                  title="Run scenario and open Plant Overview"
                  aria-label="Run scenario and open Plant Overview"
                >
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============ SECTION 2: LIVE KPI SNAPSHOT & INTRODUCTION ============ */}
      <section className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 py-20 border-b border-white/8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-end">
          <div className="lg:col-span-7">
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E87924]">
              Engineering Digital Twin
            </div>
            <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white mt-3 leading-[1.08]">
              Four operational questions. One connected plant model.
            </h2>
            <p className="mt-4 text-[#9CA3AF] text-base leading-relaxed max-w-2xl">
              Instead of isolated calculators, MINETWIN links comminution, hydrocyclone
              classification, closed-circuit flotation, and water recycling so every tonne of ore
              and cubic metre of water is conserved across the plant boundary.
            </p>
          </div>
          <div className="lg:col-span-5 flex lg:justify-end">
            <DataOriginBadge origin="simulated" label="Simulated Copper Baseline · Live API" />
          </div>
        </div>

        <div className="mt-12 grid grid-cols-2 md:grid-cols-5 gap-4">
          {[
            { label: 'Feed Throughput', val: k?.feed_rate_tph ?? 500, dec: 0, suf: ' t/h', icon: Gauge },
            { label: 'Cu Recovery', val: k?.cu_recovery_pct ?? 92.1, dec: 1, suf: '%', icon: ShieldCheck },
            { label: 'Conc. Grade', val: k?.concentrate_grade_pct ?? 25.7, dec: 1, suf: '% Cu', icon: Network },
            { label: 'Specific Energy', val: k?.total_specific_energy_kwh_t ?? 10.92, dec: 2, suf: ' kWh/t', icon: Zap },
            { label: 'Freshwater Use', val: k?.freshwater_m3_t ?? 0.945, dec: 3, suf: ' m³/t', icon: Droplets },
          ].map(({ label, val, dec, suf, icon: Icon }) => (
            <div key={label} className="glass-card rounded-lg p-5">
              <div className="flex items-center justify-between text-[#9CA3AF] mb-3">
                <span className="text-xs font-medium uppercase tracking-wider">{label}</span>
                <Icon className="w-4 h-4 text-[#E87924]" />
              </div>
              <div className="font-display text-2xl sm:text-3xl font-bold text-white">
                <AnimatedCounter value={val} decimals={dec} suffix={suf} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ============ SECTION 3: CAPABILITIES CAROUSEL / CARDS (ALTUS-inspired) ============ */}
      <section className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E87924]">
              Platform Capabilities
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight text-white mt-2">
              Connected Engineering Workspaces
            </h2>
          </div>
          <Link
            to="/overview"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#F59A52] hover:text-white transition"
          >
            Enter full plant overview <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {CAPABILITY_CARDS.map((card, i) => (
            <motion.div
              key={card.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, delay: i * 0.06 }}
            >
              <Link
                to={card.to}
                className={`group relative flex h-[280px] flex-col justify-between overflow-hidden rounded-lg border border-white/10 bg-gradient-to-b ${card.accent} p-5 transition-all duration-300 hover:border-[#E87924]/70 hover:-translate-y-1`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="rounded-sm bg-black/35 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#D1D5DB] border border-white/10">
                    {card.tag}
                  </span>
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/15 bg-white/10 text-white transition group-hover:bg-[#E87924] group-hover:border-[#E87924]">
                    <ArrowUpRight className="w-4 h-4" />
                  </span>
                </div>

                <div>
                  <h3 className="font-display text-xl font-bold text-white leading-tight">
                    {card.title}
                  </h3>
                  <p className="mt-1.5 text-xs text-[#9CA3AF] leading-relaxed">{card.meta}</p>
                  <div className="mt-5 pt-4 border-t border-white/10 flex items-baseline justify-between">
                    <span className="font-mono text-lg font-bold text-[#F59A52]">{card.metric}</span>
                    <span className="text-[11px] text-[#9CA3AF]">{card.metricLabel}</span>
                  </div>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ============ SECTION 4: INTERACTIVE VERTICAL SIZE-REDUCTION RULER ============ */}
      <section
        id="technology"
        className="relative bg-[#0E1522] border-y border-white/8 py-24 overflow-hidden"
      >
        <div className="absolute inset-0 grid-blueprint opacity-25 pointer-events-none" />
        <div className="relative mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="mb-12">
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E87924]">
              Process Progression · 120 mm → 150 µm → Concentrate
            </div>
            <h2 className="font-display text-3xl sm:text-5xl font-bold uppercase tracking-tight text-white mt-2">
              How Ore Transforms Across The Circuit
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            {/* Vertical Process Ruler (inspired by ALTUS altimeter gauge) */}
            <div className="lg:col-span-5 relative pl-10">
              <div className="absolute left-3 top-2 bottom-2 w-[2px] bg-white/12">
                <motion.div
                  className="w-full bg-[#E87924]"
                  initial={false}
                  animate={{ height: `${activeStage.pct}%` }}
                  transition={{ duration: 0.45, ease: 'easeOut' }}
                />
              </div>

              <div className="space-y-2.5">
                {PROCESS_STAGES.map((stage, idx) => {
                  const active = idx === activeStageIdx
                  return (
                    <button
                      key={stage.code}
                      type="button"
                      onClick={() => setActiveStageIdx(idx)}
                      className={`relative w-full text-left rounded-md border px-4 py-3.5 transition-all ${
                        active
                          ? 'border-[#E87924]/70 bg-[#172337]/85 shadow-[0_8px_28px_rgba(0,0,0,0.3)]'
                          : 'border-white/8 bg-[#111827]/45 hover:border-white/20 hover:bg-[#172337]/40'
                      }`}
                    >
                      <span
                        className={`absolute -left-[33px] top-1/2 -translate-y-1/2 h-3 w-3 rotate-45 border transition-colors ${
                          active
                            ? 'bg-[#E87924] border-white shadow-[0_0_12px_rgba(232,121,36,0.9)]'
                            : idx < activeStageIdx
                              ? 'bg-[#E87924]/70 border-[#E87924]'
                              : 'bg-[#0E1522] border-white/30'
                        }`}
                      />
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-xs text-[#E87924] font-semibold">
                            {stage.code}
                          </span>
                          <span className="font-display text-sm sm:text-base font-bold text-white tracking-wide">
                            {stage.title}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-[#9CA3AF]">
                          {stage.sizeMarker}
                        </span>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Active Stage Editorial Card */}
            <div className="lg:col-span-7">
              <motion.div
                key={activeStage.code}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                className="glass-panel rounded-lg p-8 sm:p-10 min-h-[380px] flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-5">
                    <div>
                      <div className="font-mono text-xs text-[#E87924] uppercase tracking-[0.18em]">
                        Stage {activeStage.code} · {activeStage.sizeMarker}
                      </div>
                      <h3 className="font-display text-3xl sm:text-4xl font-bold text-white mt-1.5">
                        {activeStage.title}
                      </h3>
                      <div className="text-sm text-[#9CA3AF] mt-1">{activeStage.subtitle}</div>
                    </div>
                    <div className="text-right hidden sm:block">
                      <div className="text-[11px] uppercase tracking-wider text-[#9CA3AF]">
                        {activeStage.statLabel}
                      </div>
                      <div className="font-mono text-base font-semibold text-white mt-0.5">
                        {activeStage.statVal}
                      </div>
                    </div>
                  </div>

                  <p className="mt-6 text-[#D1D5DB] text-base leading-relaxed">
                    {activeStage.desc}
                  </p>
                </div>

                <div className="mt-8 pt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
                  <div className="text-xs text-[#9CA3AF] font-mono">
                    Progress along mineral processing chain: {activeStage.pct}%
                  </div>
                  <Link
                    to={activeStage.route}
                    className="inline-flex items-center gap-2 rounded-md border border-[#E87924]/60 bg-[#E87924]/15 px-4 py-2 text-sm font-semibold text-white hover:bg-[#E87924] transition"
                  >
                    Inspect stage live
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* ============ SECTION 5: ARCHITECTURE INTERACTIVE LIST ============ */}
      <section className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5">
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E87924]">
              System Architecture
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white mt-2 leading-tight">
              Built like real industrial engineering software
            </h2>
            <p className="mt-4 text-sm sm:text-base text-[#9CA3AF] leading-relaxed">
              Every frontend view pulls live calculations directly from a tested FastAPI + Python
              numerical backend — validated by 26 automated unit, conservation, AI, and endpoint tests.
            </p>
            <div className="mt-8 rounded-lg border border-white/10 bg-[#111827] p-6">
              <div className="font-mono text-xs text-[#E87924] mb-1">
                {ARCHITECTURE_LAYERS[hoveredArchIdx].spec}
              </div>
              <div className="font-display text-xl font-bold text-white">
                {ARCHITECTURE_LAYERS[hoveredArchIdx].title}
              </div>
              <p className="mt-2.5 text-sm text-[#D1D5DB] leading-relaxed">
                {ARCHITECTURE_LAYERS[hoveredArchIdx].desc}
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 divide-y divide-white/10 border-y border-white/10">
            {ARCHITECTURE_LAYERS.map((layer, idx) => {
              const active = idx === hoveredArchIdx
              return (
                <button
                  key={layer.title}
                  type="button"
                  onMouseEnter={() => setHoveredArchIdx(idx)}
                  onFocus={() => setHoveredArchIdx(idx)}
                  onClick={() => setHoveredArchIdx(idx)}
                  className={`w-full text-left px-4 py-5 flex items-center justify-between gap-4 transition-colors ${
                    active ? 'bg-[#E87924]/12 border-l-2 border-[#E87924]' : 'hover:bg-white/[0.03] border-l-2 border-transparent'
                  }`}
                >
                  <div>
                    <div className="font-display text-lg font-semibold text-white">{layer.title}</div>
                    <div className="text-xs text-[#9CA3AF] mt-0.5">{layer.tag}</div>
                  </div>
                  <ArrowUpRight
                    className={`w-5 h-5 shrink-0 transition-colors ${
                      active ? 'text-[#E87924]' : 'text-[#6B7280]'
                    }`}
                  />
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {/* ============ SECTION 6: AI INTELLIGENCE & SUSTAINABILITY SPLIT ============ */}
      <section className="bg-[#0E1522] border-y border-white/8 py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="glass-card rounded-lg p-8 flex flex-col justify-between">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-emerald-300">
                <Cpu className="w-4 h-4" /> AI-Powered Intelligence
              </div>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-white mt-3">
                Honest Soft Sensors. Zero Target Leakage.
              </h3>
              <p className="mt-3 text-sm text-[#D1D5DB] leading-relaxed">
                Real iron-ore flotation soft sensor trains chronologically on 4,097 hourly rows
                (737,453 raw PLC records) with co-measured <code className="font-mono text-xs text-[#F59A52]">% Iron Concentrate</code>{' '}
                removed to prevent leakage — kept strictly separate from our simulated copper
                recovery surrogate (R² = 0.907).
              </p>
            </div>
            <div className="mt-6 flex items-center gap-4">
              <Link
                to="/ai-predictions"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#F59A52] hover:text-white transition"
              >
                Explore AI Predictions <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/monitoring"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#9CA3AF] hover:text-white transition"
              >
                <Activity className="w-4 h-4" /> PLC Monitoring
              </Link>
            </div>
          </div>

          <div className="glass-card rounded-lg p-8 flex flex-col justify-between">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-emerald-300">
                <Leaf className="w-4 h-4" /> Sustainability & Water Balance
              </div>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-white mt-3">
                Every Cubic Metre Accounted For.
              </h3>
              <p className="mt-3 text-sm text-[#D1D5DB] leading-relaxed">
                Evaluate how water-recycle efficiency (50% → 94%) cuts freshwater makeup, monitor
                tailings solids sent to the TSF, track comminution energy intensity per tonne, and
                estimate indirect Scope 2 CO₂ intensity across grid emission factors.
              </p>
            </div>
            <div className="mt-6 flex items-center gap-4">
              <Link
                to="/sustainability"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#F59A52] hover:text-white transition"
              >
                Explore Sustainability <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/reports"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#9CA3AF] hover:text-white transition"
              >
                Export Reports
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ============ SECTION 7: CLOSING CINEMATIC CTA ============ */}
      <section className="relative overflow-hidden py-28 bg-gradient-to-b from-[#0B0F17] via-[#131D2E] to-[#090D14]">
        <div className="absolute inset-0 grid-blueprint opacity-25 pointer-events-none" />
        <div className="relative mx-auto max-w-[1000px] px-4 sm:px-6 text-center">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E87924]">
            Ready To Test Your Operating Strategy?
          </div>
          <h2 className="font-display text-4xl sm:text-6xl font-bold uppercase tracking-tight text-white mt-4 leading-[1.02]">
            A Smarter, Lower-Carbon Plant Starts In Simulation
          </h2>
          <p className="mt-5 text-base text-[#9CA3AF] max-w-2xl mx-auto">
            Run ore-hardness drift scenarios, inspect closed-circuit mass balances, or explore
            NSGA-II Pareto trade-offs for engineering review.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-4">
            <Link
              to="/overview"
              className="inline-flex items-center gap-2 rounded-md bg-[#D66818] px-7 py-3.5 text-sm font-semibold text-white transition hover:bg-[#E87924] shadow-[0_10px_28px_rgba(232,121,36,0.35)]"
            >
              Open Plant Overview
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/optimisation"
              className="inline-flex items-center gap-2 rounded-md border border-white/25 bg-white/[0.04] px-7 py-3.5 text-sm font-semibold text-white transition hover:border-[#E87924]/70 hover:bg-[#172337]/70"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#E87924]" />
              Launch Optimisation Lab
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
