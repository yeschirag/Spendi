import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';

vi.mock('react-chartjs-2', () => ({
  Bar: ({ data }) => (
    <div data-testid="spending-chart">{data.labels.join(', ')}</div>
  ),
}));

const mockAddExpense = vi.fn().mockResolvedValue({});
const mockEditExpense = vi.fn().mockResolvedValue({});
const mockRemoveExpense = vi.fn().mockResolvedValue({});
const mockRefreshData = vi.fn().mockResolvedValue({});
const mockUpdateProfile = vi.fn().mockResolvedValue({ display_name: 'Chirag' });
const mockRecordSettlement = vi.fn().mockResolvedValue({});
const mockDeleteSettlement = vi.fn().mockResolvedValue(true);
const mockToggleTheme = vi.fn();

const mockUser = {
  id: 'user-1',
  email: 'chirag@example.com',
  user_metadata: { full_name: 'Chirag' },
  app_metadata: { provider: 'google' },
};

const mockExpenses = [
  {
    id: 'exp-1',
    title: 'Team Lunch',
    amount: 1200,
    date: new Date().toISOString().split('T')[0],
    category: 'food',
    paidBy: 'You',
    splitWith: ['You', 'Aman'],
    splitType: 'equal',
    splitsData: { You: 600, Aman: 600 },
    group_id: 'grp-1',
  },
  {
    id: 'exp-2',
    title: 'Cab to Airport',
    amount: 600,
    date: new Date().toISOString().split('T')[0],
    category: 'transport',
    paidBy: 'Aman',
    splitWith: ['You', 'Aman'],
    splitType: 'equal',
    splitsData: { You: 300, Aman: 300 },
    group_id: null,
  },
];

const mockGroups = [
  {
    id: 'grp-1',
    name: 'Goa Trip',
    description: 'Weekend getaway',
    group_members: [
      { user_id: 'user-1', role: 'admin', profiles: { display_name: 'Chirag' } },
      { user_id: 'user-2', role: 'member', profiles: { display_name: 'Aman' } },
    ],
  },
];

const mockFriends = [
  {
    id: 'user-2',
    friendshipId: 'fr-1',
    full_name: 'Aman Sharma',
    display_name: 'Aman',
    email: 'aman@example.com',
  },
];

vi.mock('../context/AppContext', () => ({
  useAppContext: () => ({
    user: mockUser,
    friends: ['Aman'],
    expenses: mockExpenses,
    settlements: [
      {
        id: 'set-1',
        payer_id: 'user-2',
        payee_id: 'user-1',
        payerName: 'Aman',
        payeeName: 'You',
        amount: 300,
        note: 'UPI payment',
        settled_at: new Date().toISOString().split('T')[0],
        canDelete: true,
      },
    ],
    notifications: [],
    unreadNotificationsCount: 0,
    balances: {
      youOwe: [],
      owesYou: [{ userId: 'user-2', name: 'Aman', amount: 300 }],
    },
    categories: [
      { id: 'cat-1', slug: 'food', name: 'Food & Drinks' },
      { id: 'cat-2', slug: 'transport', name: 'Transport' },
    ],
    groups: mockGroups,
    theme: 'dark',
    toggleTheme: mockToggleTheme,
    addExpense: mockAddExpense,
    editExpense: mockEditExpense,
    removeExpense: mockRemoveExpense,
    refreshData: mockRefreshData,
    loadingData: false,
  }),
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: mockUser,
    profile: { full_name: 'Chirag', display_name: 'Chirag' },
    logout: vi.fn(),
    updateProfile: mockUpdateProfile,
  }),
}));

vi.mock('../context/FriendContext', () => ({
  useFriends: () => ({
    friends: mockFriends,
    incomingRequests: [{ id: 'req-1', requester: { full_name: 'Isha', email: 'isha@example.com' } }],
    outgoingRequests: [],
    loading: false,
    sendRequest: vi.fn(),
    acceptRequest: vi.fn(),
    rejectRequest: vi.fn(),
    removeFriend: vi.fn(),
  }),
}));

