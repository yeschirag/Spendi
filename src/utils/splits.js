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

  const totalCents = toCents(amount);

  if (splitType === 'percentage') {
    if (splitWith.length === 0) return {};
    const pctValues = splitWith.map((name) => Math.max(0, parseFloat(splitsData[name]) || 0));
    const pctSum = pctValues.reduce((s, v) => s + v, 0);
    const centsList = pctValues.map((pct) => Math.round((totalCents * pct) / 100));

    // Absorb any 1-2 cent rounding drift into the last participant when percentages total ~100%
    if (totalCents > 0 && Math.abs(pctSum - 100) <= 0.1) {
      const currentSum = centsList.reduce((s, c) => s + c, 0);
      const diff = totalCents - currentSum;
      if (diff !== 0) {
        let absorbIdx = centsList.length - 1;
        for (let i = centsList.length - 1; i >= 0; i -= 1) {
          if (centsList[i] > 0) {
            absorbIdx = i;
            break;
          }
        }
        centsList[absorbIdx] = Math.max(0, centsList[absorbIdx] + diff);
      }
    }

    return Object.fromEntries(
      splitWith.map((name, idx) => [name, (centsList[idx] / 100).toFixed(2)])
    );
  }

  if (splitType === 'shares') {
    if (splitWith.length === 0) return {};
    const shareValues = splitWith.map((name) => {
      const parsed = parseFloat(splitsData[name]);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 1;
    });
    const shareSum = shareValues.reduce((s, v) => s + v, 0);
    if (shareSum <= 0 || totalCents <= 0) {
      return Object.fromEntries(splitWith.map((name) => [name, '0.00']));
    }
    const centsList = shareValues.map((sh) => Math.floor((totalCents * sh) / shareSum));
    const currentSum = centsList.reduce((s, c) => s + c, 0);
    const diff = totalCents - currentSum;
    if (diff !== 0 && centsList.length > 0) {
      centsList[centsList.length - 1] += diff;
    }
    return Object.fromEntries(
      splitWith.map((name, idx) => [name, (centsList[idx] / 100).toFixed(2)])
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

/**
 * Compute per-person shares from digitalized receipt line items.
 * Unassigned items split equally across all selected participants.
 * Taxes, fees, discounts, and round-off are prorated proportionally so the
 * resulting exact participant shares sum precisely to totalAmount.
 */
export const computeItemizedParticipantSplits = ({
  items = [],
  itemAssignees = {},
  splitWith = ['You'],
  totalAmount = 0,
}) => {
  const activePeople = splitWith && splitWith.length > 0 ? splitWith : ['You'];
  const rawCents = Object.fromEntries(activePeople.map((p) => [p, 0]));

  let itemsCentsSum = 0;
  items.forEach((item, idx) => {
    const itemId = item.id || `item-${idx + 1}`;
    const itemTotalCents = toCents(item.totalPrice);
    if (itemTotalCents <= 0) return;
    itemsCentsSum += itemTotalCents;

    const assignedRaw = Array.isArray(itemAssignees[itemId])
      ? itemAssignees[itemId].filter((p) => activePeople.includes(p))
      : [];
    const sharedBy = assignedRaw.length > 0 ? assignedRaw : activePeople;

    const base = Math.floor(itemTotalCents / sharedBy.length);
    const rem = itemTotalCents - base * sharedBy.length;
    sharedBy.forEach((person, pIdx) => {
      rawCents[person] += pIdx === sharedBy.length - 1 ? base + rem : base;
    });
  });

  const targetCents = toCents(totalAmount) > 0 ? toCents(totalAmount) : itemsCentsSum;
  if (itemsCentsSum <= 0 || targetCents <= 0) {
    return {
      shares: Object.fromEntries(activePeople.map((p) => [p, '0.00'])),
      itemsTotal: Number((itemsCentsSum / 100).toFixed(2)),
      adjustmentTotal: 0,
    };
  }

  const ratio = targetCents / itemsCentsSum;
  const scaled = activePeople.map((p) => ({
    name: p,
    cents: Math.floor(rawCents[p] * ratio),
  }));

  const scaledSum = scaled.reduce((s, e) => s + e.cents, 0);
  const diff = targetCents - scaledSum;
  if (scaled.length > 0 && diff !== 0) {
    // Absorb rounding remainder into the last participant with a non-zero share (or last overall)
    let absorbIdx = scaled.length - 1;
    for (let i = scaled.length - 1; i >= 0; i -= 1) {
      if (scaled[i].cents > 0) {
        absorbIdx = i;
        break;
      }
    }
    scaled[absorbIdx].cents += diff;
  }

  return {
    shares: Object.fromEntries(scaled.map(({ name, cents }) => [name, (cents / 100).toFixed(2)])),
    itemsTotal: Number((itemsCentsSum / 100).toFixed(2)),
    adjustmentTotal: Number(((targetCents - itemsCentsSum) / 100).toFixed(2)),
  };
};

/**
 * Derive current user's personal financial involvement on an expense row:
 * handles single payer, multi-payer, "paid by someone else" where user is excluded, etc.
 */
export const computeExpenseUserShare = (expense, userId) => {
  if (!expense) {
    return { youPaid: 0, youOwed: 0, net: 0, isInvolved: false, personalCost: 0 };
  }

  const participants = expense.expense_participants || [];
  if (participants.length > 0 && userId) {
    const mine = participants.find((p) => p.user_id === userId);
    if (!mine) {
      return { youPaid: 0, youOwed: 0, net: 0, isInvolved: false, personalCost: 0 };
    }
    const youPaid = Number(mine.amount_paid || 0);
    const youOwed = Number(mine.amount_owed || 0);
    const net = Number((youPaid - youOwed).toFixed(2));
    return { youPaid, youOwed, net, isInvolved: true, personalCost: youOwed };
  }

  // Fallback for pre-hydration / unit mocks shaped with paidBy & splitsData['You']
  const paidByYou = expense.paidBy === 'You' || (Array.isArray(expense.paidByNames) && expense.paidByNames.includes('You'));
  const youPaid = Number(expense.paidByMap?.You ?? (paidByYou ? expense.amount : 0)) || 0;
  const splitWith = Array.isArray(expense.splitWith) ? expense.splitWith : [];
  const inSplit = splitWith.includes('You');
  let youOwed = 0;
  if (inSplit) {
    if (expense.splitsData && expense.splitsData.You !== undefined) {
      youOwed = Number(expense.splitsData.You) || 0;
    } else if (splitWith.length > 0) {
      youOwed = Number(((Number(expense.amount) || 0) / splitWith.length).toFixed(2));
    }
  }
  const isInvolved = youPaid > 0 || inSplit;
  return {
    youPaid,
    youOwed,
    net: Number((youPaid - youOwed).toFixed(2)),
    isInvolved,
    personalCost: youOwed,
  };
};
