import { useState, useMemo, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { useAppContext } from '../context/AppContext';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Trash2, Edit2, Save, ChevronDown, X } from 'lucide-react';
import { computeFinalSplits, getSplitTotal } from '../utils/splits';
import { getExpenseById } from '../services/db';
import { formatCurrencyAmount, formatINR } from '../utils/format';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { SkeletonGroup } from '../components/ui/Skeleton';
import { DigitalReceiptCard } from '../components/expenses/DigitalReceiptCard';
import { ParticipantSearchPicker } from '../components/ui/FriendPicker';
import { useToast } from '../components/ui/toast-context';

const FALLBACK_CATEGORIES = [
  { slug: 'food', name: 'Food & Drinks' },
  { slug: 'transport', name: 'Transport' },
  { slug: 'shopping', name: 'Shopping' },
  { slug: 'entertainment', name: 'Entertainment' },
  { slug: 'bills', name: 'Bills & Utilities' },
  { slug: 'other', name: 'Other' },
];

const CURRENCY_SYMBOLS = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
};

export const EditExpensePage = () => {
  const { expenses = [], friends = [], groups = [], categories = [], user, editExpense, removeExpense, loadingData } = useAppContext();
  const navigate = useNavigate();
  const toast = useToast();
  const { id } = useParams();

  const fromContext = expenses.find((e) => e.id === id);
  const [fetchedResult, setFetchedResult] = useState({ id: null, item: null });

  useEffect(() => {
    if (fromContext || loadingData || !id) return;
    let active = true;
    getExpenseById(id)
      .then((item) => {
        if (active) setFetchedResult({ id, item });
      })
      .catch(() => {
        if (active) setFetchedResult({ id, item: null });
      });
    return () => { active = false; };
  }, [fromContext, loadingData, id]);

  const fetching = !fromContext && !loadingData && Boolean(id) && fetchedResult.id !== id;
  const expense = fromContext || (fetchedResult.id === id ? fetchedResult.item : null);

  if ((loadingData || fetching) && !expense) {
    return (
      <div className="w-full max-w-2xl mx-auto px-4 sm:px-6 py-8">
        <SkeletonGroup count={3} variant="card" gap="16px" />
      </div>
    );
  }

  if (!expense) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <h1 className="section-title text-2xl">Expense not found</h1>
        <p className="text-sm text-[var(--color-text-muted)]">This expense may have been deleted or you no longer have access.</p>
        <button type="button" onClick={() => navigate('/history')} className="button-secondary">
          Back to history
        </button>
      </div>
    );
  }

  return (
    <ExpenseEditor
      key={expense.id}
      id={expense.id}
      expense={expense}
      friends={friends}
      groups={groups}
      categories={categories}
      user={user}
      editExpense={editExpense}
      removeExpense={removeExpense}
      navigate={navigate}
      toast={toast}
    />
  );
};

