import { supabase } from '../lib/supabase';

/**
 * Database Service Layer for Spendi
 * Handles all Supabase interactions with proper error handling, validation,
 * and resilient fallbacks.
 */

// ====================================================
// Constants & Error Messages
// ====================================================

export const ERROR_MESSAGES = {
  NOT_AUTHENTICATED: 'User not authenticated. Please login.',
  EXPENSE_NOT_FOUND: 'Expense not found.',
  FRIEND_NOT_FOUND: 'Friend not found.',
  GROUP_NOT_FOUND: 'Group not found.',
  INVALID_AMOUNT: 'Invalid amount. Amount must be greater than 0.',
  INVALID_EMAIL: 'Invalid email format.',
  NETWORK_ERROR: 'Network error. Please check your connection.',
  DATABASE_ERROR: 'Database error. Please try again later.',
  INVALID_SPLIT: 'Invalid split data. Total must equal 100% or the bill amount.',
  INVITE_EXPIRED: 'Invite link has expired.',
  INVALID_INVITE: 'Invalid invite link.'
};

const isUUID = (str) =>
  typeof str === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(str);

/**
 * Serialize structured OCR receipt data (items, breakdown, invoice metadata)
 * into the expenses.description column for lossless round-trip digitalization.
 */
export const serializeReceiptDescription = (receiptData, notes = '', extra = {}) => {
  const hasExtras = extra && (extra.itemAssignees && Object.keys(extra.itemAssignees).length > 0);
  const hasReceipt =
    receiptData
    && typeof receiptData === 'object'
    && (
      (Array.isArray(receiptData.items) && receiptData.items.length > 0)
      || Boolean(receiptData.invoiceNumber)
      || Boolean(receiptData.paymentMethod)
      || Boolean(receiptData.breakdown && (
        (receiptData.breakdown.taxes?.length || 0) > 0
        || (receiptData.breakdown.fees?.length || 0) > 0
        || Number(receiptData.breakdown.discount || 0) > 0
      ))
      || Boolean(receiptData.itemAssignees && Object.keys(receiptData.itemAssignees).length > 0)
    );

  if (!hasReceipt && !hasExtras) {
    return typeof notes === 'string' && notes.trim() ? notes.trim() : undefined;
  }

  return JSON.stringify({
    __spendiReceipt: 1,
    merchant: receiptData?.merchant || receiptData?.title || null,
    currency: receiptData?.currency || 'INR',
    invoiceNumber: receiptData?.invoiceNumber || null,
    paymentMethod: receiptData?.paymentMethod || null,
    items: Array.isArray(receiptData?.items) ? receiptData.items : [],
    breakdown: receiptData?.breakdown || null,
    itemAssignees: extra?.itemAssignees || receiptData?.itemAssignees || undefined,
    notes: typeof notes === 'string' && notes.trim() ? notes.trim() : undefined,
  });
};

/**
 * Parse digitalized receipt metadata out of expenses.description when present.
 */
export const parseReceiptDescription = (description) => {
  if (!description || typeof description !== 'string') {
    return { receiptData: null, notes: '' };
  }
  const trimmed = description.trim();
  if (!trimmed.startsWith('{')) {
    return { receiptData: null, notes: trimmed };
  }
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && parsed.__spendiReceipt === 1) {
      return {
        receiptData: {
          merchant: parsed.merchant || null,
          currency: parsed.currency || 'INR',
          invoiceNumber: parsed.invoiceNumber || null,
          paymentMethod: parsed.paymentMethod || null,
          items: Array.isArray(parsed.items) ? parsed.items : [],
          breakdown: parsed.breakdown || null,
          itemAssignees: parsed.itemAssignees || {},
        },
        notes: parsed.notes || '',
      };
    }
  } catch {
    // Plain user description that happened to begin with '{'
  }
  return { receiptData: null, notes: trimmed };
};

// ====================================================
// Utility Functions
// ====================================================

/**
 * Get user's display name from profile object
 * @param {Object} profile - User profile data
 * @returns {string} Display name or email prefix
 */
export const getProfileName = (profile) => {
  if (!profile) return 'Unknown User';
  return (
    profile.display_name?.trim() ||
    profile.full_name?.trim() ||
    profile.username?.trim() ||
    profile.email?.split('@')[0] ||
    'Unknown'
  );
};

/**
 * Validate expense amount
 * @param {number|string} amount - Amount to validate
 * @throws {Error} If amount is invalid
 */
export const validateAmount = (amount) => {
  const parsed = parseFloat(amount);
  if (!amount || isNaN(parsed) || parsed <= 0) {
    throw new Error(ERROR_MESSAGES.INVALID_AMOUNT);
  }
};

/**
 * Validate email format
 * @param {string} email - Email to validate
 * @throws {Error} If email is invalid
 */
export const validateEmail = (email) => {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!re.test(email)) {
    throw new Error(ERROR_MESSAGES.INVALID_EMAIL);
  }
};

/**
 * Get current authenticated user
 * @returns {Promise<Object>} User object
 * @throws {Error} If user not authenticated
 */
export const getCurrentUser = async () => {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) {
    throw new Error(ERROR_MESSAGES.NOT_AUTHENTICATED);
  }
  return user;
};

/**
 * Helper to resolve category ID from slug, id, or name
 */
