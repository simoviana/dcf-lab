import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calculator,
  Lock,
  SlidersHorizontal,
  Target,
} from 'lucide-react';
import { formatMillions, formatPercent, isFiniteNumber } from './formatters.js';

function roundClean(num, decimals = 6) {
  const factor = 10 ** decimals;
  return Math.round(num * factor) / factor;
}

/**
 * Synchronized numeric input + range slider field.
 * Handles percentage conversion (display * 100, state decimal) cleanly without
 * fighting the user while typing intermediate strings like "-" or "9.".
 */
function NumberSliderField({
  id,
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  isPercent = false,
  prefix = '',
  suffix = '',
  disabled = false,
  badge = null,
  helperText = null,
  hasError = false,
  highlight = false,
  dynamicMax = false,
}) {
  const displayValue = isFiniteNumber(value)
    ? roundClean(isPercent ? value * 100 : value, isPercent ? 2 : 2)
    : 0;

  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState(String(displayValue));

  useEffect(() => {
    if (!isFocused) {
      setDraft(String(displayValue));
    }
  }, [displayValue, isFocused]);

  const effectiveMin =
    dynamicMax && displayValue < min
      ? Math.floor((displayValue * 1.2) / step) * step
      : min;
  const effectiveMax =
    dynamicMax && displayValue > max
      ? Math.ceil((displayValue * 1.4) / step) * step
      : max;
  const clampedSliderVal = Math.min(effectiveMax, Math.max(effectiveMin, displayValue));

  const handleInputChange = (e) => {
    const raw = e.target.value;
    setDraft(raw);
    const normalized = raw.replace(',', '.').trim();
    if (normalized === '' || normalized === '-' || normalized === '.' || normalized === '-.') {
      return;
    }
    const parsed = Number(normalized);
    if (Number.isFinite(parsed)) {
      const nextStateVal = isPercent ? roundClean(parsed / 100, 6) : roundClean(parsed, 4);
      onChange(nextStateVal);
    }
  };

  const handleBlur = () => {
    setIsFocused(false);
    setDraft(String(displayValue));
  };

  const handleSliderChange = (e) => {
    const parsed = Number(e.target.value);
    if (Number.isFinite(parsed)) {
      const nextStateVal = isPercent ? roundClean(parsed / 100, 6) : roundClean(parsed, 4);
      onChange(nextStateVal);
      setDraft(String(parsed));
    }
  };

  return (
    <div
      className={`rounded-lg p-2.5 transition-colors border ${
        hasError
          ? 'bg-rose-50/70 border-rose-300'
          : highlight
          ? 'bg-indigo-50/60 border-indigo-200'
          : disabled
          ? 'bg-slate-50/80 border-slate-200/80'
          : 'bg-white border-transparent hover:bg-slate-50/60'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <label
          htmlFor={id}
          className={`text-xs font-medium flex items-center gap-1.5 ${
            disabled ? 'text-slate-400' : hasError ? 'text-rose-800' : 'text-slate-700'
          }`}
        >
          <span>{label}</span>
          {badge}
        </label>

        <div
          className={`flex items-center rounded-md border bg-white px-2 py-1 text-xs tabular-nums transition-colors ${
            disabled
              ? 'border-slate-200 bg-slate-100 text-slate-400'
              : hasError
              ? 'border-rose-400 text-rose-900 focus-within:ring-2 focus-within:ring-rose-500/20'
              : 'border-slate-200 text-slate-900 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/15'
          }`}
        >
          {prefix && <span className="text-slate-400 mr-1 select-none">{prefix}</span>}
          <input
            id={id}
            type="text"
            inputMode="decimal"
            disabled={disabled}
            value={isFocused ? draft : String(displayValue)}
            onFocus={() => {
              setIsFocused(true);
              setDraft(String(displayValue));
            }}
            onChange={handleInputChange}
            onBlur={handleBlur}
            className="w-20 text-right font-semibold bg-transparent focus:outline-none tabular-nums disabled:cursor-not-allowed"
          />
          {suffix && <span className="text-slate-400 ml-1 select-none">{suffix}</span>}
        </div>
      </div>

      <input
        type="range"
        min={effectiveMin}
        max={effectiveMax}
        step={step}
        value={clampedSliderVal}
        disabled={disabled}
        onChange={handleSliderChange}
        aria-label={`${label} slider`}
        className="w-full dcf-slider"
      />

      <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400 tabular-nums">
        <span>
          {prefix}
          {effectiveMin}
          {suffix}
        </span>
        {helperText ? (
          <span className={`text-[10px] ${hasError ? 'text-rose-600 font-medium' : 'text-slate-500'}`}>
            {helperText}
          </span>
        ) : null}
        <span>
          {prefix}
          {effectiveMax}
          {suffix}
        </span>
      </div>
    </div>
  );
}

export default function InputsPanel({
  mode,
  onModeChange,
  inputs,
  onUpdateField,
  dcf,
  reverseDcf,
}) {
  const currency = inputs.currency || '$';
  const fcfBase = isFiniteNumber(dcf?.fcfBase)
    ? dcf.fcfBase
    : inputs.fcf0 - (inputs.deductSBC ? inputs.sbc : 0);
  const netCash = inputs.cash - inputs.totalDebt;
  const isReverse = mode === 'reverse';
  const waccInvalid = inputs.wacc <= inputs.terminalGrowth;
  const sharesInvalid = inputs.dilutedShares <= 0;
  const fcfNonPositive = fcfBase <= 0;

  const reverseBadgeText =
    reverseDcf?.valid && !reverseDcf?.outOfRange && isFiniteNumber(reverseDcf?.impliedCagr)
      ? `Implicito: ${formatPercent(reverseDcf.impliedCagr, { decimals: 2 })}`
      : 'Calcolato dal mercato';

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
      {/* Mode Segmented Control */}
      <div className="p-4 border-b border-slate-100 bg-slate-50/60">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
          Modalità di Analisi
        </div>
        <div
          role="tablist"
          aria-label="Modalità di calcolo"
          className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-lg"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!isReverse}
            onClick={() => onModeChange('dcf')}
            className={`flex items-center justify-center gap-1.5 py-2 px-2.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
              !isReverse
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calculator className="w-3.5 h-3.5 shrink-0" />
            <span>Modalità DCF</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={isReverse}
            onClick={() => onModeChange('reverse')}
            className={`flex items-center justify-center gap-1.5 py-2 px-2.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
              isReverse
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Target className="w-3.5 h-3.5 shrink-0" />
            <span>Modalità Reverse DCF</span>
          </button>
        </div>

        <p className="mt-2 text-[11px] text-slate-500 leading-relaxed">
          {isReverse
            ? 'Calcola il CAGR uniforme sui 10 anni implicito nel prezzo di mercato corrente.'
            : 'Stima il Fair Value intrinseco attualizzando i Free Cash Flow futuri al WACC.'}
        </p>
      </div>

      {/* Company Identity */}
      <div className="p-4 border-b border-slate-100">
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
          <Building2 className="w-3.5 h-3.5 text-slate-400" />
          <span>Identità Titolo</span>
        </div>

        <div className="grid grid-cols-12 gap-2">
          <div className="col-span-4">
            <label htmlFor="input-ticker" className="block text-[11px] font-medium text-slate-600 mb-1">
              Ticker
            </label>
            <input
              id="input-ticker"
              type="text"
              maxLength={12}
              value={inputs.ticker || ''}
              onChange={(e) => onUpdateField('ticker', e.target.value.toUpperCase())}
              placeholder="AAPL"
              className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold uppercase bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
            />
          </div>

          <div className="col-span-6">
            <label htmlFor="input-company" className="block text-[11px] font-medium text-slate-600 mb-1">
              Nome Azienda
            </label>
            <input
              id="input-company"
              type="text"
              value={inputs.companyName || ''}
              onChange={(e) => onUpdateField('companyName', e.target.value)}
              placeholder="Es. Quality Compounder"
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
            />
          </div>

          <div className="col-span-2">
            <span className="block text-[11px] font-medium text-slate-600 mb-1">Valuta</span>
            <button
              type="button"
              onClick={() => onUpdateField('currency', currency === '$' ? '€' : '$')}
              title="Cambia valuta ($ / €)"
              className="w-full py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg text-slate-800 transition-colors cursor-pointer"
            >
              {currency}
            </button>
          </div>
        </div>
      </div>

      {/* Section 1: FCF & SBC */}
      <div className="p-4 border-b border-slate-100 space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
          <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
          <span>Flussi di Cassa &amp; SBC</span>
        </div>

        <NumberSliderField
          id="input-fcf0"
          label="FCF Anno 0"
          value={inputs.fcf0}
          onChange={(v) => onUpdateField('fcf0', v)}
          min={-2000}
          max={25000}
          step={50}
          prefix={currency}
          suffix="M"
          dynamicMax
        />

        <NumberSliderField
          id="input-sbc"
          label="Stock-Based Compensation (SBC)"
          value={inputs.sbc}
          onChange={(v) => onUpdateField('sbc', Math.max(0, v))}
          min={0}
          max={5000}
          step={10}
          prefix={currency}
          suffix="M"
          dynamicMax
        />

        {/* SBC Deduction Toggle + FCF_base display */}
        <div
          className={`mt-2 p-3 rounded-lg border transition-colors ${
            fcfNonPositive
              ? 'bg-amber-50 border-amber-300'
              : inputs.deductSBC
              ? 'bg-indigo-50/50 border-indigo-200'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <label
                htmlFor="toggle-deduct-sbc"
                className="text-xs font-semibold text-slate-800 cursor-pointer block"
              >
                Deduci SBC dal FCF
              </label>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {inputs.deductSBC
                  ? 'Tratta la Stock-Based Compensation come costo cash reale.'
                  : 'Usa il Free Cash Flow riportato senza rettifica SBC.'}
              </p>
            </div>

            <button
              id="toggle-deduct-sbc"
              type="button"
              role="switch"
              aria-checked={Boolean(inputs.deductSBC)}
              onClick={() => onUpdateField('deductSBC', !inputs.deductSBC)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500/30 ${
                inputs.deductSBC ? 'bg-indigo-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                  inputs.deductSBC ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div
            className={`mt-2.5 pt-2 border-t flex items-center justify-between gap-2 text-xs tabular-nums ${
              fcfNonPositive ? 'border-amber-200 text-rose-700' : 'border-slate-200/80 text-slate-700'
            }`}
          >
            <span className="font-mono text-[11px] flex items-center gap-1">
              {fcfNonPositive && <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
              {inputs.deductSBC ? 'FCF_base = FCF_0 - SBC' : 'FCF_base = FCF_0'}
            </span>
            <span
              className={`font-bold px-2 py-0.5 rounded-md ${
                fcfNonPositive
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-white border border-slate-200 text-slate-900'
              }`}
            >
              {formatMillions(fcfBase, currency)}
            </span>
          </div>
        </div>
      </div>

      {/* Section 2: Growth & Discounting */}
      <div className="p-4 border-b border-slate-100 space-y-2">
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Crescita &amp; Sconto
          </span>
          {isReverse && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded-full bg-indigo-100 text-indigo-700">
              <Lock className="w-2.5 h-2.5" />
              <span>g1, g2 da Reverse DCF</span>
            </span>
          )}
        </div>

        {isReverse && (
          <div className="px-2.5 py-2 rounded-lg bg-indigo-50/70 border border-indigo-200/80 text-[11px] text-indigo-800 flex items-center justify-between gap-2">
            <span>Calcolato dal mercato (Reverse DCF): g1 = g2</span>
            <span className="font-semibold tabular-nums shrink-0">{reverseBadgeText}</span>
          </div>
        )}

        <NumberSliderField
          id="input-g1"
          label="Crescita Anni 1–5 (g1)"
          value={inputs.g1}
          onChange={(v) => onUpdateField('g1', v)}
          min={-30}
          max={60}
          step={0.5}
          isPercent
          suffix="%"
          disabled={isReverse}
          badge={
            isReverse ? (
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">
                Override mercato
              </span>
            ) : null
          }
        />

        <NumberSliderField
          id="input-g2"
          label="Crescita Anni 6–10 (g2)"
          value={inputs.g2}
          onChange={(v) => onUpdateField('g2', v)}
          min={-30}
          max={60}
          step={0.5}
          isPercent
          suffix="%"
          disabled={isReverse}
          badge={
            isReverse ? (
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">
                Override mercato
              </span>
            ) : null
          }
        />

        <NumberSliderField
          id="input-wacc"
          label="WACC (Tasso di Sconto)"
          value={inputs.wacc}
          onChange={(v) => onUpdateField('wacc', v)}
          min={1}
          max={22}
          step={0.25}
          isPercent
          suffix="%"
          hasError={waccInvalid}
          helperText={waccInvalid ? 'Deve superare g terminale' : null}
        />

        <NumberSliderField
          id="input-terminal-growth"
          label="Crescita Terminale (g)"
          value={inputs.terminalGrowth}
          onChange={(v) => onUpdateField('terminalGrowth', v)}
          min={-2}
          max={10}
          step={0.25}
          isPercent
          suffix="%"
          hasError={waccInvalid}
          helperText={waccInvalid ? 'WACC ≤ g non valido' : 'Gordon Growth'}
        />
      </div>

      {/* Section 3: Balance Sheet & Market Price */}
      <div className="p-4 space-y-2">
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Stato Patrimoniale &amp; Mercato
          </span>
          <span
            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full tabular-nums ${
              netCash >= 0
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-rose-50 text-rose-700 border border-rose-200'
            }`}
          >
            Net Cash: {formatMillions(netCash, currency, { signed: true })}
          </span>
        </div>

        <NumberSliderField
          id="input-cash"
          label="Liquidità (Cash)"
          value={inputs.cash}
          onChange={(v) => onUpdateField('cash', Math.max(0, v))}
          min={0}
          max={50000}
          step={100}
          prefix={currency}
          suffix="M"
          dynamicMax
        />

        <NumberSliderField
          id="input-debt"
          label="Debito Totale"
          value={inputs.totalDebt}
          onChange={(v) => onUpdateField('totalDebt', Math.max(0, v))}
          min={0}
          max={50000}
          step={100}
          prefix={currency}
          suffix="M"
          dynamicMax
        />

        <NumberSliderField
          id="input-shares"
          label="Azioni Diluite"
          value={inputs.dilutedShares}
          onChange={(v) => onUpdateField('dilutedShares', v)}
          min={1}
          max={2000}
          step={1}
          suffix="M"
          hasError={sharesInvalid}
          helperText={sharesInvalid ? 'Deve essere > 0' : null}
          dynamicMax
        />

        <NumberSliderField
          id="input-price"
          label="Prezzo Corrente"
          value={inputs.currentPrice}
          onChange={(v) => onUpdateField('currentPrice', Math.max(0, v))}
          min={1}
          max={1000}
          step={1}
          prefix={currency}
          highlight={isReverse}
          badge={
            isReverse ? (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700">
                Target
              </span>
            ) : null
          }
          dynamicMax
        />
      </div>
    </div>
  );
}
