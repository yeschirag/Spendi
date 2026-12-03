import { useState, useMemo, useCallback } from 'react';
import { useAppContext } from '../context/AppContext';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Receipt, Search, ChevronDown, ChevronRight, ArrowRightLeft } from 'lucide-react';
import { CategoryIcon } from '../utils/icons';
import { EmptyState } from '../components/shared/EmptyState';
import { formatINR, formatDate } from '../utils/format';
import { computeExpenseUserShare } from '../utils/splits';
import { deleteSettlement } from '../services/settlement';
import { useToast } from '../components/ui/toast-context';

const PAGE_SIZE = 50;

export const HistoryPage = () => {
  const { expenses = [], settlements = [], categories = [], user, refreshData } = useAppContext() || {};
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();

  const tabParam = searchParams.get('tab');
  const activeTab = tabParam === 'expenses' || tabParam === 'settlements' ? tabParam : 'all';
  const searchQuery = searchParams.get('q') || '';
  const filterCategory = searchParams.get('category') || 'all';
  const sortOrder = searchParams.get('sort') || 'date-desc';

  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [undoingId, setUndoingId] = useState(null);

  const updateParams = (updates) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([k, v]) => {
      if (!v || (k === 'tab' && v === 'all') || (k === 'category' && v === 'all') || (k === 'sort' && v === 'date-desc')) {
        next.delete(k);
      } else {
        next.set(k, v);
      }
    });
    setSearchParams(next, { replace: true });
    setVisibleCount(PAGE_SIZE);
  };

  const categoryNameBySlug = useMemo(() => {
    const map = {};
    (categories || []).forEach((c) => {
      if (c?.slug) map[c.slug.toLowerCase()] = c.name || c.slug;
    });
    (expenses || []).forEach((e) => {
      const slug = String(e.category?.slug ?? e.category ?? '').toLowerCase();
      if (slug && e.categoryName && !map[slug]) {
        map[slug] = e.categoryName;
      }
    });
    return map;
  }, [categories, expenses]);

  const filterableCategory = (e) => String(e.category?.slug ?? e.category ?? '').toLowerCase();

  const combinedEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const expenseEntries = activeTab === 'settlements'
      ? []
      : (expenses || [])
          .filter((e) => {
            if (filterCategory !== 'all' && filterableCategory(e) !== filterCategory.toLowerCase()) return false;
            if (!q) return true;
            const title = String(e.title ?? '').toLowerCase();
            const catSlug = filterableCategory(e);
            const catLabel = String(categoryNameBySlug[catSlug] || catSlug).toLowerCase();
            const payer = String(e.paidBy ?? '').toLowerCase();
            const splitStr = Array.isArray(e.splitWith) ? e.splitWith.join(' ').toLowerCase() : '';
            const notes = String(e.notes ?? '').toLowerCase();
            const itemsStr = (e.receiptData?.items || []).map((it) => it.name).join(' ').toLowerCase();
            return (
              title.includes(q) ||
              catLabel.includes(q) ||
              payer.includes(q) ||
              splitStr.includes(q) ||
              notes.includes(q) ||
              itemsStr.includes(q)
            );
          })
          .map((e) => ({ kind: 'expense', sortDate: e.date || e.created_at, amount: Number(e.amount || 0), data: e }));

    const settlementEntries = activeTab === 'expenses' || filterCategory !== 'all'
      ? []
      : (settlements || [])
          .filter((s) => {
            if (!q) return true;
            const payer = String(s.payerName ?? '').toLowerCase();
            const payee = String(s.payeeName ?? '').toLowerCase();
            const note = String(s.note ?? '').toLowerCase();
            return payer.includes(q) || payee.includes(q) || note.includes(q) || 'settlement'.includes(q);
          })
          .map((s) => ({
            kind: 'settlement',
            sortDate: s.settled_at || s.created_at,
            amount: Number(s.amount || 0),
            data: s,
          }));

    const combined = [...expenseEntries, ...settlementEntries];

    combined.sort((a, b) => {
      if (sortOrder === 'date-desc') return new Date(b.sortDate) - new Date(a.sortDate);
      if (sortOrder === 'date-asc') return new Date(a.sortDate) - new Date(b.sortDate);
      if (sortOrder === 'amount-desc') return b.amount - a.amount;
      if (sortOrder === 'amount-asc') return a.amount - b.amount;
      return 0;
    });

    return combined;
  }, [expenses, settlements, activeTab, searchQuery, filterCategory, sortOrder, categoryNameBySlug]);

  const uniqueCategories = [
    'all',
    ...new Set((expenses || []).map((e) => filterableCategory(e)).filter(Boolean)),
  ];

  const visibleEntries = combinedEntries.slice(0, visibleCount);
  const hasMore = visibleCount < combinedEntries.length;

  const loadMore = useCallback(() => {
    setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, combinedEntries.length));
  }, [combinedEntries.length]);

  const resetView = () => {
    setSearchParams({}, { replace: true });
    setVisibleCount(PAGE_SIZE);
  };

  const handleUndoSettlement = async (settlementId) => {
    setUndoingId(settlementId);
    try {
      await deleteSettlement(settlementId);
      await refreshData?.();
      toast.info('Settlement reversed');
    } catch (err) {
      toast.error(err?.message || 'Could not undo settlement');
    } finally {
      setUndoingId(null);
    }
  };

  const tabs = [
    { key: 'all', label: 'All' },
    { key: 'expenses', label: 'Expenses' },
    { key: 'settlements', label: 'Settlements' },
  ];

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

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="section-label">Ledger</div>
            <h1 className="section-title text-2xl sm:text-3xl mt-0.5">History</h1>
            <p className="section-copy text-sm mt-1">Search, filter, and review all recorded expenses and settlements.</p>
          </div>

          <div className="segmented-track inline-flex self-start sm:self-auto">
            {tabs.map((t) => {
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => updateParams({ tab: t.key })}
                  className={`relative px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-[var(--radius-pill)] transition-colors ${
                    active ? 'text-[var(--color-text-primary)]' : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="history-tab-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="segmented-pill"
                    />
                  )}
                  <span className="relative z-10">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-3">
          <div className="relative">
            <Search size={16} strokeWidth={1.5} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
            <input
              type="text"
              aria-label="Search history"
              placeholder="Search bills, items, notes, or people…"
              value={searchQuery}
              onChange={(e) => updateParams({ q: e.target.value })}
              className="field pl-10 text-base sm:text-sm"
            />
          </div>

          {activeTab !== 'settlements' && (
            <div className="relative">
              <select
                aria-label="Filter by category"
                value={filterCategory}
                onChange={(e) => updateParams({ category: e.target.value })}
                className="field appearance-none pr-9 text-base sm:text-sm cursor-pointer sm:w-44"
              >
                {uniqueCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'all' ? 'All categories' : (categoryNameBySlug[cat] || cat)}
                  </option>
                ))}
              </select>
              <ChevronDown size={15} strokeWidth={1.5} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
            </div>
          )}

          <div className="relative">
            <select
              aria-label="Sort ledger"
              value={sortOrder}
              onChange={(e) => updateParams({ sort: e.target.value })}
              className="field appearance-none pr-9 text-base sm:text-sm cursor-pointer sm:w-44"
            >
              <option value="date-desc">Newest first</option>
              <option value="date-asc">Oldest first</option>
              <option value="amount-desc">Highest amount</option>
              <option value="amount-asc">Lowest amount</option>
            </select>
            <ChevronDown size={15} strokeWidth={1.5} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
          </div>
        </div>

        {combinedEntries.length === 0 ? (
          <EmptyState
            icon={Receipt}
            headline={expenses.length === 0 && settlements.length === 0 ? 'Start logging expenses' : 'No matching entries'}
            message={
              expenses.length === 0 && settlements.length === 0
                ? 'Track shared and personal bills in one place.'
                : 'Try adjusting your search or filter selection.'
            }
            primaryCTA={expenses.length === 0 && settlements.length === 0 ? 'Log first expense' : 'Clear filters'}
            primaryAction={() => (expenses.length === 0 && settlements.length === 0 ? navigate('/add-expense') : resetView())}
            secondaryCTA="Back to dashboard"
            secondaryAction={() => navigate('/dashboard')}
          />
        ) : (
          <div className="space-y-4">
            <div className="divide-y divide-[var(--color-border)] panel overflow-hidden">
              {visibleEntries.map((entry) => {
                if (entry.kind === 'settlement') {
                  const s = entry.data;
                  return (
                    <div
                      key={`settlement-${s.id}`}
                      className="flex items-center justify-between gap-4 p-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <div className="w-10 h-10 shrink-0 rounded-[var(--radius-sm)] bg-[var(--color-positive-muted)] text-[var(--color-positive)] flex items-center justify-center">
                          <ArrowRightLeft size={16} strokeWidth={1.5} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-sm font-medium text-[var(--color-text-primary)] truncate">
                              {s.isPayer ? `You paid ${s.payeeName}` : `${s.payerName} paid you`}
                            </span>
                            <span className="hidden sm:inline-block tag-positive px-2 py-0.5 text-xs shrink-0">
                              Settlement
                            </span>
                          </div>
                          <div className="text-xs text-[var(--color-text-muted)] mt-0.5 truncate">
                            {formatDate(s.settled_at || s.created_at)}
                            {s.note ? ` · ${s.note}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="data-number text-sm font-medium text-[var(--color-positive)]">
                          {formatINR(s.amount)}
                        </span>
                        {s.canDelete && (
                          <button
                            type="button"
                            disabled={undoingId === s.id}
                            onClick={() => handleUndoSettlement(s.id)}
                            className="button-quiet text-xs px-2 py-1"
                          >
                            {undoingId === s.id ? 'Undoing…' : 'Undo'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                }

                const expense = entry.data;
                const catSlug = filterableCategory(expense) || 'other';
                const catLabel = expense.categoryName || categoryNameBySlug[catSlug] || catSlug;
                const { net } = computeExpenseUserShare(expense, user?.id);

                return (
                  <button
                    key={`expense-${expense.id}`}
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
                          <span className="hidden sm:inline-block tag-neutral px-2 py-0.5 text-xs shrink-0">
                            {catLabel}
                          </span>
                          {expense.receiptData?.items?.length > 0 && (
                            <span className="inline-block tag-neutral px-2 py-0.5 text-[11px] font-mono shrink-0">
                              {expense.receiptData.items.length} {expense.receiptData.items.length === 1 ? 'item' : 'items'}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--color-text-muted)] mt-0.5 truncate">
                          {formatDate(expense.date)} ·{' '}
                          {expense.payers?.length > 1 ? `${expense.payers.length} payers` : `Paid by ${expense.paidBy}`} ·{' '}
                          {expense.splitWith?.length || 1} {(expense.splitWith?.length || 1) === 1 ? 'person' : 'people'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <div className="data-number text-sm text-[var(--color-text-primary)]">
                          {formatINR(expense.amount)}
                        </div>
                        {Math.abs(net) > 0.01 && (
                          <div
                            className={`data-number text-[11px] mt-0.5 ${
                              net > 0 ? 'text-[var(--color-positive)]' : 'text-[var(--color-negative)]'
                            }`}
                          >
                            {net > 0 ? `Lent ${formatINR(net)}` : `Owe ${formatINR(Math.abs(net))}`}
                          </div>
                        )}
                      </div>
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
                  Load {Math.min(PAGE_SIZE, combinedEntries.length - visibleCount)} more
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
