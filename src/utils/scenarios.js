/**
 * Preset di valutazione, persistenza scenari in localStorage,
 * import/export JSON ed export proiezioni CSV per DCF & Reverse DCF Lab.
 *
 * Convenzioni (vedi AGENTS.md):
 * - Tassi in formato decimale (es. 0.09 = 9%, 0.03 = 3%)
 * - Valori monetari in milioni ($M / €M)
 * - Azioni diluite in milioni (M)
 * - Prezzo corrente in valuta per azione
 */

export const STORAGE_KEY = 'dcf-lab:scenarios:v1';

const REQUIRED_NUMERIC_FIELDS = [
  'fcf0',
  'sbc',
  'g1',
  'g2',
  'wacc',
  'terminalGrowth',
  'cash',
  'totalDebt',
  'dilutedShares',
  'currentPrice',
];

const OPTIONAL_STRING_FIELDS = ['ticker', 'companyName', 'currency'];

/**
 * Preset iniziali calibrati su profili aziendali realistici.
 * Entrambi producono Fair Value e CAGR implicito (Reverse DCF) all'interno
 * dell'intervallo [-30%, +60%] sia con deduzione SBC attiva sia disattiva.
 */
export const PRESETS = [
  {
    id: 'quality-compounder',
    name: 'Quality Compounder',
    description:
      'Leader software/tech ad alta crescita con forte generazione di cassa, posizione finanziaria netta positiva e SBC rilevante.',
    inputs: {
      ticker: 'QUAL',
      companyName: 'Quality Compounder',
      currency: '$',
      fcf0: 4200,
      sbc: 650,
      deductSBC: true,
      g1: 0.16,
      g2: 0.11,
      wacc: 0.09,
      terminalGrowth: 0.03,
      cash: 14500,
      totalDebt: 4500,
      dilutedShares: 800,
      currentPrice: 160,
    },
  },
  {
    id: 'mature-cash-cow',
    name: 'Mature Cash Cow',
    description:
      'Azienda matura nei beni di consumo/industriale con flussi di cassa stabili, bassa SBC e indebitamento netto moderato.',
    inputs: {
      ticker: 'CASH',
      companyName: 'Mature Cash Cow',
      currency: '$',
      fcf0: 6800,
      sbc: 220,
      deductSBC: true,
      g1: 0.05,
      g2: 0.035,
      wacc: 0.075,
      terminalGrowth: 0.025,
      cash: 4200,
      totalDebt: 19200,
      dilutedShares: 1200,
      currentPrice: 128,
    },
  },
];

export const DEFAULT_INPUTS = { ...PRESETS[0].inputs };

/**
 * Restituisce un riferimento sicuro a localStorage se disponibile.
 * @returns {Storage | null}
 */
function getSafeStorage() {
  try {
    if (
      typeof globalThis !== 'undefined' &&
      globalThis.localStorage &&
      typeof globalThis.localStorage.getItem === 'function' &&
      typeof globalThis.localStorage.setItem === 'function'
    ) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Valida e normalizza un oggetto ValuationInputs.
 * @param {unknown} raw
 * @returns {{ ok: true, inputs: object } | { ok: false, error: string }}
 */
function validateInputsObject(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      ok: false,
      error: 'Struttura parametri non valida: atteso un oggetto JSON.',
    };
  }

  for (const field of REQUIRED_NUMERIC_FIELDS) {
    const value = raw[field];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return {
        ok: false,
        error: `Campo numerico "${field}" mancante o non valido.`,
      };
    }
  }

  if (typeof raw.deductSBC !== 'boolean') {
    return {
      ok: false,
      error: 'Campo booleano "deductSBC" mancante o non valido.',
    };
  }

  for (const field of OPTIONAL_STRING_FIELDS) {
    if (raw[field] !== undefined && typeof raw[field] !== 'string') {
      return {
        ok: false,
        error: `Campo testuale "${field}" non valido.`,
      };
    }
  }

  if (raw.sbc < 0) {
    return {
      ok: false,
      error: 'Il campo "sbc" non può essere negativo.',
    };
  }
  if (raw.cash < 0) {
    return {
      ok: false,
      error: 'Il campo "cash" non può essere negativo.',
    };
  }
  if (raw.totalDebt < 0) {
    return {
      ok: false,
      error: 'Il campo "totalDebt" non può essere negativo.',
    };
  }
  if (raw.dilutedShares <= 0) {
    return {
      ok: false,
      error: 'Il campo "dilutedShares" deve essere maggiore di zero.',
    };
  }
  if (raw.currentPrice < 0) {
    return {
      ok: false,
      error: 'Il campo "currentPrice" non può essere negativo.',
    };
  }
  if (raw.wacc <= -1) {
    return {
      ok: false,
      error: 'Il campo "wacc" deve essere maggiore di -100% (-1).',
    };
  }

  const normalized = {
    ticker: typeof raw.ticker === 'string' ? raw.ticker.trim() : '',
    companyName:
      typeof raw.companyName === 'string' ? raw.companyName.trim() : '',
    currency:
      typeof raw.currency === 'string' && raw.currency.trim().length > 0
        ? raw.currency.trim()
        : '$',
    fcf0: raw.fcf0,
    sbc: raw.sbc,
    deductSBC: raw.deductSBC,
    g1: raw.g1,
    g2: raw.g2,
    wacc: raw.wacc,
    terminalGrowth: raw.terminalGrowth,
    cash: raw.cash,
    totalDebt: raw.totalDebt,
    dilutedShares: raw.dilutedShares,
    currentPrice: raw.currentPrice,
  };

  return { ok: true, inputs: normalized };
}

