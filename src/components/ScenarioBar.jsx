import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  FileJson,
  FileSpreadsheet,
  FolderOpen,
  Save,
  Sparkles,
  Trash2,
  Upload,
  AlertCircle,
} from 'lucide-react';
import { formatPercent, formatPerShare, formatSavedDate } from './formatters.js';

export default function ScenarioBar({
  presets,
  activePresetId,
  savedScenarios,
  inputs,
  activeDcf,
  onSelectPreset,
  onSaveScenario,
  onLoadScenario,
  onDeleteScenario,
  onExportJSON,
  onImportJSON,
  onExportCSV,
}) {
  const [scenarioName, setScenarioName] = useState('');
  const [showSavedList, setShowSavedList] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', text: string }
  const fileInputRef = useRef(null);
  const feedbackTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const flashFeedback = (type, text) => {
    setFeedback({ type, text });
    if (feedbackTimerRef.current) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
    }, 4000);
  };

  const handleSaveSubmit = (e) => {
    e.preventDefault();
    const fallbackName = [inputs.ticker?.trim(), inputs.companyName?.trim()]
      .filter(Boolean)
      .join(' · ') || 'Scenario Personalizzato';
    const finalName = scenarioName.trim() || fallbackName;
    const result = onSaveScenario(finalName, inputs);
    if (result?.ok) {
      setScenarioName('');
      setShowSavedList(true);
      flashFeedback('success', `Scenario "${finalName}" salvato in locale.`);
    } else {
      flashFeedback(
        'error',
        result?.error || 'Impossibile salvare lo scenario: verifica che i parametri siano validi.',
      );
    }
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const result = onImportJSON(content);
      if (result?.ok) {
        flashFeedback('success', `Scenario importato da "${file.name}".`);
      } else {
        flashFeedback('error', result?.error || 'File JSON non valido.');
      }
    };
    reader.onerror = () => {
      flashFeedback('error', 'Impossibile leggere il file selezionato.');
    };
    reader.readAsText(file);
    // Reset so selecting the same file again triggers onChange
    e.target.value = '';
  };

  const handleExportJSONClick = () => {
    onExportJSON();
    flashFeedback('success', 'Scenario esportato in formato JSON.');
  };

  const handleExportCSVClick = () => {
    if (!activeDcf?.valid) {
      flashFeedback('error', 'Impossibile esportare il CSV: verifica che i parametri DCF siano validi.');
      return;
    }
    onExportCSV();
    flashFeedback('success', 'Proiezioni DCF esportate in formato CSV.');
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
      {/* Presets Section */}
      <div className="p-4 border-b border-slate-100">
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
            <span>Preset Rapidi</span>
          </div>
          <span className="text-[11px] text-slate-400">Carica esempio</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2">
          {presets.map((preset) => {
            const isActive = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  onSelectPreset(preset);
                  flashFeedback('success', `Caricato preset "${preset.name}".`);
                }}
                className={`text-left p-2.5 rounded-lg border transition-all cursor-pointer ${
                  isActive
                    ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500/30'
                    : 'border-slate-200 bg-slate-50/60 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-xs font-semibold truncate ${
                      isActive ? 'text-indigo-900' : 'text-slate-800'
                    }`}
                  >
                    {preset.name}
                  </span>
                  <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 shrink-0">
                    {preset.inputs.ticker}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500 line-clamp-2 leading-snug">
                  {preset.description}
                </p>
                <div className="mt-1.5 flex items-center gap-2 text-[10px] text-slate-500 tabular-nums">
                  <span>g1: {formatPercent(preset.inputs.g1, { decimals: 0 })}</span>
                  <span>·</span>
                  <span>WACC: {formatPercent(preset.inputs.wacc, { decimals: 1 })}</span>
                  <span>·</span>
                  <span>{formatPerShare(preset.inputs.currentPrice, preset.inputs.currency)}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Save Scenario + Saved Scenarios Drawer */}
      <div className="p-4 border-b border-slate-100 space-y-3">
        <form onSubmit={handleSaveSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={scenarioName}
            onChange={(e) => setScenarioName(e.target.value)}
            placeholder={`Salva come "${inputs.ticker || 'Scenario'}"...`}
            aria-label="Nome scenario da salvare"
            className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition-colors shrink-0 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Salva</span>
          </button>
        </form>

        <div>
          <button
            type="button"
            onClick={() => setShowSavedList((prev) => !prev)}
            className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <FolderOpen className="w-3.5 h-3.5 text-slate-500" />
              <span>Scenari Salvati</span>
              <span className="inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-slate-200 text-slate-700 tabular-nums">
                {savedScenarios.length}
              </span>
            </span>
            {showSavedList ? (
              <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>

          {showSavedList && (
            <div className="mt-2 space-y-1.5 max-h-48 overflow-y-auto dcf-scroll pr-0.5">
              {savedScenarios.length === 0 ? (
                <p className="text-[11px] text-slate-400 text-center py-3 bg-slate-50/70 rounded-lg border border-dashed border-slate-200">
                  Nessuno scenario salvato in localStorage.
                </p>
              ) : (
                savedScenarios.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-slate-200 bg-white hover:border-indigo-300 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onLoadScenario(item);
                        flashFeedback('success', `Caricato scenario "${item.name}".`);
                      }}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        <Bookmark className="w-3 h-3 text-indigo-500 shrink-0" />
                        <span className="text-xs font-medium text-slate-800 truncate">
                          {item.name}
                        </span>
                        {item.ticker && (
                          <span className="text-[10px] font-mono px-1 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                            {item.ticker}
                          </span>
                        )}
                      </div>
                      {item.savedAt && (
                        <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                          Salvato il {formatSavedDate(item.savedAt)}
                        </div>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onDeleteScenario(item.id);
                        flashFeedback('success', `Scenario "${item.name}" eliminato.`);
                      }}
                      title="Elimina scenario"
                      aria-label={`Elimina scenario ${item.name}`}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Import / Export Actions */}
      <div className="p-3 bg-slate-50/70">
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={handleExportJSONClick}
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg shadow-2xs transition-colors cursor-pointer"
            title="Esporta parametri in JSON"
          >
            <FileJson className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span className="truncate">JSON</span>
            <Download className="w-3 h-3 text-slate-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={handleImportClick}
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg shadow-2xs transition-colors cursor-pointer"
            title="Importa scenario da file JSON"
          >
            <Upload className="w-3.5 h-3.5 text-slate-600 shrink-0" />
            <span className="truncate">Importa</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSVClick}
            disabled={!activeDcf?.valid}
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg shadow-2xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            title="Esporta proiezioni e Ponte Equity in CSV"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span className="truncate">CSV</span>
            <Download className="w-3 h-3 text-slate-400 shrink-0" />
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Importa file JSON scenario"
        />

        {feedback && (
          <div
            role="status"
            className={`mt-2.5 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border ${
              feedback.type === 'error'
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
            }`}
          >
            {feedback.type === 'error' ? (
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Check className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="leading-snug">{feedback.text}</span>
          </div>
        )}
      </div>
    </div>
  );
}
