import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getExpenses,
  getGroups,
  getCategories,
  addExpense,
  deleteExpense,
  getAggregatedBalances,
  lookupContactForFriend,
  classifyContactInput,
  searchUsers,
  sendFriendRequest,
  joinGroup,
  serializeReceiptDescription,
  parseReceiptDescription
} from '../services/db';
import { supabase } from '../lib/supabase';

describe('Database Services', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('getExpenses', () => {
    it('fetches expenses and adapts to legacy format', async () => {
      supabase.auth.getUser = vi.fn().mockResolvedValue({
        data: { user: { id: 'user-123', email: 'user@example.com' } }
      });

      const mockExpenseData = [
        {
          id: 'exp-1',
          title: 'Lunch',
          amount: 60,
          date: '2026-06-22',
          category: { name: 'Food & Drinks', slug: 'food' },
          split_type: 'equal',
          expense_participants: [
            {
              user_id: 'user-123',
              amount_paid: 60,
              amount_owed: 20,
              profiles: { id: 'user-123', email: 'user@example.com', full_name: 'Me' }
            },
            {
              user_id: 'user-456',
              amount_paid: 0,
              amount_owed: 20,
              profiles: { id: 'user-456', email: 'friend1@example.com', full_name: 'Friend One' }
            },
            {
              user_id: 'user-789',
              amount_paid: 0,
              amount_owed: 20,
              profiles: { id: 'user-789', email: 'friend2@example.com', full_name: 'Friend Two' }
            }
          ]
        }
      ];

      supabase.from = vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: mockExpenseData, error: null })
          })
        })
      });

      const result = await getExpenses();
      expect(result).toHaveLength(1);
      expect(result[0].title).toBe('Lunch');
      expect(result[0].paidBy).toBe('You');
      expect(result[0].splitWith).toContain('You');
      expect(result[0].splitWith).toContain('Friend One');
      expect(result[0].splitsData['You']).toBe(20);
    });

    it('returns empty array if user is not logged in', async () => {
      supabase.auth.getUser = vi.fn().mockResolvedValue({
        data: { user: null }
      });

      const result = await getExpenses();
      expect(result).toEqual([]);
    });
  });

  describe('addExpense', () => {
    it('validates amount and creates expense with participants and category resolution', async () => {
      supabase.auth.getUser = vi.fn().mockResolvedValue({
        data: { user: { id: 'user-123', email: 'user@example.com' } }
      });

      const mockExpense = {
        id: 'exp-99',
        title: 'Coffee',
        amount: 30,
        date: '2026-09-05',
        category_id: 'cat-food-id',
        created_by: 'user-123',
        split_type: 'equal'
      };

      const tableHandlers = {
        categories: {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              limit: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: { id: 'cat-food-id' } })
              }),
              maybeSingle: vi.fn().mockResolvedValue({ data: { id: 'cat-food-id' } })
            })
          })
        },
        expenses: {
          insert: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({ data: mockExpense, error: null })
            })
          })
        },
        friendships: {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              or: vi.fn().mockResolvedValue({
                data: [
                  {
                    requester: { id: 'user-123', full_name: 'Me' },
                    addressee: { id: 'user-456', display_name: 'Alex', email: 'alex@example.com' }
                  }
                ]
              })
            })
          })
        },
        expense_participants: {
          insert: vi.fn().mockResolvedValue({ error: null })
        }
      };

      supabase.from = vi.fn((table) => tableHandlers[table] || {});

      const result = await addExpense({
        title: 'Coffee',
        amount: 30,
        category: 'food',
        paidBy: 'You',
        splitWith: ['You', 'Alex'],
        splitType: 'equal'
      });

      expect(result.id).toBe('exp-99');
      expect(result.title).toBe('Coffee');
      expect(tableHandlers.expenses.insert).toHaveBeenCalled();
      expect(tableHandlers.expense_participants.insert).toHaveBeenCalled();
    });

    it('rejects invalid amounts or empty participants', async () => {
      supabase.auth.getUser = vi.fn().mockResolvedValue({
        data: { user: { id: 'user-123' } }
      });

      await expect(addExpense({ title: 'Test', amount: -5, splitWith: ['You'] }))
        .rejects.toThrow();

      await expect(addExpense({ title: 'Test', amount: 50, splitWith: [] }))
        .rejects.toThrow();
    });
  });

  describe('getGroups', () => {
    it('fetches groups list', async () => {
      supabase.auth.getUser = vi.fn().mockResolvedValue({
        data: { user: { id: 'user-123' } }
      });

      const mockGroups = [
        { id: 'group-1', name: 'Trip to Paris' }
      ];

      supabase.from = vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          order: vi.fn().mockResolvedValue({ data: mockGroups, error: null })
        })
      });

      const result = await getGroups();
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('Trip to Paris');
    });
  });

  describe('getCategories', () => {
    it('returns default fallback categories when database or auth is unavailable', async () => {
      supabase.auth.getUser = vi.fn().mockRejectedValue(new Error('Network error'));
      supabase.from = vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockRejectedValue(new Error('Network error'))
          }),
          order: vi.fn().mockRejectedValue(new Error('Network error'))
        })
      });

      const categories = await getCategories();
      expect(categories.length).toBeGreaterThanOrEqual(10);
      expect(categories.some(c => c.slug === 'food')).toBe(true);
    });
  });

  describe('getAggregatedBalances', () => {
    it('resolves names for balances and attaches userId', async () => {
      supabase.auth.getUser = vi.fn().mockResolvedValue({
        data: { user: { id: 'user-123' } }
      });

      const tableHandlers = {
        user_balances: {
          select: vi.fn().mockReturnValue({
            or: vi.fn().mockResolvedValue({
              data: [
                { debtor_id: 'user-123', creditor_id: 'user-456', net_balance: 45.50 },
                { debtor_id: 'user-789', creditor_id: 'user-123', net_balance: 100.00 }
              ],
              error: null
            })
          })
        },
        friendships: {
          select: vi.fn().mockReturnValue({
            or: vi.fn().mockResolvedValue({
              data: [
                {
                  id: 'f-1',
                  status: 'accepted',
                  requester_id: 'user-123',
                  addressee_id: 'user-456',
                  requester: { id: 'user-123' },
                  addressee: { id: 'user-456', display_name: 'Alex' }
                }
              ],
              error: null
            })
          })
        },
        profiles: {
          select: vi.fn().mockReturnValue({
            in: vi.fn().mockResolvedValue({
              data: [{ id: 'user-789', display_name: 'Charlie' }]
            })
          })
        }
      };

      supabase.from = vi.fn((table) => tableHandlers[table] || {});

      const balances = await getAggregatedBalances();
      expect(balances.youOwe).toHaveLength(1);
      expect(balances.youOwe[0]).toEqual({ name: 'Alex', amount: 45.50, userId: 'user-456' });

      expect(balances.owesYou).toHaveLength(1);
      expect(balances.owesYou[0]).toEqual({ name: 'Charlie', amount: 100.00, userId: 'user-789' });
    });
  });

  describe('privacy-first contact lookup & searchUsers', () => {
    it('blocks open directory searches by plain name or substring', async () => {
      supabase.rpc = vi.fn();
      supabase.from = vi.fn();

      expect(classifyContactInput('alice').type).toBe('invalid_name_only');
      expect(await lookupContactForFriend('alice')).toEqual([]);
      expect(await searchUsers('alice')).toEqual([]);
      expect(supabase.rpc).not.toHaveBeenCalled();
      expect(supabase.from).not.toHaveBeenCalled();
    });

    it('resolves exact email or @username via lookup_user_for_friend RPC without self', async () => {
      supabase.auth.getUser = vi.fn().mockResolvedValue({
        data: { user: { id: 'user-123' } }
      });

      const rpcMatches = [
        { id: 'user-123', username: 'me', display_name: 'Me' },
        { id: 'user-2', username: 'alice_k', display_name: 'Alice', matched_by: 'email' },
      ];
      supabase.rpc = vi.fn().mockResolvedValue({ data: rpcMatches, error: null });

      const results = await lookupContactForFriend('Alice@Example.com');
      expect(supabase.rpc).toHaveBeenCalledWith('lookup_user_for_friend', {
        contact_input: 'Alice@Example.com',
      });
      expect(results).toEqual([
        { id: 'user-2', username: 'alice_k', display_name: 'Alice', matched_by: 'email' },
      ]);
    });

    it('falls back cleanly to search_users RPC and strips stranger emails', async () => {
      supabase.auth.getUser = vi.fn().mockResolvedValue({
        data: { user: { id: 'user-123' } }
      });

      supabase.rpc = vi.fn()
        .mockResolvedValueOnce({ data: null, error: { message: 'function not found' } })
        .mockResolvedValueOnce({
          data: [{ id: 'user-2', email: 'secret@example.com', username: 'alice_k', display_name: 'Alice' }],
          error: null,
        });

      const results = await searchUsers('@alice_k');
      expect(results).toEqual([
        { id: 'user-2', username: 'alice_k', full_name: undefined, display_name: 'Alice', avatar_url: undefined, matched_by: 'username' },
      ]);
    });
  });

  describe('deleteExpense', () => {
    it('rejects deleting an expense owned by another user when 0 rows match', async () => {
      supabase.auth.getUser = vi.fn().mockResolvedValue({ data: { user: { id: 'user-123' } } });
      supabase.from = vi.fn().mockReturnValue({
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            select: vi.fn().mockResolvedValue({ data: [], error: null }),
          }),
        }),
      });

      await expect(deleteExpense('exp-other')).rejects.toThrow(/creator/i);
    });
  });

  describe('sendFriendRequest', () => {
    it('reopens rejected friend requests to pending status', async () => {
      supabase.auth.getUser = vi.fn().mockResolvedValue({
        data: { user: { id: 'user-123' } }
      });

      const existingRejected = { id: 'f-99', requester_id: 'user-456', addressee_id: 'user-123', status: 'rejected' };
      const updatedFriendship = { id: 'f-99', requester_id: 'user-123', addressee_id: 'user-456', status: 'pending' };

      supabase.from = vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          or: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: existingRejected, error: null })
          })
        }),
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({ data: updatedFriendship, error: null })
            })
          })
        })
      });

      const result = await sendFriendRequest('user-456');
      expect(result.status).toBe('pending');
    });
  });

  describe('joinGroup', () => {
    it('joins group using token and avoids duplicate membership', async () => {
      supabase.auth.getUser = vi.fn().mockResolvedValue({
        data: { user: { id: 'user-123' } }
      });

      const tableHandlers = {
        group_invites: {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              or: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: { group_id: 'group-55' }, error: null })
              })
            })
          })
        },
        group_members: {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: { user_id: 'user-123' }, error: null })
              })
            })
          })
        }
      };

      supabase.from = vi.fn((table) => tableHandlers[table] || {});

      const groupId = await joinGroup('abc123token');
      expect(groupId).toBe('group-55');
    });
  });

  describe('Receipt Description Serialization', () => {
    it('round-trips digitalized receipt items and preserves plain notes', () => {
      const payload = serializeReceiptDescription({
        merchant: 'Blue Tokai',
        currency: 'INR',
        invoiceNumber: 'BT-42',
        paymentMethod: 'UPI',
        items: [{ id: '1', name: 'Latte', qty: 2, unitPrice: 220, totalPrice: 440 }],
        breakdown: { subtotal: 440, taxes: [{ label: 'GST', amount: 22 }], fees: [], discount: 0, roundOff: 0, taxesTotal: 22, feesTotal: 0 },
      }, 'Morning coffee');

      const parsed = parseReceiptDescription(payload);
      expect(parsed.notes).toBe('Morning coffee');
      expect(parsed.receiptData.merchant).toBe('Blue Tokai');
      expect(parsed.receiptData.invoiceNumber).toBe('BT-42');
      expect(parsed.receiptData.items).toHaveLength(1);

      const plainParsed = parseReceiptDescription('Regular dinner');
      expect(plainParsed.receiptData).toBeNull();
      expect(plainParsed.notes).toBe('Regular dinner');
    });
  });
});
