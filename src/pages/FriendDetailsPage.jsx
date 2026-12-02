import { useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useFriends } from '../context/FriendContext';
import { useAppContext } from '../context/AppContext';
import { ArrowLeft, Receipt, CheckCircle2, Plus } from 'lucide-react';
import { CategoryIcon } from '../utils/icons';
import { formatINR, formatDate } from '../utils/format';
import { recordSettlement } from '../services/settlement';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/toast-context';

export const FriendDetailsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { friends = [] } = useFriends();
  const { expenses = [], balances, user, refreshData } = useAppContext();

  const [confirmSettle, setConfirmSettle] = useState(false);
  const [settling, setSettling] = useState(false);

  const friend = friends.find((f) => f.id === id);

  const mutualExpenses = useMemo(() => {
    if (!friend) return [];
    const friendName = friend.display_name || friend.full_name;
    return expenses
      .filter(
        (exp) =>
          exp.paidBy === friendName ||
          (exp.splitWith && exp.splitWith.includes(friendName))
      )
      .sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [expenses, friend]);

  if (!friend) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center">
        <p className="text-sm text-[var(--color-text-muted)] mb-4">Friend not found or still loading.</p>
        <button type="button" onClick={() => navigate('/friends')} className="button-secondary">
          Back to friends
        </button>
      </div>
    );
  }

  const friendName = friend.display_name || friend.full_name || friend.email || 'Friend';

  const owesYou =
    balances?.owesYou?.find((b) => (b.userId && b.userId === friend.id) || b.name === friendName)?.amount || 0;
  const youOwe =
    balances?.youOwe?.find((b) => (b.userId && b.userId === friend.id) || b.name === friendName)?.amount || 0;
  const isSettled = owesYou === 0 && youOwe === 0;

  const handleConfirmSettle = async () => {
    if (!user?.id || isSettled) return;
    setSettling(true);
    try {
      const amount = youOwe > 0 ? youOwe : owesYou;
      await recordSettlement({
        groupId: null,
        payerId: youOwe > 0 ? user.id : friend.id,
        payeeId: youOwe > 0 ? friend.id : user.id,
        amount,
      });
      await refreshData();
      setConfirmSettle(false);
      toast.success('Settlement recorded');
    } catch (err) {
      console.error(err);
      toast.error('Could not record settlement');
    } finally {
      setSettling(false);
    }
  };

  return (
    <div className="min-h-full bg-[var(--color-bg)] text-[var(--color-text-primary)]">
      <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <button
          type="button"
          onClick={() => navigate('/friends')}
          className="hidden md:inline-flex button-quiet px-2"
        >
          <ArrowLeft size={16} strokeWidth={1.5} />
          <span>Back</span>
        </button>

        {/* Friend summary header */}
        <section className="panel-strong p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-16 h-16 rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface-sunken)] flex items-center justify-center overflow-hidden shrink-0">
              {friend.avatar_url ? (
                <img src={friend.avatar_url} alt={friendName} className="w-full h-full object-cover" />
              ) : (
                <span className="text-xl font-semibold text-[var(--color-text-primary)]">
                  {friendName.charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <h1 className="section-title text-2xl sm:text-3xl truncate">{friendName}</h1>
              <p className="text-sm text-[var(--color-text-muted)] truncate mt-0.5">{friend.email}</p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row md:flex-col items-start sm:items-center md:items-end justify-between gap-3 pt-4 md:pt-0 border-t md:border-t-0 border-[var(--color-border)] shrink-0">
            {isSettled ? (
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--color-positive)]">
                <CheckCircle2 size={18} strokeWidth={1.5} />
                <span>All settled</span>
              </div>
            ) : (
              <div className="md:text-right">
                <div className="section-label">{youOwe > 0 ? 'You owe' : 'They owe you'}</div>
                <div
                  className={`data-number text-2xl sm:text-3xl mt-0.5 ${
                    youOwe > 0 ? 'text-[var(--color-negative)]' : 'text-[var(--color-positive)]'
                  }`}
                >
                  {formatINR(youOwe > 0 ? youOwe : owesYou)}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {!isSettled && (
                <button
                  type="button"
                  disabled={settling}
                  onClick={() => setConfirmSettle(true)}
                  className="button-primary text-xs px-3.5 py-2"
                >
                  {youOwe > 0 ? 'Mark as paid' : 'Mark as received'}
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/add-expense')}
                className="button-secondary text-xs px-3.5 py-2"
              >
                <Plus size={14} strokeWidth={1.5} />
                <span>Add split</span>
              </button>
            </div>
          </div>
        </section>

        {/* Mutual Expenses */}
        <section className="space-y-3">
          <h2 className="section-title text-lg">Mutual expenses</h2>

          {mutualExpenses.length === 0 ? (
            <div className="panel p-10 text-center space-y-2">
              <Receipt size={28} strokeWidth={1.5} className="mx-auto text-[var(--color-text-muted)]" />
              <p className="text-sm font-medium text-[var(--color-text-primary)]">No mutual expenses yet</p>
              <p className="text-xs text-[var(--color-text-muted)]">Add a shared bill involving {friendName} to see it here.</p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-border)] panel overflow-hidden">
              {mutualExpenses.map((expense) => (
                <button
                  key={expense.id}
                  type="button"
                  onClick={() => navigate(`/edit-expense/${expense.id}`)}
                  className="w-full flex items-center justify-between gap-4 p-4 text-left hover:bg-[var(--color-neutral-bg)] transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <div className="w-10 h-10 shrink-0 rounded-[var(--radius-sm)] bg-[var(--color-surface-sunken)] flex items-center justify-center text-[var(--color-text-muted)]">
                      <CategoryIcon slug={expense.category} size={16} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--color-text-primary)] truncate">{expense.title}</div>
                      <div className="text-xs text-[var(--color-text-muted)] mt-0.5 truncate">
                        {formatDate(expense.date)} · Paid by {expense.paidBy}
                      </div>
                    </div>
                  </div>
                  <div className="data-number text-sm text-[var(--color-text-primary)] shrink-0">
                    {formatINR(expense.amount)}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={confirmSettle}
        title="Record settlement?"
        message={
          youOwe > 0
            ? `Confirm that you paid ${formatINR(youOwe)} to ${friendName}.`
            : `Confirm that ${friendName} paid you ${formatINR(owesYou)}.`
        }
        confirmLabel={settling ? 'Recording…' : 'Confirm'}
        destructive={false}
        onConfirm={handleConfirmSettle}
        onCancel={() => setConfirmSettle(false)}
      />
    </div>
  );
};
