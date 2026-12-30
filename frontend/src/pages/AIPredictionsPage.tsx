import { useEffect, useState } from 'react'
import { Cpu, Info, ShieldAlert, Sparkles } from 'lucide-react'
import { DataOriginBadge } from '../components/Brand'
import { PlotlyChart } from '../components/PlotlyChart'
import { api } from '../lib/api'
import type { AIModelBundle } from '../types/api'

export function AIPredictionsPage() {
  const [models, setModels] = useState<Record<string, AIModelBundle>>({})
  const [activeSlug, setActiveSlug] = useState<'iron_silica' | 'copper_synthetic'>('iron_silica')
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)
  const [featureInputs, setFeatureInputs] = useState<Record<string, number>>({})
  const [prediction, setPrediction] = useState<number | null>(null)

  useEffect(() => {
    api
      .getAIModels()
      .then((res) => {
        setModels(res.models)
        if (!res.models.iron_silica && res.models.copper_synthetic) {
          setActiveSlug('copper_synthetic')
        }
      })
      .catch((e) => setErr(e instanceof Error ? e.message : 'Failed to load AI models'))
      .finally(() => setLoading(false))
  }, [])

  const bundle = models[activeSlug]

  useEffect(() => {
    if (!bundle) return
    setFeatureInputs({ ...bundle.feature_medians })
    setPrediction(null)
  }, [bundle])

  const handlePredict = async () => {
    if (!bundle) return
    try {
      const res = await api.predictSoftSensor(activeSlug, featureInputs)
      setPrediction(res.prediction)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Prediction failed')
    }
  }

  const residuals =
    bundle?.y_test_sample.map((yt, i) => Number((bundle.y_pred_sample[i] - yt).toFixed(4))) ?? []

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 pt-24 pb-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-white/10">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E87924]">
            AI Intelligence Workspace
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mt-1.5">
            Soft Sensors, Chronological Evaluation & SHAP
          </h1>
          <p className="text-sm text-[#9CA3AF] mt-1.5 max-w-2xl">
            Real industrial iron-ore silica prediction and simulated copper recovery modelling —
            kept strictly separate with zero target leakage and chronological train/test splits.
          </p>
        </div>
        {bundle && (
          <DataOriginBadge
            origin={activeSlug === 'iron_silica' ? 'real' : 'simulated'}
            label={activeSlug === 'iron_silica' ? 'Real Kaggle CC0 Iron Ore' : 'Simulated Copper Surrogate'}
          />
        )}
      </div>

      {/* Model Switcher */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex rounded-md border border-white/12 bg-[#0B0F17] p-1">
          <button
            type="button"
            onClick={() => setActiveSlug('iron_silica')}
            className={`px-4 py-2 text-xs font-semibold rounded-sm transition ${
              activeSlug === 'iron_silica' ? 'bg-[#E87924] text-white' : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            Real Iron Ore Soft Sensor (% Silica)
          </button>
          <button
            type="button"
            onClick={() => setActiveSlug('copper_synthetic')}
            className={`px-4 py-2 text-xs font-semibold rounded-sm transition ${
              activeSlug === 'copper_synthetic' ? 'bg-[#E87924] text-white' : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            Simulated Copper Recovery (% Cu)
          </button>
        </div>

        <div className="text-xs text-[#9CA3AF] flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-[#E87924]" />
          Iron ore silica models are never presented as copper recovery.
        </div>
      </div>

      {err && (
        <div className="mt-5 rounded-md border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {err}
        </div>
      )}

      {loading && <div className="mt-10 text-sm text-[#9CA3AF]">Loading trained models and computing SHAP attributions...</div>}

      {bundle && (
        <>
          {/* Honest Audit Banner */}
          <div className="mt-5 rounded-md border border-white/10 bg-[#111827] px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Info className="w-4 h-4 text-[#E87924] shrink-0 mt-0.5" />
              <div className="text-xs text-[#D1D5DB] leading-relaxed">
                <strong className="text-white">{bundle.dataset_name}</strong> — Split chronologically:{' '}
                <span className="font-mono">{bundle.n_train}</span> train /{' '}
                <span className="font-mono">{bundle.n_val}</span> val /{' '}
                <span className="font-mono">{bundle.n_test}</span> held-out test rows.
                Excluded leakage columns:{' '}
                <span className="font-mono text-[#F59A52]">
                  {bundle.dropped_leakage_cols.join(', ') || 'None'}
                </span>
                .
                {activeSlug === 'iron_silica' && (
                  <span className="block mt-1 text-[#9CA3AF]">
                    Why is real Test R² ≈ 0.11? Under strict chronological testing without co-measured{' '}
                    <code className="font-mono">% Iron Concentrate</code>, real plant regime drift between
                    March–June and Aug–Sep 2017 dominates variance — a far more honest benchmark than
                    randomly shuffled leakage notebooks.
                  </span>
                )}
              </div>
            </div>
            <div className="shrink-0 text-right">
              <div className="text-[10px] uppercase tracking-wider text-[#9CA3AF]">Best Model</div>
              <div className="font-display text-sm font-bold text-white flex items-center gap-1.5">
                <Cpu className="w-4 h-4 text-[#E87924]" /> {bundle.best_model_name}
              </div>
            </div>
          </div>

          {/* 4-Model Benchmark Table */}
          <div className="mt-6 glass-panel rounded-lg p-6 overflow-x-auto">
            <h2 className="font-display text-lg font-bold text-white mb-4">
              Chronological Model Comparison (Target: {bundle.target_col})
            </h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/10 text-left text-xs uppercase tracking-wider text-[#9CA3AF]">
                  <th className="py-2.5 pr-4">Algorithm</th>
                  <th className="py-2.5 px-3 text-right">Val MAE</th>
                  <th className="py-2.5 px-3 text-right">Val RMSE</th>
                  <th className="py-2.5 px-3 text-right">Val R²</th>
                  <th className="py-2.5 px-3 text-right">Test MAE</th>
                  <th className="py-2.5 px-3 text-right">Test RMSE</th>
                  <th className="py-2.5 pl-3 text-right">Test R²</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6 font-mono text-xs">
                {bundle.metrics.map((m) => {
                  const isBest = m.Model === bundle.best_model_name
                  return (
                    <tr key={m.Model} className={isBest ? 'bg-[#E87924]/10' : 'hover:bg-white/[0.02]'}>
                      <td className="py-2.5 pr-4 font-sans text-white font-semibold">
                        {m.Model} {isBest && <span className="ml-2 text-[10px] text-[#F59A52] uppercase">Best Val</span>}
                      </td>
                      <td className="py-2.5 px-3 text-right text-gray-300">{m.Val_MAE.toFixed(4)}</td>
                      <td className="py-2.5 px-3 text-right text-gray-300">{m.Val_RMSE.toFixed(4)}</td>
                      <td className="py-2.5 px-3 text-right text-gray-300">{m.Val_R2.toFixed(4)}</td>
                      <td className="py-2.5 px-3 text-right text-white">{m.Test_MAE.toFixed(4)}</td>
                      <td className="py-2.5 px-3 text-right text-white">{m.Test_RMSE.toFixed(4)}</td>
                      <td className="py-2.5 pl-3 text-right text-[#F59A52] font-bold">{m.Test_R2.toFixed(4)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Actual vs Predicted & Residual Drift */}
          <div className="mt-6 grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className="glass-panel rounded-lg p-6">
              <h3 className="font-display text-lg font-bold text-white mb-1">
                Actual vs Predicted (Held-Out Chronological Test)
              </h3>
              <p className="text-xs text-[#9CA3AF] mb-2">
                {bundle.test_period[0]} → {bundle.test_period[1]}
              </p>
              <PlotlyChart
                height={310}
                data={[
                  {
                    x: bundle.test_index_sample,
                    y: bundle.y_test_sample,
                    name: 'Actual Measurement',
                    type: 'scatter',
                    mode: 'lines',
                    line: { color: '#3B9EFF', width: 2 },
                  },
                  {
                    x: bundle.test_index_sample,
                    y: bundle.y_pred_sample,
                    name: 'Soft Sensor Prediction',
                    type: 'scatter',
                    mode: 'lines',
                    line: { color: '#E87924', width: 2, dash: 'dot' },
                  },
                ]}
                layout={{ yaxis: { title: { text: bundle.target_col } } }}
              />
            </div>

            <div className="glass-panel rounded-lg p-6">
              <h3 className="font-display text-lg font-bold text-white mb-1">
                Prediction Error Over Time (Residual = Pred − Actual)
              </h3>
              <p className="text-xs text-[#9CA3AF] mb-2">
                Sustained bias shifts indicate ore-hardness or mineralogy drift requiring retraining
              </p>
              <PlotlyChart
                height={310}
                data={[
                  {
                    x: bundle.test_index_sample,
                    y: residuals,
                    name: 'Residual',
                    type: 'scatter',
                    mode: 'lines',
                    line: { color: '#F59E0B', width: 1.6 },
                    fill: 'tozeroy',
                    fillcolor: 'rgba(245,158,11,0.12)',
                  },
                ]}
                layout={{
                  yaxis: { title: { text: 'Error' } },
                  shapes: [
                    {
                      type: 'line',
                      x0: bundle.test_index_sample[0],
                      x1: bundle.test_index_sample[bundle.test_index_sample.length - 1],
                      y0: 0,
                      y1: 0,
                      line: { color: 'rgba(255,255,255,0.35)', dash: 'dash', width: 1 },
                    },
                  ],
                }}
              />
            </div>
          </div>

          {/* SHAP Explainability + Interactive Soft-Sensor Estimator */}
          <div className="mt-6 grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-6 glass-panel rounded-lg p-6">
              <h3 className="font-display text-lg font-bold text-white mb-1">
                SHAP Global Feature Importance
              </h3>
              <p className="text-xs text-[#9CA3AF] mb-2">
                Mean absolute contribution of each variable to model output
              </p>
              <PlotlyChart
                height={370}
                data={[
                  {
                    x: [...bundle.importance].slice(0, 12).reverse().map((d) => d.Mean_Abs_SHAP),
                    y: [...bundle.importance].slice(0, 12).reverse().map((d) => d.Feature),
                    type: 'bar',
                    orientation: 'h',
                    marker: {
                      color: [...bundle.importance].slice(0, 12).reverse().map((d) => d.Mean_Abs_SHAP),
                      colorscale: [
                        [0, '#3B82F6'],
                        [0.5, '#F59E0B'],
                        [1, '#E87924'],
                      ],
                    },
                  },
                ]}
                layout={{
                  margin: { l: 190, r: 20, t: 20, b: 40 },
                  xaxis: { title: { text: 'Mean |SHAP| Impact' } },
                }}
              />
            </div>

            <div className="xl:col-span-6 glass-panel rounded-lg p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#E87924]" />
                    Interactive Soft Sensor Estimator
                  </h3>
                  <p className="text-xs text-[#9CA3AF]">
                    Adjust key variables (others default to historical median) and run live inference
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-h-[260px] overflow-y-auto pr-1">
                {bundle.importance.slice(0, 8).map(({ Feature }) => {
                  const range = bundle.feature_ranges[Feature] ?? [0, 100]
                  const step = Number(((range[1] - range[0]) / 80).toFixed(3)) || 0.1
                  return (
                    <label key={Feature} className="block rounded-md border border-white/8 bg-[#0B0F17]/70 p-3 space-y-1.5">
                      <div className="flex justify-between text-[11px] gap-2">
                        <span className="text-[#9CA3AF] truncate">{Feature}</span>
                        <span className="font-mono text-white shrink-0">
                          {(featureInputs[Feature] ?? bundle.feature_medians[Feature] ?? 0).toFixed(2)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={range[0]}
                        max={range[1]}
                        step={step}
                        value={featureInputs[Feature] ?? bundle.feature_medians[Feature] ?? 0}
                        onChange={(e) =>
                          setFeatureInputs((prev) => ({ ...prev, [Feature]: Number(e.target.value) }))
                        }
                        className="w-full"
                      />
                    </label>
                  )
                })}
              </div>

              <div className="mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => void handlePredict()}
                  className="inline-flex items-center gap-2 rounded-md bg-[#D66818] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E87924] transition"
                >
                  Predict {bundle.target_col}
                </button>
                <div className="text-right">
                  <div className="text-[10px] uppercase tracking-wider text-[#9CA3AF]">
                    Model Estimate ({activeSlug === 'iron_silica' ? 'Soft Sensor' : 'Simulated Surrogate'})
                  </div>
                  <div className="font-mono text-2xl font-bold text-[#F59A52]">
                    {prediction !== null ? `${prediction.toFixed(3)}%` : '—'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
