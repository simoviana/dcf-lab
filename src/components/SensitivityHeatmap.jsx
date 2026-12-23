import { LayoutGrid } from 'lucide-react';
import { formatPercent, formatPerShare, isFiniteNumber } from './formatters.js';

/**
 * Determine background & text color classes for a sensitivity cell
 * based on diffPct = (fairValuePerShare - currentPrice) / currentPrice.
 * Green = Fair Value > Current Price (undervalued by market).
 * Red = Fair Value < Current Price (overvalued by market).
 */
function getCellColorClasses(cell) {
  if (!cell.valid) {
    return 'bg-slate-100 text-slate-400';
  }
  if (!isFiniteNumber(cell.diffPct)) {
    return 'bg-slate-50 text-slate-700';
  }

  const d = cell.diffPct;
  if (d >= 0.35) return 'bg-emerald-600 text-white';
  if (d >= 0.18) return 'bg-emerald-500/85 text-white';
  if (d >= 0.06) return 'bg-emerald-100 text-emerald-900';
  if (d > 0.0) return 'bg-emerald-50 text-emerald-800';
  if (d === 0) return 'bg-slate-100 text-slate-800';
  if (d > -0.06) return 'bg-rose-50 text-rose-800';
  if (d > -0.18) return 'bg-rose-100 text-rose-900';
  if (d > -0.35) return 'bg-rose-500/85 text-white';
  return 'bg-rose-600 text-white';
}

function getSubtextColorClass(cell) {
  if (!cell.valid || !isFiniteNumber(cell.diffPct)) return 'text-slate-400';
  const abs = Math.abs(cell.diffPct);
  if (abs >= 0.18) return 'text-white/90';
  return cell.diffPct > 0 ? 'text-emerald-700' : 'text-rose-700';
}

export default function SensitivityHeatmap({
  matrix,
  inputs,
  mode,
  reverseDcf,
}) {
  const currency = inputs.currency || '$';
  const isReverse = mode === 'reverse';
  const usingImpliedGrowth =
    isReverse &&
    reverseDcf?.valid &&
    !reverseDcf?.outOfRange &&
    isFiniteNumber(reverseDcf?.impliedCagr);

  if (!matrix || !Array.isArray(matrix.rows) || matrix.rows.length === 0) {
    return null;
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <LayoutGrid className="w-4 h-4 text-indigo-600 shrink-0" />
            <h2 className="text-sm font-semibold text-slate-900">
              Matrice di Sensibilità 5×5 (WACC vs Crescita Terminale)
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Fair Value per azione confrontato con il prezzo corrente ({formatPerShare(inputs.currentPrice, currency)})
            {usingImpliedGrowth
              ? ` · CAGR base ${formatPercent(reverseDcf.impliedCagr, { decimals: 2 })} (Reverse DCF)`
              : ` · g1 ${formatPercent(inputs.g1, { decimals: 1 })} / g2 ${formatPercent(inputs.g2, { decimals: 1 })}`}
          </p>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-emerald-500 inline-block" />
            <span>Sottovalutato</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-rose-500 inline-block" />
            <span>Sopravvalutato</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs border-2 border-indigo-600 bg-white inline-block" />
            <span>Base</span>
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-1.5 text-center tabular-nums">
          <thead>
            <tr>
              <th className="p-2 text-left text-[11px] font-semibold text-slate-500 bg-slate-50 rounded-lg border border-slate-200/80 whitespace-nowrap">
                WACC ↓ / g →
              </th>
              {matrix.terminalGrowthValues.map((tg, colIdx) => {
                const isBaseCol = colIdx === 2;
                return (
                  <th
                    key={`tg-${colIdx}`}
                    className={`p-2 text-xs font-semibold rounded-lg border whitespace-nowrap ${
                      isBaseCol
                        ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                        : 'bg-slate-50 text-slate-700 border-slate-200/80'
                    }`}
                  >
                    <div>{formatPercent(tg, { decimals: 2 })}</div>
                    <div className="text-[10px] font-normal text-slate-400">
                      {colIdx === 2
                        ? 'Base'
                        : `${colIdx < 2 ? '' : '+'}${((colIdx - 2) * 0.25).toFixed(2).replace('.', ',')}%`}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {matrix.rows.map((row, rowIdx) => {
              const waccVal = matrix.waccValues[rowIdx];
              const isBaseRow = rowIdx === 2;
              return (
                <tr key={`row-${rowIdx}`}>
                  <th
                    scope="row"
                    className={`p-2 text-left text-xs font-semibold rounded-lg border whitespace-nowrap ${
                      isBaseRow
                        ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                        : 'bg-slate-50 text-slate-700 border-slate-200/80'
                    }`}
                  >
                    <div>{formatPercent(waccVal, { decimals: 2 })}</div>
                    <div className="text-[10px] font-normal text-slate-400">
                      {rowIdx === 2
                        ? 'Base'
                        : `${rowIdx < 2 ? '' : '+'}${((rowIdx - 2) * 0.5).toFixed(1).replace('.', ',')}%`}
                    </div>
                  </th>

                  {row.map((cell, colIdx) => {
                    const colorClasses = getCellColorClasses(cell);
                    const subtextClass = getSubtextColorClass(cell);
                    return (
                      <td
                        key={`cell-${rowIdx}-${colIdx}`}
                        title={
                          cell.valid
                            ? `WACC ${formatPercent(cell.wacc, { decimals: 2 })} | g ${formatPercent(cell.terminalGrowth, { decimals: 2 })} | Fair Value ${formatPerShare(cell.fairValuePerShare, currency)}`
                            : cell.error ||
                              (cell.wacc <= cell.terminalGrowth
                                ? 'WACC deve essere maggiore di g'
                                : 'Parametri non validi')
                        }
                        className={`p-2 rounded-lg transition-transform ${colorClasses} ${
                          cell.isBase
                            ? 'ring-2 ring-indigo-600 ring-offset-1 font-bold shadow-xs'
                            : 'border border-black/5'
                        }`}
                      >
                        {cell.valid ? (
                          <div className="flex flex-col items-center justify-center min-h-[42px]">
                            <span className="text-xs font-bold leading-tight">
                              {formatPerShare(cell.fairValuePerShare, currency)}
                            </span>
                            <span className={`text-[10px] font-medium mt-0.5 leading-tight ${subtextClass}`}>
                              {isFiniteNumber(cell.diffPct)
                                ? formatPercent(cell.diffPct, { decimals: 1, signed: true })
                                : '—'}
                            </span>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center justify-center min-h-[42px]">
                            <span className="text-xs font-semibold text-slate-500">N/A</span>
                            <span className="text-[10px] text-slate-400 mt-0.5">
                              {cell.wacc <= cell.terminalGrowth ? 'WACC ≤ g' : 'Non valido'}
                            </span>
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
