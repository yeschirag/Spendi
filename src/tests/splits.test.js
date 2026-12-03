import { describe, it, expect } from 'vitest';
import {
  computeEqualSplits,
  computeFinalSplits,
  getSplitTotal,
  computeExpenseUserShare
} from '../utils/splits';

describe('computeEqualSplits', () => {
  it('divides amount equally among participants', () => {
    const result = computeEqualSplits(300, ['Alice', 'Bob', 'Charlie']);
    expect(result).toHaveLength(3);
    result.forEach(r => expect(r.amount).toBe(100));
  });

  it('absorbs rounding remainder into last participant', () => {
    // 100 / 3 = 33.33... -> last gets 33.34
    const result = computeEqualSplits(100, ['Alice', 'Bob', 'Charlie']);
    expect(result[0].amount).toBe(33.33);
    expect(result[1].amount).toBe(33.33);
    expect(result[2].amount).toBe(33.34);
    expect(result.reduce((s, r) => s + r.amount, 0)).toBe(100);
  });

  it('handles whole-number division without remainder', () => {
    const result = computeEqualSplits(90, ['A', 'B', 'C']);
    result.forEach(r => expect(r.amount).toBe(30));
  });

  it('handles single participant (whole amount)', () => {
    const result = computeEqualSplits(250, ['Alice']);
    expect(result).toHaveLength(1);
    expect(result[0].amount).toBe(250);
  });

  it('handles two participants', () => {
    const result = computeEqualSplits(50, ['Alice', 'Bob']);
    expect(result[0].amount).toBe(25);
    expect(result[1].amount).toBe(25);
  });

  it('returns empty array for empty participants', () => {
    expect(computeEqualSplits(100, [])).toEqual([]);
    expect(computeEqualSplits(100, null)).toEqual([]);
    expect(computeEqualSplits(100, undefined)).toEqual([]);
  });

  it('returns empty array for zero or negative amount', () => {
    expect(computeEqualSplits(0, ['A', 'B'])).toEqual([]);
    expect(computeEqualSplits(-50, ['A', 'B'])).toEqual([]);
  });

  it('handles decimal amounts correctly', () => {
    // 45.67 / 3 = 15.2233... -> 15.22, 15.22, 15.23
    const result = computeEqualSplits(45.67, ['A', 'B', 'C']);
    expect(result[0].amount).toBe(15.22);
    expect(result[1].amount).toBe(15.22);
    expect(result[2].amount).toBe(15.23);
    expect(result.reduce((s, r) => s + r.amount, 0)).toBeCloseTo(45.67, 2);
  });

  it('handles large amounts', () => {
    const result = computeEqualSplits(1000000, ['A', 'B']);
    expect(result[0].amount).toBe(500000);
    expect(result[1].amount).toBe(500000);
  });

  it('preserves participant names correctly', () => {
    const names = ['Alice', 'Bob', 'Carol'];
    const result = computeEqualSplits(30, names);
    expect(result.map(r => r.name)).toEqual(names);
  });
});

