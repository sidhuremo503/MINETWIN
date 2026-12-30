import { useEffect } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { PlantProvider } from './context/PlantContext'
import { Footer, Navbar } from './components/LayoutChrome'
import { HomePage } from './pages/HomePage'
import { OverviewPage } from './pages/OverviewPage'
import { FlowsheetPage } from './pages/FlowsheetPage'
import { MonitoringPage } from './pages/MonitoringPage'
import { AIPredictionsPage } from './pages/AIPredictionsPage'
import { OptimisationPage } from './pages/OptimisationPage'
import { SustainabilityPage } from './pages/SustainabilityPage'
import { ReportsPage } from './pages/ReportsPage'

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [pathname])
  return null
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <PlantProvider>
        <BrowserRouter>
          <ScrollToTop />
          <div className="min-h-screen flex flex-col bg-[#0B0F17] text-[#F5F6F8]">
            <Navbar />
            <main className="flex-1">
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/overview" element={<OverviewPage />} />
                <Route path="/flowsheet" element={<FlowsheetPage />} />
                <Route path="/monitoring" element={<MonitoringPage />} />
                <Route path="/ai-predictions" element={<AIPredictionsPage />} />
                <Route path="/optimisation" element={<OptimisationPage />} />
                <Route path="/sustainability" element={<SustainabilityPage />} />
                <Route path="/reports" element={<ReportsPage />} />
              </Routes>
            </main>
            <Footer />
          </div>
        </BrowserRouter>
      </PlantProvider>
    </MotionConfig>
  )
}

export default App