const resolveCategoryId = async (categoryIdentifier, _userId) => {
  if (!categoryIdentifier) {
    const { data: defaultCat } = await supabase
      .from('categories')
      .select('id')
      .eq('slug', 'other')
      .maybeSingle();
    return defaultCat?.id || null;
  }

  // Check if it's already a valid UUID
  if (isUUID(categoryIdentifier)) {
    const { data: catById } = await supabase
      .from('categories')
      .select('id')
      .eq('id', categoryIdentifier)
      .maybeSingle();
    if (catById) return catById.id;
  }

  // Check by slug
  const { data: catBySlug } = await supabase
    .from('categories')
    .select('id')
    .eq('slug', String(categoryIdentifier).toLowerCase())
    .limit(1)
    .maybeSingle();
  if (catBySlug) return catBySlug.id;

  // Check by name
  const { data: catByName } = await supabase
    .from('categories')
    .select('id')
    .ilike('name', String(categoryIdentifier))
    .limit(1)
    .maybeSingle();
  if (catByName) return catByName.id;

  // Fallback to 'other' or first available category
  const { data: otherCat } = await supabase
    .from('categories')
    .select('id')
    .eq('slug', 'other')
    .maybeSingle();
  if (otherCat) return otherCat.id;

  const { data: firstCat } = await supabase
    .from('categories')
    .select('id')
    .limit(1)
    .maybeSingle();
  return firstCat?.id || null;
};

// ====================================================
// Expense Management
// ====================================================

const mapExpenseRow = (exp, currentUserId) => {
  const payers = [];
  let paidBy = 'You';
  const paidByMap = {};
  const splitWith = [];
  const splitsData = {};
  const splitPercentages = {};
  const participantIds = {};

  if (exp.expense_participants && exp.expense_participants.length > 0) {
    exp.expense_participants.forEach((p) => {
      const isMe = p.user_id === currentUserId;
      const name = isMe ? 'You' : getProfileName(p.profiles);
      const owed = Number(p.amount_owed || 0);
      const paid = Number(p.amount_paid || 0);

      if (p.user_id) {
        participantIds[name] = p.user_id;
      }
      if (!splitWith.includes(name) && (owed > 0 || paid <= 0 || exp.expense_participants.length === 1)) {
        splitWith.push(name);
      }
      if (owed > 0 || !splitsData[name]) {
        splitsData[name] = owed;
      }
      if (p.percentage !== null && p.percentage !== undefined) {
        splitPercentages[name] = Number(p.percentage);
      }
      if (paid > 0) {
        paidByMap[name] = paid;
        payers.push({ name, userId: p.user_id, amount: paid });
      }
    });
  }

  if (payers.length === 1) {
    paidBy = payers[0].name;
  } else if (payers.length > 1) {
    const sorted = [...payers].sort((a, b) => b.amount - a.amount);
    paidBy = sorted[0].name;
  }

  const { receiptData, notes } = parseReceiptDescription(exp.description);
  const splitType = exp.split_type === 'custom' ? 'exact' : (exp.split_type || 'equal');

  return {
    ...exp,
    currency: exp.currency || receiptData?.currency || 'INR',
    category: exp.category?.slug || 'other',
    categoryName: exp.category?.name || 'Other',
    paidBy,
    paidByMap,
    payers,
    participantIds,
    splitType,
    splitWith: splitWith.length > 0 ? splitWith : ['You'],
    splitsData: splitType === 'percentage' && Object.keys(splitPercentages).length > 0 ? splitPercentages : splitsData,
    splitOwedAmounts: splitsData,
    splitPercentages,
    receiptData,
    notes,
  };
};

/**
 * Resolve friendly identifiers + UUIDs for accepted friends and group members.
 */
const buildKnownParticipantsMap = async (user, groupId) => {
  const knownFriends = {
    you: user.id,
    [user.id]: user.id,
  };
  if (user.email) {
    knownFriends[user.email.toLowerCase()] = user.id;
    knownFriends[user.email.split('@')[0].toLowerCase()] = user.id;
  }

  const indexProfile = (p, fallbackUid) => {
    const uid = p?.id || fallbackUid;
    if (!uid) return;
    knownFriends[uid] = uid;
    if (!p) return;
    const name = getProfileName(p).toLowerCase();
    knownFriends[name] = uid;
    if (p.full_name) knownFriends[p.full_name.toLowerCase()] = uid;
    if (p.display_name) knownFriends[p.display_name.toLowerCase()] = uid;
    if (p.email) {
      knownFriends[p.email.toLowerCase()] = uid;
      knownFriends[p.email.split('@')[0].toLowerCase()] = uid;
    }
    if (p.username) knownFriends[p.username.toLowerCase()] = uid;
  };

  const { data: friendsData } = await supabase
    .from('friendships')
    .select('requester:profiles!requester_id(id, full_name, display_name, email, username), addressee:profiles!addressee_id(id, full_name, display_name, email, username)')
    .eq('status', 'accepted')
    .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);

  friendsData?.forEach((f) => {
    const p = f.requester?.id === user.id ? f.addressee : f.requester;
    indexProfile(p);
  });

  if (groupId) {
    const { data: groupMembers } = await supabase
      .from('group_members')
      .select('user_id, profiles(id, full_name, display_name, email, username)')
      .eq('group_id', groupId);

    groupMembers?.forEach((gm) => {
      indexProfile(gm.profiles, gm.user_id);
    });
  }

  return knownFriends;
};

/**
 * Build deduplicated expense_participants rows supporting single payer,
 * payer excluded from splitWith, multiple payers, and exact/percentage splits.
 */
