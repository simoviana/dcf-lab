import { useState } from 'react';
import { ChevronDown, ChevronUp, Layers } from 'lucide-react';
import {
  formatMillions,
  formatPercent,
  formatPerShare,
  formatShares,
  isFiniteNumber,
} from './formatters.js';

export default function EquityBridge({ mode, inputs, activeDcf, reverseDcf }) {
  const [showProjectionsTable, setShowProjectionsTable] = useState(false);
  const currency = inputs.currency || '$';
  const isReverse = mode === 'reverse';

  const reverseUnavailable =
    isReverse && (!reverseDcf?.valid || reverseDcf?.outOfRange || !reverseDcf?.dcfResult);
  const isValid = !reverseUnavailable && Boolean(activeDcf?.valid);

  const rows = isValid
    ? [
        {
          operator: '',
          label: 'Somma PV FCF (Anni 1–10)',
          value: formatMillions(activeDcf.sumPvFcf, currency),
          detail:
            isFiniteNumber(activeDcf.tvShareOfEV)
              ? `${formatPercent(1 - activeDcf.tvShareOfEV, { decimals: 1 })} EV`
              : null,
          emphasis: 'normal',
        },
        {
          operator: '+',
          label: 'PV Terminal Value (Gordon Growth)',
          value: formatMillions(activeDcf.pvTerminalValue, currency),
          detail: isFiniteNumber(activeDcf.tvShareOfEV)
            ? `${formatPercent(activeDcf.tvShareOfEV, { decimals: 1 })} EV`
            : null,
          emphasis: 'normal',
        },
        {
          operator: '=',
          label: 'Enterprise Value (EV)',
          value: formatMillions(activeDcf.enterpriseValue, currency),
          detail: null,
          emphasis: 'subtotal',
        },
        {
          operator: '+',
          label: 'Liquidità ed Equivalenti (Cash)',
          value: formatMillions(inputs.cash, currency),
          detail: null,
          emphasis: 'positive',
        },
        {
          operator: '−',
          label: 'Debito Totale',
          value: formatMillions(inputs.totalDebt, currency),
          detail: `Net Cash: ${formatMillions(activeDcf.netCash, currency, { signed: true })}`,
          emphasis: 'negative',
        },
        {
          operator: '=',
          label: 'Equity Value',
          value: formatMillions(activeDcf.equityValue, currency),
          detail: null,
          emphasis: 'subtotal',
        },
        {
          operator: '÷',
          label: 'Azioni Diluite',
          value: formatShares(inputs.dilutedShares),
          detail: null,
          emphasis: 'normal',
        },
        {
          operator: '=',
          label: isReverse ? 'Fair Value Implicito / Azione' : 'Fair Value / Azione',
          value: formatPerShare(activeDcf.fairValuePerShare, currency),
          detail: isReverse
            ? `Target mercato: ${formatPerShare(inputs.currentPrice, currency)}`
            : isFiniteNumber(activeDcf.upsidePct)
            ? `${formatPercent(activeDcf.upsidePct, { decimals: 1, signed: true })} vs prezzo`
            : null,
          emphasis: 'final',
        },
      ]
    : [];

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-indigo-600 shrink-0" />
            <h2 className="text-sm font-semibold text-slate-900">
              Ponte Equity (Enterprise Value → Fair Value)
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {isReverse && isValid
              ? `Riconciliazione al CAGR implicito (${formatPercent(reverseDcf.impliedCagr, { decimals: 2 })}) con FCF base ${formatMillions(activeDcf.fcfBase, currency)}`
              : `Riconciliazione DCF completa con FCF base ${formatMillions(
                  isFiniteNumber(activeDcf?.fcfBase)
                    ? activeDcf.fcfBase
                    : inputs.fcf0 - (inputs.deductSBC ? inputs.sbc : 0),
                  currency,
                )}`}
          </p>
        </div>

        {isValid && Array.isArray(activeDcf.projections) && activeDcf.projections.length > 0 && (
          <button
            type="button"
            onClick={() => setShowProjectionsTable((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <span>{showProjectionsTable ? 'Nascondi tabella 10 anni' : 'Dettaglio anni 1–10'}</span>
            {showProjectionsTable ? (
              <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>
        )}
      </div>

      {!isValid ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500">
          {reverseUnavailable
            ? 'Ponte Equity Reverse DCF non disponibile finché il CAGR implicito è fuori scala o non calcolabile.'
            : activeDcf?.error || 'Ponte Equity non calcolabile con i parametri correnti.'}
        </div>
      ) : (
        <>
          <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-lg overflow-hidden tabular-nums">
            {rows.map((row, idx) => {
              const rowBg =
                row.emphasis === 'final'
                  ? 'bg-indigo-50/80 text-indigo-950'
                  : row.emphasis === 'subtotal'
                  ? 'bg-slate-50/90 text-slate-900'
                  : 'bg-white text-slate-700';

              return (
                <div
                  key={`bridge-${idx}`}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs ${rowBg}`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-5 h-5 inline-flex items-center justify-center rounded font-mono text-xs font-bold shrink-0 ${
                        row.emphasis === 'final'
                          ? 'bg-indigo-600 text-white'
                          : row.emphasis === 'subtotal'
                          ? 'bg-slate-200 text-slate-800'
                          : row.emphasis === 'positive'
                          ? 'bg-emerald-50 text-emerald-700'
                          : row.emphasis === 'negative'
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {row.operator || '•'}
                    </span>
                    <span
                      className={`truncate ${
                        row.emphasis === 'final' || row.emphasis === 'subtotal'
                          ? 'font-semibold'
                          : 'font-medium'
                      }`}
                    >
                      {row.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {row.detail && (
                      <span className="hidden sm:inline text-[11px] text-slate-500">
                        {row.detail}
                      </span>
                    )}
                    <span
                      className={`font-semibold text-right min-w-[96px] ${
                        row.emphasis === 'final'
                          ? 'text-sm font-bold text-indigo-700'
                          : row.emphasis === 'subtotal'
                          ? 'text-slate-900'
                          : 'text-slate-800'
                      }`}
                    >
                      {row.value}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {showProjectionsTable && (
            <div className="mt-4 overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs tabular-nums">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3 text-left font-semibold">Anno</th>
                    <th className="py-2 px-3 text-right font-semibold">Crescita (g)</th>
                    <th className="py-2 px-3 text-right font-semibold">FCF Nominale</th>
                    <th className="py-2 px-3 text-right font-semibold">Fattore Sconto</th>
                    <th className="py-2 px-3 text-right font-semibold">FCF Attualizzato (PV)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeDcf.projections.map((p) => (
                    <tr key={p.year} className="hover:bg-slate-50/70">
                      <td className="py-1.5 px-3 font-medium text-slate-800">Anno {p.year}</td>
                      <td className="py-1.5 px-3 text-right text-slate-600">
                        {formatPercent(p.growthRate, { decimals: 2 })}
                      </td>
                      <td className="py-1.5 px-3 text-right text-slate-800">
                        {formatMillions(p.fcf, currency)}
                      </td>
                      <td className="py-1.5 px-3 text-right text-slate-500">
                        {p.discountFactor.toFixed(3)}×
                      </td>
                      <td className="py-1.5 px-3 text-right font-semibold text-indigo-700">
                        {formatMillions(p.pv, currency)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-emerald-50/60 font-semibold border-t border-slate-200">
                    <td className="py-2 px-3 text-emerald-900">Terminal Value</td>
                    <td className="py-2 px-3 text-right text-emerald-700">
                      g = {formatPercent(inputs.terminalGrowth, { decimals: 2 })}
                    </td>
                    <td className="py-2 px-3 text-right text-emerald-900">
                      {formatMillions(activeDcf.terminalValue, currency)}
                    </td>
                    <td className="py-2 px-3 text-right text-emerald-700">
                      {Math.pow(1 + inputs.wacc, 10).toFixed(3)}×
                    </td>
                    <td className="py-2 px-3 text-right text-emerald-800">
                      {formatMillions(activeDcf.pvTerminalValue, currency)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
