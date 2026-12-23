/**
 * Motore matematico deterministico per DCF a 2 stadi (10 anni),
 * analisi di sensibilità 5x5 (WACC vs Terminal Growth) e Reverse DCF (bisezione).
 *
 * Convenzioni di unità:
 * - Tassi in forma decimale (es. 0.09 = 9%, 0.03 = 3%, -0.30 = -30%)
 * - Grandezze monetarie (fcf0, sbc, cash, totalDebt) in milioni ($M)
 * - Azioni diluite (dilutedShares) in milioni (M)
 * - Prezzi per azione (currentPrice, fairValuePerShare) in valuta per azione ($)
 */

const PROJECTION_YEARS = 10;
const STAGE1_YEARS = 5;

const WACC_DELTAS = [-0.01, -0.005, 0, 0.005, 0.01];
const TERMINAL_GROWTH_DELTAS = [-0.005, -0.0025, 0, 0.0025, 0.005];

const DEFAULT_REVERSE_OPTIONS = {
  minRate: -0.30,
  maxRate: 0.60,
  maxIterations: 100,
  tolerance: 1e-5,
};

function roundRate(value) {
  return Math.round(value * 1e10) / 1e10;
}

function buildInvalidDCFResult({
  error,
  errorCode,
  fcfBase = null,
  projections = [],
  netCash = null,
}) {
  return {
    valid: false,
    error,
    errorCode,
    fcfBase,
    projections,
    sumPvFcf: null,
    terminalValue: null,
    pvTerminalValue: null,
    enterpriseValue: null,
    netCash,
    equityValue: null,
    fairValuePerShare: null,
    marginOfSafety: null,
    upsidePct: null,
    tvShareOfEV: null,
  };
}

function computeProjections(fcfBase, g1, g2, wacc) {
  const projections = [];
  let prevFcf = fcfBase;

  for (let year = 1; year <= PROJECTION_YEARS; year += 1) {
    const growthRate = year <= STAGE1_YEARS ? g1 : g2;
    const fcf = prevFcf * (1 + growthRate);
    const discountFactor = Math.pow(1 + wacc, year);
    const pv = fcf / discountFactor;

    if (!Number.isFinite(fcf) || !Number.isFinite(discountFactor) || !Number.isFinite(pv)) {
      return null;
    }

    projections.push({
      year,
      growthRate,
      fcf,
      discountFactor,
      pv,
    });
    prevFcf = fcf;
  }

  return projections;
}

/**
 * Calcola il modello Discounted Cash Flow (DCF) a 2 stadi su 10 anni con
 * Terminal Value secondo il Gordon Growth Model e ponte EV -> Equity Value.
 *
 * Non lancia mai eccezioni: in caso di input invalidi o WACC <= terminalGrowth
 * restituisce `{ valid: false, error, errorCode, ... }`.
 *
 * @param {Object} inputs - Parametri di valutazione (ValuationInputs)
 * @returns {Object} Risultato completo DCF
 */
