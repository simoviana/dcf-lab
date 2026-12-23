import { describe, it, expect } from 'vitest';
import {
  calculateDCF,
  calculateSensitivityMatrix,
  solveReverseDCF,
} from './valuation.js';

const BASE_INPUTS = {
  ticker: 'QUAL',
  companyName: 'Quality Compounder',
  currency: '$',
  fcf0: 1000,
  sbc: 120,
  deductSBC: false,
  g1: 0.15,
  g2: 0.10,
  wacc: 0.09,
  terminalGrowth: 0.03,
  cash: 2500,
  totalDebt: 1500,
  dilutedShares: 200,
  currentPrice: 120,
};

describe('calculateDCF', () => {
  it('computes exact 2-stage 10-year projections, TV, EV, Equity Bridge, and KPIs', () => {
    const res = calculateDCF(BASE_INPUTS);

    expect(res.valid).toBe(true);
    expect(res.error).toBeNull();
    expect(res.errorCode).toBeNull();
    expect(res.fcfBase).toBe(1000);
    expect(res.projections).toHaveLength(10);

    // Independent manual calculation
    let expectedFcf = 1000;
    let expectedSumPv = 0;
    for (let year = 1; year <= 10; year += 1) {
      const rate = year <= 5 ? 0.15 : 0.10;
      expectedFcf *= 1 + rate;
      const expectedDf = Math.pow(1.09, year);
      const expectedPv = expectedFcf / expectedDf;
      expectedSumPv += expectedPv;

      const p = res.projections[year - 1];
      expect(p.year).toBe(year);
      expect(p.growthRate).toBe(rate);
      expect(p.fcf).toBeCloseTo(expectedFcf, 10);
      expect(p.discountFactor).toBeCloseTo(expectedDf, 10);
      expect(p.pv).toBeCloseTo(expectedPv, 10);
    }

    const expectedTv = (expectedFcf * 1.03) / (0.09 - 0.03);
    const expectedPvTv = expectedTv / Math.pow(1.09, 10);
    const expectedEv = expectedSumPv + expectedPvTv;
    const expectedNetCash = 2500 - 1500;
    const expectedEquity = expectedEv + expectedNetCash;
    const expectedFv = expectedEquity / 200;
    const expectedMos = (expectedFv - 120) / expectedFv;
    const expectedUpside = (expectedFv - 120) / 120;
    const expectedTvShare = expectedPvTv / expectedEv;

    expect(res.sumPvFcf).toBeCloseTo(expectedSumPv, 10);
    expect(res.terminalValue).toBeCloseTo(expectedTv, 10);
    expect(res.pvTerminalValue).toBeCloseTo(expectedPvTv, 10);
    expect(res.enterpriseValue).toBeCloseTo(expectedEv, 10);
    expect(res.netCash).toBeCloseTo(expectedNetCash, 10);
    expect(res.equityValue).toBeCloseTo(expectedEquity, 10);
    expect(res.fairValuePerShare).toBeCloseTo(expectedFv, 10);
    expect(res.marginOfSafety).toBeCloseTo(expectedMos, 10);
    expect(res.upsidePct).toBeCloseTo(expectedUpside, 10);
    expect(res.tvShareOfEV).toBeCloseTo(expectedTvShare, 10);
  });

  it('deducts SBC from fcf0 when deductSBC is true and scales EV proportionally', () => {
    const withoutDeduct = calculateDCF({ ...BASE_INPUTS, deductSBC: false });
    const withDeduct = calculateDCF({ ...BASE_INPUTS, deductSBC: true });

    expect(withoutDeduct.fcfBase).toBe(1000);
    expect(withDeduct.fcfBase).toBe(880);

    // Since projections and TV are linear in fcfBase, EV scales by 880 / 1000 = 0.88
    expect(withDeduct.enterpriseValue).toBeCloseTo(withoutDeduct.enterpriseValue * 0.88, 10);
    expect(withDeduct.sumPvFcf).toBeCloseTo(withoutDeduct.sumPvFcf * 0.88, 10);
    expect(withDeduct.pvTerminalValue).toBeCloseTo(withoutDeduct.pvTerminalValue * 0.88, 10);
    expect(withDeduct.fairValuePerShare).toBeLessThan(withoutDeduct.fairValuePerShare);
  });

  it('never throws and returns valid: false when WACC <= terminalGrowth', () => {
    const equalCase = calculateDCF({ ...BASE_INPUTS, wacc: 0.03, terminalGrowth: 0.03 });
    expect(equalCase.valid).toBe(false);
    expect(equalCase.errorCode).toBe('WACC_LTE_TERMINAL_GROWTH');
    expect(equalCase.error).toBeTruthy();
    expect(equalCase.fairValuePerShare).toBeNull();
    expect(equalCase.terminalValue).toBeNull();
    expect(equalCase.enterpriseValue).toBeNull();
    expect(equalCase.fcfBase).toBe(1000);
    expect(equalCase.projections).toHaveLength(10);

    const lessCase = calculateDCF({ ...BASE_INPUTS, wacc: 0.02, terminalGrowth: 0.03 });
    expect(lessCase.valid).toBe(false);
    expect(lessCase.errorCode).toBe('WACC_LTE_TERMINAL_GROWTH');
    expect(lessCase.fairValuePerShare).toBeNull();
  });

  it('handles negative FCF after SBC deduction and sets marginOfSafety to null when Fair Value <= 0', () => {
    const res = calculateDCF({
      ...BASE_INPUTS,
      fcf0: 100,
      sbc: 250,
      deductSBC: true,
      cash: 50,
      totalDebt: 500,
    });

    expect(res.valid).toBe(true);
    expect(res.fcfBase).toBe(-150);
    expect(res.enterpriseValue).toBeLessThan(0);
    expect(res.fairValuePerShare).toBeLessThan(0);
    expect(res.marginOfSafety).toBeNull();
  });

  it('sets marginOfSafety to null when Fair Value <= 0 due to heavy net debt', () => {
    const res = calculateDCF({
      ...BASE_INPUTS,
      fcf0: 100,
      cash: 0,
      totalDebt: 50000,
    });

    expect(res.valid).toBe(true);
    expect(res.fairValuePerShare).toBeLessThanOrEqual(0);
    expect(res.marginOfSafety).toBeNull();
  });

  it('sets tvShareOfEV to null when enterpriseValue is 0', () => {
    const res = calculateDCF({
      ...BASE_INPUTS,
      fcf0: 100,
      sbc: 100,
      deductSBC: true,
    });

    expect(res.valid).toBe(true);
    expect(res.fcfBase).toBe(0);
    expect(res.enterpriseValue).toBe(0);
    expect(res.tvShareOfEV).toBeNull();
    expect(res.equityValue).toBe(1000);
    expect(res.fairValuePerShare).toBe(5);
  });

  it('returns INVALID_SHARES when dilutedShares <= 0', () => {
    const zeroShares = calculateDCF({ ...BASE_INPUTS, dilutedShares: 0 });
    expect(zeroShares.valid).toBe(false);
    expect(zeroShares.errorCode).toBe('INVALID_SHARES');
    expect(zeroShares.fairValuePerShare).toBeNull();

    const negShares = calculateDCF({ ...BASE_INPUTS, dilutedShares: -10 });
    expect(negShares.valid).toBe(false);
    expect(negShares.errorCode).toBe('INVALID_SHARES');
  });

  it('returns INVALID_INPUT on malformed or non-finite inputs without throwing', () => {
    expect(calculateDCF(null).errorCode).toBe('INVALID_INPUT');
    expect(calculateDCF(undefined).valid).toBe(false);
    expect(calculateDCF({ ...BASE_INPUTS, fcf0: NaN }).errorCode).toBe('INVALID_INPUT');
    expect(calculateDCF({ ...BASE_INPUTS, wacc: Infinity }).errorCode).toBe('INVALID_INPUT');
    expect(calculateDCF({ ...BASE_INPUTS, wacc: -1 }).errorCode).toBe('INVALID_INPUT');
  });

  it('sets upsidePct to null when currentPrice <= 0', () => {
    const res = calculateDCF({ ...BASE_INPUTS, currentPrice: 0 });
    expect(res.valid).toBe(true);
    expect(res.upsidePct).toBeNull();
    expect(res.marginOfSafety).toBe(1);
  });
});

