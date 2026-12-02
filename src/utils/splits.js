/**
 * Shared split-math helpers for Spendi.
 *
 * Equal splits always absorb the rounding remainder into the LAST participant
 * so the per-person shares sum exactly to the bill total (no 99.99 drift on a
 * ₹100 bill split 3 ways → 33.33 / 33.33 / 33.34).
 */

const toCents = (value) => Math.round((Number(value) || 0) * 100);

/**
 * Compute equal per-person amounts for a bill.
 * @param {number|string} amount - Bill total
 * @param {string[]} participants - Participant names, last one absorbs remainder
 * @returns {Array<{name: string, amount: number}>}
 */
export const computeEqualSplits = (amount, participants) => {
  if (!participants || participants.length === 0) return [];
  if (!amount || Number(amount) <= 0) return [];

  const totalCents = toCents(amount);
  const baseCents = Math.floor(totalCents / participants.length);

  return participants.map((name, index) => ({
    name,
    amount:
      index === participants.length - 1
        ? (totalCents - baseCents * (participants.length - 1)) / 100
        : baseCents / 100
  }));
};

/**
 * Compute the final per-person amounts for a bill, keyed by participant name.
 * Supports 'equal', 'percentage' and 'exact' split types.
 * @param {Object} opts
 * @param {number|string} opts.amount - Bill total
 * @param {string[]} opts.splitWith - Participant names
 * @param {string} [opts.splitType] - 'equal' | 'percentage' | 'exact'
 * @param {Object} [opts.splitsData] - Per-person % or ₹ values for non-equal splits
 * @returns {Record<string, string>} name -> "amount" (2 dp string)
 */
export const computeFinalSplits = ({ amount, splitWith = [], splitType = 'equal', splitsData = {} }) => {
  if (splitType === 'equal') {
    const entries = computeEqualSplits(amount, splitWith);
    return Object.fromEntries(entries.map(({ name, amount: amt }) => [name, amt.toFixed(2)]));
  }

  if (splitType === 'percentage') {
    return Object.fromEntries(
      splitWith.map((name) => [
        name,
        ((Number(amount) || 0) * ((parseFloat(splitsData[name]) || 0) / 100)).toFixed(2)
      ])
    );
  }

  // exact — use the values the user entered
  return Object.fromEntries(
    splitWith.map((name) => [name, (parseFloat(splitsData[name]) || 0).toFixed(2)])
  );
};

/**
 * Sum of the per-person split values currently entered.
 * @param {string[]} splitWith - Participant names
 * @param {Object} splitsData - Per-person values
 * @returns {number}
 */
export const getSplitTotal = (splitWith = [], splitsData = {}) =>
  splitWith.reduce((sum, name) => sum + (parseFloat(splitsData?.[name]) || 0), 0);