const buildParticipantRows = ({
  expenseId,
  user,
  knownFriends,
  amountNum,
  dbSplitType,
  splitWith = ['You'],
  splitsData = {},
  splitPercentages = null,
  paidBy = 'You',
  paidByMap = null,
}) => {
  const totalCents = Math.round(amountNum * 100);
  const baseCents = Math.floor(totalCents / Math.max(1, splitWith.length));
  const equalSplitAmounts = splitWith.map((_, i) =>
    i === splitWith.length - 1
      ? (totalCents - baseCents * (splitWith.length - 1)) / 100
      : baseCents / 100
  );

  const resolveUserId = (nameOrId) => {
    if (!nameOrId) return null;
    const raw = String(nameOrId).trim();
    if (!raw) return null;
    const isMe =
      raw === 'You' ||
      raw === 'you' ||
      raw === user.id ||
      (user.email && raw.toLowerCase() === user.email.toLowerCase());
    if (isMe) return user.id;
    return knownFriends[raw.toLowerCase()] || knownFriends[raw] || (isUUID(raw) ? raw : null);
  };

  let pctResolvedByName = null;
  if (dbSplitType === 'percentage') {
    const hasExplicitPcts = splitPercentages && Object.keys(splitPercentages).length > 0;
    const pctSource = hasExplicitPcts ? splitPercentages : splitsData;
    const rawPcts = splitWith.map((name) => Math.max(0, parseFloat(pctSource?.[name]) || 0));
    const pctSum = rawPcts.reduce((s, v) => s + v, 0);
    const treatSourceAsPct = hasExplicitPcts || Math.abs(pctSum - 100) <= 0.5 || Math.abs(pctSum - amountNum) > 0.5;
    if (treatSourceAsPct) {
      const centsList = rawPcts.map((pct) => Math.round((totalCents * pct) / 100));
      if (totalCents > 0 && Math.abs(pctSum - 100) <= 0.1) {
        const diff = totalCents - centsList.reduce((s, c) => s + c, 0);
        if (diff !== 0 && centsList.length > 0) {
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
      pctResolvedByName = Object.fromEntries(
        splitWith.map((name, i) => [
          name,
          { pct: Number(rawPcts[i].toFixed(2)), amount: Number((centsList[i] / 100).toFixed(2)) },
        ])
      );
    }
  }

  const rowsByUserId = new Map();
  splitWith.forEach((friendName, i) => {
    const friendId = resolveUserId(friendName);
    if (!friendId) return;

    let amount_owed = 0;
    let percentage = null;
    if (dbSplitType === 'equal') {
      amount_owed = equalSplitAmounts[i];
    } else if (dbSplitType === 'percentage') {
      if (pctResolvedByName && pctResolvedByName[friendName]) {
        amount_owed = pctResolvedByName[friendName].amount;
        percentage = pctResolvedByName[friendName].pct;
      } else {
        amount_owed = parseFloat(splitsData[friendName]) || 0;
        percentage = amountNum > 0 ? Number(((amount_owed / amountNum) * 100).toFixed(2)) : 0;
      }
    } else if (splitsData[friendName] !== undefined) {
      amount_owed = parseFloat(splitsData[friendName]) || 0;
    }

    const existing = rowsByUserId.get(friendId);
    if (existing) {
      existing.amount_owed = Number((existing.amount_owed + amount_owed).toFixed(2));
      if (percentage !== null) existing.percentage = Number(((existing.percentage || 0) + percentage).toFixed(2));
    } else {
      const row = {
        expense_id: expenseId,
        user_id: friendId,
        amount_owed: Number(amount_owed.toFixed(2)),
        amount_paid: 0,
      };
      if (percentage !== null) row.percentage = percentage;
      rowsByUserId.set(friendId, row);
    }
  });

  const hasMultiPayer = paidByMap && typeof paidByMap === 'object' && Object.keys(paidByMap).length > 0;
  if (hasMultiPayer) {
    Object.entries(paidByMap).forEach(([payerKey, paidVal]) => {
      const paidAmt = Number((parseFloat(paidVal) || 0).toFixed(2));
      if (paidAmt <= 0) return;
      const payerId = resolveUserId(payerKey);
      if (!payerId) return;
      const row = rowsByUserId.get(payerId) || {
        expense_id: expenseId,
        user_id: payerId,
        amount_owed: 0,
        amount_paid: 0,
      };
      row.amount_paid = Number((row.amount_paid + paidAmt).toFixed(2));
      rowsByUserId.set(payerId, row);
    });
  } else {
    const payerId = resolveUserId(paidBy) || user.id;
    const row = rowsByUserId.get(payerId) || {
      expense_id: expenseId,
      user_id: payerId,
      amount_owed: 0,
      amount_paid: 0,
    };
    row.amount_paid = amountNum;
    rowsByUserId.set(payerId, row);
  }

  return Array.from(rowsByUserId.values());
};

/**
 * Fetch all expenses for the current user
 * @returns {Promise<Array>} Array of expense objects
 */
export const getExpenses = async () => {
  try {
    const user = await getCurrentUser();

    const { data, error } = await supabase
      .from('expenses')
      .select(`
        *,
        category:categories(name, slug),
        expense_participants (
          user_id,
          amount_paid,
          amount_owed,
          percentage,
          profiles (id, full_name, display_name, email)
        )
      `)
      .eq('is_deleted', false)
      .order('date', { ascending: false });

    if (error) throw error;

    return (data || []).map((exp) => mapExpenseRow(exp, user.id));
  } catch (error) {
    if (error?.message === ERROR_MESSAGES.NOT_AUTHENTICATED) {
      return [];
    }
    console.error('Error fetching expenses:', error);
    throw error;
  }
};

export const getExpenseById = async (id) => {
  if (!id) return null;
  try {
    const user = await getCurrentUser();
    const { data, error } = await supabase
      .from('expenses')
      .select(`
        *,
        category:categories(name, slug),
        expense_participants (
          user_id,
          amount_paid,
          amount_owed,
          percentage,
          profiles (id, full_name, display_name, email)
        )
      `)
      .eq('id', id)
      .eq('is_deleted', false)
      .maybeSingle();

    if (error) throw error;
    return data ? mapExpenseRow(data, user.id) : null;
  } catch (error) {
    console.error('Error fetching expense:', error);
    return null;
  }
};

/**
 * Add a new expense
 * @param {Object} expenseData - Expense data including title, amount, category, participants, etc.
 * @returns {Promise<Object>} Created expense object
 */
export const addExpense = async (expenseData) => {
  try {
    const user = await getCurrentUser();
    const {
      title,
      amount,
      date = new Date().toISOString().split('T')[0],
      category = 'other',
      currency = undefined,
      paidBy = 'You',
      paidByMap = null,
      splitWith = ['You'],
      splitType = 'equal',
      splitsData = {},
      splitPercentages = null,
      groupId = null,
      receiptData = null,
      description = null,
    } = expenseData;

    // Validate inputs
    if (!title?.trim()) throw new Error('Expense title is required');
    validateAmount(amount);
    if (!splitWith || splitWith.length === 0) throw new Error('At least one participant is required');

    const amountNum = parseFloat(amount);
    const categoryId = await resolveCategoryId(category, user.id);

    // Map splitType to PostgreSQL enum: 'equal' | 'percentage' | 'custom'
    const dbSplitType = splitType === 'exact' || splitType === 'shares'
      ? 'custom'
      : (['equal', 'percentage', 'custom'].includes(splitType) ? splitType : 'equal');
    const serializedDescription = serializeReceiptDescription(receiptData, description);

    const insertRow = { 
      title: title.trim(), 
      amount: amountNum, 
      date: date || new Date().toISOString().split('T')[0], 
      category_id: categoryId, 
      created_by: user.id,
      split_type: dbSplitType,
      group_id: groupId || null,
    };
    if (currency) {
      insertRow.currency = currency;
    }
    if (serializedDescription !== undefined) {
      insertRow.description = serializedDescription;
    }

    const { data: expense, error: expError } = await supabase
      .from('expenses')
      .insert([insertRow])
      .select()
      .single();

    if (expError) throw expError;

    const knownFriends = await buildKnownParticipantsMap(user, groupId);
    const splits = buildParticipantRows({
      expenseId: expense.id,
      user,
      knownFriends,
      amountNum,
      dbSplitType,
      splitWith,
      splitsData,
      splitPercentages,
      paidBy,
      paidByMap,
    });

    if (splits.length > 0) {
      const { error: splitError } = await supabase.from('expense_participants').insert(splits);
      if (splitError) throw splitError;
    }

    return { ...expense, category, paidBy, paidByMap, splitWith, receiptData, notes: description || '' };
  } catch (error) {
    console.error('Error adding expense:', error);
    throw error;
  }
};

/**
 * Update an existing expense
 * @param {string} id - Expense ID
 * @param {Object} updates - Updates to apply
 * @returns {Promise<Object>} Updated expense object
 */
export const updateExpense = async (id, updates) => {
  try {
    const user = await getCurrentUser();
    const {
      title,
      amount,
      date,
      category,
      currency = undefined,
      paidBy = 'You',
      paidByMap = null,
      splitWith = ['You'],
      splitType = 'equal',
      splitsData = {},
      splitPercentages = null,
      groupId = null,
      receiptData = undefined,
      description = undefined,
    } = updates;

    validateAmount(amount);
    const amountNum = parseFloat(amount);
    const categoryId = await resolveCategoryId(category, user.id);

    const dbSplitType = splitType === 'exact' || splitType === 'shares'
      ? 'custom'
      : (['equal', 'percentage', 'custom'].includes(splitType) ? splitType : 'equal');
    const serializedDescription =
      receiptData !== undefined || description !== undefined
        ? (serializeReceiptDescription(receiptData, description) ?? null)
        : undefined;

    const updatePayload = { 
      title: title ? title.trim() : undefined, 
      amount: amountNum, 
      date: date || undefined, 
      category_id: categoryId,
      split_type: dbSplitType,
      group_id: groupId || null,
    };
    if (currency) {
      updatePayload.currency = currency;
    }
    if (serializedDescription !== undefined) {
      updatePayload.description = serializedDescription;
    }

    const { data: expense, error: expError } = await supabase
      .from('expenses')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();

    if (expError) throw expError;

    if (splitWith && splitWith.length > 0) {
      await supabase.from('expense_participants').delete().eq('expense_id', id);
      const knownFriends = await buildKnownParticipantsMap(user, groupId);
      const splits = buildParticipantRows({
        expenseId: id,
        user,
        knownFriends,
        amountNum,
        dbSplitType,
        splitWith,
        splitsData,
        splitPercentages,
        paidBy,
        paidByMap,
      });

      if (splits.length > 0) {
        const { error: splitError } = await supabase.from('expense_participants').insert(splits);
        if (splitError) throw splitError;
      }
    }

    return { ...expense, category, paidBy, paidByMap, splitWith, receiptData };
  } catch (error) {
    console.error('Error updating expense:', error);
    throw error;
  }
};

/**
 * Delete an expense (soft delete)
 * @param {string} id - Expense ID
 * @returns {Promise<boolean>} Success status
 */
export const deleteExpense = async (id) => {
  try {
    const { data, error } = await supabase
      .from('expenses')
      .update({ is_deleted: true, deleted_at: new Date().toISOString() })
      .eq('id', id)
      .select('id');

    if (error) throw error;
    if (Array.isArray(data) && data.length === 0) {
      throw new Error('Only the expense creator can delete this expense.');
    }
    return true;
  } catch (error) {
    console.error('Error deleting expense:', error);
    throw error;
  }
};

/**
 * Save OCR-extracted expense data
 * @param {Object} ocrData - Extracted data from OCR (amount, date, merchant, category)
 * @returns {Promise<Object>} Processed expense data
 */
export const processOCRExpense = async (ocrData) => {
  try {
    validateAmount(ocrData.amount);
    
    return {
      title: ocrData.merchant || 'Expense from Receipt',
      amount: parseFloat(ocrData.amount),
      date: ocrData.date || new Date().toISOString().split('T')[0],
      category: ocrData.category || 'other',
      suggestedCategory: ocrData.suggestedCategory,
      confidence: ocrData.confidence ?? ocrData.amountConfidence,
      currency: ocrData.currency || 'INR',
      invoiceNumber: ocrData.invoiceNumber || null,
      paymentMethod: ocrData.paymentMethod || null,
      items: Array.isArray(ocrData.items) ? ocrData.items : [],
      breakdown: ocrData.breakdown || null,
      raw_ocr: ocrData,
    };
  } catch (error) {
    console.error('Error processing OCR expense:', error);
    throw error;
  }
};

// ====================================================
// Balance Management
// ====================================================

/**
 * Get aggregated balances for current user
 * @returns {Promise<Object>} Object with youOwe and owesYou arrays
 */
export const getAggregatedBalances = async () => {
  try {
    const user = await getCurrentUser().catch(() => null);
    if (!user) return { youOwe: [], owesYou: [] };

    const [balancesRes, friendships] = await Promise.all([
      supabase.from('user_balances').select('*').or(`debtor_id.eq.${user.id},creditor_id.eq.${user.id}`),
      getFriendships().catch(() => [])
    ]);

    if (balancesRes.error) {
      console.warn('user_balances query notice:', balancesRes.error);
      return { youOwe: [], owesYou: [] };
    }

    const friendsMap = {};
    (friendships || []).forEach((f) => {
      if (f.status === 'accepted') {
        const p = f.requester_id === user.id ? f.addressee : f.requester;
        if (p?.id) friendsMap[p.id] = getProfileName(p);
      }
    });

    // Identify any user IDs present in balances but missing from friendsMap (e.g. group members)
    const missingIds = [];
    (balancesRes.data || []).forEach((b) => {
      const otherId = b.debtor_id === user.id ? b.creditor_id : b.debtor_id;
      if (otherId && !friendsMap[otherId] && !missingIds.includes(otherId)) {
        missingIds.push(otherId);
      }
    });

    if (missingIds.length > 0) {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, full_name, display_name, email, username')
        .in('id', missingIds);

      profiles?.forEach((p) => {
        friendsMap[p.id] = getProfileName(p);
      });
    }

    const youOwe = [];
    const owesYou = [];

    (balancesRes.data || []).forEach((b) => {
      const amount = Number(b.net_balance) || 0;
      if (amount <= 0.01) return;

      if (b.debtor_id === user.id) {
        youOwe.push({
          name: friendsMap[b.creditor_id] || 'Unknown User',
          amount: Number(amount.toFixed(2)),
          userId: b.creditor_id
        });
      } else if (b.creditor_id === user.id) {
        owesYou.push({
          name: friendsMap[b.debtor_id] || 'Unknown User',
          amount: Number(amount.toFixed(2)),
          userId: b.debtor_id
        });
      }
    });

    return { youOwe, owesYou };
  } catch (error) {
    console.error('Error getting balances:', error);
    return { youOwe: [], owesYou: [] };
  }
};

// ====================================================
// Friend Discovery (Privacy-First: Email / Phone / @Username) & Invites
// ====================================================

const isEmailLookup = (val) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val);
const isPhoneLookup = (val) => val.replace(/\D/g, '').length >= 7 && /^[\d+\s()-]+$/.test(val);
const isUsernameLookup = (val) => /^@[a-z0-9_]{3,32}$/i.test(val) || (!val.includes(' ') && /^[a-z0-9_]{3,32}$/i.test(val) && /_/.test(val));

export const classifyContactInput = (raw) => {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { type: 'empty', value: '' };
  if (isEmailLookup(trimmed)) return { type: 'email', value: trimmed.toLowerCase() };
  if (isPhoneLookup(trimmed)) {
    const digits = trimmed.replace(/\D/g, '');
    return { type: 'phone', value: trimmed, digits };
  }
  if (isUsernameLookup(trimmed)) {
    return { type: 'username', value: trimmed.replace(/^@/, '').toLowerCase() };
  }
  return { type: 'invalid_name_only', value: trimmed };
};

/**
 * Privacy-preserving exact contact lookup: resolves only exact email, phone number,
 * or exact @username handle via RPC — never allows browsing users by first name.
 * @param {string} query - Exact email, phone number, or @username
 * @returns {Promise<Array>} Matching user summaries (without leaking stranger emails/phones)
 */
export const lookupContactForFriend = async (query) => {
  try {
    const trimmed = String(query || '').trim();
    const classified = classifyContactInput(trimmed);
    if (classified.type === 'empty' || classified.type === 'invalid_name_only') {
      return [];
    }

    const user = await getCurrentUser().catch(() => null);

    // 1. Preferred SECURITY DEFINER RPC (strict exact match, strips stranger PII)
    if (typeof supabase.rpc === 'function') {
      const rpcRes = (await supabase.rpc('lookup_user_for_friend', { contact_input: trimmed })) || {};
      if (!rpcRes.error && Array.isArray(rpcRes.data)) {
        return rpcRes.data.filter((u) => !user?.id || u.id !== user.id);
      }

      // 2. Legacy RPC fallback
      const legacyRes = (await supabase.rpc('search_users', { search_term: trimmed })) || {};
      if (!legacyRes.error && Array.isArray(legacyRes.data)) {
        return legacyRes.data
          .filter((u) => !user?.id || u.id !== user.id)
          .map(({ id, username, full_name, display_name, avatar_url }) => ({
            id,
            username,
            full_name,
            display_name,
            avatar_url,
            matched_by: classified.type,
          }));
      }
    }

    return [];
  } catch (error) {
    console.error('Error looking up contact:', error);
    return [];
  }
};

/**
 * Backward-compatible alias backed by strict exact-contact lookup (no directory scraping).
 * @param {string} query - Exact email, phone number, or @username
 * @returns {Promise<Array>} Matching user summaries
 */
export const searchUsers = async (query) => lookupContactForFriend(query);

/**
 * Get all friendships for current user
 * @returns {Promise<Array>} Array of friendship objects
 */
export const getFriendships = async () => {
  try {
    const user = await getCurrentUser();

    const { data, error } = await supabase
      .from('friendships')
      .select(`
        id,
        status,
        blocked_by,
        requester_id,
        addressee_id,
        requester:profiles!requester_id(id, full_name, display_name, email, avatar_url, phone, username),
        addressee:profiles!addressee_id(id, full_name, display_name, email, avatar_url, phone, username)
      `)
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);

    if (error) throw error;
    return data || [];
  } catch (error) {
    if (error?.message === ERROR_MESSAGES.NOT_AUTHENTICATED) {
      return [];
    }
    console.error('Error fetching friendships:', error);
    return [];
  }
};

