import { useState, useMemo, useCallback } from 'react';
import { useAppContext } from '../context/AppContext';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Receipt, Search, ChevronDown, ChevronRight } from 'lucide-react';
import { CategoryIcon } from '../utils/icons';
import { EmptyState } from '../components/shared/EmptyState';
import { formatINR, formatDate } from '../utils/format';

const PAGE_SIZE = 50;

export const HistoryPage = () => {
  const { expenses = [] } = useAppContext();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState('date-desc');
  const [filterCategory, setFilterCategory] = useState('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const filterableCategory = (e) => String(e.category?.slug ?? e.category ?? '').toLowerCase();
  const filterableTitle = (e) => String(e.title ?? '').toLowerCase();

  const filteredAndSortedExpenses = useMemo(() => {
    let result = [...expenses];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (e) =>
          filterableTitle(e).includes(q) ||
          filterableCategory(e).includes(q) ||
          String(e.paidBy ?? '').toLowerCase().includes(q)
      );
    }

    if (filterCategory !== 'all') {
      result = result.filter((e) => filterableCategory(e) === filterCategory.toLowerCase());
    }

    result.sort((a, b) => {
      if (sortOrder === 'date-desc') return new Date(b.date) - new Date(a.date);
      if (sortOrder === 'date-asc') return new Date(a.date) - new Date(b.date);
      if (sortOrder === 'amount-desc') return b.amount - a.amount;
      if (sortOrder === 'amount-asc') return a.amount - b.amount;
      return 0;
    });

    return result;
  }, [expenses, searchQuery, sortOrder, filterCategory]);

  const uniqueCategories = [
    'all',
    ...new Set(expenses.map((e) => String(e.category?.slug ?? e.category ?? '').toLowerCase()).filter(Boolean)),
  ];

  const visibleExpenses = filteredAndSortedExpenses.slice(0, visibleCount);
  const hasMore = visibleCount < filteredAndSortedExpenses.length;

  const loadMore = useCallback(() => {
    setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, filteredAndSortedExpenses.length));
  }, [filteredAndSortedExpenses.length]);

  const resetView = () => {
    setSearchQuery('');
    setFilterCategory('all');
    setSortOrder('date-desc');
    setVisibleCount(PAGE_SIZE);
  };

  return (
    <div className="min-h-full bg-[var(--color-bg)] text-[var(--color-text-primary)]">
      <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="hidden md:inline-flex button-quiet px-2"
        >
          <ArrowLeft size={16} strokeWidth={1.5} />
          <span>Back</span>
        </button>

        <div>
          <div className="section-label">Ledger</div>
          <h1 className="section-title text-2xl sm:text-3xl mt-0.5">History</h1>
          <p className="section-copy text-sm mt-1">Search, filter, and review all recorded expenses.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-3">
          <div className="relative">
            <Search size={16} strokeWidth={1.5} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
            <input
              type="text"
              aria-label="Search expense history"
              placeholder="Search expenses or people…"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              className="field pl-10 text-sm"
            />
          </div>

          <div className="relative">
            <select
              aria-label="Filter by category"
              value={filterCategory}
              onChange={(e) => {
                setFilterCategory(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              className="field appearance-none pr-9 text-sm capitalize cursor-pointer sm:w-44"
            >
              {uniqueCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'all' ? 'All categories' : cat}
                </option>
              ))}
            </select>
            <ChevronDown size={15} strokeWidth={1.5} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
          </div>

          <div className="relative">
            <select
              aria-label="Sort expenses"
              value={sortOrder}
              onChange={(e) => {
                setSortOrder(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              className="field appearance-none pr-9 text-sm cursor-pointer sm:w-44"
            >
              <option value="date-desc">Newest first</option>
              <option value="date-asc">Oldest first</option>
              <option value="amount-desc">Highest amount</option>
              <option value="amount-asc">Lowest amount</option>
            </select>
            <ChevronDown size={15} strokeWidth={1.5} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
          </div>
        </div>

        {filteredAndSortedExpenses.length === 0 ? (
          <EmptyState
            icon={Receipt}
            headline={expenses.length === 0 ? 'Start logging expenses' : 'No matching expenses'}
            message={
              expenses.length === 0
                ? 'Track shared and personal bills in one place.'
                : 'Try adjusting your search or category filter.'
            }
            primaryCTA={expenses.length === 0 ? 'Log first expense' : 'Clear filters'}
            primaryAction={() => (expenses.length === 0 ? navigate('/add-expense') : resetView())}
            secondaryCTA="Back to dashboard"
            secondaryAction={() => navigate('/dashboard')}
          />
        ) : (
          <div className="space-y-4">
            <div className="divide-y divide-[var(--color-border)] panel overflow-hidden">
              {visibleExpenses.map((expense) => {
                const catSlug = String(expense.category?.slug ?? expense.category ?? 'other');
                return (
                  <button
                    key={expense.id}
                    type="button"
                    onClick={() => navigate(`/edit-expense/${expense.id}`)}
                    className="w-full flex items-center justify-between gap-4 p-4 text-left hover:bg-[var(--color-neutral-bg)] transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <div className="w-10 h-10 shrink-0 rounded-[var(--radius-sm)] bg-[var(--color-surface-sunken)] flex items-center justify-center text-[var(--color-text-muted)]">
                        <CategoryIcon slug={catSlug} size={16} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm font-medium text-[var(--color-text-primary)] truncate">
                            {expense.title}
                          </span>
                          <span className="hidden sm:inline-block tag-neutral px-2 py-0.5 text-xs capitalize shrink-0">
                            {catSlug}
                          </span>
                          {expense.receiptData?.items?.length > 0 && (
                            <span className="inline-block tag-neutral px-2 py-0.5 text-[11px] font-mono shrink-0">
                              {expense.receiptData.items.length} {expense.receiptData.items.length === 1 ? 'item' : 'items'}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--color-text-muted)] mt-0.5 truncate">
                          {formatDate(expense.date)} · Paid by {expense.paidBy} ·{' '}
                          {expense.splitWith?.length || 1} {(expense.splitWith?.length || 1) === 1 ? 'person' : 'people'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="data-number text-sm text-[var(--color-text-primary)]">
                        {formatINR(expense.amount)}
                      </span>
                      <ChevronRight size={16} strokeWidth={1.5} className="text-[var(--color-text-muted)]" />
                    </div>
                  </button>
                );
              })}
            </div>

            {hasMore && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={loadMore}
                  className="button-secondary"
                >
                  Load {Math.min(PAGE_SIZE, filteredAndSortedExpenses.length - visibleCount)} more
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