describe('computeFinalSplits', () => {
  describe('equal split type', () => {
    it('returns correct per-person amounts as string', () => {
      const result = computeFinalSplits({
        amount: 200,
        splitWith: ['You', 'Alice'],
        splitType: 'equal'
      });
      expect(result['You']).toBe('100.00');
      expect(result['Alice']).toBe('100.00');
    });

    it('handles empty splitWith array', () => {
      const result = computeFinalSplits({
        amount: 100,
        splitWith: [],
        splitType: 'equal'
      });
      expect(result).toEqual({});
    });

    it('defaults to equal when splitType is undefined', () => {
      const result = computeFinalSplits({
        amount: 100,
        splitWith: ['A', 'B']
      });
      expect(result['A']).toBe('50.00');
      expect(result['B']).toBe('50.00');
    });
  });

  describe('percentage split type', () => {
    it('calculates percentage-based amounts', () => {
      const result = computeFinalSplits({
        amount: 200,
        splitWith: ['Alice', 'Bob'],
        splitType: 'percentage',
        splitsData: { Alice: '75', Bob: '25' }
      });
      expect(result['Alice']).toBe('150.00');
      expect(result['Bob']).toBe('50.00');
    });

    it('handles 50/50 split', () => {
      const result = computeFinalSplits({
        amount: 100,
        splitWith: ['A', 'B'],
        splitType: 'percentage',
        splitsData: { A: '50', B: '50' }
      });
      expect(result['A']).toBe('50.00');
      expect(result['B']).toBe('50.00');
    });

    it('handles missing percentage data gracefully', () => {
      const result = computeFinalSplits({
        amount: 100,
        splitWith: ['A', 'B'],
        splitType: 'percentage',
        splitsData: {}
      });
      expect(result['A']).toBe('0.00');
      expect(result['B']).toBe('0.00');
    });

    it('handles non-numeric percentage values', () => {
      const result = computeFinalSplits({
        amount: 100,
        splitWith: ['A', 'B'],
        splitType: 'percentage',
        splitsData: { A: 'abc', B: '50' }
      });
      expect(result['A']).toBe('0.00');
      expect(result['B']).toBe('50.00');
    });
  });

  describe('exact split type', () => {
    it('returns exact amounts entered by user', () => {
      const result = computeFinalSplits({
        amount: 100,
        splitWith: ['A', 'B', 'C'],
        splitType: 'exact',
        splitsData: { A: '30', B: '50', C: '20' }
      });
      expect(result['A']).toBe('30.00');
      expect(result['B']).toBe('50.00');
      expect(result['C']).toBe('20.00');
    });

    it('handles missing exact data gracefully', () => {
      const result = computeFinalSplits({
        amount: 100,
        splitWith: ['A', 'B'],
        splitType: 'exact',
        splitsData: {}
      });
      expect(result['A']).toBe('0.00');
      expect(result['B']).toBe('0.00');
    });

    it('handles decimal exact amounts', () => {
      const result = computeFinalSplits({
        amount: 100,
        splitWith: ['A', 'B'],
        splitType: 'exact',
        splitsData: { A: '33.33', B: '66.67' }
      });
      expect(result['A']).toBe('33.33');
      expect(result['B']).toBe('66.67');
    });
  });
});

describe('getSplitTotal', () => {
  it('sums all split values', () => {
    const total = getSplitTotal(['A', 'B', 'C'], { A: '25.50', B: '30.25', C: '44.25' });
    expect(total).toBe(100);
  });

  it('returns 0 for empty splitsData', () => {
    expect(getSplitTotal(['A', 'B'], {})).toBe(0);
    expect(getSplitTotal(['A'], null)).toBe(0);
  });

  it('handles non-numeric values gracefully', () => {
    const total = getSplitTotal(['A', 'B'], { A: 'abc', B: '50' });
    expect(total).toBe(50);
  });

  it('handles partial data', () => {
    const total = getSplitTotal(['A', 'B', 'C'], { A: '25', C: '75' });
    expect(total).toBe(100);
  });

  it('handles numeric values directly', () => {
    const total = getSplitTotal(['A', 'B'], { A: 30, B: 70 });
    expect(total).toBe(100);
  });

  it('handles zero values', () => {
    const total = getSplitTotal(['A', 'B'], { A: '0', B: '100' });
    expect(total).toBe(100);
  });
});

describe('computeFinalSplits weighted shares & percentage penny absorption', () => {
  it('allocates shares proportionally and absorbs odd cents on the last positive contributor', () => {
    const result = computeFinalSplits({
      amount: 100,
      splitWith: ['Alice', 'Bob', 'Carol'],
      splitType: 'shares',
      splitsData: { Alice: '1', Bob: '2', Carol: '0' },
    });
    expect(result).toEqual({ Alice: '33.33', Bob: '66.67', Carol: '0.00' });
  });

  it('absorbs percentage rounding cents cleanly', () => {
    const result = computeFinalSplits({
      amount: 100,
      splitWith: ['Alice', 'Bob', 'Carol'],
      splitType: 'percentage',
      splitsData: { Alice: '33.33', Bob: '33.33', Carol: '33.34' },
    });
    const total = Object.values(result).reduce((sum, v) => sum + Number(v), 0);
    expect(total).toBeCloseTo(100, 2);
  });
});

describe('computeExpenseUserShare', () => {
  it('computes net, paid, and owed for multi-payer expenses', () => {
    const exp = {
      amount: 300,
      expense_participants: [
        { user_id: 'u1', amount_paid: 200, amount_owed: 100 },
        { user_id: 'u2', amount_paid: 100, amount_owed: 200 },
      ],
    };
    expect(computeExpenseUserShare(exp, 'u1')).toEqual({
      youPaid: 200,
      youOwed: 100,
      net: 100,
      isInvolved: true,
      personalCost: 100,
    });
    expect(computeExpenseUserShare(exp, 'u3')).toEqual({
      youPaid: 0,
      youOwed: 0,
      net: 0,
      isInvolved: false,
      personalCost: 0,
    });
  });
});
