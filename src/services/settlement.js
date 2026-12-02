import { getGroupDetails } from './db';
import { supabase } from '../lib/supabase';

const roundMoney = (value) => Number(Math.round((value + Number.EPSILON) * 100) / 100);

export const computeSettlementPlan = (netBalances = {}) => {
  const entries = Object.entries(netBalances)
    .map(([userId, balance]) => ({
      userId,
      amount: roundMoney(Number(balance) || 0)
    }))
    .filter(({ amount }) => Math.abs(amount) > 0.01);

  const creditors = [];
  const debtors = [];

  entries.forEach(({ userId, amount }) => {
    if (amount > 0) {
      creditors.push({ userId, amount });
    } else {
      debtors.push({ userId, amount: Math.abs(amount) });
    }
  });

  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  const transactions = [];
  let creditorIndex = 0;
  let debtorIndex = 0;

  while (creditorIndex < creditors.length && debtorIndex < debtors.length) {
    const creditor = creditors[creditorIndex];
    const debtor = debtors[debtorIndex];
    const amount = roundMoney(Math.min(creditor.amount, debtor.amount));

    if (amount > 0.01) {
      transactions.push({
        from_user_id: debtor.userId,
        to_user_id: creditor.userId,
        amount
      });
    }

    creditor.amount = roundMoney(creditor.amount - amount);
    debtor.amount = roundMoney(debtor.amount - amount);

    if (creditor.amount <= 0.01) creditorIndex += 1;
    if (debtor.amount <= 0.01) debtorIndex += 1;
  }

  return transactions;
};

export const getSettlementPlan = async (groupId) => {
  if (!groupId) return [];

  try {
    const [details, settlementsRes] = await Promise.all([
      getGroupDetails(groupId),
      supabase
        .from('settlements')
        .select('payer_id, payee_id, amount, status')
        .eq('group_id', groupId)
        .eq('status', 'confirmed')
    ]);

    const group = details?.group || details;
    const expenses = details?.expenses || group?.expenses || [];
    if (!group || !group.group_members) return [];

    const netBalances = {};

    group.group_members.forEach((member) => {
      if (member.user_id) {
        netBalances[member.user_id] = 0;
      }
    });

    expenses.forEach((expense) => {
      const participants = expense.expense_participants || [];
      participants.forEach((participant) => {
        const userId = participant.user_id;
        if (!userId) return;

        netBalances[userId] = (netBalances[userId] || 0)
          + Number(participant.amount_paid || 0)
          - Number(participant.amount_owed || 0);
      });
    });

    // Factor in confirmed settlements for this group
    if (!settlementsRes.error && settlementsRes.data) {
      settlementsRes.data.forEach((settlement) => {
        const payerId = settlement.payer_id;
        const payeeId = settlement.payee_id;
        const amount = Number(settlement.amount || 0);

        if (payerId && netBalances[payerId] !== undefined) {
          netBalances[payerId] += amount;
        }
        if (payeeId && netBalances[payeeId] !== undefined) {
          netBalances[payeeId] -= amount;
        }
      });
    }

    return computeSettlementPlan(netBalances);
  } catch (error) {
    console.error('Error building settlement plan:', error);
    return [];
  }
};

export const recordSettlement = async ({ groupId = null, payerId, payeeId, amount, note = 'Settled through Spendi' }) => {
  if (!payerId || !payeeId || !amount || Number(amount) <= 0) {
    throw new Error('Missing or invalid settlement data');
  }

  const { data, error } = await supabase
    .from('settlements')
    .insert([
      {
        payer_id: payerId,
        payee_id: payeeId,
        group_id: groupId || null,
        amount: roundMoney(Number(amount)),
        currency: 'INR',
        status: 'confirmed',
        note,
        settled_at: new Date().toISOString().split('T')[0]
      }
    ])
    .select()
    .single();

  if (error) throw error;
  return data;
};