export function calculateDCF(inputs) {
  if (!inputs || typeof inputs !== 'object') {
    return buildInvalidDCFResult({
      error: 'Input di valutazione mancanti o non validi.',
      errorCode: 'INVALID_INPUT',
    });
  }

  const fcf0 = inputs.fcf0;
  const sbc = inputs.sbc === undefined ? 0 : inputs.sbc;
  const deductSBC = Boolean(inputs.deductSBC);
  const g1 = inputs.g1;
  const g2 = inputs.g2;
  const wacc = inputs.wacc;
  const terminalGrowth = inputs.terminalGrowth;
  const cash = inputs.cash === undefined ? 0 : inputs.cash;
  const totalDebt = inputs.totalDebt === undefined ? 0 : inputs.totalDebt;
  const dilutedShares = inputs.dilutedShares;
  const currentPrice = inputs.currentPrice;

  const hasValidFcfInputs = Number.isFinite(fcf0) && Number.isFinite(sbc);
  const fcfBase = hasValidFcfInputs ? fcf0 - (deductSBC ? sbc : 0) : null;

  const hasValidBalanceInputs = Number.isFinite(cash) && Number.isFinite(totalDebt);
  const netCash = hasValidBalanceInputs ? cash - totalDebt : null;

  const canProject =
    fcfBase !== null &&
    Number.isFinite(g1) &&
    Number.isFinite(g2) &&
    Number.isFinite(wacc) &&
    wacc > -1;

  const computedProjections = canProject ? computeProjections(fcfBase, g1, g2, wacc) : [];
  const projections = computedProjections ?? [];

  const requiredNumbers = [
    fcf0,
    sbc,
    g1,
    g2,
    wacc,
    terminalGrowth,
    cash,
    totalDebt,
    dilutedShares,
    currentPrice,
  ];

  if (!requiredNumbers.every(Number.isFinite)) {
    return buildInvalidDCFResult({
      error: 'Tutti i parametri numerici devono essere valori finiti.',
      errorCode: 'INVALID_INPUT',
      fcfBase,
      projections,
      netCash,
    });
  }

  if (wacc <= -1) {
    return buildInvalidDCFResult({
      error: 'Il WACC deve essere strettamente maggiore di -100%.',
      errorCode: 'INVALID_INPUT',
      fcfBase,
      projections: [],
      netCash,
    });
  }

  if (computedProjections === null) {
    return buildInvalidDCFResult({
      error: 'Overflow numerico durante la proiezione dei flussi di cassa.',
      errorCode: 'INVALID_INPUT',
      fcfBase,
      projections: [],
      netCash,
    });
  }

  if (dilutedShares <= 0) {
    return buildInvalidDCFResult({
      error: 'Il numero di azioni diluite deve essere strettamente maggiore di zero.',
      errorCode: 'INVALID_SHARES',
      fcfBase,
      projections,
      netCash,
    });
  }

  if (wacc <= terminalGrowth) {
    return buildInvalidDCFResult({
      error: 'Il WACC deve essere strettamente maggiore della crescita terminale (WACC > g).',
      errorCode: 'WACC_LTE_TERMINAL_GROWTH',
      fcfBase,
      projections,
      netCash,
    });
  }

  const sumPvFcf = projections.reduce((acc, item) => acc + item.pv, 0);
  const fcf10 = projections[PROJECTION_YEARS - 1].fcf;
  const terminalValue = (fcf10 * (1 + terminalGrowth)) / (wacc - terminalGrowth);
  const pvTerminalValue = terminalValue / Math.pow(1 + wacc, PROJECTION_YEARS);

  const enterpriseValue = sumPvFcf + pvTerminalValue;
  const equityValue = enterpriseValue + cash - totalDebt;
  const fairValuePerShare = equityValue / dilutedShares;

  if (
    !Number.isFinite(terminalValue) ||
    !Number.isFinite(pvTerminalValue) ||
    !Number.isFinite(enterpriseValue) ||
    !Number.isFinite(equityValue) ||
    !Number.isFinite(fairValuePerShare)
  ) {
    return buildInvalidDCFResult({
      error: 'Overflow numerico nel calcolo del Terminal Value o del Fair Value.',
      errorCode: 'INVALID_INPUT',
      fcfBase,
      projections,
      netCash,
    });
  }

  const marginOfSafety =
    fairValuePerShare > 0
      ? (fairValuePerShare - currentPrice) / fairValuePerShare
      : null;

  const upsidePct =
    currentPrice > 0
      ? (fairValuePerShare - currentPrice) / currentPrice
      : null;

  const tvShareOfEV =
    enterpriseValue !== 0
      ? pvTerminalValue / enterpriseValue
      : null;

  return {
    valid: true,
    error: null,
    errorCode: null,
    fcfBase,
    projections,
    sumPvFcf,
    terminalValue,
    pvTerminalValue,
    enterpriseValue,
    netCash,
    equityValue,
    fairValuePerShare,
    marginOfSafety,
    upsidePct,
    tvShareOfEV,
  };
}

