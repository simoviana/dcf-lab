import { AlertCircle, AlertTriangle, Info } from 'lucide-react';
import {
  formatMillions,
  formatPercent,
  formatPerShare,
  isFiniteNumber,
} from './formatters.js';

export default function AlertBanners({
  mode,
  inputs,
  dcf,
  reverseDcf,
  onDisableSbcDeduction,
}) {
  const currency = inputs.currency || '$';
  const fcfBase = isFiniteNumber(dcf?.fcfBase)
    ? dcf.fcfBase
    : inputs.fcf0 - (inputs.deductSBC ? inputs.sbc : 0);

  const showDcfError = !dcf?.valid;
  const showNonPositiveFcf = dcf?.valid && fcfBase <= 0;
  const showReverseOutOfRange =
    Boolean(reverseDcf?.outOfRange) &&
    !(showDcfError && reverseDcf?.bound !== 'non_positive_fcf') &&
    !(showNonPositiveFcf && reverseDcf?.bound === 'non_positive_fcf');

  if (!showDcfError && !showNonPositiveFcf && !showReverseOutOfRange) {
    return null;
  }

  return (
    <div className="space-y-2.5" role="region" aria-label="Avvisi modello">
      {/* Banner 1: Invalid DCF / WACC <= terminalGrowth */}
      {showDcfError && (
        <div
          role="alert"
          className="flex items-start gap-3 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 shadow-2xs"
        >
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1 text-xs leading-relaxed">
            <div className="font-semibold text-rose-950">
              {dcf?.errorCode === 'WACC_LTE_TERMINAL_GROWTH'
                ? 'Parametri non validi: WACC inferiore o uguale alla Crescita Terminale'
                : 'Parametri DCF non validi'}
            </div>
            <p className="mt-0.5 text-rose-800">
              {dcf?.error ||
                'Verifica che il WACC sia strettamente superiore al tasso di crescita terminale (g) e che le azioni diluite siano maggiori di zero.'}
            </p>
            {dcf?.errorCode === 'WACC_LTE_TERMINAL_GROWTH' && (
              <p className="mt-1 text-[11px] font-mono text-rose-700 tabular-nums">
                Attuale: WACC = {formatPercent(inputs.wacc, { decimals: 2 })} ≤ g ={' '}
                {formatPercent(inputs.terminalGrowth, { decimals: 2 })} — la formula di Gordon Growth diverge.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Banner 2: Non-positive FCF_base */}
      {showNonPositiveFcf && (
        <div
          role="alert"
          className="flex flex-wrap items-start justify-between gap-3 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 shadow-2xs"
        >
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <div className="font-semibold">
                FCF Base nullo o negativo ({formatMillions(fcfBase, currency)})
              </div>
              <p className="mt-0.5 text-amber-900">
                {inputs.deductSBC && inputs.fcf0 > 0
                  ? `La deduzione della SBC (${formatMillions(inputs.sbc, currency)}) azzera o rende negativo il FCF Anno 0 (${formatMillions(inputs.fcf0, currency)}). Il Reverse DCF richiede un FCF base strettamente positivo e il Margine di Sicurezza viene mostrato come N/A se il Fair Value ≤ 0.`
                  : 'Con un FCF base ≤ 0 le proiezioni DCF risultano negative o nulle e il Reverse DCF non può calcolare un CAGR implicito.'}
              </p>
            </div>
          </div>

          {inputs.deductSBC && inputs.fcf0 > 0 && onDisableSbcDeduction && (
            <button
              type="button"
              onClick={onDisableSbcDeduction}
              className="px-2.5 py-1.5 text-[11px] font-semibold bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg transition-colors shrink-0 cursor-pointer"
            >
              Escludi deduzione SBC
            </button>
          )}
        </div>
      )}

      {/* Banner 3: Reverse DCF outOfRange */}
      {showReverseOutOfRange && (
        <div
          role="alert"
          className={`flex items-start gap-3 p-3.5 rounded-xl border shadow-2xs ${
            mode === 'reverse'
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : 'bg-slate-100 border-slate-200 text-slate-800'
          }`}
        >
          {mode === 'reverse' ? (
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          ) : (
            <Info className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
          )}
          <div className="min-w-0 flex-1 text-xs leading-relaxed tabular-nums">
            <div className="font-semibold">
              {reverseDcf.bound === 'below_min'
                ? 'Reverse DCF fuori scala: prezzo inferiore al limite minimo (-30% CAGR)'
                : reverseDcf.bound === 'above_max'
                ? 'Reverse DCF fuori scala: prezzo superiore al limite massimo (+60% CAGR)'
                : 'Reverse DCF non calcolabile (FCF base ≤ 0)'}
            </div>
            <p className="mt-0.5 opacity-90">
              {reverseDcf.bound === 'below_min' ? (
                <>
                  Il prezzo corrente ({formatPerShare(reverseDcf.targetPrice, currency)}) è inferiore al Fair Value
                  calcolato con un CAGR del <strong>-30%</strong>
                  {isFiniteNumber(reverseDcf.minPrice)
                    ? ` (${formatPerShare(reverseDcf.minPrice, currency)})`
                    : ''}
                  . Il mercato sta scontando una contrazione più estrema del -30% annuo o un rischio strutturale.
                </>
              ) : reverseDcf.bound === 'above_max' ? (
                <>
                  Il prezzo corrente ({formatPerShare(reverseDcf.targetPrice, currency)}) supera il Fair Value
                  calcolato con un CAGR del <strong>+60%</strong>
                  {isFiniteNumber(reverseDcf.maxPrice)
                    ? ` (${formatPerShare(reverseDcf.maxPrice, currency)})`
                    : ''}
                  . Il mercato sta prezzando una crescita superiore al +60% annuo per 10 anni.
                </>
              ) : (
                reverseDcf.error || 'Il Reverse DCF richiede un Free Cash Flow base positivo.'
              )}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
