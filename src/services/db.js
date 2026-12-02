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
          profiles (id, full_name, display_name, email)
        )
      `)
      .eq('is_deleted', false)
      .order('date', { ascending: false });

    if (error) throw error;
    
    // Transform relational data back to flat format for AppContext & UI
    return (data || []).map((exp) => {
      let paidBy = 'You';
      const splitWith = [];
      const splitsData = {};
      
      if (exp.expense_participants && exp.expense_participants.length > 0) {
        exp.expense_participants.forEach((p) => {
          const isMe = p.user_id === user.id;
          const name = isMe ? 'You' : getProfileName(p.profiles);
          
          if (!splitWith.includes(name)) {
            splitWith.push(name);
          }
          splitsData[name] = Number(p.amount_owed || 0);
          
          if (Number(p.amount_paid) > 0) {
            paidBy = name;
          }
        });
      }

      return {
        ...exp,
        category: exp.category?.slug || 'other',
        categoryName: exp.category?.name || 'Other',
        paidBy,
        splitType: exp.split_type === 'custom' ? 'exact' : (exp.split_type || 'equal'),
        splitWith: splitWith.length > 0 ? splitWith : ['You'],
        splitsData
      };
    });
  } catch (error) {
    if (error?.message === ERROR_MESSAGES.NOT_AUTHENTICATED) {
      return [];
    }
    console.error('Error fetching expenses:', error);
    throw error;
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
      paidBy = 'You',
      splitWith = ['You'],
      splitType = 'equal',
      splitsData = {},
      groupId = null
    } = expenseData;

    // Validate inputs
    if (!title?.trim()) throw new Error('Expense title is required');
    validateAmount(amount);
    if (!splitWith || splitWith.length === 0) throw new Error('At least one participant is required');

    const amountNum = parseFloat(amount);
    const categoryId = await resolveCategoryId(category, user.id);

    // Map splitType to PostgreSQL enum: 'equal' | 'percentage' | 'custom'
    const dbSplitType = splitType === 'exact' ? 'custom' : (['equal', 'percentage', 'custom'].includes(splitType) ? splitType : 'equal');

    const { data: expense, error: expError } = await supabase
      .from('expenses')
      .insert([{ 
        title: title.trim(), 
        amount: amountNum, 
        date: date || new Date().toISOString().split('T')[0], 
        category_id: categoryId, 
        created_by: user.id,
        split_type: dbSplitType,
        group_id: groupId || null
      }])
      .select()
      .single();

    if (expError) throw expError;

    // Build map of known friends/members to resolve participant user_ids
    const knownFriends = {
      you: user.id,
      [user.id]: user.id
    };
    if (user.email) {
      knownFriends[user.email.toLowerCase()] = user.id;
      knownFriends[user.email.split('@')[0].toLowerCase()] = user.id;
    }

    const { data: friendsData } = await supabase
      .from('friendships')
      .select('requester:profiles!requester_id(id, full_name, display_name, email, username), addressee:profiles!addressee_id(id, full_name, display_name, email, username)')
      .eq('status', 'accepted')
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);

    friendsData?.forEach((f) => {
      const p = f.requester?.id === user.id ? f.addressee : f.requester;
      if (p?.id) {
        knownFriends[p.id] = p.id;
        const name = getProfileName(p).toLowerCase();
        knownFriends[name] = p.id;
        if (p.full_name) knownFriends[p.full_name.toLowerCase()] = p.id;
        if (p.display_name) knownFriends[p.display_name.toLowerCase()] = p.id;
        if (p.email) {
          knownFriends[p.email.toLowerCase()] = p.id;
          knownFriends[p.email.split('@')[0].toLowerCase()] = p.id;
        }
        if (p.username) knownFriends[p.username.toLowerCase()] = p.id;
      }
    });

    if (groupId) {
      const { data: groupMembers } = await supabase
        .from('group_members')
        .select('user_id, profiles(id, full_name, display_name, email, username)')
        .eq('group_id', groupId);
        
      groupMembers?.forEach((gm) => {
        const p = gm.profiles;
        const uid = gm.user_id;
        if (uid) {
          knownFriends[uid] = uid;
          if (p) {
            const name = getProfileName(p).toLowerCase();
            knownFriends[name] = uid;
            if (p.full_name) knownFriends[p.full_name.toLowerCase()] = uid;
            if (p.display_name) knownFriends[p.display_name.toLowerCase()] = uid;
            if (p.email) {
              knownFriends[p.email.toLowerCase()] = uid;
              knownFriends[p.email.split('@')[0].toLowerCase()] = uid;
            }
            if (p.username) knownFriends[p.username.toLowerCase()] = uid;
          }
        }
      });
    }

    // Calculate per-person shares
    const totalCents = Math.round(amountNum * 100);
    const baseCents = Math.floor(totalCents / splitWith.length);
    const equalSplitAmounts = splitWith.map((_, i) =>
      i === splitWith.length - 1
        ? (totalCents - baseCents * (splitWith.length - 1)) / 100
        : baseCents / 100
    );

    const splits = splitWith.map((friendName, i) => {
      const isMe =
        friendName === 'You' ||
        friendName === 'you' ||
        friendName === user.id ||
        (user.email && friendName.toLowerCase() === user.email.toLowerCase());

      const friendId = isMe
        ? user.id
        : (knownFriends[friendName.toLowerCase()] || knownFriends[friendName] || (isUUID(friendName) ? friendName : null));

      if (!friendId) return null;

      let amount_owed = 0;
      if (dbSplitType === 'equal') {
        amount_owed = equalSplitAmounts[i];
      } else if (dbSplitType === 'percentage') {
        const rawPercent = parseFloat(splitsData[friendName] || 0);
        amount_owed = Math.round((amountNum * (rawPercent / 100)) * 100) / 100;
      } else if (splitsData[friendName] !== undefined) {
        amount_owed = parseFloat(splitsData[friendName]) || 0;
      }

      const isPayer =
        friendName === paidBy ||
        (isMe && (paidBy === 'You' || paidBy === 'you' || paidBy === user.id || paidBy === user.email)) ||
        (friendId && (paidBy === friendId || (paidBy && String(paidBy).toLowerCase() === friendName.toLowerCase())));

      return {
        expense_id: expense.id,
        user_id: friendId,
        amount_owed: Number(amount_owed.toFixed(2)),
        amount_paid: isPayer ? amountNum : 0
      };
    }).filter(Boolean);

    if (splits.length > 0) {
      const { error: splitError } = await supabase.from('expense_participants').insert(splits);
      if (splitError) throw splitError;
    }

    return { ...expense, category, paidBy, splitWith };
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
      paidBy = 'You',
      splitWith = ['You'],
      splitType = 'equal',
      splitsData = {},
      groupId = null
    } = updates;

    validateAmount(amount);
    const amountNum = parseFloat(amount);
    const categoryId = await resolveCategoryId(category, user.id);

    const dbSplitType = splitType === 'exact' ? 'custom' : (['equal', 'percentage', 'custom'].includes(splitType) ? splitType : 'equal');

    const { data: expense, error: expError } = await supabase
      .from('expenses')
      .update({ 
        title: title ? title.trim() : undefined, 
        amount: amountNum, 
        date: date || undefined, 
        category_id: categoryId,
        split_type: dbSplitType,
        group_id: groupId || null
      })
      .eq('id', id)
      .select()
      .single();

    if (expError) throw expError;

    if (splitWith && splitWith.length > 0) {
      await supabase.from('expense_participants').delete().eq('expense_id', id);

      const knownFriends = {
        you: user.id,
        [user.id]: user.id
      };
      if (user.email) {
        knownFriends[user.email.toLowerCase()] = user.id;
        knownFriends[user.email.split('@')[0].toLowerCase()] = user.id;
      }

      const { data: friendsData } = await supabase
        .from('friendships')
        .select('requester:profiles!requester_id(id, full_name, display_name, email, username), addressee:profiles!addressee_id(id, full_name, display_name, email, username)')
        .eq('status', 'accepted')
        .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);

      friendsData?.forEach((f) => {
        const p = f.requester?.id === user.id ? f.addressee : f.requester;
        if (p?.id) {
          knownFriends[p.id] = p.id;
          const name = getProfileName(p).toLowerCase();
          knownFriends[name] = p.id;
          if (p.full_name) knownFriends[p.full_name.toLowerCase()] = p.id;
          if (p.display_name) knownFriends[p.display_name.toLowerCase()] = p.id;
          if (p.email) {
            knownFriends[p.email.toLowerCase()] = p.id;
            knownFriends[p.email.split('@')[0].toLowerCase()] = p.id;
          }
          if (p.username) knownFriends[p.username.toLowerCase()] = p.id;
        }
      });

      if (groupId) {
        const { data: groupMembers } = await supabase
          .from('group_members')
          .select('user_id, profiles(id, full_name, display_name, email, username)')
          .eq('group_id', groupId);
          
        groupMembers?.forEach((gm) => {
          const p = gm.profiles;
          const uid = gm.user_id;
          if (uid) {
            knownFriends[uid] = uid;
            if (p) {
              const name = getProfileName(p).toLowerCase();
              knownFriends[name] = uid;
              if (p.full_name) knownFriends[p.full_name.toLowerCase()] = uid;
              if (p.display_name) knownFriends[p.display_name.toLowerCase()] = uid;
              if (p.email) {
                knownFriends[p.email.toLowerCase()] = uid;
                knownFriends[p.email.split('@')[0].toLowerCase()] = uid;
              }
              if (p.username) knownFriends[p.username.toLowerCase()] = uid;
            }
          }
        });
      }

      const totalCents = Math.round(amountNum * 100);
      const baseCents = Math.floor(totalCents / splitWith.length);
      const equalSplitAmounts = splitWith.map((_, i) =>
        i === splitWith.length - 1
          ? (totalCents - baseCents * (splitWith.length - 1)) / 100
          : baseCents / 100
      );

      const splits = splitWith.map((friendName, i) => {
        const isMe =
          friendName === 'You' ||
          friendName === 'you' ||
          friendName === user.id ||
          (user.email && friendName.toLowerCase() === user.email.toLowerCase());

        const friendId = isMe
          ? user.id
          : (knownFriends[friendName.toLowerCase()] || knownFriends[friendName] || (isUUID(friendName) ? friendName : null));

        if (!friendId) return null;

        let amount_owed = 0;
        if (dbSplitType === 'equal') {
          amount_owed = equalSplitAmounts[i];
        } else if (dbSplitType === 'percentage') {
          const rawPercent = parseFloat(splitsData[friendName] || 0);
          amount_owed = Math.round((amountNum * (rawPercent / 100)) * 100) / 100;
        } else if (splitsData[friendName] !== undefined) {
          amount_owed = parseFloat(splitsData[friendName]) || 0;
        }

        const isPayer =
          friendName === paidBy ||
          (isMe && (paidBy === 'You' || paidBy === 'you' || paidBy === user.id || paidBy === user.email)) ||
          (friendId && (paidBy === friendId || (paidBy && String(paidBy).toLowerCase() === friendName.toLowerCase())));

        return {
          expense_id: id,
          user_id: friendId,
          amount_owed: Number(amount_owed.toFixed(2)),
          amount_paid: isPayer ? amountNum : 0
        };
      }).filter(Boolean);

      if (splits.length > 0) {
        const { error: splitError } = await supabase.from('expense_participants').insert(splits);
        if (splitError) throw splitError;
      }
    }

    return { ...expense, category, paidBy, splitWith };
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
    const { error } = await supabase
      .from('expenses')
      .update({ is_deleted: true, deleted_at: new Date().toISOString() })
      .eq('id', id);

    if (error) throw error;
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
      confidence: ocrData.confidence,
      raw_ocr: ocrData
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
// Friend Management
// ====================================================

/**
 * Search for users by email or name
 * @param {string} query - Search query
 * @returns {Promise<Array>} Matching users
 */
export const searchUsers = async (query) => {
  try {
    if (!query || query.trim().length < 2) return [];
    const trimmed = query.trim();
    const user = await getCurrentUser().catch(() => null);

    // Attempt RPC first
    const { data, error } = await supabase.rpc('search_users', { search_term: trimmed });
    if (!error && Array.isArray(data)) {
      return data;
    }

    // Fallback direct search on profiles table
    let queryBuilder = supabase
      .from('profiles')
      .select('id, email, username, full_name, display_name, avatar_url')
      .eq('is_active', true)
      .or(`username.ilike.%${trimmed}%,email.ilike.%${trimmed}%,full_name.ilike.%${trimmed}%,display_name.ilike.%${trimmed}%`)
      .limit(10);

    if (user?.id) {
      queryBuilder = queryBuilder.neq('id', user.id);
    }

    const { data: directData, error: directError } = await queryBuilder;
    if (directError) throw directError;
    return directData || [];
  } catch (error) {
    console.error('Error searching users:', error);
    return [];
  }
};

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
        requester_id,
        addressee_id,
        requester:profiles!requester_id(id, full_name, display_name, email, avatar_url),
        addressee:profiles!addressee_id(id, full_name, display_name, email, avatar_url)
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

    // Check if a friendship relationship already exists
    const { data: existing } = await supabase
      .from('friendships')
      .select('*')
      .or(`and(requester_id.eq.${user.id},addressee_id.eq.${addresseeId}),and(requester_id.eq.${addresseeId},addressee_id.eq.${user.id})`)
      .maybeSingle();

    if (existing) {
      if (existing.status === 'rejected') {
        const { data: updated, error: updateError } = await supabase
          .from('friendships')
          .update({ status: 'pending', requester_id: user.id, addressee_id: addresseeId })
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
export const addCustomCategory = async (name, icon = 'Tag', color = '#ffffff') => {
  try {
    const user = await getCurrentUser();
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    
    const { data, error } = await supabase
      .from('categories')
      .insert({
        name,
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
export const createGroup = async (name, description = '') => {
  try {
    const user = await getCurrentUser();
    
    const { data: group, error: groupError } = await supabase
      .from('groups')
      .insert({ name, description, created_by: user.id })
      .select()
      .single();
      
    if (groupError) throw groupError;
    
    const { error: memberError } = await supabase
      .from('group_members')
      .insert({ group_id: group.id, user_id: user.id, role: 'admin' });
      
    if (memberError) throw memberError;
    
    return group;
  } catch (error) {
    console.error('Error creating group:', error);
    throw error;
  }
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
export const createInviteLink = async (groupId) => {
  try {
    const user = await getCurrentUser();
    
    // Check if an existing valid invite token exists first to avoid duplicate rows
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