/**
 * Send friend request to another user
 * @param {string} addresseeId - User ID to send request to
 * @returns {Promise<Object>} Created friendship object
 */
export const sendFriendRequest = async (addresseeId) => {
  try {
    const user = await getCurrentUser();
    if (!addresseeId || addresseeId === user.id) {
      throw new Error('Invalid recipient user');
    }

    // Check if a friendship relationship already exists
    const { data: existing } = await supabase
      .from('friendships')
      .select('*')
      .or(`and(requester_id.eq.${user.id},addressee_id.eq.${addresseeId}),and(requester_id.eq.${addresseeId},addressee_id.eq.${user.id})`)
      .maybeSingle();

    if (existing) {
      if (existing.status === 'blocked') {
        throw new Error('Cannot send a friend request because one of you has blocked the other.');
      }
      if (existing.status === 'rejected') {
        const { data: updated, error: updateError } = await supabase
          .from('friendships')
          .update({ status: 'pending', requester_id: user.id, addressee_id: addresseeId, blocked_by: null })
          .eq('id', existing.id)
          .select()
          .single();
        if (updateError) throw updateError;
        return updated;
      }
      return existing;
    }

    const { data, error } = await supabase
      .from('friendships')
      .insert({
        requester_id: user.id,
        addressee_id: addresseeId,
        status: 'pending'
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error sending friend request:', error);
    throw error;
  }
};

export const blockUser = async (targetUserId) => {
  try {
    const user = await getCurrentUser();
    if (!targetUserId || targetUserId === user.id) throw new Error('Invalid user');

    const { data: existing } = await supabase
      .from('friendships')
      .select('*')
      .or(`and(requester_id.eq.${user.id},addressee_id.eq.${targetUserId}),and(requester_id.eq.${targetUserId},addressee_id.eq.${user.id})`)
      .maybeSingle();

    if (existing) {
      const { data, error } = await supabase
        .from('friendships')
        .update({ status: 'blocked', blocked_by: user.id })
        .eq('id', existing.id)
        .select()
        .single();
      if (error) throw error;
      return data;
    }

    const { data, error } = await supabase
      .from('friendships')
      .insert({
        requester_id: user.id,
        addressee_id: targetUserId,
        status: 'blocked',
        blocked_by: user.id,
      })
      .select()
      .single();
    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error blocking user:', error);
    throw error;
  }
};

export const createFriendInvite = async ({ recipientName = '', recipientEmail = '', recipientPhone = '' } = {}) => {
  try {
    const user = await getCurrentUser();
    const array = new Uint8Array(10);
    crypto.getRandomValues(array);
    const token = Array.from(array, (byte) => byte.toString(16).padStart(2, '0')).join('');

    const { data, error } = await supabase
      .from('friend_invites')
      .insert({
        inviter_id: user.id,
        token,
        recipient_name: recipientName?.trim() || null,
        recipient_email: recipientEmail?.trim().toLowerCase() || null,
        recipient_phone: recipientPhone?.trim() || null,
      })
      .select()
      .single();

    if (error) throw error;
    return {
      invite: data,
      token: data.token,
      url: `${window.location.origin}/invite/friend/${data.token}`,
    };
  } catch (error) {
    console.error('Error creating friend invite:', error);
    throw error;
  }
};

export const getFriendInvites = async () => {
  try {
    const user = await getCurrentUser().catch(() => null);
    if (!user) return [];
    const { data, error } = await supabase
      .from('friend_invites')
      .select('*')
      .eq('inviter_id', user.id)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching friend invites:', error);
    return [];
  }
};

export const revokeFriendInvite = async (inviteId) => {
  const { error } = await supabase
    .from('friend_invites')
    .delete()
    .eq('id', inviteId);
  if (error) throw error;
  return true;
};

export const getFriendInvitePreview = async (token) => {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) throw new Error(ERROR_MESSAGES.INVALID_INVITE);
  const { data, error } = await supabase.rpc('get_friend_invite_preview', { invite_token: cleanToken });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error(ERROR_MESSAGES.INVALID_INVITE);
  return row;
};

export const acceptFriendInvite = async (token) => {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) throw new Error(ERROR_MESSAGES.INVALID_INVITE);
  const { data, error } = await supabase.rpc('accept_friend_invite', { invite_token: cleanToken });
  if (error) throw error;
  return data;
};

