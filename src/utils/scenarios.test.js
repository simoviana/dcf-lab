import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  STORAGE_KEY,
  PRESETS,
  DEFAULT_INPUTS,
  loadSavedScenarios,
  saveScenario,
  deleteScenario,
  exportScenarioToJSON,
  parseScenarioFromJSON,
  exportProjectionsToCSV,
  downloadTextFile,
} from './scenarios.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

function buildMockDcfResult(inputs) {
  const fcfBase = inputs.fcf0 - (inputs.deductSBC ? inputs.sbc : 0);
  const projections = [];
  let prevFcf = fcfBase;
  let sumPvFcf = 0;

  for (let year = 1; year <= 10; year += 1) {
    const growthRate = year <= 5 ? inputs.g1 : inputs.g2;
    const fcf = prevFcf * (1 + growthRate);
    const discountFactor = Math.pow(1 + inputs.wacc, year);
    const pv = fcf / discountFactor;
    projections.push({ year, growthRate, fcf, discountFactor, pv });
    sumPvFcf += pv;
    prevFcf = fcf;
  }

  const terminalValue =
    (prevFcf * (1 + inputs.terminalGrowth)) /
    (inputs.wacc - inputs.terminalGrowth);
  const pvTerminalValue = terminalValue / Math.pow(1 + inputs.wacc, 10);
  const enterpriseValue = sumPvFcf + pvTerminalValue;
  const netCash = inputs.cash - inputs.totalDebt;
  const equityValue = enterpriseValue + netCash;
  const fairValuePerShare = equityValue / inputs.dilutedShares;
  const marginOfSafety =
    fairValuePerShare > 0
      ? (fairValuePerShare - inputs.currentPrice) / fairValuePerShare
      : null;
  const upsidePct =
    inputs.currentPrice > 0
      ? (fairValuePerShare - inputs.currentPrice) / inputs.currentPrice
      : null;
  const tvShareOfEV =
    enterpriseValue !== 0 ? pvTerminalValue / enterpriseValue : null;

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

describe('scenarios utilities', () => {
  const originalLocalStorage = globalThis.localStorage;

  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    if (originalLocalStorage === undefined) {
      delete globalThis.localStorage;
    } else {
      Object.defineProperty(globalThis, 'localStorage', {
        value: originalLocalStorage,
        configurable: true,
        writable: true,
      });
    }
  });

  describe('PRESETS & DEFAULT_INPUTS', () => {
    it('exports expected STORAGE_KEY and 2 calibrated presets', () => {
      expect(STORAGE_KEY).toBe('dcf-lab:scenarios:v1');
      expect(PRESETS).toHaveLength(2);
      expect(PRESETS.map((p) => p.id)).toEqual([
        'quality-compounder',
        'mature-cash-cow',
      ]);
      expect(PRESETS.map((p) => p.name)).toEqual([
        'Quality Compounder',
        'Mature Cash Cow',
      ]);

      for (const preset of PRESETS) {
        expect(typeof preset.description).toBe('string');
        expect(preset.description.length).toBeGreaterThan(20);
        const inp = preset.inputs;
        expect(inp.wacc).toBeGreaterThan(inp.terminalGrowth);
        expect(inp.wacc).toBeGreaterThan(0);
        expect(inp.wacc).toBeLessThan(1);
        expect(inp.terminalGrowth).toBeGreaterThan(0);
        expect(inp.terminalGrowth).toBeLessThan(0.1);
        expect(inp.dilutedShares).toBeGreaterThan(0);
        expect(inp.currentPrice).toBeGreaterThan(0);
        expect(typeof inp.deductSBC).toBe('boolean');
      }
    });

    it('exports DEFAULT_INPUTS as an independent copy of PRESETS[0].inputs', () => {
      expect(DEFAULT_INPUTS).toEqual(PRESETS[0].inputs);
      expect(DEFAULT_INPUTS).not.toBe(PRESETS[0].inputs);
    });
  });

  describe('localStorage persistence', () => {
    it('returns empty array when localStorage is unavailable or corrupted', () => {
      delete globalThis.localStorage;
      expect(loadSavedScenarios()).toEqual([]);

      Object.defineProperty(globalThis, 'localStorage', {
        value: createMemoryStorage(),
        configurable: true,
        writable: true,
      });
      globalThis.localStorage.setItem(STORAGE_KEY, '{not-valid-json');
      expect(loadSavedScenarios()).toEqual([]);

      globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify({ not: 'array' }));
      expect(loadSavedScenarios()).toEqual([]);
    });

    it('saves, updates by normalized name, loads, and deletes scenarios', () => {
      const first = saveScenario('  Caso Base QUAL  ', PRESETS[0].inputs);
      expect(first).toHaveLength(1);
      expect(first[0].name).toBe('Caso Base QUAL');
      expect(first[0].ticker).toBe('QUAL');
      expect(first[0].inputs).toEqual(PRESETS[0].inputs);
      const originalId = first[0].id;

      const second = saveScenario('Caso Cash Cow', PRESETS[1].inputs);
      expect(second).toHaveLength(2);
      expect(second[0].name).toBe('Caso Cash Cow');
      expect(second[1].name).toBe('Caso Base QUAL');

      const updatedInputs = { ...PRESETS[0].inputs, currentPrice: 195 };
      const updated = saveScenario('caso base qual', updatedInputs);
      expect(updated).toHaveLength(2);
      expect(updated[0].id).toBe(originalId);
      expect(updated[0].inputs.currentPrice).toBe(195);

      const loaded = loadSavedScenarios();
      expect(loaded).toHaveLength(2);
      expect(loaded[0].id).toBe(originalId);

      const afterDelete = deleteScenario(originalId);
      expect(afterDelete).toHaveLength(1);
      expect(afterDelete[0].name).toBe('Caso Cash Cow');
      expect(loadSavedScenarios()).toHaveLength(1);
    });
  });

  describe('JSON export and import', () => {
    it('performs lossless round-trip export and parse with metadata', () => {
      const json = exportScenarioToJSON(PRESETS[1].inputs, {
        name: 'Cash Cow Conservativo',
        notes: 'Test export',
      });
      const parsed = parseScenarioFromJSON(json);

      expect(parsed.ok).toBe(true);
      expect(parsed.inputs).toEqual(PRESETS[1].inputs);
      expect(parsed.meta.name).toBe('Cash Cow Conservativo');
      expect(parsed.meta.notes).toBe('Test export');
    });

    it('accepts raw ValuationInputs JSON object directly', () => {
      const parsed = parseScenarioFromJSON(JSON.stringify(DEFAULT_INPUTS));
      expect(parsed.ok).toBe(true);
      expect(parsed.inputs).toEqual(DEFAULT_INPUTS);
    });

    it('rejects malformed, incomplete, or out-of-range JSON payloads', () => {
      expect(parseScenarioFromJSON('')).toMatchObject({ ok: false });
      expect(parseScenarioFromJSON('{broken')).toMatchObject({ ok: false });
      expect(parseScenarioFromJSON('[]')).toMatchObject({ ok: false });

      const missingWacc = { ...DEFAULT_INPUTS };
      delete missingWacc.wacc;
      expect(parseScenarioFromJSON(JSON.stringify(missingWacc))).toMatchObject({
        ok: false,
      });

      const stringRate = { ...DEFAULT_INPUTS, wacc: '0.09' };
      expect(parseScenarioFromJSON(JSON.stringify(stringRate))).toMatchObject({
        ok: false,
      });

      const badBoolean = { ...DEFAULT_INPUTS, deductSBC: 'true' };
      expect(parseScenarioFromJSON(JSON.stringify(badBoolean))).toMatchObject({
        ok: false,
      });

      const zeroShares = { ...DEFAULT_INPUTS, dilutedShares: 0 };
      expect(parseScenarioFromJSON(JSON.stringify(zeroShares))).toMatchObject({
        ok: false,
      });

      const negativeSbc = { ...DEFAULT_INPUTS, sbc: -10 };
      expect(parseScenarioFromJSON(JSON.stringify(negativeSbc))).toMatchObject({
        ok: false,
      });
    });
  });

  describe('CSV export & download helper', () => {
    it('generates RFC-4180 CSV with parameters, 10-year projections, TV, and equity bridge', () => {
      const inputsWithComma = {
        ...PRESETS[0].inputs,
        companyName: 'Quality, "Compounder" Inc.',
      };
      const dcfResult = buildMockDcfResult(inputsWithComma);
      const csv = exportProjectionsToCSV(inputsWithComma, dcfResult);

      expect(csv).toContain('"Quality, ""Compounder"" Inc."');
      expect(csv).toContain('Anno,Tasso Crescita,FCF Nominale ($M),Fattore Sconto,PV FCF ($M)');
      expect(csv).toContain('Terminal Value (Nominale)');
      expect(csv).toContain('PV Terminal Value');
      expect(csv).toContain('Enterprise Value (EV)');
      expect(csv).toContain('Equity Value');
      expect(csv).toContain('Fair Value per Azione');

      const lines = csv.split('\r\n');
      const yearHeaderIdx = lines.findIndex((line) => line.startsWith('Anno,'));
      expect(yearHeaderIdx).toBeGreaterThan(0);
      expect(lines[yearHeaderIdx + 1].startsWith('1,')).toBe(true);
      expect(lines[yearHeaderIdx + 10].startsWith('10,')).toBe(true);
    });

    it('handles invalid dcfResult gracefully without throwing', () => {
      const invalidResult = {
        valid: false,
        error: 'Il WACC deve essere strettamente maggiore della crescita terminale.',
        errorCode: 'WACC_LTE_TERMINAL_GROWTH',
        fcfBase: 3550,
        projections: [],
      };
      const csv = exportProjectionsToCSV(DEFAULT_INPUTS, invalidResult);
      expect(csv).toContain('Stato Valutazione,Non valida');
      expect(csv).toContain('Il WACC deve essere strettamente maggiore');
      expect(exportProjectionsToCSV(DEFAULT_INPUTS, null)).toContain(
        'Stato Valutazione,Non valida'
      );
    });

    it('downloadTextFile returns false safely when document is unavailable', () => {
      expect(downloadTextFile('hello', 'test.txt', 'text/plain')).toBe(false);
    });
  });
});
