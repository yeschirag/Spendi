import { supabase } from '../lib/supabase';

/**
 * Database Service Layer for Spendi
 * Handles all Supabase interactions with proper error handling and validation
 */

// ====================================================
// Constants & Error Messages
// ====================================================

const ERROR_MESSAGES = {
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

// ====================================================
// Utility Functions
// ====================================================

/**
 * Get user's display name from profile object
 * @param {Object} profile - User profile data
 * @returns {string} Display name or email prefix
 */
const getProfileName = (profile) => {
  if (!profile) return 'Unknown User';
  return profile.display_name || profile.full_name || profile.email?.split('@')[0] || 'Unknown';
};

/**
 * Validate expense amount
 * @param {number} amount - Amount to validate
 * @throws {Error} If amount is invalid
 */
const validateAmount = (amount) => {
  if (!amount || parseFloat(amount) <= 0) {
    throw new Error(ERROR_MESSAGES.INVALID_AMOUNT);
  }
};

/**
 * Validate email format
 * @param {string} email - Email to validate
 * @throws {Error} If email is invalid
 */
const validateEmail = (email) => {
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
const getCurrentUser = async () => {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) {
    throw new Error(ERROR_MESSAGES.NOT_AUTHENTICATED);
  }
  return user;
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
    
    // Transform relational data back to flat format for legacy AppContext
    return data.map(exp => {
      let paidBy = 'You';
      const splitWith = [];
      const splitsData = {};
      
      if (exp.expense_participants) {
        exp.expense_participants.forEach(p => {
          const isMe = p.user_id === user.id;
          const name = isMe ? 'You' : getProfileName(p.profiles);
          
          if (p.amount_owed > 0 || p.amount_paid > 0) {
            splitWith.push(name);
            splitsData[name] = p.amount_owed;
          }
          
          if (p.amount_paid > 0) {
            paidBy = name;
          }
        });
      }

      return {
        ...exp,
        category: exp.category?.slug || 'other',
        categoryName: exp.category?.name || 'Other',
        paidBy,
        splitType: exp.split_type || 'equal',
        splitWith,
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
    const { title, amount, date, category, paidBy, splitWith, splitType = 'equal', splitsData = {}, groupId = null } = expenseData;

    // Validate inputs
    if (!title?.trim()) throw new Error('Expense title is required');
    validateAmount(amount);
    if (!splitWith || splitWith.length === 0) throw new Error('At least one participant is required');

    let categoryId;
    const { data: catData } = await supabase.from('categories').select('id').eq('slug', category).limit(1).maybeSingle();
    if (catData) {
      categoryId = catData.id;
    } else {
      const { data: otherCat } = await supabase.from('categories').select('id').eq('slug', 'other').maybeSingle();
      categoryId = otherCat?.id || null;
    }

    const { data: expense, error: expError } = await supabase
      .from('expenses')
      .insert([{ 
        title, 
        amount, 
        date, 
        category_id: categoryId, 
        created_by: user.id,
        split_type: splitType,
        group_id: groupId
      }])
      .select()
      .single();

    if (expError) throw expError;

    // Add expense participants
    if (splitWith && splitWith.length > 0) {
      const { data: friendsData } = await supabase
        .from('friendships')
        .select('requester:profiles!requester_id(id, full_name, display_name, email), addressee:profiles!addressee_id(id, full_name, display_name, email)')
        .eq('status', 'accepted')
        .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);

      const knownFriends = {};
      friendsData?.forEach(f => {
        const friendProfile = f.requester.id === user.id ? f.addressee : f.requester;
        knownFriends[getProfileName(friendProfile).toLowerCase()] = friendProfile.id;
      });

      if (groupId) {
        const { data: groupMembers } = await supabase.from('group_members').select('user_id, profiles(id, full_name, display_name, email)').eq('group_id', groupId);
        groupMembers?.forEach(gm => {
          knownFriends[getProfileName(gm.profiles).toLowerCase()] = gm.user_id;
        });
      }

      const splits = splitWith.map(friendName => {
        const isMe = friendName === 'You';
        const friendId = isMe ? user.id : knownFriends[friendName.toLowerCase()];
        
        if (!friendId) return null;

        let amount_owed = 0;
        if (splitType === 'equal') {
           amount_owed = Number((amount / splitWith.length).toFixed(2));
        } else if (splitsData[friendName] !== undefined) {
           amount_owed = Number(splitsData[friendName]);
        }

        return {
          expense_id: expense.id,
          user_id: friendId,
          amount_owed,
          amount_paid: friendName === paidBy ? amount : 0
        };
      }).filter(Boolean);

      if (splits.length > 0) {
        const { error: splitError } = await supabase.from('expense_participants').insert(splits);
        if (splitError) throw splitError;
      }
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
    const { title, amount, date, category, paidBy, splitWith, splitType = 'equal', splitsData = {}, groupId = null } = updates;

    validateAmount(amount);

    let categoryId;
    const { data: catData } = await supabase.from('categories').select('id').eq('slug', category).limit(1).maybeSingle();
    if (catData) {
      categoryId = catData.id;
    } else {
      const { data: otherCat } = await supabase.from('categories').select('id').eq('slug', 'other').maybeSingle();
      categoryId = otherCat?.id || null;
    }

    const { data: expense, error: expError } = await supabase
      .from('expenses')
      .update({ 
        title, 
        amount, 
        date, 
        category_id: categoryId,
        split_type: splitType,
        group_id: groupId
      })
      .eq('id', id)
      .select()
      .single();

    if (expError) throw expError;

    if (splitWith && splitWith.length > 0) {
      await supabase.from('expense_participants').delete().eq('expense_id', id);

      const { data: friendsData } = await supabase
        .from('friendships')
        .select('requester:profiles!requester_id(id, full_name, display_name, email), addressee:profiles!addressee_id(id, full_name, display_name, email)')
        .eq('status', 'accepted')
        .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);

      const knownFriends = {};
      friendsData?.forEach(f => {
        const friendProfile = f.requester.id === user.id ? f.addressee : f.requester;
        knownFriends[getProfileName(friendProfile).toLowerCase()] = friendProfile.id;
      });

      if (groupId) {
        const { data: groupMembers } = await supabase.from('group_members').select('user_id, profiles(id, full_name, display_name, email)').eq('group_id', groupId);
        groupMembers?.forEach(gm => {
          knownFriends[getProfileName(gm.profiles).toLowerCase()] = gm.user_id;
        });
      }

      const splits = splitWith.map(friendName => {
        const isMe = friendName === 'You';
        const friendId = isMe ? user.id : knownFriends[friendName.toLowerCase()];
        
        if (!friendId) return null;

        let amount_owed = 0;
        if (splitType === 'equal') {
           amount_owed = Number((amount / splitWith.length).toFixed(2));
        } else if (splitsData[friendName] !== undefined) {
           amount_owed = Number(splitsData[friendName]);
        }

        return {
          expense_id: id,
          user_id: friendId,
          amount_owed,
          amount_paid: friendName === paidBy ? amount : 0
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
    const user = await getCurrentUser();

    const [balances, friendships] = await Promise.all([
      supabase.from('user_balances').select('*').or(`debtor_id.eq.${user.id},creditor_id.eq.${user.id}`),
      getFriendships()
    ]);

    if (balances.error) throw balances.error;

    const friendsMap = {};
    friendships.forEach(f => {
      if (f.status === 'accepted') {
         const p = f.requester_id === user.id ? f.addressee : f.requester;
         friendsMap[p.id] = getProfileName(p);
      }
    });

    const youOwe = [];
    const owesYou = [];

    balances.data.forEach(b => {
      if (b.debtor_id === user.id) {
         youOwe.push({ name: friendsMap[b.creditor_id] || 'Unknown', amount: b.net_balance });
      } else if (b.creditor_id === user.id) {
         owesYou.push({ name: friendsMap[b.debtor_id] || 'Unknown', amount: b.net_balance });
      }
    });

    return { youOwe, owesYou };
  } catch (error) {
    console.error('Error getting balances:', error);
    throw error;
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
    const { data, error } = await supabase.rpc('search_users', { search_term: query.trim() });
    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error searching users:', error);
    throw error;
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
    console.error('Error fetching friendships:', error);
    throw error;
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
 * Get friends and balances (legacy method)
 * @returns {Promise<Array>} Array of friend objects
 */
export const getFriendsAndBalances = async () => {
  try {
    const friendships = await getFriendships();
    const user = await getCurrentUser();
    
    const accepted = friendships.filter(f => f.status === 'accepted');
    return accepted.map(f => {
      const friendProfile = f.requester_id === user?.id ? f.addressee : f.requester;
      return { 
        name: getProfileName(friendProfile), 
        id: friendProfile.id 
      };
    });
  } catch (error) {
    console.error('Error fetching friends and balances:', error);
    throw error;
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
    const user = await getCurrentUser();
    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .or(`is_system.eq.true,created_by.eq.${user.id}`)
      .order('name');
    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error fetching categories:', error);
    throw error;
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
    const user = await getCurrentUser();
    
    const { data, error } = await supabase
      .from('groups')
      .select(`
        *,
        group_members(user_id, role, profiles(id, full_name, display_name, email, avatar_url))
      `)
      .order('created_at', { ascending: false });
      
    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error fetching groups:', error);
    throw error;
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
    const user = await getCurrentUser();
    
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
    
    return { group, expenses };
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
    
    const { data: invite, error: inviteError } = await supabase
      .from('group_invites')
      .select('group_id')
      .eq('token', token)
      .gt('expires_at', new Date().toISOString())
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
    const { data, error } = await supabase.from('categories').select('id').limit(1).maybeSingle();
    if (error && error.code !== 'PGRST116') throw error; // PGRST116 is "no rows found"
    return true;
  } catch (error) {
    console.error('Database health check failed:', error);
    return false;
  }
};
