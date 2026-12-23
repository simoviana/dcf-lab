import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FileJson,
  FileSpreadsheet,
  LineChart,
  RotateCcw,
  Upload,
} from 'lucide-react';
import {
  calculateDCF,
  calculateSensitivityMatrix,
  solveReverseDCF,
} from './engine/valuation.js';
import {
  DEFAULT_INPUTS,
  PRESETS,
  deleteScenario,
  downloadTextFile,
  exportProjectionsToCSV,
  exportScenarioToJSON,
  loadSavedScenarios,
  parseScenarioFromJSON,
  saveScenario,
} from './utils/scenarios.js';
import ScenarioBar from './components/ScenarioBar.jsx';
import InputsPanel from './components/InputsPanel.jsx';
import AlertBanners from './components/AlertBanners.jsx';
import KpiCards from './components/KpiCards.jsx';
import CashFlowChart from './components/CashFlowChart.jsx';
import SensitivityHeatmap from './components/SensitivityHeatmap.jsx';
import EquityBridge from './components/EquityBridge.jsx';
import { formatPerShare, isFiniteNumber } from './components/formatters.js';

export default function App() {
  const [inputs, setInputs] = useState(() => ({ ...DEFAULT_INPUTS }));
  const [mode, setMode] = useState('dcf'); // 'dcf' | 'reverse'
  const [activePresetId, setActivePresetId] = useState(PRESETS[0]?.id ?? null);
  const [savedScenarios, setSavedScenarios] = useState(() => loadSavedScenarios());
  const [headerNotice, setHeaderNotice] = useState(null);
  const headerFileInputRef = useRef(null);
  const noticeTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const flashHeaderNotice = (type, text) => {
    setHeaderNotice({ type, text });
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setHeaderNotice(null);
    }, 3500);
  };

  // Core valuation calculations (pure, synchronous, never throw)
  const dcf = useMemo(() => calculateDCF(inputs), [inputs]);
  const reverseDcf = useMemo(() => solveReverseDCF(inputs), [inputs]);

  // Active model used for projections chart, equity bridge, and CSV export
  const activeDcf = useMemo(() => {
    if (
      mode === 'reverse' &&
      reverseDcf?.valid &&
      !reverseDcf?.outOfRange &&
      reverseDcf?.dcfResult
    ) {
      return reverseDcf.dcfResult;
    }
    return dcf;
  }, [mode, dcf, reverseDcf]);

  // Sensitivity matrix follows active mode growth rates when Reverse DCF is solved
  const sensitivityMatrix = useMemo(() => {
    const matrixInputs =
      mode === 'reverse' &&
      reverseDcf?.valid &&
      !reverseDcf?.outOfRange &&
      isFiniteNumber(reverseDcf?.impliedCagr)
        ? { ...inputs, g1: reverseDcf.impliedCagr, g2: reverseDcf.impliedCagr }
        : inputs;
    return calculateSensitivityMatrix(matrixInputs);
  }, [mode, inputs, reverseDcf]);

  const handleUpdateField = (field, value) => {
    setInputs((prev) => ({ ...prev, [field]: value }));
    setActivePresetId(null);
  };

  const handleSelectPreset = (preset) => {
    setInputs({ ...preset.inputs });
    setActivePresetId(preset.id);
  };

  const handleResetDefault = () => {
    const defaultPreset = PRESETS[0];
    setInputs({ ...DEFAULT_INPUTS });
    setActivePresetId(defaultPreset?.id ?? null);
    setMode('dcf');
  };

  const handleSaveScenario = (name, currentInputs) => {
    const check = parseScenarioFromJSON(exportScenarioToJSON(currentInputs));
    if (!check.ok) {
      return { ok: false, error: check.error };
    }
    const updated = saveScenario(name, currentInputs);
    setSavedScenarios(updated);
    return { ok: true };
  };

  const handleLoadScenario = (scenarioItem) => {
    if (scenarioItem?.inputs) {
      setInputs({ ...scenarioItem.inputs });
      setActivePresetId(null);
    }
  };

  const handleDeleteScenario = (id) => {
    const updated = deleteScenario(id);
    setSavedScenarios(updated);
  };

  const handleExportJSON = () => {
    const json = exportScenarioToJSON(inputs, {
      mode,
      exportedAt: new Date().toISOString(),
    });
    const safeTicker = (inputs.ticker || 'scenario').toLowerCase().replace(/[^a-z0-9-_]/g, '');
    downloadTextFile(json, `dcf-lab-${safeTicker || 'scenario'}.json`, 'application/json;charset=utf-8');
  };

  const handleImportJSON = (jsonString) => {
    const parsed = parseScenarioFromJSON(jsonString);
    if (parsed.ok && parsed.inputs) {
      setInputs({ ...parsed.inputs });
      setActivePresetId(null);
      if (parsed.meta?.mode === 'dcf' || parsed.meta?.mode === 'reverse') {
        setMode(parsed.meta.mode);
      }
    }
    return parsed;
  };

  const handleHeaderFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const result = handleImportJSON(content);
      if (result.ok) {
        flashHeaderNotice('success', `Scenario importato da "${file.name}".`);
      } else {
        flashHeaderNotice('error', result.error || 'Errore importazione JSON.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportCSV = () => {
    if (!activeDcf?.valid) return;
    const exportInputs =
      mode === 'reverse' && isFiniteNumber(reverseDcf?.impliedCagr)
        ? { ...inputs, g1: reverseDcf.impliedCagr, g2: reverseDcf.impliedCagr }
        : inputs;
    const csv = exportProjectionsToCSV(exportInputs, activeDcf);
    const safeTicker = (inputs.ticker || 'scenario').toLowerCase().replace(/[^a-z0-9-_]/g, '');
    downloadTextFile(csv, `dcf-lab-${safeTicker || 'scenario'}-proiezioni.csv`, 'text/csv;charset=utf-8');
  };

  const currency = inputs.currency || '$';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Header Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Brand + Active Ticker Badge */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <LineChart className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 leading-none">
                  DCF &amp; Reverse DCF Lab
                </h1>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-xs font-medium text-slate-700 max-w-[260px]">
                  <span className="font-mono font-bold text-indigo-700 shrink-0">
                    {inputs.ticker || 'N/A'}
                  </span>
                  {inputs.companyName && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span className="truncate">{inputs.companyName}</span>
                    </>
                  )}
                  <span className="text-slate-300">·</span>
                  <span className="tabular-nums font-semibold text-slate-900 shrink-0">
                    {formatPerShare(inputs.currentPrice, currency)}
                  </span>
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5 hidden sm:block">
                Terminale client-side di valutazione intrinseca, sensibilità WACC/g e CAGR implicito di mercato
              </p>
            </div>
          </div>

          {/* Quick Presets + Toolbar */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="hidden md:flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200/80">
              {PRESETS.map((preset) => {
                const isActive = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all cursor-pointer ${
                      isActive
                        ? 'bg-white text-indigo-700 shadow-2xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {preset.name}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  handleExportJSON();
                  flashHeaderNotice('success', 'JSON esportato.');
                }}
                title="Esporta scenario JSON"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                <FileJson className="w-3.5 h-3.5 text-indigo-600" />
                <span className="hidden sm:inline">Esporta JSON</span>
              </button>

              <button
                type="button"
                onClick={() => headerFileInputRef.current?.click()}
                title="Importa scenario JSON"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-slate-600" />
                <span className="hidden sm:inline">Importa</span>
              </button>
              <input
                ref={headerFileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleHeaderFileChange}
                className="hidden"
                aria-label="Importa JSON dalla barra superiore"
              />

              <button
                type="button"
                onClick={() => {
                  handleExportCSV();
                  if (activeDcf?.valid) {
                    flashHeaderNotice('success', 'CSV proiezioni esportato.');
                  }
                }}
                disabled={!activeDcf?.valid}
                title="Esporta proiezioni CSV"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span className="hidden sm:inline">CSV</span>
                <Download className="w-3 h-3 text-slate-400 hidden sm:inline" />
              </button>

              <button
                type="button"
                onClick={handleResetDefault}
                title="Ripristina parametri predefiniti"
                className="inline-flex items-center justify-center p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                aria-label="Ripristina parametri predefiniti"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {headerNotice && (
          <div
            role="status"
            className={`px-4 sm:px-6 py-1.5 text-xs font-medium border-t ${
              headerNotice.type === 'error'
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
            }`}
          >
            <div className="max-w-[1600px] mx-auto">{headerNotice.text}</div>
          </div>
        )}
      </header>

      {/* Main 2-Column Responsive Workspace */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 py-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Controls & Scenarios */}
          <aside className="lg:col-span-4 xl:col-span-4 lg:sticky lg:top-[76px] lg:max-h-[calc(100vh-92px)] lg:overflow-y-auto dcf-scroll space-y-4 pb-2">
            <ScenarioBar
              presets={PRESETS}
              activePresetId={activePresetId}
              savedScenarios={savedScenarios}
              inputs={inputs}
              activeDcf={activeDcf}
              onSelectPreset={handleSelectPreset}
              onSaveScenario={handleSaveScenario}
              onLoadScenario={handleLoadScenario}
              onDeleteScenario={handleDeleteScenario}
              onExportJSON={handleExportJSON}
              onImportJSON={handleImportJSON}
              onExportCSV={handleExportCSV}
            />

            <InputsPanel
              mode={mode}
              onModeChange={setMode}
              inputs={inputs}
              onUpdateField={handleUpdateField}
              dcf={dcf}
              reverseDcf={reverseDcf}
            />
          </aside>

          {/* Right Column: Analytics, KPIs, Charts, Heatmap & Bridge */}
          <section className="lg:col-span-8 xl:col-span-8 space-y-5 min-w-0">
            <AlertBanners
              mode={mode}
              inputs={inputs}
              dcf={dcf}
              reverseDcf={reverseDcf}
              onDisableSbcDeduction={() => handleUpdateField('deductSBC', false)}
            />

            <KpiCards
              mode={mode}
              inputs={inputs}
              dcf={dcf}
              reverseDcf={reverseDcf}
              activeDcf={activeDcf}
            />

            <CashFlowChart
              mode={mode}
              inputs={inputs}
              activeDcf={activeDcf}
              reverseDcf={reverseDcf}
              onSwitchToDcf={() => setMode('dcf')}
            />

            <SensitivityHeatmap
              matrix={sensitivityMatrix}
              inputs={inputs}
              mode={mode}
              reverseDcf={reverseDcf}
            />

            <EquityBridge
              mode={mode}
              inputs={inputs}
              activeDcf={activeDcf}
              reverseDcf={reverseDcf}
            />
          </section>
        </div>
      </main>

      {/* Compact Footer */}
      <footer className="border-t border-slate-200 bg-white mt-6">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>DCF &amp; Reverse DCF Lab · Calcolo 100% client-side (Modello 2-Stage + Gordon Growth)</span>
          <span className="tabular-nums">
            Ricerca Reverse DCF: [-30%, +60%] · Tolleranza 1e-5 · Solo a scopo educativo/analitico
          </span>
        </div>
      </footer>
    </div>
  );
}