/**
 * Update friend request status
 * @param {string} friendshipId - Friendship ID
 * @param {string} status - New status (accepted, rejected)
 * @returns {Promise<Object>} Updated friendship object
 */
export const updateFriendRequestStatus = async (friendshipId, status) => {
  try {
    const { data, error } = await supabase
      .from('friendships')
      .update({ status })
      .eq('id', friendshipId)
      .select()
      .single();

    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error updating friend request:', error);
    throw error;
  }
};

/**
 * Delete friendship
 * @param {string} friendshipId - Friendship ID
 * @returns {Promise<boolean>} Success status
 */
export const deleteFriendship = async (friendshipId) => {
  try {
    const { error } = await supabase
      .from('friendships')
      .delete()
      .eq('id', friendshipId);

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error deleting friendship:', error);
    throw error;
  }
};

/**
 * Get friends and balances (helper method)
 * @returns {Promise<Array>} Array of friend objects
 */
export const getFriendsAndBalances = async () => {
  try {
    const user = await getCurrentUser().catch(() => null);
    if (!user) return [];
    
    const friendships = await getFriendships();
    const accepted = (friendships || []).filter(f => f.status === 'accepted');
    return accepted.map(f => {
      const friendProfile = f.requester_id === user?.id ? f.addressee : f.requester;
      return { 
        name: getProfileName(friendProfile), 
        id: friendProfile?.id,
        profile: friendProfile
      };
    });
  } catch (error) {
    console.error('Error fetching friends and balances:', error);
    return [];
  }
};

