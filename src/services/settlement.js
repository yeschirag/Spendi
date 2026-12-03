import { getGroupDetails, getProfileName } from './db';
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

/**
 * Build pairwise direct (unsimplified) net edges across a list of group expenses + settlements.
 */
export const computePairwisePlan = (expenses = [], settlements = []) => {
  const pairLedger = {};
  const addEdge = (fromId, toId, amount) => {
    if (!fromId || !toId || fromId === toId || amount <= 0.005) return;
    const [u1, u2] = fromId < toId ? [fromId, toId] : [toId, fromId];
    const key = `${u1}::${u2}`;
    const signed = fromId === u1 ? amount : -amount;
    pairLedger[key] = (pairLedger[key] || 0) + signed;
  };

  expenses.forEach((expense) => {
    const participants = expense.expense_participants || [];
    const nets = participants
      .filter((p) => p.user_id)
      .map((p) => ({
        userId: p.user_id,
        net: Number(p.amount_paid || 0) - Number(p.amount_owed || 0),
      }));
    const totalSurplus = nets.reduce((s, n) => s + Math.max(n.net, 0), 0);
    if (totalSurplus <= 0.005) return;

    const debtors = nets.filter((n) => n.net < -0.005);
    const creditors = nets.filter((n) => n.net > 0.005);
    debtors.forEach((d) => {
      creditors.forEach((c) => {
        const share = Math.abs(d.net) * (c.net / totalSurplus);
        addEdge(d.userId, c.userId, share);
      });
    });
  });

  settlements.forEach((s) => {
    if (s.payer_id && s.payee_id) {
      addEdge(s.payee_id, s.payer_id, Number(s.amount || 0));
    }
  });

  return Object.entries(pairLedger)
    .map(([key, signed]) => {
      const [u1, u2] = key.split('::');
      const rounded = roundMoney(Math.abs(signed));
      if (rounded <= 0.01) return null;
      return signed > 0
        ? { from_user_id: u1, to_user_id: u2, amount: rounded }
        : { from_user_id: u2, to_user_id: u1, amount: rounded };
    })
    .filter(Boolean);
};

export const getSettlementPlan = async (groupId, { simplify = true } = {}) => {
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

    const settlements = !settlementsRes.error && settlementsRes.data ? settlementsRes.data : [];

    if (!simplify) {
      return computePairwisePlan(expenses, settlements);
    }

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

    // Factor in confirmed settlements for all participants (even former/non-member rows)
    settlements.forEach((settlement) => {
      const payerId = settlement.payer_id;
      const payeeId = settlement.payee_id;
      const amount = Number(settlement.amount || 0);

      if (payerId) {
        netBalances[payerId] = (netBalances[payerId] || 0) + amount;
      }
      if (payeeId) {
        netBalances[payeeId] = (netBalances[payeeId] || 0) - amount;
      }
    });

    return computeSettlementPlan(netBalances);
  } catch (error) {
    console.error('Error building settlement plan:', error);
    return [];
  }
};

export const getSettlementHistory = async () => {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    const { data, error } = await supabase
      .from('settlements')
      .select(`
        id,
        payer_id,
        payee_id,
        recorded_by,
        group_id,
        amount,
        currency,
        status,
        note,
        settled_at,
        created_at,
        payer:profiles!payer_id(id, full_name, display_name, email),
        payee:profiles!payee_id(id, full_name, display_name, email)
      `)
      .or(`payer_id.eq.${user.id},payee_id.eq.${user.id}`)
      .order('settled_at', { ascending: false });

    if (error) throw error;

    return (data || []).map((row) => ({
      ...row,
      payerName: row.payer_id === user.id ? 'You' : getProfileName(row.payer),
      payeeName: row.payee_id === user.id ? 'You' : getProfileName(row.payee),
      isPayer: row.payer_id === user.id,
      isPayee: row.payee_id === user.id,
      canDelete: row.recorded_by ? row.recorded_by === user.id : (row.payer_id === user.id || row.payee_id === user.id),
    }));
  } catch (error) {
    console.error('Error fetching settlements:', error);
    return [];
  }
};

export const recordSettlement = async ({
  groupId = null,
  payerId,
  payeeId,
  amount,
  currency = 'INR',
  note = 'Settled through Spendi',
}) => {
  if (!payerId || !payeeId || payerId === payeeId || !amount || Number(amount) <= 0) {
    throw new Error('Missing or invalid settlement data');
  }

  const { data: { user } } = await supabase.auth.getUser();

  const payload = {
    payer_id: payerId,
    payee_id: payeeId,
    group_id: groupId || null,
    amount: roundMoney(Number(amount)),
    currency: currency || 'INR',
    status: 'confirmed',
    note: note || 'Settled through Spendi',
    settled_at: new Date().toISOString().split('T')[0],
  };

  if (user?.id) {
    payload.recorded_by = user.id;
  }

  const { data, error } = await supabase
    .from('settlements')
    .insert([payload])
    .select()
    .single();

  if (error) throw error;
  return data;
};

export const deleteSettlement = async (settlementId) => {
  if (!settlementId) throw new Error('Settlement ID is required');
  const { data, error } = await supabase
    .from('settlements')
    .delete()
    .eq('id', settlementId)
    .select('id');

  if (error) throw error;
  if (Array.isArray(data) && data.length === 0) {
    throw new Error('Could not undo this settlement.');
  }
  return true;
};
