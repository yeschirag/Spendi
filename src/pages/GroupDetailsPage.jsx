import { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useAppContext } from '../context/AppContext';
import { useFriends } from '../context/FriendContext';
import {
  ArrowLeft,
  Users,
  Link as LinkIcon,
  Check,
  Plus,
  CheckCircle2,
  Pencil,
  Trash2,
  LogOut,
  UserPlus,
  UserMinus,
  RefreshCw,
  X,
} from 'lucide-react';
import * as db from '../services/db';
import { getSettlementPlan, recordSettlement } from '../services/settlement';
import { useToast } from '../components/ui/toast-context';
import { SkeletonGroup } from '../components/ui/Skeleton';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useModalFocus } from '../hooks/useModalFocus';
import { computeExpenseUserShare } from '../utils/splits';
import { formatINR, formatDate } from '../utils/format';

export const GroupDetailsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, refreshData } = useAppContext() || {};
  const { friends = [] } = useFriends() || {};
  const toast = useToast();

  const [group, setGroup] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [settlementPlan, setSettlementPlan] = useState([]);
  const [simplifiedPlan, setSimplifiedPlan] = useState([]);
  const [simplifyDebts, setSimplifyDebts] = useState(true);
  const [loadedGroupId, setLoadedGroupId] = useState(null);
  const [copied, setCopied] = useState(false);
  const [settlingId, setSettlingId] = useState(null);

  const [pendingSettleTxn, setPendingSettleTxn] = useState(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [removeMemberTarget, setRemoveMemberTarget] = useState(null);

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [savingGroup, setSavingGroup] = useState(false);

  const [addMembersOpen, setAddMembersOpen] = useState(false);
  const [selectedFriendIds, setSelectedFriendIds] = useState([]);
  const [addingMembers, setAddingMembers] = useState(false);

  const editModalRef = useRef(null);
  const addMembersRef = useRef(null);
  useModalFocus(editOpen, editModalRef, () => setEditOpen(false));
  useModalFocus(addMembersOpen, addMembersRef, () => setAddMembersOpen(false));

  const applyGroupPayload = (groupData, groupExpenses, activePlan, baseSimplified, simplify) => {
    setGroup(groupData);
    setExpenses(groupExpenses);
    setSettlementPlan(activePlan);
    setSimplifiedPlan(simplify ? activePlan : baseSimplified || []);
  };

  const fetchDetails = useCallback(
    async (simplify = simplifyDebts) => {
      try {
        const [{ group: groupData, expenses: groupExpenses }, activePlan, baseSimplified] = await Promise.all([
          db.getGroupDetails(id),
          getSettlementPlan(id, { simplify }),
          simplify ? Promise.resolve(null) : getSettlementPlan(id, { simplify: true }),
        ]);
        applyGroupPayload(groupData, groupExpenses, activePlan, baseSimplified, simplify);
      } catch (err) {
        console.error(err);
      } finally {
        setLoadedGroupId(id);
      }
    },
    [id, simplifyDebts]
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      db.getGroupDetails(id),
      getSettlementPlan(id, { simplify: simplifyDebts }),
      simplifyDebts ? Promise.resolve(null) : getSettlementPlan(id, { simplify: true }),
    ])
      .then(([{ group: groupData, expenses: groupExpenses }, activePlan, baseSimplified]) => {
        if (!active) return;
        applyGroupPayload(groupData, groupExpenses, activePlan, baseSimplified, simplifyDebts);
      })
      .catch((err) => {
        console.error(err);
      })
      .finally(() => {
        if (active) setLoadedGroupId(id);
      });
    return () => { active = false; };
  }, [id, simplifyDebts]);

  const loading = loadedGroupId !== id;
  const userId = user?.id;

  const isAdmin = useMemo(() => {
    if (!group || !userId) return false;
    return (
      group.created_by === userId ||
      (group.group_members || []).some((m) => m.user_id === userId && m.role === 'admin')
    );
  }, [group, userId]);

  const memberMap = useMemo(
    () =>
      Object.fromEntries(
        (group?.group_members || []).map((member) => [
          member.user_id,
          member.profiles?.display_name ||
            member.profiles?.full_name ||
            member.profiles?.email?.split('@')[0] ||
            'Member',
        ])
      ),
    [group]
  );

  // Compute exact per-member net balance from the simplified zero-sum transfer plan
  const memberNetBalances = useMemo(() => {
    const nets = {};
    (simplifiedPlan || []).forEach((txn) => {
      const amt = Number(txn.amount || 0);
      nets[txn.from_user_id] = (nets[txn.from_user_id] || 0) - amt;
      nets[txn.to_user_id] = (nets[txn.to_user_id] || 0) + amt;
    });
    return nets;
  }, [simplifiedPlan]);

  const existingMemberIds = useMemo(
    () => new Set((group?.group_members || []).map((m) => m.user_id)),
    [group]
  );

  const addableFriends = useMemo(
    () => (friends || []).filter((f) => f.id && !existingMemberIds.has(f.id)),
    [friends, existingMemberIds]
  );

  const handleInvite = async (forceNew = false) => {
    try {
      const token = await db.createInviteLink(id, { forceNew });
      const url = `${window.location.origin}/join/${token}`;
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        const textarea = document.createElement('textarea');
        textarea.value = url;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast.success(forceNew ? 'New invite link created and copied' : 'Invite link copied');
    } catch (err) {
      toast.error(err?.message || 'Failed to create invite link');
    }
  };

  const totalSpent = expenses.reduce((acc, exp) => acc + parseFloat(exp.amount || 0), 0);

  const handleConfirmSettle = async () => {
    const txn = pendingSettleTxn;
    if (!txn) return;
    const key = `${txn.from_user_id}-${txn.to_user_id}-${txn.amount}`;
    try {
      setSettlingId(key);
      await recordSettlement({
        groupId: id,
        payerId: txn.from_user_id,
        payeeId: txn.to_user_id,
        amount: txn.amount,
      });
      await Promise.all([fetchDetails(simplifyDebts), refreshData?.()]);
      toast.success('Settlement recorded');
    } catch (err) {
      toast.error(err?.message || 'Failed to record settlement');
    } finally {
      setSettlingId(null);
      setPendingSettleTxn(null);
    }
  };

  const handleSaveGroupEdit = async (e) => {
    e.preventDefault();
    if (!editName.trim()) return;
    setSavingGroup(true);
    try {
      await db.updateGroup(id, { name: editName.trim(), description: editDesc.trim() });
      await Promise.all([fetchDetails(simplifyDebts), refreshData?.()]);
      setEditOpen(false);
      toast.success('Group updated');
    } catch (err) {
      toast.error(err?.message || 'Could not update group');
    } finally {
      setSavingGroup(false);
    }
  };

  const handleAddMembers = async (e) => {
    e.preventDefault();
    if (selectedFriendIds.length === 0) return;
    setAddingMembers(true);
    try {
      await db.addGroupMembers(id, selectedFriendIds);
      await Promise.all([fetchDetails(simplifyDebts), refreshData?.()]);
      setSelectedFriendIds([]);
      setAddMembersOpen(false);
      toast.success('Members added to group');
    } catch (err) {
      toast.error(err?.message || 'Could not add members');
    } finally {
      setAddingMembers(false);
    }
  };

  const handleRemoveMember = async () => {
    if (!removeMemberTarget) return;
    try {
      await db.removeGroupMember(id, removeMemberTarget.userId);
      await Promise.all([fetchDetails(simplifyDebts), refreshData?.()]);
      toast.success(`${removeMemberTarget.name} removed`);
    } catch (err) {
      toast.error(err?.message || 'Could not remove member');
    } finally {
      setRemoveMemberTarget(null);
    }
  };

  const handleLeaveGroup = async () => {
    try {
      await db.leaveGroup(id);
      await refreshData?.();
      toast.info('Left group');
      navigate('/groups', { replace: true });
    } catch (err) {
      toast.error(err?.message || 'Could not leave group');
    } finally {
      setConfirmLeave(false);
    }
  };

  const handleDeleteGroup = async () => {
    try {
      await db.deleteGroup(id);
      await refreshData?.();
      toast.info('Group deleted');
      navigate('/groups', { replace: true });
    } catch (err) {
      toast.error(err?.message || 'Could not delete group');
    } finally {
      setConfirmDelete(false);
    }
  };

  const getCategoryName = (cat) => {
    if (!cat) return 'Other';
    if (typeof cat === 'string') return cat;
    return cat.name || cat.slug || 'Other';
  };

  if (loading) {
    return (
      <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <SkeletonGroup count={3} variant="card" gap="16px" />
      </div>
    );
  }

  if (!group) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <h1 className="section-title text-2xl">Group not found</h1>
        <button type="button" onClick={() => navigate('/groups')} className="button-secondary">
          Back to groups
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-full bg-[var(--color-bg)] text-[var(--color-text-primary)]">
      <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('/groups')}
            className="hidden md:inline-flex button-quiet px-2"
          >
            <ArrowLeft size={16} strokeWidth={1.5} />
            <span>Back</span>
          </button>

          <div className="flex items-center gap-1.5 ml-auto">
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditName(group.name || '');
                    setEditDesc(group.description || '');
                    setEditOpen(true);
                  }}
                  className="button-quiet text-xs px-2.5 py-1.5"
                >
                  <Pencil size={14} strokeWidth={1.5} />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="button-quiet text-xs px-2.5 py-1.5 text-[var(--color-destructive)]"
                >
                  <Trash2 size={14} strokeWidth={1.5} />
                  <span>Delete</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setConfirmLeave(true)}
              className="button-quiet text-xs px-2.5 py-1.5"
            >
              <LogOut size={14} strokeWidth={1.5} />
              <span>Leave</span>
            </button>
          </div>
        </div>

        {/* Header Card */}
        <section className="panel-strong p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-12 h-12 rounded-[var(--radius-sm)] bg-[var(--color-surface-sunken)] flex items-center justify-center text-[var(--color-text-muted)] shrink-0">
              <Users size={20} strokeWidth={1.5} />
            </div>
            <div className="min-w-0">
              <h1 className="section-title text-2xl sm:text-3xl truncate">{group.name}</h1>
              <p className="text-sm text-[var(--color-text-secondary)] truncate">
                {group.description || 'Shared group expenses'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => handleInvite(false)}
                  className="button-secondary flex-1 sm:flex-none"
                >
                  {copied ? <Check size={16} strokeWidth={1.75} className="text-[var(--color-positive)]" /> : <LinkIcon size={16} strokeWidth={1.5} />}
                  <span>{copied ? 'Copied' : 'Invite'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleInvite(true)}
                  className="icon-btn border border-[var(--color-border-strong)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                  title="Generate new invite link"
                  aria-label="Generate new invite link"
                >
                  <RefreshCw size={15} strokeWidth={1.5} />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => navigate(`/add-expense?group=${group.id}`)}
              className="button-primary flex-1 sm:flex-none"
            >
              <Plus size={16} strokeWidth={1.75} />
              <span>Add expense</span>
            </button>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Group Expenses */}
          <section className="lg:col-span-7 panel overflow-hidden">
            <div className="p-5 sm:p-6 flex items-baseline justify-between gap-4 border-b border-[var(--color-border)]">
              <div>
                <div className="section-label">Total group spend</div>
                <div className="data-number text-2xl sm:text-3xl text-[var(--color-text-primary)] mt-0.5">
                  {formatINR(totalSpent)}
                </div>
              </div>
              <span className="text-xs text-[var(--color-text-muted)]">
                {expenses.length} {expenses.length === 1 ? 'expense' : 'expenses'}
              </span>
            </div>

            {expenses.length === 0 ? (
              <div className="py-12 text-center text-sm text-[var(--color-text-muted)] px-6">
                No expenses in this group yet.
              </div>
            ) : (
              <div className="divide-y divide-[var(--color-border)]">
                {expenses.map((exp) => {
                  const payers = (exp.expense_participants || []).filter((p) => Number(p.amount_paid || 0) > 0);
                  const payerLabel =
                    payers.length > 1
                      ? `${payers.length} payers`
                      : payers[0]?.user_id === user?.id
                      ? 'You'
                      : payers[0]?.profiles?.display_name || payers[0]?.profiles?.full_name || 'Someone';
                  const { net } = computeExpenseUserShare(exp, user?.id);

                  return (
                    <button
                      key={exp.id}
                      type="button"
                      onClick={() => navigate(`/edit-expense/${exp.id}`)}
                      className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-[var(--color-neutral-bg)] transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[var(--color-text-primary)] truncate">{exp.title}</div>
                        <div className="text-xs text-[var(--color-text-muted)] mt-0.5 truncate">
                          {formatDate(exp.date)} · {getCategoryName(exp.category)} · Paid by {payerLabel}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="data-number text-sm text-[var(--color-text-primary)]">
                          {formatINR(exp.amount)}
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
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Settlements + Members */}
          <div className="lg:col-span-5 space-y-6">
            <section className="panel p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="section-title text-lg">Settlement plan</h2>
                  <span className="text-xs text-[var(--color-text-muted)]">
                    {settlementPlan.length > 0 ? `${settlementPlan.length} transfers` : 'Settled'}
                  </span>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-[var(--color-text-secondary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={simplifyDebts}
                    onChange={(e) => setSimplifyDebts(e.target.checked)}
                    className="accent-[var(--color-accent)] rounded"
                  />
                  <span>Simplify debts</span>
                </label>
              </div>

              {settlementPlan.length === 0 ? (
                <div className="py-6 text-center rounded-[var(--radius-sm)] bg-[var(--color-surface-sunken)] px-4 space-y-1.5">
                  <CheckCircle2 size={24} strokeWidth={1.5} className="mx-auto text-[var(--color-positive)]" />
                  <p className="text-sm font-medium text-[var(--color-text-primary)]">All settled up</p>
                  <p className="text-xs text-[var(--color-text-muted)]">No outstanding balances in this group.</p>
                </div>
              ) : (
                <div className="divide-y divide-[var(--color-border)] border-t border-[var(--color-border)]">
                  {settlementPlan.map((txn, index) => {
                    const key = `${txn.from_user_id}-${txn.to_user_id}-${txn.amount}`;
                    const fromName = txn.from_user_id === user?.id ? 'You' : (memberMap[txn.from_user_id] || 'Member');
                    const toName = txn.to_user_id === user?.id ? 'You' : (memberMap[txn.to_user_id] || 'Member');
                    return (
                      <div key={`${key}-${index}`} className="py-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[var(--color-text-primary)] truncate">
                            {fromName} → {toName}
                          </div>
                          <div className="data-number text-xs text-[var(--color-text-secondary)] mt-0.5">
                            {formatINR(txn.amount)}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="button-secondary text-xs px-3 py-1.5 shrink-0 disabled:opacity-50"
                          onClick={() => setPendingSettleTxn(txn)}
                          disabled={settlingId === key}
                        >
                          {settlingId === key ? 'Saving…' : 'Settle'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="panel p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="section-title text-lg">Members ({group.group_members.length})</h2>
                {isAdmin && addableFriends.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFriendIds([]);
                      setAddMembersOpen(true);
                    }}
                    className="text-xs font-medium text-[var(--color-accent-ink)] hover:underline inline-flex items-center gap-1"
                  >
                    <UserPlus size={14} strokeWidth={1.5} />
                    <span>Add friends</span>
                  </button>
                )}
              </div>

              <div className="space-y-3">
                {group.group_members.map((m) => {
                  const mName = m.profiles?.display_name || m.profiles?.full_name || m.profiles?.email || 'Member';
                  const net = Math.round((memberNetBalances[m.user_id] || 0) * 100) / 100;
                  return (
                    <div key={m.user_id} className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-9 h-9 rounded-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] flex items-center justify-center text-xs font-semibold overflow-hidden shrink-0">
                          {m.profiles?.avatar_url ? (
                            <img src={m.profiles.avatar_url} alt={mName} className="w-full h-full object-cover" />
                          ) : (
                            mName[0].toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[var(--color-text-primary)] truncate">
                            {mName} {m.user_id === user?.id ? '(You)' : ''}
                          </div>
                          <div className="text-xs text-[var(--color-text-muted)] capitalize">{m.role}</div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`data-number text-xs font-medium ${
                            Math.abs(net) < 0.01
                              ? 'text-[var(--color-text-muted)]'
                              : net > 0
                              ? 'text-[var(--color-positive)]'
                              : 'text-[var(--color-negative)]'
                          }`}
                        >
                          {Math.abs(net) < 0.01
                            ? 'Settled'
                            : net > 0
                            ? `+${formatINR(net)}`
                            : `-${formatINR(Math.abs(net))}`}
                        </span>
                        {isAdmin && m.user_id !== user?.id && (
                          <button
                            type="button"
                            onClick={() => setRemoveMemberTarget({ userId: m.user_id, name: mName })}
                            className="icon-btn text-[var(--color-text-muted)] hover:text-[var(--color-negative)] hover:bg-[var(--color-negative-muted)]"
                            aria-label={`Remove ${mName}`}
                            title="Remove member"
                          >
                            <UserMinus size={14} strokeWidth={1.5} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* Confirm Settlement Dialog */}
      <ConfirmDialog
        open={Boolean(pendingSettleTxn)}
        title="Record group settlement?"
        message={
          pendingSettleTxn
            ? `Confirm ${
                pendingSettleTxn.from_user_id === user?.id ? 'You' : (memberMap[pendingSettleTxn.from_user_id] || 'Member')
              } paid ${
                pendingSettleTxn.to_user_id === user?.id ? 'You' : (memberMap[pendingSettleTxn.to_user_id] || 'Member')
              } ${formatINR(pendingSettleTxn.amount)}.`
            : ''
        }
        confirmLabel={settlingId ? 'Recording…' : 'Confirm settlement'}
        destructive={false}
        onConfirm={handleConfirmSettle}
        onCancel={() => setPendingSettleTxn(null)}
      />

      <ConfirmDialog
        open={confirmLeave}
        title="Leave group?"
        message={`Leave ${group.name}? Past shared expenses remain in personal balance ledgers.`}
        confirmLabel="Leave group"
        destructive
        onConfirm={handleLeaveGroup}
        onCancel={() => setConfirmLeave(false)}
      />

      <ConfirmDialog
        open={confirmDelete}
        title="Delete group?"
        message={`Permanently delete ${group.name} and disconnect its group ledger?`}
        confirmLabel="Delete group"
        destructive
        onConfirm={handleDeleteGroup}
        onCancel={() => setConfirmDelete(false)}
      />

      <ConfirmDialog
        open={Boolean(removeMemberTarget)}
        title="Remove member?"
        message={`Remove ${removeMemberTarget?.name} from ${group.name}?`}
        confirmLabel="Remove"
        destructive
        onConfirm={handleRemoveMember}
        onCancel={() => setRemoveMemberTarget(null)}
      />

      {/* Edit Group Modal */}
      <AnimatePresence>
        {editOpen && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 overscroll-contain">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-[var(--color-scrim)]"
              onClick={() => setEditOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              ref={editModalRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="edit-group-title"
              initial={{ scale: 0.97, opacity: 0, y: 6 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.97, opacity: 0, y: 4 }}
              className="relative z-10 panel-strong w-full max-w-md p-6"
            >
              <div className="flex items-center justify-between mb-5">
                <h2 id="edit-group-title" className="section-title text-xl">
                  Edit group
                </h2>
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="icon-btn text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                  aria-label="Close"
                >
                  <X size={18} strokeWidth={1.5} />
                </button>
              </div>
              <form onSubmit={handleSaveGroupEdit} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="edit-group-name" className="block text-sm font-medium text-[var(--color-text-primary)]">
                    Group name
                  </label>
                  <input
                    id="edit-group-name"
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="field text-base sm:text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="edit-group-desc" className="block text-sm font-medium text-[var(--color-text-primary)]">
                    Description
                  </label>
                  <input
                    id="edit-group-desc"
                    type="text"
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    className="field text-base sm:text-sm"
                  />
                </div>
                <div className="flex gap-2.5 pt-2">
                  <button type="button" onClick={() => setEditOpen(false)} className="button-secondary flex-1">
                    Cancel
                  </button>
                  <button type="submit" disabled={savingGroup || !editName.trim()} className="button-primary flex-1">
                    {savingGroup ? 'Saving…' : 'Save changes'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Add Members Modal */}
      <AnimatePresence>
        {addMembersOpen && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 overscroll-contain">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-[var(--color-scrim)]"
              onClick={() => setAddMembersOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              ref={addMembersRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="add-members-title"
              initial={{ scale: 0.97, opacity: 0, y: 6 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.97, opacity: 0, y: 4 }}
              className="relative z-10 panel-strong w-full max-w-md p-6"
            >
              <div className="flex items-center justify-between mb-5">
                <h2 id="add-members-title" className="section-title text-xl">
                  Add friends to group
                </h2>
                <button
                  type="button"
                  onClick={() => setAddMembersOpen(false)}
                  className="icon-btn text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                  aria-label="Close"
                >
                  <X size={18} strokeWidth={1.5} />
                </button>
              </div>
              <form onSubmit={handleAddMembers} className="space-y-4">
                <div className="max-h-60 overflow-y-auto divide-y divide-[var(--color-border)] border border-[var(--color-border)] rounded-[var(--radius-sm)]">
                  {addableFriends.map((f) => {
                    const checked = selectedFriendIds.includes(f.id);
                    const fName = f.display_name || f.full_name || f.email || 'Friend';
                    return (
                      <label
                        key={f.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 cursor-pointer hover:bg-[var(--color-neutral-bg)]"
                      >
                        <span className="text-sm text-[var(--color-text-primary)] truncate">{fName}</span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedFriendIds((prev) =>
                              checked ? prev.filter((x) => x !== f.id) : [...prev, f.id]
                            )
                          }
                          className="accent-[var(--color-accent)]"
                        />
                      </label>
                    );
                  })}
                </div>
                <div className="flex gap-2.5 pt-2">
                  <button type="button" onClick={() => setAddMembersOpen(false)} className="button-secondary flex-1">
                    Cancel
                  </button>
                  <button type="submit" disabled={addingMembers || selectedFriendIds.length === 0} className="button-primary flex-1">
                    {addingMembers ? 'Adding…' : `Add (${selectedFriendIds.length})`}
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