// ====================================================
// Categories
// ====================================================

/**
 * Get all available categories
 * @returns {Promise<Array>} Array of category objects
 */
export const getCategories = async () => {
  try {
    const user = await getCurrentUser().catch(() => null);
    
    let result;
    if (user?.id) {
      result = await supabase
        .from('categories')
        .select('*')
        .or(`is_system.eq.true,created_by.eq.${user.id}`)
        .order('name');
    } else {
      result = await supabase
        .from('categories')
        .select('*')
        .eq('is_system', true)
        .order('name');
    }

    if (result.error) throw result.error;
    return result.data || [];
  } catch (error) {
    console.error('Error fetching categories:', error);
    return [
      { id: '1', name: 'Food & Drinks', slug: 'food', icon: 'UtensilsCrossed', color: '#FF6B6B', is_system: true },
      { id: '2', name: 'Transport', slug: 'transport', icon: 'Car', color: '#4ECDC4', is_system: true },
      { id: '3', name: 'Shopping', slug: 'shopping', icon: 'ShoppingBag', color: '#45B7D1', is_system: true },
      { id: '4', name: 'Entertainment', slug: 'entertainment', icon: 'Film', color: '#96CEB4', is_system: true },
      { id: '5', name: 'Bills & Utilities', slug: 'bills', icon: 'Zap', color: '#FFEAA7', is_system: true },
      { id: '6', name: 'Rent', slug: 'rent', icon: 'Home', color: '#DDA0DD', is_system: true },
      { id: '7', name: 'Health', slug: 'health', icon: 'Heart', color: '#FF6348', is_system: true },
      { id: '8', name: 'Education', slug: 'education', icon: 'GraduationCap', color: '#7B68EE', is_system: true },
      { id: '9', name: 'Travel', slug: 'travel', icon: 'Plane', color: '#00CEC9', is_system: true },
      { id: '10', name: 'Subscriptions', slug: 'subscriptions', icon: 'CreditCard', color: '#FD79A8', is_system: true },
      { id: '11', name: 'Other', slug: 'other', icon: 'MoreHorizontal', color: '#636E72', is_system: true }
    ];
  }
};

