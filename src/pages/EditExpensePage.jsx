import { useState, useMemo } from 'react';
import { useAppContext } from '../context/AppContext';
import { useNavigate, useParams, Navigate } from 'react-router-dom';
import { ArrowLeft, Trash2, Edit2, Save, Check, ChevronDown } from 'lucide-react';
import { computeFinalSplits, getSplitTotal } from '../utils/splits';
import { formatINR } from '../utils/format';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { DigitalReceiptCard } from '../components/expenses/DigitalReceiptCard';
import { useToast } from '../components/ui/toast-context';

const FALLBACK_CATEGORIES = [
  { slug: 'food', name: 'Food & Drinks' },
  { slug: 'transport', name: 'Transport' },
  { slug: 'shopping', name: 'Shopping' },
  { slug: 'entertainment', name: 'Entertainment' },
  { slug: 'bills', name: 'Bills & Utilities' },
  { slug: 'other', name: 'Other' },
];

export const EditExpensePage = () => {
  const { expenses, friends, groups, categories, user, editExpense, removeExpense } = useAppContext();
  const navigate = useNavigate();
  const toast = useToast();
  const { id } = useParams();

  const expense = expenses.find((e) => e.id === id);

  if (!expense) {
    return <Navigate to="/history" replace />;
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

  const categoryOptions = categories && categories.length > 0 ? categories : FALLBACK_CATEGORIES;

  const initialSplitType = expense.splitType === 'custom' ? 'exact' : expense.splitType || 'equal';
  const initialSplitWith = expense.splitWith && expense.splitWith.length ? expense.splitWith : ['You'];

  const [isEditing, setIsEditing] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState(expense.title ?? '');
  const [amount, setAmount] = useState(String(expense.amount ?? ''));
  const [date, setDate] = useState(String(expense.date ?? '').slice(0, 10));
  const [category, setCategory] = useState(expense.category || 'other');
  const [paidBy, setPaidBy] = useState(expense.paidBy || 'You');
  const [splitWith, setSplitWith] = useState(initialSplitWith);
  const [splitType, setSplitType] = useState(initialSplitType);
  const [splitsData, setSplitsData] = useState(expense.splitsData || {});
  const [receiptData, setReceiptData] = useState(expense.receiptData || null);
  const [itemAssignees, setItemAssignees] = useState({});

  const amountNum = parseFloat(amount) || 0;

  const cancelEditing = () => {
    setTitle(expense.title ?? '');
    setAmount(String(expense.amount ?? ''));
    setDate(String(expense.date ?? '').slice(0, 10));
    setCategory(expense.category || 'other');
    setPaidBy(expense.paidBy || 'You');
    setSplitWith(initialSplitWith);
    setSplitType(initialSplitType);
    setSplitsData(expense.splitsData || {});
    setReceiptData(expense.receiptData || null);
    setItemAssignees({});
    setIsEditing(false);
  };

  const handleSplitWithChange = (friend) => {
    if (!isEditing) return;
    setSplitWith((prev) =>
      prev.includes(friend) ? prev.filter((f) => f !== friend) : [...prev, friend]
    );
  };

  const handleSplitDataChange = (friend, value) => {
    if (!isEditing) return;
    setSplitsData((prev) => ({ ...prev, [friend]: value }));
  };

  const getSplitTotalValue = () => getSplitTotal(splitWith, splitsData);

  const isValidForm = () => {
    if (!title?.trim() || !(amountNum > 0) || splitWith.length === 0) return false;
    if (splitType === 'percentage') return Math.abs(getSplitTotalValue() - 100) < 0.1;
    if (splitType === 'exact') return Math.abs(getSplitTotalValue() - amountNum) < 0.01;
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
    setSplitType('exact');
    setSplitsData(shares);
    toast.success('Applied itemized split to exact shares');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isValidForm()) return;

    setSaving(true);
    try {
      await editExpense(id, {
        title: title.trim(),
        amount: amountNum,
        date,
        category,
        paidBy,
        splitWith,
        splitType: splitType === 'exact' ? 'custom' : splitType,
        splitsData: finalSplitsPreview,
        groupId,
        receiptData,
        description: expense.notes || undefined,
      });

      setIsEditing(false);
      toast.success('Expense updated');
    } catch {
      toast.error('Failed to update expense');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setShowDeleteConfirm(false);
    await removeExpense(id);
    toast.success('Expense deleted');
    navigate('/history');
  };

  const readOnlyClass = 'border-transparent bg-transparent px-0 shadow-none cursor-default hover:border-transparent focus:shadow-none';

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

          <button
            type="button"
            onClick={() => setShowDeleteConfirm(true)}
            className="button-destructive text-xs px-3 py-2"
          >
            <Trash2 size={15} strokeWidth={1.5} />
            <span>Delete</span>
          </button>
        </div>

        <section className="panel-strong p-5 sm:p-8 space-y-6">
          <div>
            <div className="section-label">{expense.paidBy === 'You' ? 'Paid by you' : `Paid by ${expense.paidBy}`}</div>
            <h1 className="section-title text-2xl sm:text-3xl mt-0.5">
              {isEditing ? 'Edit expense' : 'Expense details'}
            </h1>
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
              <label htmlFor="edit-amount" className="block text-sm font-medium text-[var(--color-text-primary)]">
                Amount
              </label>
              <div className="flex items-center gap-2">
                <span className="data-number text-2xl text-[var(--color-text-muted)]">₹</span>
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
                  className={`field ${!isEditing ? readOnlyClass : ''}`}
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
                    className={`field appearance-none pr-10 capitalize ${!isEditing ? readOnlyClass : 'cursor-pointer'}`}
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
              <label htmlFor="edit-paidby" className="block text-sm font-medium text-[var(--color-text-primary)]">
                Paid by
              </label>
              <div className="relative">
                <select
                  id="edit-paidby"
                  value={paidBy}
                  onChange={(e) => setPaidBy(e.target.value)}
                  className={`field appearance-none pr-10 ${!isEditing ? readOnlyClass : 'cursor-pointer'}`}
                  disabled={!isEditing}
                >
                  <option value="You">You</option>
                  {availableFriends.map((friend) => (
                    <option key={friend} value={friend}>
                      {friend}
                    </option>
                  ))}
                </select>
                {isEditing && (
                  <ChevronDown size={16} strokeWidth={1.5} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
                )}
              </div>
            </div>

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

            <div className="pt-4 border-t border-[var(--color-border)] space-y-3">
              <span className="block text-sm font-medium text-[var(--color-text-primary)]">Split method</span>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--color-surface-sunken)] border border-[var(--color-border)]">
                {[
                  { key: 'equal', label: 'Equal' },
                  { key: 'exact', label: 'Exact' },
                  { key: 'percentage', label: 'Percent' },
                ].map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    disabled={!isEditing}
                    onClick={() => setSplitType(m.key)}
                    className={`py-2 text-sm font-medium rounded-[calc(var(--radius-sm)-2px)] transition-colors ${
                      splitType === m.key
                        ? 'bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] shadow-[var(--shadow-sm)] border border-[var(--color-border)]'
                        : 'text-[var(--color-text-secondary)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <span className="block text-sm font-medium text-[var(--color-text-primary)]">Participants</span>
              <div className="divide-y divide-[var(--color-border)] border border-[var(--color-border)] rounded-[var(--radius-md)] bg-[var(--color-surface-elevated)]">
                {['You', ...availableFriends].map((person) => {
                  const isSelected = splitWith.includes(person);
                  if (!isSelected && !isEditing) return null;
                  return (
                    <div key={person} className="flex items-center justify-between gap-4 px-4 py-3">
                      <label className={`flex items-center gap-3 flex-1 min-w-0 ${isEditing ? 'cursor-pointer' : 'cursor-default'}`}>
                        {isEditing && (
                          <span
                            className={`w-5 h-5 rounded-[var(--radius-xs)] flex items-center justify-center border transition-colors shrink-0 ${
                              isSelected
                                ? 'bg-[var(--color-accent)] border-[var(--color-accent)] text-white'
                                : 'bg-[var(--color-surface)] border-[var(--color-border-strong)] text-transparent'
                            }`}
                          >
                            <Check size={12} strokeWidth={2.2} />
                          </span>
                        )}
                        <input
                          type="checkbox"
                          disabled={!isEditing}
                          value={person}
                          checked={isSelected}
                          onChange={() => handleSplitWithChange(person)}
                          className="sr-only"
                        />
                        <span className={`text-sm font-medium truncate ${isSelected ? 'text-[var(--color-text-primary)]' : 'text-[var(--color-text-muted)]'}`}>
                          {person}
                        </span>
                      </label>

                      {isSelected && splitType !== 'equal' && (
                        <div className="flex items-center rounded-[var(--radius-xs)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 py-1 shrink-0">
                          {splitType === 'exact' && <span className="text-xs text-[var(--color-text-muted)] mr-1">₹</span>}
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={splitsData[person] || ''}
                            onChange={(e) => handleSplitDataChange(person, e.target.value)}
                            className="w-20 bg-transparent text-right data-number text-sm focus:outline-none"
                            placeholder="0.00"
                            disabled={!isEditing}
                          />
                          {splitType === 'percentage' && <span className="text-xs text-[var(--color-text-muted)] ml-1">%</span>}
                        </div>
                      )}

                      {isSelected && splitType === 'equal' && amountNum > 0 && (
                        <span className="data-number text-sm text-[var(--color-text-primary)] shrink-0">
                          {formatINR(finalSplitsPreview[person] || 0)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {isEditing && splitType !== 'equal' && splitWith.length > 0 && (
                <div className={`px-3.5 py-2.5 text-xs font-medium ${isValidForm() ? 'tag-positive' : 'tag-negative'}`}>
                  {splitType === 'percentage'
                    ? `Total: ${getSplitTotalValue().toFixed(2)}% / 100%`
                    : `Total: ${formatINR(getSplitTotalValue())} / ${formatINR(amountNum)}`}
                </div>
              )}
            </div>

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