const ExpenseEditor = ({
  id,
  expense,
  friends = [],
  groups = [],
  categories = [],
  user,
  editExpense,
  removeExpense,
  navigate,
  toast,
}) => {
  const groupId = expense?.group_id || null;
  const selectedGroup = groups.find((g) => g.id === groupId);
  const availableFriends = selectedGroup
    ? (selectedGroup.group_members || [])
        .filter((m) => m.user_id !== user?.id)
        .map((m) => m.profiles?.display_name || m.profiles?.full_name || m.profiles?.email || 'Member')
    : friends;

  const isCreator = !expense.created_by || !user?.id || expense.created_by === user.id;
  const categoryOptions = categories && categories.length > 0 ? categories : FALLBACK_CATEGORIES;

  const initialSplitType = expense.splitType === 'custom' ? 'exact' : expense.splitType || 'equal';
  const initialSplitWith = expense.splitWith && expense.splitWith.length ? expense.splitWith : ['You'];
  const initialMulti = (expense.payers?.length || 0) > 1;
  const initialCurrency = expense.currency || expense.receiptData?.currency || 'INR';

  const [isEditing, setIsEditing] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState(expense.title ?? '');
  const [amount, setAmount] = useState(String(expense.amount ?? ''));
  const [currency, setCurrency] = useState(initialCurrency);
  const [date, setDate] = useState(String(expense.date ?? '').slice(0, 10));
  const [category, setCategory] = useState(expense.category || 'other');
  const [notes, setNotes] = useState(expense.notes || '');
  const [paidBy, setPaidBy] = useState(expense.paidBy || 'You');
  const [isMultiPayer, setIsMultiPayer] = useState(initialMulti);
  const [paidByMap, setPaidByMap] = useState(expense.paidByMap || {});
  const [extraPayers, setExtraPayers] = useState([]);
  const [splitWith, setSplitWith] = useState(initialSplitWith);
  const [splitType, setSplitType] = useState(initialSplitType);
  const [splitsData, setSplitsData] = useState(expense.splitsData || {});
  const [receiptData, setReceiptData] = useState(expense.receiptData || null);
  const [itemAssignees, setItemAssignees] = useState(expense.receiptData?.itemAssignees || {});
  const lastAutoRef = useRef({});

  const amountNum = parseFloat(amount) || 0;
  const currencySymbol = CURRENCY_SYMBOLS[currency] || '₹';
  const formatMoney = (val) =>
    currency === 'INR' ? formatINR(val) : formatCurrencyAmount(val, currency);

  const participantPool = useMemo(
    () => Array.from(new Set(['You', ...splitWith, ...availableFriends])),
    [availableFriends, splitWith]
  );

  const activeMultiPayerPool = useMemo(
    () =>
      Array.from(
        new Set([
          'You',
          ...splitWith,
          ...extraPayers,
          ...Object.keys(paidByMap).filter((k) => (parseFloat(paidByMap[k]) || 0) > 0),
        ])
      ),
    [splitWith, extraPayers, paidByMap]
  );

  const additionalPayerCandidates = useMemo(
    () => availableFriends.filter((f) => !activeMultiPayerPool.includes(f)),
    [availableFriends, activeMultiPayerPool]
  );

  useEffect(() => {
    if (!isEditing || splitType === 'equal') return;
    setSplitsData((prev) => {
      const next = { ...prev };
      splitWith.forEach((name) => {
        const autoDefault =
          splitType === 'percentage'
            ? (100 / splitWith.length).toFixed(2)
            : splitType === 'shares'
            ? '1'
            : amountNum > 0
            ? (amountNum / splitWith.length).toFixed(2)
            : '0.00';
        const wasAuto =
          next[name] !== undefined &&
          lastAutoRef.current[name] !== undefined &&
          next[name] === lastAutoRef.current[name];
        if (next[name] === undefined || wasAuto) {
          next[name] = autoDefault;
          lastAutoRef.current[name] = autoDefault;
        }
      });
      return next;
    });
  }, [isEditing, splitType, splitWith, amountNum]);

  const cancelEditing = () => {
    setTitle(expense.title ?? '');
    setAmount(String(expense.amount ?? ''));
    setCurrency(initialCurrency);
    setDate(String(expense.date ?? '').slice(0, 10));
    setCategory(expense.category || 'other');
    setNotes(expense.notes || '');
    setPaidBy(expense.paidBy || 'You');
    setIsMultiPayer(initialMulti);
    setPaidByMap(expense.paidByMap || {});
    setExtraPayers([]);
    setSplitWith(initialSplitWith);
    setSplitType(initialSplitType);
    setSplitsData(expense.splitsData || {});
    setReceiptData(expense.receiptData || null);
    setItemAssignees(expense.receiptData?.itemAssignees || {});
    lastAutoRef.current = {};
    setIsEditing(false);
  };

  const handleSplitWithChange = (friend) => {
    if (!isEditing) return;
    setSplitWith((prev) => {
      if (prev.includes(friend)) {
        if (prev.length <= 1) return prev;
        return prev.filter((f) => f !== friend);
      }
      return [...prev, friend];
    });
  };

  const handleSplitDataChange = (friend, value) => {
    if (!isEditing) return;
    lastAutoRef.current[friend] = undefined;
    setSplitsData((prev) => ({ ...prev, [friend]: value }));
  };

  const totalPaidMulti = useMemo(
    () => activeMultiPayerPool.reduce((sum, p) => sum + (parseFloat(paidByMap[p]) || 0), 0),
    [activeMultiPayerPool, paidByMap]
  );

  const isMultiPaidBalanced = !isMultiPayer || (amountNum > 0 && Math.abs(totalPaidMulti - amountNum) < 0.01);
  const getSplitTotalValue = () => getSplitTotal(splitWith, splitsData);

  const isValidForm = () => {
    if (!title?.trim() || !(amountNum > 0) || splitWith.length === 0 || !isMultiPaidBalanced) return false;
    if (splitType === 'percentage') return Math.abs(getSplitTotalValue() - 100) < 0.1;
    if (splitType === 'exact') return Math.abs(getSplitTotalValue() - amountNum) < 0.01;
    if (splitType === 'shares') return getSplitTotalValue() > 0;
    return true;
  };

  const finalSplitsPreview = useMemo(
    () => computeFinalSplits({ amount: amountNum, splitWith, splitType, splitsData }),
    [amountNum, splitWith, splitType, splitsData]
  );

  const toggleItemAssignee = (itemId, person) => {
    if (!isEditing) return;
    setItemAssignees((prev) => {
      const current = Array.isArray(prev[itemId]) && prev[itemId].length > 0 ? prev[itemId] : splitWith;
      const exists = current.includes(person);
      const next = exists ? current.filter((p) => p !== person) : [...current, person];
      if (next.length === 0) return prev;
      return { ...prev, [itemId]: next };
    });
  };

  const applyItemizedSplits = (shares) => {
    if (!isEditing || !shares) return;
    Object.keys(shares).forEach((name) => {
      lastAutoRef.current[name] = undefined;
    });
    setSplitType('exact');
    setSplitsData(shares);
    toast.success('Applied itemized split to exact shares');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isValidForm() || !isCreator) return;

    const cleanedPaidByMap = isMultiPayer
      ? Object.fromEntries(
          activeMultiPayerPool
            .map((p) => [p, Number((parseFloat(paidByMap[p]) || 0).toFixed(2))])
            .filter(([, val]) => val > 0)
        )
      : null;

    const finalReceiptData = receiptData
      ? {
          ...receiptData,
          currency,
          ...(Object.keys(itemAssignees).length > 0 ? { itemAssignees } : {}),
        }
      : null;

    setSaving(true);
    try {
      const updates = {
        title: title.trim(),
        amount: amountNum,
        date,
        category,
        paidBy: isMultiPayer
          ? Object.entries(cleanedPaidByMap).sort((a, b) => b[1] - a[1])[0]?.[0] || 'You'
          : paidBy,
        splitWith,
        splitType: splitType === 'exact' || splitType === 'shares' ? 'custom' : splitType,
        splitsData: finalSplitsPreview,
        groupId,
        receiptData: finalReceiptData,
        description: notes.trim() || undefined,
      };
      if (currency !== 'INR') updates.currency = currency;
      if (splitType === 'percentage') updates.splitPercentages = splitsData;
      if (cleanedPaidByMap) updates.paidByMap = cleanedPaidByMap;

      await editExpense(id, updates);

      setIsEditing(false);
      toast.success('Expense updated');
    } catch (err) {
      toast.error(err?.message || 'Failed to update expense');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setShowDeleteConfirm(false);
    try {
      await removeExpense(id);
      toast.success('Expense deleted');
      navigate('/history');
    } catch (err) {
      toast.error(err?.message || 'Could not delete expense');
    }
  };

  const readOnlyClass = 'border-transparent bg-transparent px-0 shadow-none cursor-default hover:border-transparent focus:shadow-none';

  const payerSubtitle =
    expense.payers?.length > 1
      ? `${expense.payers.length} people paid`
      : expense.paidBy === 'You'
      ? 'Paid by you'
      : `Paid by ${expense.paidBy}`;

  return (
    <div className="min-h-full bg-[var(--color-bg)] text-[var(--color-text-primary)]">
      <div className="w-full max-w-2xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => (isEditing ? cancelEditing() : navigate(-1))}
            className="button-quiet px-2"
          >
            <ArrowLeft size={16} strokeWidth={1.5} />
            <span>{isEditing ? 'Cancel edit' : 'Back'}</span>
          </button>

          {isCreator && (
            <button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              className="button-destructive text-xs px-3 py-2"
            >
              <Trash2 size={15} strokeWidth={1.5} />
              <span>Delete</span>
            </button>
          )}
        </div>

        <section className="panel-strong p-5 sm:p-8 space-y-6">
          <div>
            <div className="section-label">{payerSubtitle}</div>
            <h1 className="section-title text-2xl sm:text-3xl mt-0.5">
              {isEditing ? 'Edit expense' : 'Expense details'}
            </h1>
            {!isCreator && (
              <p className="text-xs text-[var(--color-text-muted)] mt-1">
                Shared by {expense.paidBy}. Only the creator can edit or delete this entry.
              </p>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <label htmlFor="edit-title" className="block text-sm font-medium text-[var(--color-text-primary)]">
                Description
              </label>
              <input
                id="edit-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Dinner, groceries, travel"
                className={`field text-lg font-medium ${!isEditing ? readOnlyClass : ''}`}
                readOnly={!isEditing}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="edit-amount" className="block text-sm font-medium text-[var(--color-text-primary)]">
                  Amount
                </label>
                {isEditing && (
                  <select
                    aria-label="Currency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-xs)] px-2 py-0.5 text-xs data-number cursor-pointer"
                  >
                    {Object.keys(CURRENCY_SYMBOLS).map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className="data-number text-2xl text-[var(--color-text-muted)]">{currencySymbol}</span>
                <input
                  id="edit-amount"
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  step="0.01"
                  min="0"
                  className={`field data-number text-2xl ${!isEditing ? readOnlyClass : ''}`}
                  readOnly={!isEditing}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="edit-date" className="block text-sm font-medium text-[var(--color-text-primary)]">
                  Date
                </label>
                <input
                  id="edit-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={`field text-base sm:text-sm ${!isEditing ? readOnlyClass : ''}`}
                  disabled={!isEditing}
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="edit-category" className="block text-sm font-medium text-[var(--color-text-primary)]">
                  Category
                </label>
                <div className="relative">
                  <select
                    id="edit-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className={`field appearance-none pr-10 capitalize text-base sm:text-sm ${!isEditing ? readOnlyClass : 'cursor-pointer'}`}
                    disabled={!isEditing}
                  >
                    {categoryOptions.map((c) => (
                      <option key={c.id || c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {isEditing && (
                    <ChevronDown size={16} strokeWidth={1.5} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="edit-paidby" className="block text-sm font-medium text-[var(--color-text-primary)]">
                  Paid by
                </label>
                {isEditing && participantPool.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!isMultiPayer) {
                        setPaidByMap({ [paidBy]: amountNum > 0 ? amountNum.toFixed(2) : '' });
                        if (paidBy !== 'You' && !splitWith.includes(paidBy)) {
                          setExtraPayers([paidBy]);
                        }
                        setIsMultiPayer(true);
                      } else {
                        setIsMultiPayer(false);
                      }
                    }}
                    className="text-xs font-medium text-[var(--color-accent-ink)] hover:underline"
                  >
                    {isMultiPayer ? 'Single payer' : 'Multiple payers'}
                  </button>
                )}
              </div>

              {!isMultiPayer ? (
                <div className="relative">
                  <select
                    id="edit-paidby"
                    value={paidBy}
                    onChange={(e) => setPaidBy(e.target.value)}
                    className={`field appearance-none pr-10 text-base sm:text-sm ${!isEditing ? readOnlyClass : 'cursor-pointer'}`}
                    disabled={!isEditing}
                  >
                    {participantPool.map((friend) => (
                      <option key={friend} value={friend}>
                        {friend}
                      </option>
                    ))}
                  </select>
                  {isEditing && (
                    <ChevronDown size={16} strokeWidth={1.5} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
                  )}
                </div>
              ) : (
                <div className="space-y-2 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3">
                  {activeMultiPayerPool.map((person) => {
                    const paidVal = paidByMap[person] ?? 0;
                    if (!isEditing && (!paidVal || Number(paidVal) <= 0)) return null;
                    return (
                      <div key={person} className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-[var(--color-text-primary)] truncate">{person}</span>
                        {isEditing ? (
                          <div className="focus-well flex items-center rounded-[var(--radius-xs)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2 py-1">
                            <span className="text-xs text-[var(--color-text-muted)] mr-1">{currencySymbol}</span>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={paidByMap[person] ?? ''}
                              onChange={(e) => setPaidByMap((prev) => ({ ...prev, [person]: e.target.value }))}
                              className="w-20 bg-transparent text-right data-number text-base sm:text-sm focus:outline-none"
                              placeholder="0.00"
                            />
                          </div>
                        ) : (
                          <span className="data-number text-sm text-[var(--color-text-primary)]">{formatMoney(paidVal)}</span>
                        )}
                      </div>
                    );
                  })}
                  {isEditing && additionalPayerCandidates.length > 0 && (
                    <div className="relative pt-1">
                      <select
                        aria-label="Add another payer"
                        value=""
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val) setExtraPayers((prev) => (prev.includes(val) ? prev : [...prev, val]));
                        }}
                        className="field py-1.5 text-xs pr-8 cursor-pointer appearance-none"
                      >
                        <option value="">+ Add another payer…</option>
                        {additionalPayerCandidates.map((cand) => (
                          <option key={cand} value={cand}>
                            {cand}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={13} strokeWidth={1.5} className="absolute right-2.5 top-[calc(50%+2px)] -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
                    </div>
                  )}
                  {isEditing && (
                    <div className={`text-xs font-medium pt-1.5 border-t border-[var(--color-border)] flex justify-between ${isMultiPaidBalanced ? 'text-[var(--color-positive)]' : 'text-[var(--color-warning)]'}`}>
                      <span>Paid total</span>
                      <span className="data-number">{formatMoney(totalPaidMulti)} / {formatMoney(amountNum)}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {(isEditing || notes) && (
              <div className="space-y-1.5">
                <label htmlFor="edit-notes" className="block text-sm font-medium text-[var(--color-text-primary)]">
                  Notes
                </label>
                <input
                  id="edit-notes"
                  type="text"
                  maxLength={240}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional note"
                  className={`field text-base sm:text-sm ${!isEditing ? readOnlyClass : ''}`}
                  readOnly={!isEditing}
                />
              </div>
            )}

            {receiptData && (
              <div className="pt-4 border-t border-[var(--color-border)] space-y-2">
                <DigitalReceiptCard
                  receipt={receiptData}
                  totalAmount={amountNum}
                  editable={isEditing}
                  showSplitter={isEditing}
                  participants={splitWith}
                  itemAssignees={itemAssignees}
                  onChangeReceipt={setReceiptData}
                  onToggleAssignee={toggleItemAssignee}
                  onApplyItemSplit={applyItemizedSplits}
                />
              </div>
            )}

            {isEditing && (
              <div className="pt-4 border-t border-[var(--color-border)] space-y-3">
                <span className="block text-sm font-medium text-[var(--color-text-primary)]">Split method</span>
                <div className="segmented-track grid grid-cols-4">
                  {[
                    { key: 'equal', label: 'Equal' },
                    { key: 'exact', label: 'Exact' },
                    { key: 'percentage', label: 'Percent' },
                    { key: 'shares', label: 'Shares' },
                  ].map((m) => {
                    const active = splitType === m.key;
                    return (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => setSplitType(m.key)}
                        className={`relative py-2 text-xs sm:text-sm font-medium rounded-[var(--radius-pill)] transition-colors ${
                          active
                            ? 'text-[var(--color-text-primary)]'
                            : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="edit-expense-split-mode"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="segmented-pill"
                          />
                        )}
                        <span className="relative z-10">{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="block text-sm font-medium text-[var(--color-text-primary)]">Participants</span>
                {!isEditing && (
                  <span className="text-xs text-[var(--color-text-muted)] capitalize">
                    {initialSplitType === 'percentage' ? 'Percentage split' : initialSplitType === 'exact' ? 'Exact split' : 'Equal split'}
                  </span>
                )}
              </div>

              <div className="divide-y divide-[var(--color-border)] border border-[var(--color-border)] rounded-[var(--radius-md)] overflow-hidden bg-[var(--color-surface-elevated)]">
                {splitWith.map((person) => {
                  const readOnlyShare =
                    expense.splitOwedAmounts?.[person] ??
                    finalSplitsPreview[person] ??
                    0;
                  return (
                    <div key={person} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-8 h-8 rounded-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] flex items-center justify-center text-xs font-semibold text-[var(--color-text-primary)] shrink-0">
                          {(person === 'You' ? 'Y' : person).charAt(0).toUpperCase()}
                        </div>
                        <span className="text-sm font-medium text-[var(--color-text-primary)] truncate">
                          {person}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isEditing && splitType !== 'equal' ? (
                          <div className="flex items-center gap-2">
                            <div className="focus-well flex items-center rounded-[var(--radius-xs)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 py-1">
                              {splitType === 'exact' && <span className="text-xs text-[var(--color-text-muted)] mr-1">{currencySymbol}</span>}
                              <input
                                type="number"
                                step={splitType === 'shares' ? '0.5' : '0.01'}
                                min="0"
                                value={splitsData[person] ?? ''}
                                onChange={(e) => handleSplitDataChange(person, e.target.value)}
                                className="w-20 bg-transparent text-right data-number text-base sm:text-sm focus:outline-none"
                                placeholder="0.00"
                              />
                              {splitType === 'percentage' && <span className="text-xs text-[var(--color-text-muted)] ml-1">%</span>}
                              {splitType === 'shares' && <span className="text-xs text-[var(--color-text-muted)] ml-1">x</span>}
                            </div>
                            {splitType === 'shares' && amountNum > 0 && (
                              <span className="data-number text-xs text-[var(--color-text-muted)] min-w-[4rem] text-right">
                                {formatMoney(finalSplitsPreview[person] || 0)}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="data-number text-sm text-[var(--color-text-primary)] shrink-0">
                            {formatMoney(isEditing ? (finalSplitsPreview[person] || 0) : readOnlyShare)}
                          </span>
                        )}

                        {isEditing && splitWith.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleSplitWithChange(person)}
                            className="icon-btn text-[var(--color-text-muted)] hover:text-[var(--color-negative)] hover:bg-[var(--color-negative-muted)]"
                            aria-label={`Remove ${person}`}
                          >
                            <X size={14} strokeWidth={1.5} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {isEditing && (
                <ParticipantSearchPicker
                  availableFriends={availableFriends}
                  selectedNames={splitWith}
                  onAdd={(person) => handleSplitWithChange(person)}
                />
              )}

              {isEditing && splitType !== 'equal' && splitWith.length > 0 && (
                <div className={`px-3.5 py-2.5 text-xs font-medium ${isValidForm() ? 'tag-positive' : 'tag-negative'}`}>
                  {splitType === 'percentage'
                    ? `Total: ${getSplitTotalValue().toFixed(2)}% / 100%`
                    : splitType === 'shares'
                    ? `${getSplitTotalValue()} total ${getSplitTotalValue() === 1 ? 'share' : 'shares'}`
                    : `Total: ${formatMoney(getSplitTotalValue())} / ${formatMoney(amountNum)}`}
                </div>
              )}
            </div>

            {isCreator && (
              <div className="pt-2 flex justify-end gap-3">
                {isEditing ? (
                  <>
                    <button type="button" onClick={cancelEditing} className="button-secondary">
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={!isValidForm() || saving}
                      className="button-primary disabled:opacity-50 disabled:pointer-events-none"
                    >
                      <Save size={16} strokeWidth={1.5} />
                      <span>{saving ? 'Saving…' : 'Save changes'}</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsEditing(true)}
                    className="button-primary"
                  >
                    <Edit2 size={16} strokeWidth={1.5} />
                    <span>Edit expense</span>
                  </button>
                )}
              </div>
            )}
          </form>
        </section>
      </div>

      <ConfirmDialog
        open={showDeleteConfirm}
        title="Delete expense?"
        message={`"${title || 'This expense'}" will be permanently removed from your ledger.`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setShowDeleteConfirm(false)}
      />
    </div>
  );
};