describe('calculateSensitivityMatrix', () => {
  it('generates a 5x5 matrix with exact WACC and terminalGrowth steps and marks [2][2] as base', () => {
    const matrix = calculateSensitivityMatrix(BASE_INPUTS);
    const baseDcf = calculateDCF(BASE_INPUTS);

    expect(matrix.waccValues).toEqual([0.08, 0.085, 0.09, 0.095, 0.1]);
    expect(matrix.terminalGrowthValues).toEqual([0.025, 0.0275, 0.03, 0.0325, 0.035]);
    expect(matrix.rows).toHaveLength(5);

    let baseCount = 0;
    for (let r = 0; r < 5; r += 1) {
      expect(matrix.rows[r]).toHaveLength(5);
      for (let c = 0; c < 5; c += 1) {
        const cell = matrix.rows[r][c];
        expect(cell.wacc).toBe(matrix.waccValues[r]);
        expect(cell.terminalGrowth).toBe(matrix.terminalGrowthValues[c]);
        expect(cell.valid).toBe(true);
        expect(cell.error).toBeNull();

        if (r === 2 && c === 2) {
          expect(cell.isBase).toBe(true);
          expect(cell.fairValuePerShare).toBeCloseTo(baseDcf.fairValuePerShare, 10);
          expect(cell.marginOfSafety).toBeCloseTo(baseDcf.marginOfSafety, 10);
          expect(cell.diffPct).toBeCloseTo(baseDcf.upsidePct, 10);
          baseCount += 1;
        } else {
          expect(cell.isBase).toBe(false);
        }
      }
    }
    expect(baseCount).toBe(1);

    // Lower WACC (row 0) should yield higher Fair Value than higher WACC (row 4)
    expect(matrix.rows[0][2].fairValuePerShare).toBeGreaterThan(
      matrix.rows[4][2].fairValuePerShare,
    );
    // Higher Terminal Growth (col 4) should yield higher Fair Value than lower Terminal Growth (col 0)
    expect(matrix.rows[2][4].fairValuePerShare).toBeGreaterThan(
      matrix.rows[2][0].fairValuePerShare,
    );
  });

  it('gracefully marks invalid cells where WACC <= terminalGrowth without crashing', () => {
    const tightInputs = {
      ...BASE_INPUTS,
      wacc: 0.04,
      terminalGrowth: 0.035,
    };

    const matrix = calculateSensitivityMatrix(tightInputs);
    expect(matrix.rows).toHaveLength(5);

    // Row 0 has wacc = 0.03, while terminalGrowthValues = [0.03, 0.0325, 0.035, 0.0375, 0.04]
    // All cells in row 0 have wacc <= terminalGrowth -> invalid
    for (let c = 0; c < 5; c += 1) {
      expect(matrix.rows[0][c].valid).toBe(false);
      expect(matrix.rows[0][c].fairValuePerShare).toBeNull();
      expect(matrix.rows[0][c].error).toBeTruthy();
    }

    // Row 1 has wacc = 0.035: cols 0,1 (0.03, 0.0325) are valid; cols 2,3,4 (>= 0.035) are invalid
    expect(matrix.rows[1][0].valid).toBe(true);
    expect(matrix.rows[1][1].valid).toBe(true);
    expect(matrix.rows[1][2].valid).toBe(false);
    expect(matrix.rows[1][3].valid).toBe(false);
    expect(matrix.rows[1][4].valid).toBe(false);

    // Base cell [2][2] has wacc = 0.04 > terminalGrowth = 0.035 -> valid
    expect(matrix.rows[2][2].valid).toBe(true);
    expect(matrix.rows[2][2].isBase).toBe(true);
  });
});

