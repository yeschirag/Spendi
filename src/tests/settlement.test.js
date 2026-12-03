import { describe, it, expect, vi, beforeEach } from 'vitest';
import { computeSettlementPlan, computePairwisePlan, getSettlementPlan, recordSettlement, deleteSettlement } from '../services/settlement';
import * as db from '../services/db';
import { supabase } from '../lib/supabase';

describe('Settlement planner', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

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

  it('computes 3-way multi-debt settlement cleanly', () => {
    const balances = {
      alice: 60,
      bob: 30,
      charlie: -40,
      david: -50
    };

    const result = computeSettlementPlan(balances);
    expect(result.length).toBeGreaterThan(0);
    const sumTransactions = result.reduce((s, tx) => s + tx.amount, 0);
    expect(sumTransactions).toBeCloseTo(90, 2);
  });

  describe('getSettlementPlan integration with confirmed settlements', () => {
    it('factors in confirmed settlements so already-settled debts are not re-proposed', async () => {
      vi.spyOn(db, 'getGroupDetails').mockResolvedValue({
        group: {
          id: 'group-100',
          group_members: [{ user_id: 'user-a' }, { user_id: 'user-b' }]
        },
        expenses: [
          {
            id: 'exp-1',
            amount: 100,
            expense_participants: [
              { user_id: 'user-a', amount_paid: 100, amount_owed: 50 },
              { user_id: 'user-b', amount_paid: 0, amount_owed: 50 }
            ]
          }
        ]
      });

      // User B already settled 50 to User A
      supabase.from = vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({
              data: [
                { payer_id: 'user-b', payee_id: 'user-a', amount: 50, status: 'confirmed' }
              ],
              error: null
            })
          })
        })
      });

      const plan = await getSettlementPlan('group-100');
      expect(plan).toEqual([]);
    });
  });

  describe('recordSettlement', () => {
    it('records a 1-on-1 settlement without requiring groupId', async () => {
      const mockSettlement = {
        id: 'settle-1',
        payer_id: 'user-b',
        payee_id: 'user-a',
        group_id: null,
        amount: 50,
        currency: 'INR',
        status: 'confirmed'
      };

      supabase.from = vi.fn().mockReturnValue({
        insert: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({ data: mockSettlement, error: null })
          })
        })
      });

      const result = await recordSettlement({
        payerId: 'user-b',
        payeeId: 'user-a',
        amount: 50
      });

      expect(result).toEqual(mockSettlement);
    });

    it('throws error when required settlement parameters are missing', async () => {
      await expect(recordSettlement({ payerId: 'user-b', amount: 50 }))
        .rejects.toThrow('Missing or invalid settlement data');

      await expect(recordSettlement({ payerId: 'user-b', payeeId: 'user-a', amount: 0 }))
        .rejects.toThrow('Missing or invalid settlement data');
    });
  });

  describe('computePairwisePlan & deleteSettlement', () => {
    it('computes direct unsimplified pairwise edges netted with settlements', () => {
      const expenses = [
        {
          id: 'exp-1',
          amount: 300,
          expense_participants: [
            { user_id: 'a', amount_paid: 300, amount_owed: 100 },
            { user_id: 'b', amount_paid: 0, amount_owed: 100 },
            { user_id: 'c', amount_paid: 0, amount_owed: 100 },
          ],
        },
        {
          id: 'exp-2',
          amount: 120,
          expense_participants: [
            { user_id: 'b', amount_paid: 120, amount_owed: 60 },
            { user_id: 'c', amount_paid: 0, amount_owed: 60 },
          ],
        },
      ];
      const settlements = [{ payer_id: 'b', payee_id: 'a', amount: 100 }];

      const plan = computePairwisePlan(expenses, settlements);
      expect(plan).toEqual([
        { from_user_id: 'c', to_user_id: 'a', amount: 100 },
        { from_user_id: 'c', to_user_id: 'b', amount: 60 },
      ]);
    });

    it('throws when trying to undo an unauthorized settlement returning 0 rows', async () => {
      supabase.from = vi.fn().mockReturnValue({
        delete: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            select: vi.fn().mockResolvedValue({ data: [], error: null }),
          }),
        }),
      });

      await expect(deleteSettlement('settle-unauthorized')).rejects.toThrow(/undo/i);
    });
  });
});