/**
 * Add custom category
 * @param {string} name - Category name
 * @param {string} icon - Icon identifier
 * @param {string} color - Color hex code
 * @returns {Promise<Object>} Created category object
 */
export const addCustomCategory = async (name, icon = 'Tag', color = '#C23E17') => {
  try {
    const user = await getCurrentUser();
    const cleanedSlug = String(name || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const slug = cleanedSlug || `category-${Date.now().toString(36)}`;
    
    const { data, error } = await supabase
      .from('categories')
      .insert({
        name: String(name || '').trim(),
        slug,
        icon,
        color,
        is_system: false,
        created_by: user.id
      })
      .select()
      .single();
      
    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error adding category:', error);
    throw error;
  }
};

// ====================================================
// Groups
// ====================================================

/**
 * Get all groups for current user
 * @returns {Promise<Array>} Array of group objects
 */
export const getGroups = async () => {
  try {
    await getCurrentUser();
    
    const { data, error } = await supabase
      .from('groups')
      .select(`
        *,
        group_members(user_id, role, profiles(id, full_name, display_name, email, avatar_url))
      `)
      .order('created_at', { ascending: false });
      
    if (error) throw error;
    return data || [];
  } catch (error) {
    if (error?.message === ERROR_MESSAGES.NOT_AUTHENTICATED) {
      return [];
    }
    console.error('Error fetching groups:', error);
    return [];
  }
};

/**
 * Create a new group
 * @param {string} name - Group name
 * @param {string} description - Group description
 * @returns {Promise<Object>} Created group object
 */
export const createGroup = async (name, description = '', memberIds = []) => {
  try {
    const user = await getCurrentUser();
    
    const { data: group, error: groupError } = await supabase
      .from('groups')
      .insert({ name: String(name || '').trim(), description: String(description || '').trim(), created_by: user.id })
      .select()
      .single();
      
    if (groupError) throw groupError;
    
    const uniqueOtherIds = Array.from(new Set((memberIds || []).filter((id) => id && id !== user.id)));
    const memberRows = [
      { group_id: group.id, user_id: user.id, role: 'admin' },
      ...uniqueOtherIds.map((uid) => ({ group_id: group.id, user_id: uid, role: 'member' })),
    ];

    const { error: memberError } = await supabase
      .from('group_members')
      .insert(memberRows);
      
    if (memberError) throw memberError;
    
    return group;
  } catch (error) {
    console.error('Error creating group:', error);
    throw error;
  }
};

export const addGroupMembers = async (groupId, userIds = []) => {
  const uniqueIds = Array.from(new Set((userIds || []).filter(Boolean)));
  if (!groupId || uniqueIds.length === 0) return [];
  const rows = uniqueIds.map((uid) => ({ group_id: groupId, user_id: uid, role: 'member' }));
  const { data, error } = await supabase
    .from('group_members')
    .insert(rows)
    .select();
  if (error) throw error;
  return data || [];
};

export const removeGroupMember = async (groupId, userId) => {
  const { error } = await supabase
    .from('group_members')
    .delete()
    .eq('group_id', groupId)
    .eq('user_id', userId);
  if (error) throw error;
  return true;
};

export const leaveGroup = async (groupId) => {
  const user = await getCurrentUser();
  return removeGroupMember(groupId, user.id);
};

export const updateGroup = async (groupId, { name, description }) => {
  const { data, error } = await supabase
    .from('groups')
    .update({
      name: name ? String(name).trim() : undefined,
      description: description !== undefined ? String(description).trim() : undefined,
    })
    .eq('id', groupId)
    .select()
    .single();
  if (error) throw error;
  return data;
};

export const deleteGroup = async (groupId) => {
  const { data, error } = await supabase
    .from('groups')
    .delete()
    .eq('id', groupId)
    .select('id');
  if (error) throw error;
  if (Array.isArray(data) && data.length === 0) {
    throw new Error('Only group admins can delete this group.');
  }
  return true;
};

/**
 * Get group details with expenses
 * @param {string} groupId - Group ID
 * @returns {Promise<Object>} Object with group and expenses
 */
export const getGroupDetails = async (groupId) => {
  try {
    if (!groupId) throw new Error('Group ID is required');
    await getCurrentUser();
    
    const { data: group, error: groupError } = await supabase
      .from('groups')
      .select(`
        *,
        group_members(user_id, role, profiles(id, full_name, display_name, email, avatar_url))
      `)
      .eq('id', groupId)
      .single();
      
    if (groupError) throw groupError;
    
    const { data: expenses, error: expError } = await supabase
      .from('expenses')
      .select(`
        *,
        category:categories(name, slug),
        expense_participants (
          user_id,
          amount_paid,
          amount_owed,
          profiles (id, full_name, display_name, email, avatar_url)
        )
      `)
      .eq('group_id', groupId)
      .eq('is_deleted', false)
      .order('date', { ascending: false });
      
    if (expError) throw expError;
    
    return { group, expenses: expenses || [] };
  } catch (error) {
    console.error('Error fetching group details:', error);
    throw error;
  }
};

/**
 * Create invite link for group
 * @param {string} groupId - Group ID
 * @returns {Promise<string>} Invite token
 */
export const createInviteLink = async (groupId, { forceNew = false } = {}) => {
  try {
    const user = await getCurrentUser();

    if (!forceNew) {
      const { data: existingInvite } = await supabase
        .from('group_invites')
        .select('token')
        .eq('group_id', groupId)
        .gt('expires_at', new Date().toISOString())
        .limit(1)
        .maybeSingle();

      if (existingInvite?.token) {
        return existingInvite.token;
      }
    } else {
      await supabase.from('group_invites').delete().eq('group_id', groupId);
    }

    const array = new Uint8Array(8);
    crypto.getRandomValues(array);
    const token = Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('');
    
    const { data, error } = await supabase
      .from('group_invites')
      .insert({
        group_id: groupId,
        token,
        created_by: user.id
      })
      .select()
      .single();
      
    if (error) throw error;
    return data.token;
  } catch (error) {
    console.error('Error creating invite link:', error);
    throw error;
  }
};

export const getGroupInvitePreview = async (token) => {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) throw new Error(ERROR_MESSAGES.INVALID_INVITE);
  const { data, error } = await supabase.rpc('get_group_invite_preview', { invite_token: cleanToken });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error(ERROR_MESSAGES.INVALID_INVITE);
  return row;
};

