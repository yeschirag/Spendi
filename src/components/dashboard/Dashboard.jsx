import { useMemo, useState, useEffect, useRef } from 'react';
import { useAppContext } from '../../context/AppContext';
import { useFriends } from '../../context/FriendContext';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import {
  Plus,
  Receipt,
  Camera,
  Users,
  FolderKanban,
  Search,
  X,
  ArrowRight,
  ChevronDown,
} from 'lucide-react';
import { SettlementRibbon } from '../ui/SettlementRibbon';
import { ReceiptOCR } from '../modals/ReceiptOCR';
import { CreateGroupModal } from '../modals/CreateGroupModal';
import { CategoryIcon } from '../../utils/icons';
import { computeExpenseUserShare } from '../../utils/splits';
import { processOCRExpense } from '../../services/db';
import { formatINR, formatDate } from '../../utils/format';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

const PERIOD_OPTIONS = [
  { key: 'month', label: 'This month' },
  { key: '30d', label: 'Last 30 days' },
  { key: 'all', label: 'All time' },
];

const LEDGER_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'you_paid', label: 'You paid' },
  { key: 'shared', label: 'Split bills' },
];

export const Dashboard = () => {
  const { expenses = [], balances, groups = [], user, theme = 'dark' } = useAppContext();
  const { friends: friendRecords = [] } = useFriends();
  const navigate = useNavigate();
  const isDark = theme === 'dark';

  const [scanOpen, setScanOpen] = useState(false);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [period, setPeriod] = useState('month');
  const [spendView, setSpendView] = useState('personal');
  const [ledgerFilter, setLedgerFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const searchRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const currentMonthLabel = useMemo(
    () => new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(new Date()),
    []
  );

  const youOwe = useMemo(
    () => (balances?.youOwe || []).reduce((sum, item) => sum + Number(item.amount || 0), 0),
    [balances]
  );
  const owesYou = useMemo(
    () => (balances?.owesYou || []).reduce((sum, item) => sum + Number(item.amount || 0), 0),
    [balances]
  );
  const netBalance = owesYou - youOwe;

  const periodExpenses = useMemo(() => {
    const now = new Date();
    const curMonth = now.getMonth();
    const curYear = now.getFullYear();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    return expenses.filter((exp) => {
      if (period === 'all') return true;
      const d = new Date(exp.date);
      if (Number.isNaN(d.getTime())) return false;
      if (period === 'month') {
        return d.getMonth() === curMonth && d.getFullYear() === curYear;
      }
      return d >= thirtyDaysAgo;
    });
  }, [expenses, period]);

  const periodTotal = useMemo(
    () => periodExpenses.reduce((sum, exp) => sum + (spendView === 'total' ? (Number(exp.amount) || 0) : computeExpenseUserShare(exp, user?.id).personalCost), 0),
    [periodExpenses, spendView, user?.id]
  );

  // Category spending chart data (top 6 categories)
  const categoryBreakdown = useMemo(() => {
    const map = new Map();
    periodExpenses.forEach((exp) => {
      const value = spendView === 'total'
        ? (Number(exp.amount) || 0)
        : computeExpenseUserShare(exp, user?.id).personalCost;
      if (value <= 0 && spendView === 'personal') return;
      const rawCat = typeof exp.category === 'string'
        ? exp.categoryName || exp.category
        : exp.category?.name || exp.category?.slug || 'Other';
      const label = rawCat.charAt(0).toUpperCase() + rawCat.slice(1);
      map.set(label, (map.get(label) || 0) + value);
    });
    const sorted = Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);
    return sorted;
  }, [periodExpenses, spendView, user?.id]);

  const chartData = useMemo(() => {
    const labels = categoryBreakdown.map(([label]) => label);
    const values = categoryBreakdown.map(([, value]) => Number(value.toFixed(2)));
    return {
      labels,
      datasets: [
        {
          label: 'Spend',
          data: values,
          backgroundColor: values.map((_, idx) =>
            idx === 0
              ? (isDark ? '#E86A42' : '#C23E17')
              : (isDark ? '#323236' : '#DDD6C9')
          ),
          hoverBackgroundColor: values.map((_, idx) =>
            idx === 0
              ? (isDark ? '#F2754E' : '#A63310')
              : (isDark ? '#424247' : '#C9C0B0')
          ),
          borderRadius: 6,
          borderSkipped: false,
          maxBarThickness: 40,
        },
      ],
    };
  }, [categoryBreakdown, isDark]);

  const chartOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: isDark ? '#222225' : '#FDFBF7',
          titleColor: isDark ? '#EDEDED' : '#1F1B16',
          bodyColor: isDark ? '#A6A6AD' : '#5E554A',
          borderColor: isDark ? 'rgba(237, 237, 237, 0.14)' : 'rgba(31, 27, 22, 0.14)',
          borderWidth: 1,
          padding: 10,
          displayColors: false,
          callbacks: {
            label: (ctx) => formatINR(ctx.parsed.y),
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: {
            color: isDark ? '#86868E' : '#766D62',
            font: { family: "'IBM Plex Mono', monospace", size: 11 },
          },
        },
        y: {
          beginAtZero: true,
          border: { display: false },
          grid: { color: isDark ? 'rgba(237, 237, 237, 0.07)' : 'rgba(31, 27, 22, 0.07)' },
          ticks: {
            color: isDark ? '#86868E' : '#766D62',
            font: { family: "'IBM Plex Mono', monospace", size: 11 },
            callback: (val) => `₹${Number(val).toLocaleString('en-IN')}`,
          },
        },
      },
    }),
    [isDark]
  );

  const filteredLedger = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...expenses]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .filter((exp) => {
        const youPaid = exp.paidBy === 'You' || exp.payers?.some((p) => p.userId === user?.id);
        if (ledgerFilter === 'you_paid' && !youPaid) return false;
        if (ledgerFilter === 'shared' && (!exp.splitWith || exp.splitWith.length <= 1)) return false;
        if (q) {
          const title = String(exp.title || '').toLowerCase();
          const payer = String(exp.paidBy || '').toLowerCase();
          const cat = String(exp.categoryName || exp.category?.name || exp.category || '').toLowerCase();
          const people = Array.isArray(exp.splitWith) ? exp.splitWith.join(' ').toLowerCase() : '';
          const notes = String(exp.notes || '').toLowerCase();
          const items = (exp.receiptData?.items || []).map((i) => i.name).join(' ').toLowerCase();
          return (
            title.includes(q) ||
            payer.includes(q) ||
            cat.includes(q) ||
            people.includes(q) ||
            notes.includes(q) ||
            items.includes(q)
          );
        }
        return true;
      })
      .slice(0, 6);
  }, [expenses, ledgerFilter, searchQuery, user?.id]);

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (groups || [])
      .filter((g) => !q || String(g.name || '').toLowerCase().includes(q))
      .slice(0, 4);
  }, [groups, searchQuery]);

  const recentFriends = useMemo(
    () =>
      (friendRecords || []).slice(0, 5).map((f) => {
        const name = f.display_name || f.full_name || f.email || 'Friend';
        return {
          id: f.id,
          name,
          initials: name.slice(0, 2).toUpperCase(),
          avatar: f.avatar_url || null,
        };
      }),
    [friendRecords]
  );

  const handleScan = async (ocr) => {
    try {
      const d = await processOCRExpense(ocr);
      navigate(
        `/add-expense?${new URLSearchParams({
          title: d.title || '',
          amount: String(d.amount || ''),
          date: d.date || '',
          category: d.category || 'other',
        }).toString()}`,
        {
          state: {
            receiptData: {
              merchant: d.title,
              currency: d.currency || ocr.currency || 'INR',
              invoiceNumber: d.invoiceNumber || ocr.invoiceNumber || null,
              paymentMethod: d.paymentMethod || ocr.paymentMethod || null,
              items: d.items || ocr.items || [],
              breakdown: d.breakdown || ocr.breakdown || null,
            },
          },
        }
      );
    } catch {
      navigate('/add-expense');
    } finally {
      setScanOpen(false);
    }
  };

  const unsettledCount = (balances?.youOwe?.length || 0) + (balances?.owesYou?.length || 0);

  return (
    <div className="min-h-full bg-[var(--color-bg)] text-[var(--color-text-primary)]">
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="section-label">Overview</div>
            <h1 className="section-title text-2xl sm:text-3xl mt-0.5">{currentMonthLabel}</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setScanOpen(true)}
              className="button-secondary"
            >
              <Camera size={16} strokeWidth={1.5} />
              <span>Scan receipt</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/add-expense')}
              className="button-primary"
            >
              <Plus size={16} strokeWidth={1.75} />
              <span>Add expense</span>
            </button>
          </div>
        </div>

        {/* Settlement Ribbon */}
        <div className="tour-balances">
          <SettlementRibbon
            netAmount={netBalance}
            youOweList={balances?.youOwe || []}
            owesYouList={balances?.owesYou || []}
            onSettle={() => navigate('/friends')}
          />
        </div>

        {/* Quick Actions + Live Search */}
        <section className="panel p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
            {[
              { icon: Receipt, label: 'Add split', action: () => navigate('/add-expense') },
              { icon: Camera, label: 'Scan OCR', action: () => setScanOpen(true) },
              { icon: Users, label: 'Friends', action: () => navigate('/friends') },
              { icon: FolderKanban, label: 'Groups', action: () => navigate('/groups') },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.action}
                className="button-secondary justify-start sm:justify-center px-3.5 py-2 text-sm"
              >
                <item.icon size={16} strokeWidth={1.5} className="text-[var(--color-text-muted)]" />
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <div className="relative flex items-center w-full lg:w-72">
            <Search size={16} strokeWidth={1.5} className="absolute left-3 text-[var(--color-text-muted)] pointer-events-none" />
            <input
              ref={searchRef}
              type="text"
              aria-label="Search expenses and groups"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search bills, items, or groups…"
              className="field pl-9 pr-14 py-2 text-base sm:text-sm"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="icon-btn absolute right-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                aria-label="Clear search"
              >
                <X size={14} strokeWidth={1.5} />
              </button>
            ) : (
              <kbd className="keycap hidden sm:inline-flex absolute right-2.5 pointer-events-none">⌘K</kbd>
            )}
          </div>
        </section>

        {/* Main Chart + Compact Stats */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-8 panel p-5 sm:p-6 flex flex-col justify-between">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <h2 className="section-title text-lg">Spending by category</h2>
                <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                  {periodExpenses.length} {periodExpenses.length === 1 ? 'expense' : 'expenses'} ·{' '}
                  {spendView === 'personal' ? 'Your share' : 'Total bill volume'}{' '}
                  <span className="data-number text-[var(--color-text-primary)]">{formatINR(periodTotal)}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="segmented-track inline-flex">
                  {[
                    { key: 'personal', label: 'Your share' },
                    { key: 'total', label: 'All bills' },
                  ].map((v) => {
                    const active = spendView === v.key;
                    return (
                      <button
                        key={v.key}
                        type="button"
                        onClick={() => setSpendView(v.key)}
                        className={`relative px-2.5 py-1 text-xs font-medium rounded-[var(--radius-pill)] transition-colors ${
                          active ? 'text-[var(--color-text-primary)]' : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="dashboard-spend-view"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="segmented-pill"
                          />
                        )}
                        <span className="relative z-10">{v.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="relative">
                  <select
                    aria-label="Spending period"
                    value={period}
                    onChange={(e) => setPeriod(e.target.value)}
                    className="field appearance-none py-1.5 pl-3 pr-8 text-base sm:text-sm w-auto cursor-pointer"
                  >
                    {PERIOD_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} strokeWidth={1.5} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
                </div>
              </div>
            </div>

            {categoryBreakdown.length === 0 ? (
              <div className="h-56 flex flex-col items-center justify-center text-center rounded-[var(--radius-sm)] bg-[var(--color-surface-sunken)] px-4">
                <p className="text-sm font-medium text-[var(--color-text-primary)]">No expenses in this period</p>
                <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                  Log a bill or widen the time range to see your category breakdown.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/add-expense')}
                  className="button-primary mt-4 text-xs px-4 py-2"
                >
                  Add expense
                </button>
              </div>
            ) : (
              <div className="h-56 w-full">
                <Bar data={chartData} options={chartOptions} />
              </div>
            )}
          </div>

          <div className="lg:col-span-4 flex flex-col gap-4">
            <div className="grid grid-cols-2 lg:grid-cols-1 gap-4">
              <div className="panel p-5">
                <div className="section-label">Owed to you</div>
                <div className="data-number text-2xl mt-1 text-[var(--color-positive)]">
                  {formatINR(owesYou)}
                </div>
                <div className="text-xs text-[var(--color-text-muted)] mt-1">
                  Across {balances?.owesYou?.length || 0} {balances?.owesYou?.length === 1 ? 'person' : 'people'}
                </div>
              </div>

              <div className="panel p-5">
                <div className="section-label">You owe</div>
                <div className="data-number text-2xl mt-1 text-[var(--color-negative)]">
                  {formatINR(youOwe)}
                </div>
                <div className="text-xs text-[var(--color-text-muted)] mt-1">
                  {unsettledCount === 0 ? 'No open balances' : `${balances?.youOwe?.length || 0} pending settlements`}
                </div>
              </div>
            </div>

            <div className="panel p-5 flex-1 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[var(--color-text-primary)]">Friends</span>
                <button
                  type="button"
                  onClick={() => navigate('/friends')}
                  className="text-xs font-medium text-[var(--color-accent-ink)] hover:underline"
                >
                  View all ({friendRecords.length})
                </button>
              </div>

              {recentFriends.length === 0 ? (
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-[var(--color-text-muted)]">
                    Invite friends by email, phone, or link to split bills together.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('/friends?tab=add')}
                    className="w-10 h-10 rounded-full border border-dashed border-[var(--color-border-strong)] flex items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-accent)] transition-colors shrink-0"
                    aria-label="Add friend"
                  >
                    <Plus size={16} strokeWidth={1.5} />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 flex-wrap">
                  {recentFriends.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => navigate(`/friend/${f.id}`)}
                      title={f.name}
                      aria-label={`View ${f.name}`}
                      className="w-10 h-10 rounded-full overflow-hidden border border-[var(--color-border-strong)] bg-[var(--color-surface-sunken)] flex items-center justify-center hover:border-[var(--color-accent)] transition-colors shrink-0"
                    >
                      {f.avatar ? (
                        <img src={f.avatar} alt={f.name} className="w-full h-full object-cover" />
                      ) : (
                        <span className="data-number text-xs text-[var(--color-text-primary)]">{f.initials}</span>
                      )}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => navigate('/friends?tab=add')}
                    className="w-10 h-10 rounded-full border border-dashed border-[var(--color-border-strong)] flex items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-accent)] transition-colors shrink-0"
                    aria-label="Add friend"
                  >
                    <Plus size={16} strokeWidth={1.5} />
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Lower: Active Groups + Recent Split Ledger */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Active Groups */}
          <div className="lg:col-span-5 panel overflow-hidden">
            <div className="p-5 sm:p-6 pb-4 flex items-center justify-between gap-2">
              <h2 className="section-title text-lg">Groups</h2>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setCreateGroupOpen(true)}
                  className="text-xs font-medium text-[var(--color-accent-ink)] hover:underline"
                >
                  New group
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/groups')}
                  className="text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                >
                  View all ({groups.length})
                </button>
              </div>
            </div>

            {filteredGroups.length === 0 ? (
              <div className="mx-5 sm:mx-6 mb-5 sm:mb-6 py-8 text-center rounded-[var(--radius-sm)] bg-[var(--color-surface-sunken)] px-4">
                <p className="text-sm font-medium text-[var(--color-text-primary)]">
                  {groups.length === 0 ? 'No groups yet' : 'No matching groups'}
                </p>
                <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                  Create a group for trips, flatmates, or recurring dinners.
                </p>
                <button
                  type="button"
                  onClick={() => setCreateGroupOpen(true)}
                  className="button-secondary mt-4 text-xs px-4 py-2"
                >
                  Create group
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[var(--color-border)] border-t border-[var(--color-border)]">
                {filteredGroups.map((group) => (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => navigate(`/group/${group.id}`)}
                    className="w-full px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--color-neutral-bg)] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-[var(--radius-sm)] bg-[var(--color-surface-sunken)] flex items-center justify-center text-[var(--color-text-muted)] shrink-0">
                        <Users size={16} strokeWidth={1.5} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[var(--color-text-primary)] truncate">{group.name}</div>
                        <div className="text-xs text-[var(--color-text-muted)]">
                          {group.group_members?.length || 1} {(group.group_members?.length || 1) === 1 ? 'member' : 'members'}
                        </div>
                      </div>
                    </div>
                    <ArrowRight size={15} strokeWidth={1.5} className="text-[var(--color-text-muted)] shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Recent Split Ledger */}
          <div className="lg:col-span-7 panel overflow-hidden">
            <div className="p-5 sm:p-6 pb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="section-title text-lg">Recent expenses</h2>

              <div className="segmented-track flex items-center">
                {LEDGER_FILTERS.map((tab) => {
                  const active = ledgerFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setLedgerFilter(tab.key)}
                      className={`relative px-2.5 py-1 text-xs font-medium rounded-[var(--radius-pill)] transition-colors ${
                        active ? 'text-[var(--color-text-primary)]' : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="dashboard-ledger-filter"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="segmented-pill"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredLedger.length === 0 ? (
              <div className="mx-5 sm:mx-6 mb-5 sm:mb-6 py-10 text-center rounded-[var(--radius-sm)] bg-[var(--color-surface-sunken)] px-4">
                <p className="text-sm font-medium text-[var(--color-text-primary)]">
                  {expenses.length === 0 ? 'No expenses recorded yet' : 'No expenses match your filter'}
                </p>
                <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                  {expenses.length === 0
                    ? 'Add a shared or personal bill to start tracking your ledger.'
                    : 'Clear your search query or switch filters.'}
                </p>
                <button
                  type="button"
                  onClick={() => (expenses.length === 0 ? navigate('/add-expense') : (setSearchQuery(''), setLedgerFilter('all')))}
                  className="button-secondary mt-4 text-xs px-4 py-2"
                >
                  {expenses.length === 0 ? 'Log first expense' : 'Reset filters'}
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[var(--color-border)] border-t border-[var(--color-border)]">
                {filteredLedger.map((exp) => {
                  const catSlug = typeof exp.category === 'string' ? exp.category : exp.category?.slug || 'other';
                  return (
                    <button
                      key={exp.id}
                      type="button"
                      onClick={() => navigate(`/edit-expense/${exp.id}`)}
                      className="w-full px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--color-neutral-bg)] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-[var(--radius-sm)] bg-[var(--color-surface-sunken)] flex items-center justify-center text-[var(--color-text-muted)] shrink-0">
                          <CategoryIcon slug={catSlug} size={16} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[var(--color-text-primary)] truncate">{exp.title}</div>
                          <div className="text-xs text-[var(--color-text-muted)] truncate">
                            {formatDate(exp.date)} · Paid by {exp.paidBy || 'You'}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="data-number text-sm text-[var(--color-text-primary)]">
                          {formatINR(exp.amount)}
                        </div>
                        <div className="text-xs text-[var(--color-text-muted)]">
                          {exp.splitWith?.length || 1} {(exp.splitWith?.length || 1) === 1 ? 'person' : 'people'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {expenses.length > 0 && (
              <div className="px-5 sm:px-6 py-3 border-t border-[var(--color-border)] flex justify-end">
                <button
                  type="button"
                  onClick={() => navigate('/history')}
                  className="text-xs font-medium text-[var(--color-accent-ink)] hover:underline inline-flex items-center gap-1"
                >
                  <span>View full history</span>
                  <ArrowRight size={13} strokeWidth={1.5} />
                </button>
              </div>
            )}
          </div>
        </section>
      </div>

      <ReceiptOCR isOpen={scanOpen} onExtract={handleScan} onCancel={() => setScanOpen(false)} />
      {createGroupOpen && <CreateGroupModal onClose={() => setCreateGroupOpen(false)} />}
    </div>
  );
};
