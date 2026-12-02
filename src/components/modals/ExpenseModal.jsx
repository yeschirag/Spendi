import { useState, useMemo, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAppContext } from '../../context/AppContext';
import { X, ChevronDown, Check } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { CategoryModal } from './CategoryModal';
import { useAuth } from '../../context/AuthContext';
import { addCustomCategory } from '../../services/db';
import { useToast } from '../ui/toast-context';

export const ExpenseModal = ({ onClose }) => {
  const { user } = useAuth();
  const { friends = [], groups = [], categories: contextCategories = [], addExpense, refreshData } = useAppContext();
  const toast = useToast();

  const [searchParams] = useSearchParams();
  const groupIdFromParams = searchParams.get('group') || '';

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [category, setCategory] = useState('food');
  const [groupId, setGroupId] = useState(groupIdFromParams);
  const [paidBy, setPaidBy] = useState('You');
  const [splitWith, setSplitWith] = useState(['You']);
  const [showCategoryModal, setShowCategoryModal] = useState(false);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !showCategoryModal) onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, showCategoryModal]);

  const selectedGroup = useMemo(() => groups.find((g) => g.id === groupId), [groups, groupId]);
  const availableFriends = useMemo(
    () =>
      selectedGroup
        ? selectedGroup.group_members
            .filter((m) => m.user_id !== user?.id)
            .map((m) => m.profiles.display_name || m.profiles.full_name || m.profiles.email)
        : friends,
    [selectedGroup, friends, user]
  );

  const handleCategoryChange = (e) => {
    if (e.target.value === 'ADD_NEW') {
      setShowCategoryModal(true);
    } else {
      setCategory(e.target.value);
    }
  };

  const handleCreateCategory = async (newCategory) => {
    try {
      const created = await addCustomCategory(newCategory.name, newCategory.icon, newCategory.color);
      if (refreshData) await refreshData();
      setCategory(created.slug);
      toast.success('Category created');
    } catch {
      toast.error('Failed to create category');
    }
  };

  const handleSplitWithChange = (friend) => {
    setSplitWith((prev) =>
      prev.includes(friend) ? prev.filter((f) => f !== friend) : [...prev, friend]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title || !amount || splitWith.length === 0) return;

    await addExpense({
      title,
      amount: parseFloat(amount),
      date,
      category,
      paidBy,
      splitWith,
      groupId: groupId || null,
    });

    toast.success('Expense added');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 overscroll-contain">
      <div className="absolute inset-0 bg-[#1F1B16]/45" onClick={onClose} aria-hidden="true" />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-add-expense-title"
        initial={{ opacity: 0, scale: 0.97, y: 6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-lg panel-strong flex flex-col max-h-[90vh] overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--color-border)] shrink-0">
          <h3 id="modal-add-expense-title" className="section-title text-lg">Add expense</h3>
          <button
            type="button"
            className="p-1.5 rounded-[var(--radius-xs)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-sunken)] transition-colors"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} strokeWidth={1.5} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4 overflow-y-auto">
          <div className="space-y-1.5">
            <label htmlFor="expenseTitle" className="block text-sm font-medium text-[var(--color-text-primary)]">
              Description
            </label>
            <input
              type="text"
              id="expenseTitle"
              placeholder="Dinner, groceries, fuel"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="field"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="expenseAmount" className="block text-sm font-medium text-[var(--color-text-primary)]">
              Amount (₹)
            </label>
            <input
              type="number"
              id="expenseAmount"
              placeholder="0.00"
              step="0.01"
              min="0"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="field data-number text-xl"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="expenseDate" className="block text-sm font-medium text-[var(--color-text-primary)]">
                Date
              </label>
              <input
                type="date"
                id="expenseDate"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="field"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="expenseCategory" className="block text-sm font-medium text-[var(--color-text-primary)]">
                Category
              </label>
              <div className="relative">
                <select
                  id="expenseCategory"
                  value={category}
                  onChange={handleCategoryChange}
                  className="field appearance-none pr-9 cursor-pointer"
                >
                  {contextCategories.length > 0 ? (
                    contextCategories.map((c) => (
                      <option key={c.id} value={c.slug}>
                        {c.name}
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="food">Food &amp; Drinks</option>
                      <option value="transport">Transport</option>
                      <option value="shopping">Shopping</option>
                      <option value="entertainment">Entertainment</option>
                      <option value="bills">Bills &amp; Utilities</option>
                      <option value="other">Other</option>
                    </>
                  )}
                  <option value="ADD_NEW">+ Add custom category</option>
                </select>
                <ChevronDown size={15} strokeWidth={1.5} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="expenseGroup" className="block text-sm font-medium text-[var(--color-text-primary)]">
                Group
              </label>
              <div className="relative">
                <select
                  id="expenseGroup"
                  value={groupId}
                  onChange={(e) => setGroupId(e.target.value)}
                  className="field appearance-none pr-9 cursor-pointer"
                >
                  <option value="">Personal (no group)</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
                <ChevronDown size={15} strokeWidth={1.5} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="expensePaidBy" className="block text-sm font-medium text-[var(--color-text-primary)]">
                Paid by
              </label>
              <div className="relative">
                <select
                  id="expensePaidBy"
                  value={paidBy}
                  onChange={(e) => setPaidBy(e.target.value)}
                  className="field appearance-none pr-9 cursor-pointer"
                >
                  <option value="You">You</option>
                  {availableFriends.map((friend) => (
                    <option key={friend} value={friend}>
                      {friend}
                    </option>
                  ))}
                </select>
                <ChevronDown size={15} strokeWidth={1.5} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-medium text-[var(--color-text-primary)]">Split with</span>
            <div className="flex flex-wrap gap-2">
              {['You', ...availableFriends].map((person) => {
                const checked = splitWith.includes(person);
                return (
                  <label
                    key={person}
                    className={`chip cursor-pointer ${checked ? 'chip-active' : ''}`}
                  >
                    <input
                      type="checkbox"
                      value={person}
                      checked={checked}
                      onChange={() => handleSplitWithChange(person)}
                      className="sr-only"
                    />
                    {checked && <Check size={13} strokeWidth={2} />}
                    <span>{person}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button type="button" className="button-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="button-primary">
              Save expense
            </button>
          </div>
        </form>

        {showCategoryModal && (
          <CategoryModal
            onClose={() => {
              setShowCategoryModal(false);
              if (category === 'ADD_NEW') setCategory('food');
            }}
            onSubmit={handleCreateCategory}
          />
        )}
      </motion.div>
    </div>
  );
};
