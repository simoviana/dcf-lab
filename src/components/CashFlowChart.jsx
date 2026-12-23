import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, BarChart3 } from 'lucide-react';
import {
  formatAxisMillions,
  formatMillions,
  formatPercent,
  isFiniteNumber,
} from './formatters.js';

function CustomTooltip({ active, payload, currency, tvShareOfEV }) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-lg p-3 text-xs tabular-nums min-w-[210px]">
      <div className="font-semibold text-slate-900 pb-1.5 mb-1.5 border-b border-slate-100 flex items-center justify-between gap-3">
        <span>{item.fullLabel}</span>
        {!item.isTerminal && isFiniteNumber(item.growthRate) && (
          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
            g = {formatPercent(item.growthRate, { decimals: 1 })}
          </span>
        )}
      </div>

      {item.isTerminal ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-600">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" />
              PV Terminal Value
            </span>
            <span className="font-bold text-slate-900">
              {formatMillions(item.pvTerminal, currency)}
            </span>
          </div>
          {isFiniteNumber(item.terminalNominal) && (
            <div className="flex items-center justify-between gap-4 text-slate-500">
              <span>TV Nominale (Anno 10)</span>
              <span className="font-medium text-slate-700">
                {formatMillions(item.terminalNominal, currency)}
              </span>
            </div>
          )}
          {isFiniteNumber(tvShareOfEV) && (
            <div className="flex items-center justify-between gap-4 text-slate-500 pt-1 border-t border-slate-100">
              <span>Peso su Enterprise Value</span>
              <span className="font-semibold text-indigo-700">
                {formatPercent(tvShareOfEV, { decimals: 1 })}
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-600">
              <span className="w-2.5 h-2.5 rounded-xs bg-slate-400 inline-block" />
              FCF Nominale
            </span>
            <span className="font-semibold text-slate-900">
              {formatMillions(item.nominalFcf, currency)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-600">
              <span className="w-2.5 h-2.5 rounded-xs bg-indigo-600 inline-block" />
              FCF Attualizzato (PV)
            </span>
            <span className="font-bold text-indigo-700">
              {formatMillions(item.pvFcf, currency)}
            </span>
          </div>
          {isFiniteNumber(item.discountFactor) && (
            <div className="flex items-center justify-between gap-4 text-slate-400 pt-1 border-t border-slate-100 text-[11px]">
              <span>Fattore di sconto</span>
              <span>{item.discountFactor.toFixed(3)}×</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function CashFlowChart({ mode, inputs, activeDcf, reverseDcf, onSwitchToDcf }) {
  const [includeTV, setIncludeTV] = useState(true);
  const currency = inputs.currency || '$';
  const isReverse = mode === 'reverse';

  const reverseUnavailable = isReverse && (!reverseDcf?.valid || reverseDcf?.outOfRange || !reverseDcf?.dcfResult);
  const canRenderChart = !reverseUnavailable && Boolean(activeDcf?.valid) && Array.isArray(activeDcf?.projections) && activeDcf.projections.length > 0;

  const chartData = useMemo(() => {
    if (!canRenderChart) return [];
    const rows = activeDcf.projections.map((p) => ({
      shortLabel: `A${p.year}`,
      fullLabel: `Anno ${p.year}`,
      nominalFcf: p.fcf,
      pvFcf: p.pv,
      pvTerminal: null,
      growthRate: p.growthRate,
      discountFactor: p.discountFactor,
      isTerminal: false,
    }));

    if (includeTV) {
      rows.push({
        shortLabel: 'TV (PV)',
        fullLabel: 'Terminal Value Attualizzato (PV)',
        nominalFcf: null,
        pvFcf: null,
        pvTerminal: activeDcf.pvTerminalValue,
        terminalNominal: activeDcf.terminalValue,
        isTerminal: true,
      });
    }

    return rows;
  }, [activeDcf, canRenderChart, includeTV]);

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-indigo-600 shrink-0" />
            <h2 className="text-sm font-semibold text-slate-900">
              Proiezione Free Cash Flow (Anni 1–10) &amp; PV Terminal Value
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {isReverse && !reverseUnavailable
              ? `Flussi coerenti con il CAGR implicito di mercato (${formatPercent(reverseDcf.impliedCagr, { decimals: 2 })}) — valori in milioni (${currency}M)`
              : `Confronto tra FCF nominale e valore attuale (PV al WACC ${formatPercent(inputs.wacc, { decimals: 1 })}) — valori in milioni (${currency}M)`}
          </p>
        </div>

        <label className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer select-none hover:bg-slate-100 transition-colors">
          <input
            type="checkbox"
            checked={includeTV}
            onChange={(e) => setIncludeTV(e.target.checked)}
            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <span>Mostra barra TV (PV)</span>
        </label>
      </div>

      {!canRenderChart ? (
        <div className="h-72 rounded-lg border border-dashed border-slate-200 bg-slate-50/70 flex flex-col items-center justify-center p-6 text-center">
          <AlertTriangle className="w-7 h-7 text-amber-500 mb-2" />
          <p className="text-sm font-semibold text-slate-800">
            {reverseUnavailable
              ? 'Proiezione Reverse DCF non disponibile'
              : 'Proiezione DCF non disponibile'}
          </p>
          <p className="text-xs text-slate-500 mt-1 max-w-md">
            {reverseUnavailable
              ? reverseDcf?.error ||
                'Il prezzo di mercato corrente è fuori dall’intervallo di crescita (-30% / +60%) o il FCF base non è positivo.'
              : activeDcf?.error || 'Controlla che WACC sia maggiore della crescita terminale e che i parametri siano validi.'}
          </p>
          {reverseUnavailable && onSwitchToDcf && (
            <button
              type="button"
              onClick={onSwitchToDcf}
              className="mt-3 px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors cursor-pointer"
            >
              Torna alla Modalità DCF
            </button>
          )}
        </div>
      ) : (
        <div className="h-80 w-full tabular-nums">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
              barGap={2}
              barCategoryGap="18%"
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="shortLabel"
                tick={{ fill: '#475569', fontSize: 11 }}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(val) => formatAxisMillions(val, currency)}
                tick={{ fill: '#64748b', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={64}
              />
              <Tooltip
                cursor={{ fill: 'rgba(241, 245, 249, 0.7)' }}
                content={<CustomTooltip currency={currency} tvShareOfEV={activeDcf.tvShareOfEV} />}
              />
              <Legend
                wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                iconType="square"
                iconSize={10}
              />
              <ReferenceLine y={0} stroke="#94a3b8" strokeWidth={1} />
              <Bar
                dataKey="nominalFcf"
                name="FCF Nominale"
                fill="#94a3b8"
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
              />
              <Bar
                dataKey="pvFcf"
                name="FCF Attualizzato (PV)"
                stackId="pv"
                fill="#4f46e5"
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
              />
              {includeTV && (
                <Bar
                  dataKey="pvTerminal"
                  name="TV (PV)"
                  stackId="pv"
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={40}
                />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