/**
 * Calcola la matrice di sensibilità 5x5 variando:
 * - WACC (righe): da wacc - 1.0% a wacc + 1.0% a passi di 0.5%
 * - Terminal Growth (colonne): da g - 0.50% a g + 0.50% a passi di 0.25%
 *
 * Gestisce senza eccezioni eventuali celle con WACC <= terminalGrowth.
 *
 * @param {Object} inputs - Parametri di valutazione (ValuationInputs)
 * @returns {Object} Matrice 5x5 con assi e celle
 */
export function calculateSensitivityMatrix(inputs) {
  const safeInputs = inputs && typeof inputs === 'object' ? inputs : {};
  const baseWacc = safeInputs.wacc;
  const baseTerminalGrowth = safeInputs.terminalGrowth;

  const waccValues = WACC_DELTAS.map((delta) => {
    if (!Number.isFinite(baseWacc)) return NaN;
    return delta === 0 ? baseWacc : roundRate(baseWacc + delta);
  });

  const terminalGrowthValues = TERMINAL_GROWTH_DELTAS.map((delta) => {
    if (!Number.isFinite(baseTerminalGrowth)) return NaN;
    return delta === 0 ? baseTerminalGrowth : roundRate(baseTerminalGrowth + delta);
  });

  const rows = waccValues.map((wacc, rowIdx) =>
    terminalGrowthValues.map((terminalGrowth, colIdx) => {
      const result = calculateDCF({
        ...safeInputs,
        wacc,
        terminalGrowth,
      });

      const isBase = rowIdx === 2 && colIdx === 2;

      if (!result.valid) {
        return {
          wacc,
          terminalGrowth,
          valid: false,
          fairValuePerShare: null,
          marginOfSafety: null,
          diffPct: null,
          isBase,
          error: result.error,
        };
      }

      return {
        wacc,
        terminalGrowth,
        valid: true,
        fairValuePerShare: result.fairValuePerShare,
        marginOfSafety: result.marginOfSafety,
        diffPct: result.upsidePct,
        isBase,
        error: null,
      };
    }),
  );

  return {
    waccValues,
    terminalGrowthValues,
    rows,
  };
}

/**
 * Risolve il Reverse DCF tramite bisezione per trovare il CAGR uniforme su 10 anni
 * (g1 = g2 = g) che produce un Fair Value per azione uguale a `currentPrice`.
 *
 * @param {Object} inputs - Parametri di valutazione (ValuationInputs)
 * @param {Object} [options] - Opzioni solver (minRate, maxRate, maxIterations, tolerance)
 * @returns {Object} Risultato della ricerca Reverse DCF
 */
