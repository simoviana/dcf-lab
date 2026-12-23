import {
  Activity,
  AlertTriangle,
  PieChart,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  formatMillions,
  formatPercent,
  formatPerShare,
  isFiniteNumber,
} from './formatters.js';

export default function KpiCards({ mode, inputs, dcf, reverseDcf, activeDcf }) {
  const currency = inputs.currency || '$';
  const isReverse = mode === 'reverse';

  // KPI 1: Fair Value per Azione
  const dcfValid = Boolean(dcf?.valid);
  const reverseSolved = Boolean(
    reverseDcf?.valid && !reverseDcf?.outOfRange && isFiniteNumber(reverseDcf?.impliedCagr),
  );

  const primaryFairValue = isReverse
    ? reverseSolved
      ? reverseDcf.calculatedPrice
      : null
    : dcfValid
    ? dcf.fairValuePerShare
    : null;

  const upsidePct = dcfValid && isFiniteNumber(dcf?.upsidePct) ? dcf.upsidePct : null;

  // KPI 2: Margine di Sicurezza (always grounded in direct DCF vs currentPrice)
  const mos = dcfValid && isFiniteNumber(dcf?.marginOfSafety) ? dcf.marginOfSafety : null;
  const mosPositive = mos !== null && mos > 0;
  const mosNegative = mos !== null && mos < 0;

  // KPI 3: % Valore dal Terminal Value (from active model, fallback to dcf)
  const tvSource = activeDcf?.valid ? activeDcf : dcf;
  const tvShare = tvSource?.valid && isFiniteNumber(tvSource?.tvShareOfEV) ? tvSource.tvShareOfEV : null;
  const tvHighWarning = tvShare !== null && tvShare > 0.75;
  const tvBarWidth = tvShare !== null ? Math.min(100, Math.max(0, tvShare * 100)) : 0;

  // KPI 4: CAGR Implicito (Reverse DCF)
  const impliedCagr = reverseSolved ? reverseDcf.impliedCagr : null;
  const isOutOfRange = Boolean(reverseDcf?.outOfRange);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
      {/* KPI 1: Fair Value per Azione */}
      <div
        className={`bg-white border rounded-xl p-4 shadow-xs flex flex-col justify-between transition-all ${
          !isReverse ? 'border-indigo-200 ring-1 ring-indigo-500/10' : 'border-slate-200'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {isReverse ? 'Fair Value Implicito' : 'Fair Value / Azione'}
            </p>
            <div className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums tracking-tight">
              {primaryFairValue !== null ? formatPerShare(primaryFairValue, currency) : 'N/A'}
            </div>
          </div>
          <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600 shrink-0">
            <Scale className="w-4 h-4" />
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs tabular-nums">
          {isReverse ? (
            <>
              <span className="text-slate-500 truncate">
                DCF diretto:{' '}
                <strong className="text-slate-800">
                  {dcfValid ? formatPerShare(dcf.fairValuePerShare, currency) : 'N/A'}
                </strong>
              </span>
              {reverseSolved ? (
                <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-semibold shrink-0">
                  = Mercato
                </span>
              ) : (
                <span className="text-[10px] text-amber-600 font-medium shrink-0">
                  Non allineato
                </span>
              )}
            </>
          ) : (
            <>
              <span className="text-slate-500 truncate">
                Prezzo: <strong className="text-slate-700">{formatPerShare(inputs.currentPrice, currency)}</strong>
              </span>
              {upsidePct !== null ? (
                <span
                  className={`inline-flex items-center gap-0.5 font-semibold shrink-0 ${
                    upsidePct >= 0 ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {upsidePct >= 0 ? (
                    <TrendingUp className="w-3.5 h-3.5" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5" />
                  )}
                  {formatPercent(upsidePct, { decimals: 1, signed: true })}
                </span>
              ) : (
                <span className="text-slate-400">N/A</span>
              )}
            </>
          )}
        </div>
      </div>

      {/* KPI 2: Margine di Sicurezza */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-col justify-between">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Margine di Sicurezza
            </p>
            <div
              className={`mt-1.5 text-2xl font-bold tabular-nums tracking-tight ${
                mos === null
                  ? 'text-slate-400'
                  : mosPositive
                  ? 'text-emerald-600'
                  : mosNegative
                  ? 'text-rose-600'
                  : 'text-slate-900'
              }`}
            >
              {mos !== null ? formatPercent(mos, { decimals: 1, signed: true }) : 'N/A'}
            </div>
          </div>
          <div
            className={`p-2 rounded-lg shrink-0 ${
              mos === null
                ? 'bg-slate-100 text-slate-400'
                : mosPositive
                ? 'bg-emerald-50 text-emerald-600'
                : 'bg-rose-50 text-rose-600'
            }`}
          >
            {mosPositive ? (
              <ShieldCheck className="w-4 h-4" />
            ) : (
              <ShieldAlert className="w-4 h-4" />
            )}
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-500 truncate">(FV − Prezzo) / FV</span>
          {mos === null ? (
            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-semibold shrink-0">
              FV ≤ 0 o N/D
            </span>
          ) : mosPositive ? (
            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-semibold shrink-0">
              Sottovalutato
            </span>
          ) : mosNegative ? (
            <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-semibold shrink-0">
              Sopravvalutato
            </span>
          ) : (
            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold shrink-0">
              Fair Value
            </span>
          )}
        </div>
      </div>

      {/* KPI 3: % Valore dal Terminal Value */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-col justify-between">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              % Valore da Terminal Value
            </p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900 tabular-nums tracking-tight">
                {tvShare !== null ? formatPercent(tvShare, { decimals: 1 }) : 'N/A'}
              </span>
              {tvHighWarning && (
                <span
                  title="Oltre il 75% dell'Enterprise Value dipende dal Terminal Value"
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-semibold"
                >
                  <AlertTriangle className="w-2.5 h-2.5" />
                  <span>&gt;75%</span>
                </span>
              )}
            </div>
          </div>
          <div
            className={`p-2 rounded-lg shrink-0 ${
              tvHighWarning ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-600'
            }`}
          >
            <PieChart className="w-4 h-4" />
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-slate-100 space-y-1.5">
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                tvHighWarning ? 'bg-amber-500' : 'bg-indigo-500'
              }`}
              style={{ width: `${tvBarWidth}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
            <span>PV TV / EV</span>
            <span className="font-medium text-slate-700">
              {tvSource?.valid ? formatMillions(tvSource.pvTerminalValue, currency, { compact: true }) : 'N/A'}
            </span>
          </div>
        </div>
      </div>

      {/* KPI 4: CAGR Implicito (Reverse DCF) */}
      <div
        className={`bg-white border rounded-xl p-4 shadow-xs flex flex-col justify-between transition-all ${
          isReverse ? 'border-indigo-400 ring-2 ring-indigo-500/15' : 'border-slate-200'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              CAGR Implicito (10Y)
            </p>
            <div className="mt-1.5">
              {impliedCagr !== null ? (
                <span className="text-2xl font-bold text-indigo-700 tabular-nums tracking-tight">
                  {formatPercent(impliedCagr, { decimals: 2 })}
                </span>
              ) : isOutOfRange ? (
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {reverseDcf.bound === 'non_positive_fcf'
                      ? 'FCF base ≤ 0'
                      : 'Fuori scala (-30% / +60%)'}
                  </span>
                </span>
              ) : (
                <span className="text-2xl font-bold text-slate-400 tabular-nums">N/A</span>
              )}
            </div>
          </div>
          <div
            className={`p-2 rounded-lg shrink-0 ${
              isReverse ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {isReverse ? <Target className="w-4 h-4" /> : <Activity className="w-4 h-4" />}
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs tabular-nums">
          {impliedCagr !== null ? (
            <>
              <span className="text-slate-500 truncate">
                Stima DCF: {formatPercent(inputs.g1, { decimals: 1 })} / {formatPercent(inputs.g2, { decimals: 1 })}
              </span>
              <span className="text-[10px] font-semibold text-indigo-600 shrink-0">
                {reverseDcf.iterations} iter.
              </span>
            </>
          ) : reverseDcf?.bound === 'below_min' ? (
            <span className="text-[11px] text-amber-700 font-medium">
              CAGR richiesto &lt; -30%
            </span>
          ) : reverseDcf?.bound === 'above_max' ? (
            <span className="text-[11px] text-amber-700 font-medium">
              CAGR richiesto &gt; +60%
            </span>
          ) : (
            <span className="text-[11px] text-slate-400">Reverse DCF non risolvibile</span>
          )}
        </div>
      </div>
    </div>
  );
}
