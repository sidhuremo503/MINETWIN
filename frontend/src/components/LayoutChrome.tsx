import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  Activity,
  BarChart3,
  Cpu,
  FileText,
  Home,
  Leaf,
  Menu,
  Network,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { MineTwinLogo } from './Brand'
import { usePlant } from '../context/PlantContext'

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/overview', label: 'Overview', icon: BarChart3 },
  { to: '/flowsheet', label: 'Flowsheet', icon: Network },
  { to: '/monitoring', label: 'Monitoring', icon: Activity },
  { to: '/ai-predictions', label: 'AI Predictions', icon: Cpu },
  { to: '/optimisation', label: 'Optimisation', icon: SlidersHorizontal },
  { to: '/sustainability', label: 'Sustainability', icon: Leaf },
  { to: '/reports', label: 'Reports', icon: FileText },
]

export function Navbar() {
  const { apiOnline, loading } = usePlant()
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const isHome = location.pathname === '/'

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  const navBg =
    isHome && !scrolled && !mobileOpen
      ? 'bg-gradient-to-b from-[#0B0F17]/80 to-transparent border-b border-white/5'
      : 'bg-[#0B0F17]/88 backdrop-blur-xl border-b border-white/10'

  return (
    <header className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${navBg} no-print`}>
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:px-8">
        <NavLink to="/" className="flex items-center gap-2.5 group shrink-0">
          <MineTwinLogo className="w-8 h-6 transition-transform group-hover:scale-105" />
          <div className="leading-none">
            <span className="font-display text-base font-bold tracking-[0.12em] text-white">
              MINETWIN
            </span>
          </div>
        </NavLink>

        {/* Desktop horizontal nav */}
        <nav className="hidden xl:flex items-center gap-1 rounded-full border border-white/10 bg-[#111827]/55 p-1 backdrop-blur-md">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-all ${
                  isActive
                    ? 'bg-[#E87924]/20 text-white border border-[#E87924]/60 shadow-[0_0_16px_rgba(232,121,36,0.22)]'
                    : 'text-[#9CA3AF] hover:text-white border border-transparent hover:bg-white/5'
                }`
              }
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <div
            className={`hidden sm:inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium backdrop-blur-md ${
              apiOnline
                ? 'border-emerald-500/35 bg-[#0B0F17]/65 text-emerald-200'
                : 'border-amber-500/35 bg-[#0B0F17]/65 text-amber-200'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                apiOnline
                  ? loading
                    ? 'bg-emerald-400 animate-pulse'
                    : 'bg-emerald-400 shadow-[0_0_8px_rgba(34,197,94,0.85)]'
                  : 'bg-amber-400'
              }`}
            />
            <span>{apiOnline ? (loading ? 'Simulating...' : 'Simulation Active') : 'API Offline'}</span>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="xl:hidden inline-flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-[#111827]/70 text-gray-200 hover:border-[#E87924]/60 hover:text-white"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Tablet / Mobile menu */}
      {mobileOpen && (
        <div className="xl:hidden border-t border-white/10 bg-[#0B0F17]/95 backdrop-blur-xl px-4 py-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-2 rounded-md border px-3 py-2.5 text-sm font-medium ${
                    isActive
                      ? 'border-[#E87924]/60 bg-[#E87924]/18 text-white'
                      : 'border-white/10 bg-white/[0.03] text-gray-300 hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 text-[#E87924]" />
                {label}
              </NavLink>
            ))}
          </div>
        </div>
      )}
    </header>
  )
}

export function Footer() {
  return (
    <footer className="border-t border-white/10 bg-[#090D14] mt-20 no-print">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center gap-3">
          <MineTwinLogo className="w-8 h-6" />
          <div>
            <div className="font-display text-sm font-bold tracking-[0.12em] text-white">MINETWIN</div>
            <div className="text-xs text-[#9CA3AF]">
              Physics-informed digital twin · Simulate. Analyse. Optimise.
            </div>
          </div>
        </div>
        <div className="text-xs text-[#9CA3AF] max-w-2xl md:text-right leading-relaxed">
          Copper concentrator flowsheet uses illustrative engineering assumptions (not a named mine).
          Iron-ore silica soft sensor uses real public CC0 industrial data (737,453 rows, Kaggle);
          PLC anomaly monitoring uses real OpenMV zinc-lead cell data (2,922 rows).
        </div>
      </div>
    </footer>
  )
}