/**
 * Join group via invite token
 * @param {string} token - Invite token
 * @returns {Promise<string>} Group ID
 */
export const joinGroup = async (token) => {
  try {
    const user = await getCurrentUser();
    const cleanToken = token?.trim();
    if (!cleanToken) throw new Error(ERROR_MESSAGES.INVALID_INVITE);

    // 1. Secure SECURITY DEFINER RPC (works even when group_invites RLS restricts SELECT to admins)
    if (typeof supabase.rpc === 'function') {
      const rpcRes = (await supabase.rpc('join_group_by_token', {
        invite_token: cleanToken,
      })) || {};
      if (!rpcRes.error && rpcRes.data) {
        return rpcRes.data;
      }
    }

    // 2. Fallback direct lookup for legacy/unit mocks
    const { data: invite, error: inviteError } = await supabase
      .from('group_invites')
      .select('group_id')
      .eq('token', cleanToken)
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
      .maybeSingle();
      
    if (inviteError || !invite) throw new Error(ERROR_MESSAGES.INVALID_INVITE);
    
    const { data: existing } = await supabase
      .from('group_members')
      .select('user_id')
      .eq('group_id', invite.group_id)
      .eq('user_id', user.id)
      .maybeSingle();
      
    if (existing) return invite.group_id;
    
    const { error: joinError } = await supabase
      .from('group_members')
      .insert({
        group_id: invite.group_id,
        user_id: user.id,
        role: 'member'
      });
      
    if (joinError) throw joinError;
    return invite.group_id;
  } catch (error) {
    console.error('Error joining group:', error);
    throw error;
  }
};

// ====================================================
// Notifications
// ====================================================

export const getNotifications = async () => {
  try {
    const user = await getCurrentUser().catch(() => null);
    if (!user) return [];
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(20);
    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching notifications:', error);
    return [];
  }
};

export const markNotificationRead = async (notificationId) => {
  if (!notificationId) return;
  await supabase
    .from('notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('id', notificationId);
};

export const markAllNotificationsRead = async () => {
  const user = await getCurrentUser().catch(() => null);
  if (!user) return;
  await supabase
    .from('notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('user_id', user.id)
    .eq('is_read', false);
};

// ====================================================
// Health & Monitoring
// ====================================================

/**
 * Check database connection status
 * @returns {Promise<boolean>} Connection status
 */
export const checkDatabaseHealth = async () => {
  try {
    const { error } = await supabase.from('categories').select('id').limit(1).maybeSingle();
    if (error && error.code !== 'PGRST116') throw error; // PGRST116 is "no rows found"
    return true;
  } catch (error) {
    console.error('Database health check failed:', error);
    return false;
  }
};