describe('solveReverseDCF', () => {
  it('recovers exact known uniform CAGR and passes round-trip accuracy within 1e-4 and 0.1%', () => {
    const knownCagr = 0.1425;
    const referenceDcf = calculateDCF({
      ...BASE_INPUTS,
      g1: knownCagr,
      g2: knownCagr,
    });

    const reverse = solveReverseDCF({
      ...BASE_INPUTS,
      currentPrice: referenceDcf.fairValuePerShare,
    });

    expect(reverse.valid).toBe(true);
    expect(reverse.outOfRange).toBe(false);
    expect(reverse.bound).toBeNull();
    expect(reverse.error).toBeNull();
    expect(reverse.impliedCagr).toBeCloseTo(knownCagr, 5);
    expect(reverse.iterations).toBeGreaterThan(0);
    expect(reverse.iterations).toBeLessThanOrEqual(100);

    // Round-trip verification
    const roundTrip = calculateDCF({
      ...BASE_INPUTS,
      g1: reverse.impliedCagr,
      g2: reverse.impliedCagr,
      currentPrice: referenceDcf.fairValuePerShare,
    });

    const absDiff = Math.abs(roundTrip.fairValuePerShare - referenceDcf.fairValuePerShare);
    const relDiff = absDiff / referenceDcf.fairValuePerShare;

    expect(absDiff).toBeLessThanOrEqual(1e-4);
    expect(relDiff).toBeLessThan(0.001);
    expect(reverse.dcfResult.fairValuePerShare).toBeCloseTo(roundTrip.fairValuePerShare, 10);
  });

  it('passes round-trip accuracy for negative, moderate, and high implied CAGRs', () => {
    const testRates = [-0.15, 0.0, 0.065, 0.25, 0.48];

    for (const rate of testRates) {
      const target = calculateDCF({ ...BASE_INPUTS, g1: rate, g2: rate }).fairValuePerShare;
      const res = solveReverseDCF({ ...BASE_INPUTS, currentPrice: target });

      expect(res.valid).toBe(true);
      expect(res.outOfRange).toBe(false);
      expect(res.impliedCagr).toBeCloseTo(rate, 5);

      const check = calculateDCF({
        ...BASE_INPUTS,
        g1: res.impliedCagr,
        g2: res.impliedCagr,
        currentPrice: target,
      });
      expect(Math.abs(check.fairValuePerShare - target)).toBeLessThanOrEqual(1e-4);
      expect(Math.abs(check.fairValuePerShare - target) / target).toBeLessThan(0.001);
    }
  });

  it('requires a higher implied CAGR when SBC is deducted from FCF', () => {
    const withoutSbc = solveReverseDCF({ ...BASE_INPUTS, deductSBC: false });
    const withSbc = solveReverseDCF({ ...BASE_INPUTS, deductSBC: true });

    expect(withoutSbc.valid).toBe(true);
    expect(withSbc.valid).toBe(true);
    expect(withSbc.impliedCagr).toBeGreaterThan(withoutSbc.impliedCagr);
  });

  it('flags outOfRange with bound below_min for extremely low currentPrice', () => {
    const res = solveReverseDCF({
      ...BASE_INPUTS,
      currentPrice: 1,
    });

    expect(res.valid).toBe(true);
    expect(res.outOfRange).toBe(true);
    expect(res.bound).toBe('below_min');
    expect(res.impliedCagr).toBeNull();
    expect(res.minPrice).toBeGreaterThan(1);
    expect(res.maxPrice).toBeGreaterThan(res.minPrice);
  });

  it('flags outOfRange with bound above_max for extremely high currentPrice', () => {
    const res = solveReverseDCF({
      ...BASE_INPUTS,
      currentPrice: 100000,
    });

    expect(res.valid).toBe(true);
    expect(res.outOfRange).toBe(true);
    expect(res.bound).toBe('above_max');
    expect(res.impliedCagr).toBeNull();
    expect(res.maxPrice).toBeLessThan(100000);
  });

  it('returns valid: false, outOfRange: true, bound: non_positive_fcf when FCF_base <= 0', () => {
    const negFcf = solveReverseDCF({
      ...BASE_INPUTS,
      fcf0: 100,
      sbc: 150,
      deductSBC: true,
    });

    expect(negFcf.valid).toBe(false);
    expect(negFcf.outOfRange).toBe(true);
    expect(negFcf.bound).toBe('non_positive_fcf');
    expect(negFcf.errorCode).toBe('NON_POSITIVE_FCF');
    expect(negFcf.impliedCagr).toBeNull();
    expect(negFcf.error).toBeTruthy();

    const zeroFcf = solveReverseDCF({
      ...BASE_INPUTS,
      fcf0: 120,
      sbc: 120,
      deductSBC: true,
    });

    expect(zeroFcf.valid).toBe(false);
    expect(zeroFcf.outOfRange).toBe(true);
    expect(zeroFcf.bound).toBe('non_positive_fcf');
    expect(zeroFcf.errorCode).toBe('NON_POSITIVE_FCF');
  });

  it('propagates WACC_LTE_TERMINAL_GROWTH error cleanly without throwing', () => {
    const res = solveReverseDCF({
      ...BASE_INPUTS,
      wacc: 0.03,
      terminalGrowth: 0.04,
    });

    expect(res.valid).toBe(false);
    expect(res.errorCode).toBe('WACC_LTE_TERMINAL_GROWTH');
    expect(res.impliedCagr).toBeNull();
    expect(res.outOfRange).toBe(false);
  });

  it('respects custom solver options', () => {
    const target = calculateDCF({ ...BASE_INPUTS, g1: 0.12, g2: 0.12 }).fairValuePerShare;
    const res = solveReverseDCF(
      { ...BASE_INPUTS, currentPrice: target },
      { minRate: 0.0, maxRate: 0.10, maxIterations: 50, tolerance: 1e-6 },
    );

    expect(res.valid).toBe(true);
    expect(res.outOfRange).toBe(true);
    expect(res.bound).toBe('above_max');
  });
});