vi.mock('../components/ui/toast-context', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}));

vi.mock('../services/settlement', () => ({
  recordSettlement: (...args) => mockRecordSettlement(...args),
  deleteSettlement: (...args) => mockDeleteSettlement(...args),
  getSettlementPlan: vi.fn().mockResolvedValue([]),
}));

vi.mock('../services/db', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    lookupContactForFriend: vi.fn().mockResolvedValue([]),
  };
});

import { Dashboard } from '../components/dashboard/Dashboard';
import { Header } from '../components/layout/Header';
import { Sidebar } from '../components/layout/Sidebar';
import { AddExpensePage } from '../pages/AddExpensePage';
import { EditExpensePage } from '../pages/EditExpensePage';
import { FriendDetailsPage } from '../pages/FriendDetailsPage';
import { FriendsPage } from '../pages/FriendsPage';
import { HistoryPage } from '../pages/HistoryPage';
import { ProfilePage } from '../pages/ProfilePage';
import { FriendPicker, ParticipantSearchPicker } from '../components/ui/FriendPicker';

const wrap = (ui, initialEntries = ['/']) =>
  render(
    <MotionConfig reducedMotion="always">
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </MotionConfig>
  );

describe('Revamped UI controls & interactive fixes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('Dashboard wires live search, ledger filter tabs, period select, and Scan OCR modal', () => {
    wrap(<Dashboard />);

    expect(screen.getByText('Team Lunch')).toBeInTheDocument();
    expect(screen.getByText('Cab to Airport')).toBeInTheDocument();
    expect(screen.getByTestId('spending-chart')).toHaveTextContent('Food, Transport');

    // Filter to You paid
    fireEvent.click(screen.getByRole('button', { name: 'You paid' }));
    expect(screen.getByText('Team Lunch')).toBeInTheDocument();
    expect(screen.queryByText('Cab to Airport')).not.toBeInTheDocument();

    // Back to All + live search
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    fireEvent.change(screen.getByLabelText('Search expenses and groups'), { target: { value: 'Airport' } });
    expect(screen.getByText('Cab to Airport')).toBeInTheDocument();
    expect(screen.queryByText('Team Lunch')).not.toBeInTheDocument();

    // Period select works
    const periodSelect = screen.getByLabelText('Spending period');
    fireEvent.change(periodSelect, { target: { value: 'all' } });
    expect(periodSelect.value).toBe('all');

    // Scan OCR quick action opens the ReceiptOCR modal
    fireEvent.click(screen.getByRole('button', { name: 'Scan OCR' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Scan receipt');
  });

  it('Header renders interactive Notifications and Help popovers with no dead links', () => {
    wrap(<Header onToggleMenu={vi.fn()} />, ['/dashboard']);

    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    expect(screen.getByText('Activity alerts')).toBeInTheDocument();
    expect(screen.getByText('1 friend request')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Help and shortcuts' }));
    expect(screen.getByText('Quick tips')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Replay walkthrough' })).toBeInTheDocument();
  });

  it('Sidebar and ProfilePage provide theme toggle controls and ProfilePage saves display name', async () => {
    wrap(<Sidebar isOpen onClose={vi.fn()} />);
    const sidebarThemeBtn = screen.getByRole('button', { name: 'Light mode' });
    fireEvent.click(sidebarThemeBtn);
    expect(mockToggleTheme).toHaveBeenCalledTimes(1);

    wrap(<ProfilePage />);
    const profileThemeBtn = screen.getByRole('button', { name: 'Dark mode' });
    fireEvent.click(profileThemeBtn);
    expect(mockToggleTheme).toHaveBeenCalledTimes(2);

    const input = screen.getByLabelText('Display name');
    fireEvent.change(input, { target: { value: 'Chirag Verma' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(mockUpdateProfile).toHaveBeenCalledWith({ display_name: 'Chirag Verma' });
    });
  });

  it('AddExpensePage digitalizes receipt items, splits per item with taxes prorated, and saves receiptData', async () => {
    const sampleReceipt = {
      merchant: 'Zomato Food Delivery',
      currency: 'INR',
      invoiceNumber: 'ZMT-1001',
      paymentMethod: 'UPI',
      items: [
        { id: 'item-1', name: 'Paneer Tikka', qty: 1, unitPrice: 300, totalPrice: 300 },
        { id: 'item-2', name: 'Cold Coffee', qty: 1, unitPrice: 100, totalPrice: 100 },
      ],
      breakdown: {
        subtotal: 400,
        taxes: [{ label: 'GST', amount: 20 }],
        fees: [],
        discount: 0,
        roundOff: 0,
        taxesTotal: 20,
        feesTotal: 0,
      },
    };

    render(
      <MotionConfig reducedMotion="user">
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/add-expense',
              search: '?title=Zomato%20Food%20Delivery&amount=420&date=2026-05-18&category=food',
              state: { receiptData: sampleReceipt },
            },
          ]}
        >
          <AddExpensePage />
        </MemoryRouter>
      </MotionConfig>
    );

    expect(screen.getByTestId('digital-receipt-card')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Paneer Tikka')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Cold Coffee')).toBeInTheDocument();
    expect(screen.getByText('#ZMT-1001')).toBeInTheDocument();

    // Add Aman as participant so interactive per-item splitter appears
    fireEvent.click(screen.getByRole('button', { name: 'Aman' }));

    // Apply itemized split to Exact shares and verify save sends receiptData
    fireEvent.click(screen.getByRole('button', { name: 'Apply to exact split' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save expense' }));

    await waitFor(() => {
      expect(mockAddExpense).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Zomato Food Delivery',
          amount: 420,
          splitType: 'custom',
          receiptData: expect.objectContaining({
            invoiceNumber: 'ZMT-1001',
            paymentMethod: 'UPI',
          }),
        })
      );
    });
  });

  it('AddExpensePage uses value="You" for Paid by, enables Group select, and submits clean split', async () => {
    wrap(<AddExpensePage />);

    const paidBySelect = screen.getByLabelText('Paid by');
    expect(paidBySelect.value).toBe('You');

    const groupSelect = screen.getByLabelText('Group');
    expect(groupSelect).not.toBeDisabled();
    fireEvent.change(groupSelect, { target: { value: 'grp-1' } });
    expect(groupSelect.value).toBe('grp-1');

    // Add Aman as participant from quick chips
    fireEvent.click(screen.getByRole('button', { name: 'Aman' }));
    fireEvent.change(screen.getByLabelText('Total amount'), { target: { value: '500' } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Ferry tickets' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save expense' }));

    await waitFor(() => {
      expect(mockAddExpense).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Ferry tickets',
          amount: 500,
          paidBy: 'You',
          splitWith: ['You', 'Aman'],
          groupId: 'grp-1',
        })
      );
    });
  });

  it('EditExpensePage cancels edit mode cleanly without leaving page', () => {
    wrap(
      <Routes>
        <Route path="/edit-expense/:id" element={<EditExpensePage />} />
      </Routes>,
      ['/edit-expense/exp-1']
    );

    fireEvent.click(screen.getByRole('button', { name: 'Edit expense' }));
    expect(screen.getByText('Edit expense')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Modified Lunch' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.getByText('Expense details')).toBeInTheDocument();
    expect(screen.getByLabelText('Description').value).toBe('Team Lunch');
  });

  it('FriendDetailsPage supports custom/full 1-on-1 settlement modal with note', async () => {
    wrap(
      <Routes>
        <Route path="/friend/:id" element={<FriendDetailsPage />} />
      </Routes>,
      ['/friend/user-2']
    );

    fireEvent.click(screen.getByRole('button', { name: 'Mark received' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Receive from Aman');

    fireEvent.change(screen.getByLabelText(/^Amount/i), { target: { value: '120' } });
    fireEvent.change(screen.getByLabelText(/Note/i), { target: { value: 'GPay' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm settlement' }));

    await waitFor(() => {
      expect(mockRecordSettlement).toHaveBeenCalledWith({
        groupId: null,
        payerId: 'user-2',
        payeeId: 'user-1',
        amount: 120,
        note: 'GPay',
      });
    });
  });

  it('AddExpensePage supports weighted Shares mode, multiple payers, and notes', async () => {
    wrap(<AddExpensePage />);

    fireEvent.click(screen.getByRole('button', { name: 'Aman' }));
    fireEvent.change(screen.getByLabelText('Total amount'), { target: { value: '300' } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Dinner weighted' } });
    fireEvent.change(screen.getByLabelText(/Notes/i), { target: { value: 'Ordered extra' } });

    fireEvent.click(screen.getByRole('button', { name: 'Multiple payers' }));
    fireEvent.change(screen.getByLabelText('You amount paid'), { target: { value: '200' } });
    fireEvent.change(screen.getByLabelText('Aman amount paid'), { target: { value: '100' } });

    fireEvent.click(screen.getByRole('button', { name: 'Shares' }));
    fireEvent.change(screen.getByLabelText('Aman split share'), { target: { value: '2' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save expense' }));

    await waitFor(() => {
      expect(mockAddExpense).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Dinner weighted',
          amount: 300,
          splitType: 'custom',
          splitsData: { You: '100.00', Aman: '200.00' },
          paidByMap: { You: 200, Aman: 100 },
          description: 'Ordered extra',
        })
      );
    });
  });

  it('FriendsPage blocks open plain-name directory lookup cleanly', async () => {
    wrap(<FriendsPage />, ['/friends?tab=add']);

    fireEvent.change(screen.getByLabelText('Exact email, phone number, or @username'), {
      target: { value: 'Aman' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Find person' }));

    expect(await screen.findByText(/Enter an exact email address/i)).toBeInTheDocument();
  });

  it('HistoryPage filters Expenses and Settlements tabs and can undo a recorded settlement', async () => {
    wrap(<HistoryPage />, ['/history?tab=settlements']);

    expect(screen.getByText('Aman paid you')).toBeInTheDocument();
    expect(screen.queryByText('Team Lunch')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => {
      expect(mockDeleteSettlement).toHaveBeenCalledWith('set-1');
    });
  });

  it('FriendPicker and ParticipantSearchPicker scale cleanly for 100+ friends with live search', () => {
    const manyFriends = Array.from({ length: 100 }, (_, i) => ({
      id: `f-${i + 1}`,
      display_name: `Friend ${String(i + 1).padStart(3, '0')}`,
      username: `friend_${i + 1}`,
    }));
    const manyNames = manyFriends.map((f) => f.display_name);
    const onToggle = vi.fn();
    const onAdd = vi.fn();

    wrap(
      <div>
        <FriendPicker friends={manyFriends} selectedIds={['f-1']} onToggle={onToggle} />
        <ParticipantSearchPicker availableFriends={manyNames} selectedNames={[]} onAdd={onAdd} />
      </div>
    );

    // Bounded initial render (15 rows instead of 100) + summary footer
    expect(screen.getByText(/Showing 15 of 100 friends/i)).toBeInTheDocument();
    expect(screen.getByText(/\+94 more/i)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /Friend 087/i })).not.toBeInTheDocument();

    // Search immediately locates Friend 087 in both group picker & expense participant picker
    fireEvent.change(screen.getByLabelText('Search friends by name or @username…'), { target: { value: '087' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /Friend 087/i }));
    expect(onToggle).toHaveBeenCalledWith('f-87');

    fireEvent.change(screen.getByLabelText('Search friends to add to split'), { target: { value: '087' } });
    fireEvent.click(screen.getByRole('button', { name: 'Friend 087' }));
    expect(onAdd).toHaveBeenCalledWith('Friend 087');
  });
});