export function solveReverseDCF(inputs, options = {}) {
  const {
    minRate = DEFAULT_REVERSE_OPTIONS.minRate,
    maxRate = DEFAULT_REVERSE_OPTIONS.maxRate,
    maxIterations = DEFAULT_REVERSE_OPTIONS.maxIterations,
    tolerance = DEFAULT_REVERSE_OPTIONS.tolerance,
  } = options || {};

  const targetPrice =
    inputs && typeof inputs === 'object' && Number.isFinite(inputs.currentPrice)
      ? inputs.currentPrice
      : null;

  if (
    !inputs ||
    typeof inputs !== 'object' ||
    !Number.isFinite(minRate) ||
    !Number.isFinite(maxRate) ||
    !Number.isFinite(maxIterations) ||
    !Number.isFinite(tolerance) ||
    minRate <= -1 ||
    minRate >= maxRate ||
    maxIterations < 1 ||
    tolerance <= 0
  ) {
    return {
      valid: false,
      impliedCagr: null,
      outOfRange: false,
      bound: null,
      iterations: 0,
      calculatedPrice: null,
      targetPrice,
      minPrice: null,
      maxPrice: null,
      dcfResult: null,
      error: 'Parametri o opzioni non validi per il Reverse DCF.',
      errorCode: 'INVALID_INPUT',
    };
  }

  const minDcf = calculateDCF({
    ...inputs,
    g1: minRate,
    g2: minRate,
  });

  if (!minDcf.valid) {
    return {
      valid: false,
      impliedCagr: null,
      outOfRange: false,
      bound: null,
      iterations: 0,
      calculatedPrice: null,
      targetPrice,
      minPrice: null,
      maxPrice: null,
      dcfResult: null,
      error: minDcf.error,
      errorCode: minDcf.errorCode,
    };
  }

  if (minDcf.fcfBase <= 0) {
    return {
      valid: false,
      impliedCagr: null,
      outOfRange: true,
      bound: 'non_positive_fcf',
      iterations: 0,
      calculatedPrice: null,
      targetPrice,
      minPrice: null,
      maxPrice: null,
      dcfResult: null,
      error: 'Il Reverse DCF richiede un FCF base positivo (FCF_0 rettificato per SBC > 0).',
      errorCode: 'NON_POSITIVE_FCF',
    };
  }

  const maxDcf = calculateDCF({
    ...inputs,
    g1: maxRate,
    g2: maxRate,
  });

  if (!maxDcf.valid) {
    return {
      valid: false,
      impliedCagr: null,
      outOfRange: false,
      bound: null,
      iterations: 0,
      calculatedPrice: null,
      targetPrice,
      minPrice: null,
      maxPrice: null,
      dcfResult: null,
      error: maxDcf.error,
      errorCode: maxDcf.errorCode,
    };
  }

  const minPrice = minDcf.fairValuePerShare;
  const maxPrice = maxDcf.fairValuePerShare;

  if (Math.abs(minPrice - targetPrice) <= tolerance) {
    return {
      valid: true,
      impliedCagr: minRate,
      outOfRange: false,
      bound: null,
      iterations: 0,
      calculatedPrice: minPrice,
      targetPrice,
      minPrice,
      maxPrice,
      dcfResult: minDcf,
      error: null,
      errorCode: null,
    };
  }

  if (Math.abs(maxPrice - targetPrice) <= tolerance) {
    return {
      valid: true,
      impliedCagr: maxRate,
      outOfRange: false,
      bound: null,
      iterations: 0,
      calculatedPrice: maxPrice,
      targetPrice,
      minPrice,
      maxPrice,
      dcfResult: maxDcf,
      error: null,
      errorCode: null,
    };
  }

  if (targetPrice < minPrice) {
    return {
      valid: true,
      impliedCagr: null,
      outOfRange: true,
      bound: 'below_min',
      iterations: 0,
      calculatedPrice: null,
      targetPrice,
      minPrice,
      maxPrice,
      dcfResult: null,
      error: null,
      errorCode: null,
    };
  }

  if (targetPrice > maxPrice) {
    return {
      valid: true,
      impliedCagr: null,
      outOfRange: true,
      bound: 'above_max',
      iterations: 0,
      calculatedPrice: null,
      targetPrice,
      minPrice,
      maxPrice,
      dcfResult: null,
      error: null,
      errorCode: null,
    };
  }

  let low = minRate;
  let high = maxRate;
  let mid = (low + high) / 2;
  let midDcf = null;
  let iterations = 0;

  for (let i = 1; i <= maxIterations; i += 1) {
    iterations = i;
    mid = (low + high) / 2;
    midDcf = calculateDCF({
      ...inputs,
      g1: mid,
      g2: mid,
    });

    const fvMid = midDcf.fairValuePerShare;
    const diff = fvMid - targetPrice;

    if (
      Math.abs(diff) <= tolerance ||
      high - low <= 1e-12 ||
      mid === low ||
      mid === high
    ) {
      break;
    }

    if (fvMid < targetPrice) {
      low = mid;
    } else {
      high = mid;
    }
  }

  return {
    valid: true,
    impliedCagr: mid,
    outOfRange: false,
    bound: null,
    iterations,
    calculatedPrice: midDcf.fairValuePerShare,
    targetPrice,
    minPrice,
    maxPrice,
    dcfResult: midDcf,
    error: null,
    errorCode: null,
  };
}
