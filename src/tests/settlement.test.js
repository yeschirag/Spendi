import { describe, it, expect } from 'vitest';
import { computeSettlementPlan } from '../services/settlement';

describe('Settlement planner', () => {
  it('reduces balances to a small set of payments', () => {
    const balances = {
      a: 120,
      b: -50,
      c: -70
    };

    const result = computeSettlementPlan(balances);

    expect(result.length).toBeLessThanOrEqual(2);
    expect(result.every(tx => tx.amount > 0)).toBe(true);

    const total = result.reduce((sum, tx) => sum + tx.amount, 0);
    expect(total).toBeCloseTo(120, 2);

    const net = Object.keys(balances).reduce((acc, userId) => {
      acc[userId] = balances[userId];
      return acc;
    }, {});

    result.forEach((tx) => {
      net[tx.to_user_id] -= tx.amount;
      net[tx.from_user_id] += tx.amount;
    });

    expect(Object.values(net).every(value => Math.abs(value) < 0.01)).toBe(true);
  });

  it('handles an already settled group', () => {
    const balances = {
      a: 0,
      b: 0,
      c: 0
    };

    expect(computeSettlementPlan(balances)).toEqual([]);
  });

  it('handles odd-cent rounding', () => {
    const balances = {
      a: 10.01,
      b: -10.01
    };

    const result = computeSettlementPlan(balances);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ from_user_id: 'b', to_user_id: 'a', amount: 10.01 });
  });
});
