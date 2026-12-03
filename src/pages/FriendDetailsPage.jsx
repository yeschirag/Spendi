import { useMemo, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useFriends } from '../context/FriendContext';
import { useAppContext } from '../context/AppContext';
import { ArrowLeft, Receipt, CheckCircle2, Plus, X, ArrowRightLeft } from 'lucide-react';
import { CategoryIcon } from '../utils/icons';
import { formatINR, formatDate } from '../utils/format';
import { computeExpenseUserShare } from '../utils/splits';
import { recordSettlement, deleteSettlement } from '../services/settlement';
import { useToast } from '../components/ui/toast-context';
import { useModalFocus } from '../hooks/useModalFocus';

export const FriendDetailsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { friends = [] } = useFriends() || {};
  const { expenses = [], settlements = [], balances, user, refreshData } = useAppContext() || {};

  const friend = friends.find((f) => f.id === id);

  const balanceEntry = useMemo(() => {
    const owe = (balances?.youOwe || []).find((b) => b.userId === id);
    if (owe) return { ...owe, direction: 'you_owe' };
    const owed = (balances?.owesYou || []).find((b) => b.userId === id);
    if (owed) return { ...owed, direction: 'owes_you' };
    return null;
  }, [balances, id]);

  const friendName =
    friend?.display_name ||
    friend?.full_name ||
    friend?.username ||
    balanceEntry?.name ||
    null;

  const mutualExpenses = useMemo(() => {
    return expenses
      .filter((exp) => {
        if (exp.participantIds?.includes(id) || exp.payers?.some((p) => p.userId === id)) return true;
        if (friendName && (exp.paidBy === friendName || exp.splitWith?.includes(friendName))) return true;
        return false;
      })
      .sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [expenses, id, friendName]);

  const userId = user?.id;

  const mutualSettlements = useMemo(() => {
    if (!userId) return [];
    return (settlements || [])
      .filter(
        (s) =>
          (s.payer_id === userId && s.payee_id === id) ||
          (s.payer_id === id && s.payee_id === userId)
      )
      .sort((a, b) => new Date(b.created_at || b.settled_at) - new Date(a.created_at || a.settled_at));
  }, [settlements, userId, id]);

  const owesYou = balances?.owesYou?.find((b) => b.userId === id || (friendName && b.name === friendName))?.amount || 0;
  const youOwe = balances?.youOwe?.find((b) => b.userId === id || (friendName && b.name === friendName))?.amount || 0;
  const isSettled = owesYou === 0 && youOwe === 0;
  const maxSettle = youOwe > 0 ? youOwe : owesYou;

  const [settleOpen, setSettleOpen] = useState(false);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleNote, setSettleNote] = useState('');
  const [settling, setSettling] = useState(false);
  const modalRef = useRef(null);

  useModalFocus(settleOpen, modalRef, () => setSettleOpen(false));

  if (!friend && !balanceEntry && mutualExpenses.length === 0 && mutualSettlements.length === 0) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center">
        <p className="text-sm text-[var(--color-text-muted)] mb-4">Person not found or no shared ledger entries yet.</p>
        <button type="button" onClick={() => navigate('/friends')} className="button-secondary">
          Back to friends
        </button>
      </div>
    );
  }

  const displayName = friendName || 'Group member';
  const avatarUrl = friend?.avatar_url;

  const openSettleModal = () => {
    setSettleAmount(maxSettle > 0 ? maxSettle.toFixed(2).replace(/\.00$/, '') : '');
    setSettleNote('');
    setSettleOpen(true);
  };

  const handleConfirmSettle = async (e) => {
    e.preventDefault();
    if (!user?.id || isSettled) return;
    const parsedAmount = Number(settleAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      toast.error('Enter a valid amount greater than 0');
      return;
    }

    setSettling(true);
    try {
      await recordSettlement({
        groupId: null,
        payerId: youOwe > 0 ? user.id : id,
        payeeId: youOwe > 0 ? id : user.id,
        amount: parsedAmount,
        note: settleNote.trim() || null,
      });
      await refreshData?.();
      setSettleOpen(false);
      toast.success('Settlement recorded');
    } catch (err) {
      console.error(err);
      toast.error(err?.message || 'Could not record settlement');
    } finally {
      setSettling(false);
    }
  };

  const handleUndoSettlement = async (settlementId) => {
    try {
      await deleteSettlement(settlementId);
      await refreshData?.();
      toast.info('Settlement reversed');
    } catch (err) {
      toast.error(err?.message || 'Could not reverse settlement');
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

        {/* Person summary header */}
        <section className="panel-strong p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-16 h-16 rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface-sunken)] flex items-center justify-center overflow-hidden shrink-0">
              {avatarUrl ? (
                <img src={avatarUrl} alt={displayName} className="w-full h-full object-cover" />
              ) : (
                <span className="text-xl font-semibold text-[var(--color-text-primary)]">
                  {displayName.charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <h1 className="section-title text-2xl sm:text-3xl truncate">{displayName}</h1>
              {friend?.username && (
                <p className="text-sm text-[var(--color-text-muted)] truncate mt-0.5">@{friend.username}</p>
              )}
              {!friend && (
                <span className="inline-block mt-1 tag-neutral px-2 py-0.5 text-xs">Group member</span>
              )}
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
                <div className="section-label">{youOwe > 0 ? 'You owe' : 'Owes you'}</div>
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
                  onClick={openSettleModal}
                  className="button-primary text-xs px-3.5 py-2"
                >
                  {youOwe > 0 ? 'Record payment' : 'Mark received'}
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate(`/add-expense?friend=${id}`)}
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
              <p className="text-xs text-[var(--color-text-muted)]">Add a shared bill involving {displayName} to see it here.</p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-border)] panel overflow-hidden">
              {mutualExpenses.map((expense) => {
                const { net } = computeExpenseUserShare(expense, user?.id);
                const netUser = net;
                return (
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
                    <div className="text-right shrink-0">
                      <div className="data-number text-sm text-[var(--color-text-primary)]">
                        {formatINR(expense.amount)}
                      </div>
                      {Math.abs(netUser) > 0.01 && (
                        <div
                          className={`data-number text-xs mt-0.5 ${
                            netUser > 0 ? 'text-[var(--color-positive)]' : 'text-[var(--color-negative)]'
                          }`}
                        >
                          {netUser > 0 ? `You lent ${formatINR(netUser)}` : `You borrowed ${formatINR(Math.abs(netUser))}`}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent settlements with this friend */}
        {mutualSettlements.length > 0 && (
          <section className="space-y-3">
            <h2 className="section-title text-lg">Settlements</h2>
            <div className="divide-y divide-[var(--color-border)] panel overflow-hidden">
              {mutualSettlements.map((s) => {
                const iPaid = s.payer_id === user?.id;
                const canUndo = Boolean(s.canDelete ?? (s.recorded_by ? s.recorded_by === user?.id : iPaid));
                return (
                  <div key={s.id} className="flex items-center justify-between gap-3 p-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-[var(--radius-sm)] bg-[var(--color-positive-muted)] text-[var(--color-positive)] flex items-center justify-center shrink-0">
                        <ArrowRightLeft size={15} strokeWidth={1.5} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[var(--color-text-primary)] truncate">
                          {iPaid ? `You paid ${displayName}` : `${displayName} paid you`}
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
                      {canUndo && (
                        <button
                          type="button"
                          onClick={() => handleUndoSettlement(s.id)}
                          className="button-quiet text-xs px-2 py-1"
                        >
                          Undo
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Partial or full Settle Up Modal */}
      <AnimatePresence>
        {settleOpen && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 overscroll-contain">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="fixed inset-0 bg-[var(--color-scrim)]"
              onClick={() => setSettleOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              ref={modalRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="settle-modal-title"
              initial={{ scale: 0.97, opacity: 0, y: 6 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.97, opacity: 0, y: 4 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 panel-strong w-full max-w-md p-6"
            >
              <div className="flex items-center justify-between gap-3 mb-5">
                <h2 id="settle-modal-title" className="section-title text-xl">
                  {youOwe > 0 ? `Pay ${displayName}` : `Receive from ${displayName}`}
                </h2>
                <button
                  type="button"
                  onClick={() => setSettleOpen(false)}
                  className="icon-btn text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-sunken)]"
                  aria-label="Close"
                >
                  <X size={18} strokeWidth={1.5} />
                </button>
              </div>

              <form onSubmit={handleConfirmSettle} className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
                    <label htmlFor="settle-amount" className="font-medium text-sm text-[var(--color-text-primary)]">
                      Amount
                    </label>
                    <button
                      type="button"
                      onClick={() => setSettleAmount(maxSettle.toFixed(2).replace(/\.00$/, ''))}
                      className="text-[var(--color-accent-ink)] hover:underline font-medium"
                    >
                      Full balance ({formatINR(maxSettle)})
                    </button>
                  </div>
                  <div className="focus-well flex items-center rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)]">
                    <span className="pl-3.5 pr-2 data-number text-lg text-[var(--color-text-muted)] select-none">₹</span>
                    <input
                      id="settle-amount"
                      type="number"
                      step="0.01"
                      min="0.01"
                      inputMode="decimal"
                      required
                      value={settleAmount}
                      onChange={(e) => setSettleAmount(e.target.value)}
                      className="w-full bg-transparent border-0 py-2.5 pr-4 data-number text-xl text-[var(--color-text-primary)] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="settle-note" className="block text-sm font-medium text-[var(--color-text-primary)]">
                    Note <span className="text-xs font-normal text-[var(--color-text-muted)]">(optional)</span>
                  </label>
                  <input
                    id="settle-note"
                    type="text"
                    maxLength={120}
                    placeholder="e.g. UPI transfer, Cash"
                    value={settleNote}
                    onChange={(e) => setSettleNote(e.target.value)}
                    className="field text-base sm:text-sm"
                  />
                </div>

                <div className="flex gap-2.5 pt-2">
                  <button type="button" onClick={() => setSettleOpen(false)} className="button-secondary flex-1">
                    Cancel
                  </button>
                  <button type="submit" disabled={settling} className="button-primary flex-1">
                    {settling ? 'Recording…' : 'Confirm settlement'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
