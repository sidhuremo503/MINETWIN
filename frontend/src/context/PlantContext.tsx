import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api, DEFAULT_INPUTS } from '../lib/api'
import type { FullSimulationResponse, OptimisationResponse, PlantInputs } from '../types/api'

interface PlantContextValue {
  inputs: PlantInputs
  setInputs: React.Dispatch<React.SetStateAction<PlantInputs>>
  updateInput: <K extends keyof PlantInputs>(key: K, value: PlantInputs[K]) => void
  resetInputs: () => void
  simulation: FullSimulationResponse | null
  loading: boolean
  error: string | null
  refreshSimulation: (override?: PlantInputs) => Promise<void>
  lastOptimisation: OptimisationResponse | null
  setLastOptimisation: (res: OptimisationResponse | null) => void
  apiOnline: boolean
}

const PlantContext = createContext<PlantContextValue | null>(null)

export function PlantProvider({ children }: { children: React.ReactNode }) {
  const [inputs, setInputs] = useState<PlantInputs>(DEFAULT_INPUTS)
  const [simulation, setSimulation] = useState<FullSimulationResponse | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)
  const [lastOptimisation, setLastOptimisation] = useState<OptimisationResponse | null>(null)
  const [apiOnline, setApiOnline] = useState<boolean>(false)

  const refreshSimulation = useCallback(async (override?: PlantInputs) => {
    const target = override ?? inputs
    setLoading(true)
    setError(null)
    try {
      const data = await api.simulateFull(target)
      setSimulation(data)
      setApiOnline(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach MINETWIN FastAPI backend.')
      setApiOnline(false)
    } finally {
      setLoading(false)
    }
  }, [inputs])

  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshSimulation(inputs)
    }, 180)
    return () => clearTimeout(timer)
  }, [inputs, refreshSimulation])

  const updateInput = useCallback(<K extends keyof PlantInputs>(key: K, value: PlantInputs[K]) => {
    setInputs((prev) => ({ ...prev, [key]: value }))
  }, [])

  const resetInputs = useCallback(() => {
    setInputs(DEFAULT_INPUTS)
  }, [])

  return (
    <PlantContext.Provider
      value={{
        inputs,
        setInputs,
        updateInput,
        resetInputs,
        simulation,
        loading,
        error,
        refreshSimulation,
        lastOptimisation,
        setLastOptimisation,
        apiOnline,
      }}
    >
      {children}
    </PlantContext.Provider>
  )
}

export function usePlant(): PlantContextValue {
  const ctx = useContext(PlantContext)
  if (!ctx) throw new Error('usePlant must be used within PlantProvider')
  return ctx
}
