import { describe, it, expect } from 'vitest';
import { computeFinalSplits, computeItemizedParticipantSplits } from '../utils/splits';

// Thin wrapper matching the legacy calculateSplit shape so the UI contract is tested
function calculateSplit({ amount, splitWith, splitType, splitsData, paidBy }) {
  if (!amount || amount <= 0 || !splitWith || splitWith.length === 0) {
    return [];
  }

  const amounts = computeFinalSplits({ amount, splitWith, splitType, splitsData });

  return splitWith.map(friendName => ({
    name: friendName,
    amount_owed: Number(amounts[friendName]),
    amount_paid: friendName === paidBy ? Number(amount) : 0
  }));
}

// Function to validate split total consistency
function validateSplitTotals({ amount, splitWith, splitType, splitsData }) {
  if (!amount || !splitWith || splitWith.length === 0) return false;

  const getSplitTotal = () => {
    return splitWith.reduce((sum, f) => sum + parseFloat(splitsData[f] || 0), 0);
  };

  if (splitType === 'percentage') {
    return Math.abs(getSplitTotal() - 100) < 0.1;
  } else if (splitType === 'exact') {
    return Math.abs(getSplitTotal() - parseFloat(amount)) < 0.01;
  }
  return true;
}

describe('Split Calculations Logic', () => {
  describe('Equal Split Type', () => {
    it('divides amount equally among participants', () => {
      const result = calculateSplit({
        amount: 300,
        splitWith: ['You', 'Alice', 'Bob'],
        splitType: 'equal',
        paidBy: 'You'
      });

      expect(result).toHaveLength(3);
      expect(result[0]).toEqual({ name: 'You', amount_owed: 100, amount_paid: 300 });
      expect(result[1]).toEqual({ name: 'Alice', amount_owed: 100, amount_paid: 0 });
      expect(result[2]).toEqual({ name: 'Bob', amount_owed: 100, amount_paid: 0 });
    });

    it('absorbs the rounding remainder into the last participant so shares sum to the total', () => {
      const result = calculateSplit({
        amount: 100,
        splitWith: ['You', 'Alice', 'Bob'],
        splitType: 'equal',
        paidBy: 'You'
      });

      // 100 / 3 = 33.333... -> first two get 33.33, last absorbs the remainder -> 33.34
      expect(result[0].amount_owed).toBe(33.33);
      expect(result[1].amount_owed).toBe(33.33);
      expect(result[2].amount_owed).toBe(33.34);
      expect(result.reduce((sum, r) => sum + r.amount_owed, 0)).toBe(100);
    });

    it('returns empty list if amount is zero or negative', () => {
      const result = calculateSplit({
        amount: 0,
        splitWith: ['You', 'Alice'],
        splitType: 'equal',
        paidBy: 'You'
      });
      expect(result).toEqual([]);
    });

    it('returns empty list if splitWith is empty', () => {
      const result = calculateSplit({
        amount: 100,
        splitWith: [],
        splitType: 'equal',
        paidBy: 'You'
      });
      expect(result).toEqual([]);
    });
  });

  describe('Percentage Split Type', () => {
    it('calculates custom amounts owed based on percentages', () => {
      const result = calculateSplit({
        amount: 500,
        splitWith: ['You', 'Alice'],
        splitType: 'percentage',
        splitsData: { 'You': '60', 'Alice': '40' },
        paidBy: 'You'
      });

      expect(result[0].amount_owed).toBe(300); // 60% of 500
      expect(result[1].amount_owed).toBe(200); // 40% of 500
    });

    it('validates that percentage totals sum to exactly 100%', () => {
      const isValid = validateSplitTotals({
        amount: 500,
        splitWith: ['You', 'Alice'],
        splitType: 'percentage',
        splitsData: { 'You': '60', 'Alice': '40' }
      });
      expect(isValid).toBe(true);

      const isInvalid = validateSplitTotals({
        amount: 500,
        splitWith: ['You', 'Alice'],
        splitType: 'percentage',
        splitsData: { 'You': '50', 'Alice': '40' }
      });
      expect(isInvalid).toBe(false);
    });
  });

  describe('Exact Amount Split Type', () => {
    it('allocates direct exact amounts', () => {
      const result = calculateSplit({
        amount: 450,
        splitWith: ['You', 'Alice', 'Bob'],
        splitType: 'exact',
        splitsData: { 'You': '150', 'Alice': '200', 'Bob': '100' },
        paidBy: 'You'
      });

      expect(result[0].amount_owed).toBe(150);
      expect(result[1].amount_owed).toBe(200);
      expect(result[2].amount_owed).toBe(100);
    });

    it('validates that exact amounts sum up to the total amount', () => {
      const isValid = validateSplitTotals({
        amount: 450,
        splitWith: ['You', 'Alice', 'Bob'],
        splitType: 'exact',
        splitsData: { 'You': '150', 'Alice': '200', 'Bob': '100' }
      });
      expect(isValid).toBe(true);

      const isInvalid = validateSplitTotals({
        amount: 450,
        splitWith: ['You', 'Alice', 'Bob'],
        splitType: 'exact',
        splitsData: { 'You': '150', 'Alice': '200', 'Bob': '90' }
      });
      expect(isInvalid).toBe(false);
    });
  });

  describe('Itemized Receipt Split Type', () => {
    it('prorates taxes and fees across participants based on assigned bill items', () => {
      const items = [
        { id: 'i1', name: 'Pizza', qty: 1, totalPrice: 300 },
        { id: 'i2', name: 'Salad', qty: 1, totalPrice: 100 },
      ];
      // Total bill is 440 (10% tax/delivery on 400) -> You got Pizza (300 -> 330), Alice got Salad (100 -> 110)
      const { shares } = computeItemizedParticipantSplits({
        items,
        itemAssignees: { i1: ['You'], i2: ['Alice'] },
        splitWith: ['You', 'Alice'],
        totalAmount: 440,
      });

      expect(shares.You).toBe('330.00');
      expect(shares.Alice).toBe('110.00');
    });

    it('absorbs rounding remainders cleanly so itemized shares match total bill', () => {
      const items = [
        { id: 'i1', name: 'Shared Platter', qty: 1, totalPrice: 100 },
      ];
      const { shares } = computeItemizedParticipantSplits({
        items,
        itemAssignees: {},
        splitWith: ['You', 'Alice', 'Bob'],
        totalAmount: 100,
      });

      const sum = Number(shares.You) + Number(shares.Alice) + Number(shares.Bob);
      expect(sum).toBeCloseTo(100, 2);
    });
  });
});
