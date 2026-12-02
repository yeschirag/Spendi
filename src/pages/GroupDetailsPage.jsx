import { useEffect, useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAppContext } from '../context/AppContext';
import { ArrowLeft, Users, Link as LinkIcon, Check, Plus, CheckCircle2 } from 'lucide-react';
import * as db from '../services/db';
import { getSettlementPlan, recordSettlement } from '../services/settlement';
import { useToast } from '../components/ui/toast-context';
import { SkeletonGroup } from '../components/ui/Skeleton';
import { formatINR, formatDate } from '../utils/format';

export const GroupDetailsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAppContext();
  const toast = useToast();

  const [group, setGroup] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [settlementPlan, setSettlementPlan] = useState([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [settlingId, setSettlingId] = useState(null);

  useEffect(() => {
    const fetchDetails = async () => {
      try {
        const { group: groupData, expenses: groupExpenses } = await db.getGroupDetails(id);
        setGroup(groupData);
        setExpenses(groupExpenses);

        const plan = await getSettlementPlan(id);
        setSettlementPlan(plan);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchDetails();
  }, [id]);

  const handleInvite = async () => {
    try {
      const token = await db.createInviteLink(id);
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
      toast.success('Invite link copied');
    } catch {
      toast.error('Failed to create invite link');
    }
  };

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

  const totalSpent = expenses.reduce((acc, exp) => acc + parseFloat(exp.amount || 0), 0);

  const handleMarkSettled = async (txn) => {
    const key = `${txn.from_user_id}-${txn.to_user_id}-${txn.amount}`;
    try {
      setSettlingId(key);
      await recordSettlement({
        groupId: id,
        payerId: txn.from_user_id,
        payeeId: txn.to_user_id,
        amount: txn.amount,
      });
      setSettlementPlan((current) =>
        current.filter(
          (entry) =>
            !(
              entry.from_user_id === txn.from_user_id &&
              entry.to_user_id === txn.to_user_id &&
              entry.amount === txn.amount
            )
        )
      );
      toast.success('Settlement recorded');
    } catch {
      toast.error('Failed to record settlement');
    } finally {
      setSettlingId(null);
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
        <button
          type="button"
          onClick={() => navigate('/groups')}
          className="hidden md:inline-flex button-quiet px-2"
        >
          <ArrowLeft size={16} strokeWidth={1.5} />
          <span>Back</span>
        </button>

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

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleInvite}
              className="button-secondary flex-1 sm:flex-none"
            >
              {copied ? <Check size={16} strokeWidth={1.75} className="text-[var(--color-positive)]" /> : <LinkIcon size={16} strokeWidth={1.5} />}
              <span>{copied ? 'Copied' : 'Invite'}</span>
            </button>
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
          <section className="lg:col-span-7 panel p-5 sm:p-6 space-y-5">
            <div className="flex items-baseline justify-between gap-4 pb-4 border-b border-[var(--color-border)]">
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
              <div className="py-10 text-center text-sm text-[var(--color-text-muted)]">
                No expenses in this group yet.
              </div>
            ) : (
              <div className="divide-y divide-[var(--color-border)]">
                {expenses.map((exp) => {
                  const payer = exp.expense_participants?.find((p) => p.amount_paid > 0);
                  const payerName = payer?.profiles?.display_name || payer?.profiles?.full_name || 'Someone';
                  return (
                    <button
                      key={exp.id}
                      type="button"
                      onClick={() => navigate(`/edit-expense/${exp.id}`)}
                      className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:bg-[var(--color-neutral-bg)] px-2 -mx-2 rounded-[var(--radius-sm)] transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[var(--color-text-primary)] truncate">{exp.title}</div>
                        <div className="text-xs text-[var(--color-text-muted)] mt-0.5">
                          {formatDate(exp.date)} · {getCategoryName(exp.category)} · Paid by {payerName}
                        </div>
                      </div>
                      <div className="data-number text-sm text-[var(--color-text-primary)] shrink-0">
                        {formatINR(exp.amount)}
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
              <div className="flex items-center justify-between">
                <h2 className="section-title text-lg">Settlement plan</h2>
                <span className="text-xs text-[var(--color-text-muted)]">
                  {settlementPlan.length > 0 ? `${settlementPlan.length} suggested` : 'Settled'}
                </span>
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
                    return (
                      <div key={`${key}-${index}`} className="py-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[var(--color-text-primary)] truncate">
                            {memberMap[txn.from_user_id] || 'Member'} → {memberMap[txn.to_user_id] || 'Member'}
                          </div>
                          <div className="data-number text-xs text-[var(--color-text-secondary)] mt-0.5">
                            {formatINR(txn.amount)}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="button-secondary text-xs px-3 py-1.5 shrink-0 disabled:opacity-50"
                          onClick={() => handleMarkSettled(txn)}
                          disabled={settlingId === key}
                        >
                          {settlingId === key ? 'Saving…' : 'Mark settled'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="panel p-5 sm:p-6 space-y-4">
              <h2 className="section-title text-lg">Members ({group.group_members.length})</h2>
              <div className="space-y-3">
                {group.group_members.map((m) => {
                  const mName = m.profiles?.display_name || m.profiles?.full_name || m.profiles?.email || 'Member';
                  return (
                    <div key={m.user_id} className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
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
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