/**
 * Genera un identificatore univoco leggibile per uno scenario salvato.
 * @param {string} name
 * @returns {string}
 */
function createScenarioId(name) {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${slug || 'scenario'}-${Date.now().toString(36)}-${rand}`;
}

/**
 * Normalizza una voce salvata letta da localStorage.
 * @param {unknown} item
 * @returns {{ id: string, name: string, ticker: string, savedAt: string, inputs: object } | null}
 */
function normalizeSavedEntry(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    return null;
  }
  if (typeof item.id !== 'string' || !item.id.trim()) {
    return null;
  }
  if (typeof item.name !== 'string' || !item.name.trim()) {
    return null;
  }
  const validated = validateInputsObject(item.inputs);
  if (!validated.ok) {
    return null;
  }
  return {
    id: item.id,
    name: item.name.trim(),
    ticker:
      typeof item.ticker === 'string'
        ? item.ticker.trim()
        : validated.inputs.ticker,
    savedAt:
      typeof item.savedAt === 'string' && item.savedAt
        ? item.savedAt
        : new Date().toISOString(),
    inputs: validated.inputs,
  };
}

/**
 * Carica gli scenari salvati da localStorage in modo sicuro.
 * Gestisce ambienti senza localStorage (Node/SSR) e JSON corrotto.
 * @returns {Array<{ id: string, name: string, ticker: string, savedAt: string, inputs: object }>}
 */
export function loadSavedScenarios() {
  const storage = getSafeStorage();
  if (!storage) {
    return [];
  }

  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.map(normalizeSavedEntry).filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Scrive l'array di scenari in localStorage in modo sicuro.
 * @param {Array} scenarios
 */
function persistScenarios(scenarios) {
  const storage = getSafeStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(scenarios));
  } catch {
    // Ignora errori di quota o storage bloccato senza crashare la UI
  }
}

/**
 * Salva o aggiorna uno scenario in localStorage e restituisce la lista aggiornata.
 * Se esiste già uno scenario con lo stesso nome (normalizzato case-insensitive),
 * aggiorna quella voce preservandone l'id e spostandola in cima.
 *
 * @param {string} name
 * @param {object} inputs
 * @returns {Array<{ id: string, name: string, ticker: string, savedAt: string, inputs: object }>}
 */
export function saveScenario(name, inputs) {
  const existing = loadSavedScenarios();
  const validated = validateInputsObject(inputs);
  if (!validated.ok) {
    return existing;
  }

  const cleanInputs = validated.inputs;
  const trimmedName =
    typeof name === 'string' && name.trim().length > 0
      ? name.trim()
      : cleanInputs.companyName || cleanInputs.ticker || 'Scenario senza nome';

  const normalizedName = trimmedName.toLowerCase();
  const matchIndex = existing.findIndex(
    (item) => item.name.trim().toLowerCase() === normalizedName
  );

  const savedAt = new Date().toISOString();
  const entry = {
    id:
      matchIndex >= 0
        ? existing[matchIndex].id
        : createScenarioId(trimmedName),
    name: trimmedName,
    ticker: cleanInputs.ticker || '',
    savedAt,
    inputs: { ...cleanInputs },
  };

  const remaining =
    matchIndex >= 0
      ? existing.filter((_, idx) => idx !== matchIndex)
      : existing;

  const updated = [entry, ...remaining];
  persistScenarios(updated);
  return updated;
}

/**
 * Elimina uno scenario salvato per `id` da localStorage e restituisce la lista aggiornata.
 * @param {string} id
 * @returns {Array<{ id: string, name: string, ticker: string, savedAt: string, inputs: object }>}
 */
export function deleteScenario(id) {
  const existing = loadSavedScenarios();
  const updated = existing.filter((item) => item.id !== id);
  persistScenarios(updated);
  return updated;
}

/**
 * Serializza i parametri correnti in una stringa JSON formattata con metadati e versione.
 * @param {object} inputs
 * @param {object} [meta]
 * @returns {string}
 */
export function exportScenarioToJSON(inputs, meta = {}) {
  const validated = validateInputsObject(inputs);
  const safeInputs = validated.ok ? validated.inputs : { ...inputs };
  const safeMeta =
    meta && typeof meta === 'object' && !Array.isArray(meta) ? { ...meta } : {};

  const payload = {
    schema: 'dcf-lab-scenario',
    version: 1,
    exportedAt: new Date().toISOString(),
    meta: {
      name:
        safeMeta.name ||
        safeInputs.companyName ||
        safeInputs.ticker ||
        'Scenario DCF',
      ticker: safeMeta.ticker ?? safeInputs.ticker ?? '',
      companyName: safeMeta.companyName ?? safeInputs.companyName ?? '',
      ...safeMeta,
    },
    inputs: safeInputs,
  };

  return JSON.stringify(payload, null, 2);
}

/**
 * Effettua il parsing e la validazione completa di una stringa JSON di scenario.
 * Supporta sia il formato esportato con wrapper `{ inputs, meta }` sia un oggetto
 * `ValuationInputs` diretto.
 *
 * @param {string} jsonString
 * @returns {{ ok: true, inputs: object, meta: object } | { ok: false, error: string }}
 */
export function parseScenarioFromJSON(jsonString) {
  if (typeof jsonString !== 'string' || !jsonString.trim()) {
    return {
      ok: false,
      error: 'Contenuto JSON vuoto o non valido.',
    };
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    return {
      ok: false,
      error: 'Sintassi JSON non valida: impossibile leggere il file.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      error: 'Il file JSON deve contenere un oggetto scenario valido.',
    };
  }

  const hasInputsWrapper = Object.prototype.hasOwnProperty.call(
    parsed,
    'inputs'
  );
  const rawInputs = hasInputsWrapper ? parsed.inputs : parsed;

  const validated = validateInputsObject(rawInputs);
  if (!validated.ok) {
    return validated;
  }

  const meta =
    hasInputsWrapper &&
    parsed.meta &&
    typeof parsed.meta === 'object' &&
    !Array.isArray(parsed.meta)
      ? { ...parsed.meta }
      : {};

  return {
    ok: true,
    inputs: validated.inputs,
    meta,
  };
}

/**
 * Effettua l'escape di un valore per CSV conforme a RFC-4180.
 * @param {unknown} value
 * @returns {string}
 */
function csvEscape(value) {
  if (value === null || value === undefined) {
    return '';
  }
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Converte una riga di celle in una riga CSV RFC-4180.
 * @param {Array<unknown>} cells
 * @returns {string}
 */
function csvRow(cells) {
  return cells.map(csvEscape).join(',');
}

/**
 * Formatta un numero finito per l'output CSV o restituisce "N/A".
 * @param {number | null | undefined} value
 * @param {number} [decimals=2]
 * @returns {string}
 */
function formatCsvNumber(value, decimals = 2) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 'N/A';
  }
  return value.toFixed(decimals);
}

/**
 * Formatta un tasso decimale in percentuale per l'output CSV (es. 0.09 -> "9.00%").
 * @param {number | null | undefined} value
 * @param {number} [decimals=2]
 * @returns {string}
 */
function formatCsvPercent(value, decimals = 2) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 'N/A';
  }
  return `${(value * 100).toFixed(decimals)}%`;
}

/**
 * Esporta parametri di input, proiezioni 10 anni, Terminal Value e Ponte Equity
 * in una stringa CSV conforme a RFC-4180.
 * Gestisce in modo pulito anche risultati DCF non validi (`valid === false`).
 *
 * @param {object} inputs
 * @param {object | null | undefined} dcfResult
 * @returns {string}
 */
export function exportProjectionsToCSV(inputs, dcfResult) {
  const safeInputs = inputs && typeof inputs === 'object' ? inputs : {};
  const currency = safeInputs.currency || '$';
  const fcfBase =
    typeof dcfResult?.fcfBase === 'number' && Number.isFinite(dcfResult.fcfBase)
      ? dcfResult.fcfBase
      : typeof safeInputs.fcf0 === 'number' && typeof safeInputs.sbc === 'number'
        ? safeInputs.fcf0 - (safeInputs.deductSBC ? safeInputs.sbc : 0)
        : null;

  const lines = [];

  lines.push(csvRow(['Sezione', 'Metrica', 'Valore', 'Unita']));
  lines.push(csvRow(['Parametri', 'Ticker', safeInputs.ticker || '', '']));
  lines.push(
    csvRow(['Parametri', 'Azienda', safeInputs.companyName || '', ''])
  );
  lines.push(csvRow(['Parametri', 'Valuta', currency, '']));
  lines.push(
    csvRow([
      'Parametri',
      'FCF Anno 0',
      formatCsvNumber(safeInputs.fcf0, 2),
      `${currency}M`,
    ])
  );
  lines.push(
    csvRow([
      'Parametri',
      'Stock-Based Compensation (SBC)',
      formatCsvNumber(safeInputs.sbc, 2),
      `${currency}M`,
    ])
  );
  lines.push(
    csvRow([
      'Parametri',
      'Deduci SBC dal FCF',
      safeInputs.deductSBC ? 'Si' : 'No',
      '',
    ])
  );
  lines.push(
    csvRow([
      'Parametri',
      'FCF Base Rettificato',
      formatCsvNumber(fcfBase, 2),
      `${currency}M`,
    ])
  );
  lines.push(
    csvRow([
      'Parametri',
      'Crescita Anni 1-5 (g1)',
      formatCsvPercent(safeInputs.g1, 2),
      '%',
    ])
  );
  lines.push(
    csvRow([
      'Parametri',
      'Crescita Anni 6-10 (g2)',
      formatCsvPercent(safeInputs.g2, 2),
      '%',
    ])
  );
  lines.push(
    csvRow(['Parametri', 'WACC', formatCsvPercent(safeInputs.wacc, 2), '%'])
  );
  lines.push(
    csvRow([
      'Parametri',
      'Crescita Terminale',
      formatCsvPercent(safeInputs.terminalGrowth, 2),
      '%',
    ])
  );
  lines.push(
    csvRow([
      'Parametri',
      'Liquidita (Cash)',
      formatCsvNumber(safeInputs.cash, 2),
      `${currency}M`,
    ])
  );
  lines.push(
    csvRow([
      'Parametri',
      'Debito Totale',
      formatCsvNumber(safeInputs.totalDebt, 2),
      `${currency}M`,
    ])
  );
  lines.push(
    csvRow([
      'Parametri',
      'Azioni Diluite',
      formatCsvNumber(safeInputs.dilutedShares, 2),
      'M',
    ])
  );
  lines.push(
    csvRow([
      'Parametri',
      'Prezzo Corrente',
      formatCsvNumber(safeInputs.currentPrice, 2),
      `${currency}/azione`,
    ])
  );

  lines.push('');
  lines.push(
    csvRow([
      'Anno',
      'Tasso Crescita',
      `FCF Nominale (${currency}M)`,
      'Fattore Sconto',
      `PV FCF (${currency}M)`,
    ])
  );

  const projections = Array.isArray(dcfResult?.projections)
    ? dcfResult.projections
    : [];

  if (projections.length > 0) {
    for (const row of projections) {
      lines.push(
        csvRow([
          row.year,
          formatCsvPercent(row.growthRate, 2),
          formatCsvNumber(row.fcf, 2),
          formatCsvNumber(row.discountFactor, 4),
          formatCsvNumber(row.pv, 2),
        ])
      );
    }
  } else {
    lines.push(csvRow(['Nessuna proiezione disponibile', '', '', '', '']));
  }

  lines.push('');
  lines.push(csvRow(['Ponte Equity', 'Voce', 'Valore', 'Unita']));

  if (!dcfResult || dcfResult.valid !== true) {
    lines.push(csvRow(['Ponte Equity', 'Stato Valutazione', 'Non valida', '']));
    lines.push(
      csvRow([
        'Ponte Equity',
        'Errore',
        dcfResult?.error || 'Risultato DCF non disponibile.',
        '',
      ])
    );
    return lines.join('\r\n');
  }

  lines.push(
    csvRow([
      'Ponte Equity',
      'Somma PV FCF (Anni 1-10)',
      formatCsvNumber(dcfResult.sumPvFcf, 2),
      `${currency}M`,
    ])
  );
  lines.push(
    csvRow([
      'Ponte Equity',
      'Terminal Value (Nominale)',
      formatCsvNumber(dcfResult.terminalValue, 2),
      `${currency}M`,
    ])
  );
  lines.push(
    csvRow([
      'Ponte Equity',
      'PV Terminal Value',
      formatCsvNumber(dcfResult.pvTerminalValue, 2),
      `${currency}M`,
    ])
  );
  lines.push(
    csvRow([
      'Ponte Equity',
      '% Valore dal Terminal Value',
      formatCsvPercent(dcfResult.tvShareOfEV, 2),
      '%',
    ])
  );
  lines.push(
    csvRow([
      'Ponte Equity',
      'Enterprise Value (EV)',
      formatCsvNumber(dcfResult.enterpriseValue, 2),
      `${currency}M`,
    ])
  );
  lines.push(
    csvRow([
      'Ponte Equity',
      '+ Liquidita (Cash)',
      formatCsvNumber(safeInputs.cash, 2),
      `${currency}M`,
    ])
  );
  lines.push(
    csvRow([
      'Ponte Equity',
      '- Debito Totale',
      formatCsvNumber(safeInputs.totalDebt, 2),
      `${currency}M`,
    ])
  );
  lines.push(
    csvRow([
      'Ponte Equity',
      'Cassa Netta (Net Cash)',
      formatCsvNumber(dcfResult.netCash, 2),
      `${currency}M`,
    ])
  );
  lines.push(
    csvRow([
      'Ponte Equity',
      'Equity Value',
      formatCsvNumber(dcfResult.equityValue, 2),
      `${currency}M`,
    ])
  );
  lines.push(
    csvRow([
      'Ponte Equity',
      'Azioni Diluite',
      formatCsvNumber(safeInputs.dilutedShares, 2),
      'M',
    ])
  );
  lines.push(
    csvRow([
      'Ponte Equity',
      'Fair Value per Azione',
      formatCsvNumber(dcfResult.fairValuePerShare, 2),
      `${currency}/azione`,
    ])
  );
  lines.push(
    csvRow([
      'Ponte Equity',
      'Prezzo Corrente',
      formatCsvNumber(safeInputs.currentPrice, 2),
      `${currency}/azione`,
    ])
  );
  lines.push(
    csvRow([
      'Ponte Equity',
      'Margine di Sicurezza',
      formatCsvPercent(dcfResult.marginOfSafety, 2),
      '%',
    ])
  );
  lines.push(
    csvRow([
      'Ponte Equity',
      'Upside / Downside vs Prezzo',
      formatCsvPercent(dcfResult.upsidePct, 2),
      '%',
    ])
  );

  return lines.join('\r\n');
}

/**
 * Avvia il download di un file testuale (JSON/CSV) lato browser.
 * Restituisce `true` se il download è stato avviato, `false` in ambienti non-browser.
 *
 * @param {string} content
 * @param {string} filename
 * @param {string} [mimeType='text/plain;charset=utf-8']
 * @returns {boolean}
 */
export function downloadTextFile(
  content,
  filename,
  mimeType = 'text/plain;charset=utf-8'
) {
  if (
    typeof document === 'undefined' ||
    typeof Blob === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return false;
  }

  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || 'export.txt';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
    return true;
  } catch {
    return false;
  }
}
