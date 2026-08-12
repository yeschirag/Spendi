import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAppContext } from '../context/AppContext';
import { ArrowLeft, Users, Link as LinkIcon, Check, Plus, AlertCircle, CheckCircle } from 'lucide-react';
import * as db from '../services/db';
import { getSettlementPlan, recordSettlement } from '../services/settlement';

export const GroupDetailsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAppContext();
  
  const [group, setGroup] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [settlementPlan, setSettlementPlan] = useState([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [settlingId, setSettlingId] = useState(null);

  useEffect(() => {
    const fetchDetails = async () => {
      try {
        const { group, expenses } = await db.getGroupDetails(id);
        setGroup(group);
        setExpenses(expenses);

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
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error(err);
    }
  };

  // Basic Group Balance Calculation
  const calculateBalances = () => {
    if (!group || !expenses) return [];
    
    // Simplistic balance sheet: who owes who
    const balances = {};
    const members = {};
    group.group_members.forEach(m => {
      members[m.user_id] = m.profiles?.display_name || m.profiles?.full_name || m.profiles?.email?.split('@')[0] || 'Unknown';
    });

    expenses.forEach(exp => {
      // Find payer
      const payer = exp.expense_participants.find(p => p.amount_paid > 0);
      if (!payer) return;

      exp.expense_participants.forEach(p => {
        if (p.user_id !== payer.user_id && p.amount_owed > 0) {
          const debtorId = p.user_id;
          const creditorId = payer.user_id;
          
          if (!balances[debtorId]) balances[debtorId] = {};
          balances[debtorId][creditorId] = (balances[debtorId][creditorId] || 0) + parseFloat(p.amount_owed);
        }
      });
    });

    // Simplify debts (A owes B, B owes A)
    const finalBalances = [];
    Object.keys(balances).forEach(debtorId => {
      Object.keys(balances[debtorId]).forEach(creditorId => {
        let amount = balances[debtorId][creditorId];
        let reverseAmount = balances[creditorId]?.[debtorId] || 0;
        
        if (amount > reverseAmount) {
          const net = amount - reverseAmount;
          if (net > 0) {
            finalBalances.push({
              debtor: members[debtorId] || 'Unknown',
              creditor: members[creditorId] || 'Unknown',
              amount: net,
              isYouOwe: debtorId === user.id,
              isOwedToYou: creditorId === user.id
            });
          }
        }
      });
    });

    return finalBalances;
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center"><div className="animate-pulse w-8 h-8 bg-white/20 rounded-full"></div></div>;
  }

  if (!group) {
    return <div className="min-h-screen flex flex-col items-center justify-center p-6"><h1 className="text-4xl text-white mb-4">Group Not Found</h1><button onClick={() => navigate('/groups')} className="text-white/50 hover:text-white">Back to Groups</button></div>;
  }

  const groupBalances = calculateBalances();
  const totalSpent = expenses.reduce((acc, exp) => acc + parseFloat(exp.amount), 0);
  const memberMap = Object.fromEntries((group?.group_members || []).map(member => [member.user_id, member.profiles?.display_name || member.profiles?.full_name || member.profiles?.email?.split('@')[0] || 'Unknown']));

  const handleMarkSettled = async (transaction) => {
    try {
      setSettlingId(`${transaction.from_user_id}-${transaction.to_user_id}`);
      await recordSettlement({
        groupId: id,
        payerId: transaction.from_user_id,
        payeeId: transaction.to_user_id,
        amount: transaction.amount
      });
      setSettlementPlan((current) => current.filter((entry) => {
        return !(entry.from_user_id === transaction.from_user_id && entry.to_user_id === transaction.to_user_id && entry.amount === transaction.amount);
      }));
    } catch (error) {
      console.error('Failed to record settlement:', error);
    } finally {
      setSettlingId(null);
    }
  };

  return (
    <div className="flex-1 p-6 md:p-16 flex flex-col max-w-7xl mx-auto w-full bg-transparent min-h-screen animate-fade-in pb-32 md:pb-16">
      <button onClick={() => navigate('/groups')} className="hidden md:flex items-center gap-2 button-quiet mb-8 text-sm font-semibold uppercase tracking-widest">
          <ArrowLeft size={16} /> Back
      </button>

      <div className="panel p-6 md:p-8 flex flex-col md:flex-row justify-between items-start md:items-end mb-12 md:mb-16 gap-6">
        <div className="hidden md:flex items-center gap-6">
          <div className="w-24 h-24 rounded-full panel-soft flex items-center justify-center shrink-0">
            <Users size={32} className="text-[var(--color-text-secondary)]" />
          </div>
          <div>
            <h1 className="section-title text-5xl md:text-6xl mb-2 text-[var(--color-text-primary)]">
              {group.name}
            </h1>
            <p className="section-copy text-lg">
              {group.description || 'No description provided'}
            </p>
          </div>
        </div>

        {/* Mobile Description */}
        <div className="md:hidden w-full">
          <p className="section-copy text-base mb-2">
            {group.description || 'No description provided'}
          </p>
        </div>
        
        <div className="flex flex-wrap gap-4 w-full md:w-auto">
          <button onClick={() => navigate(`/add-expense?group=${group.id}`)} className="flex-1 md:flex-none flex items-center justify-center gap-2 button-primary px-5 py-2.5 text-sm font-semibold">
            <Plus size={16} strokeWidth={2.5} />
            Add Expense
          </button>
          <button onClick={handleInvite} className="flex-1 md:flex-none flex items-center justify-center gap-2 button-secondary px-5 py-2.5 text-sm font-semibold">
            {copied ? <Check size={16} className="text-[var(--color-success)]" /> : <LinkIcon size={16} />}
            {copied ? 'Link Copied!' : 'Invite'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
        
        <div className="lg:col-span-2 space-y-8">
          <h2 className="section-title text-3xl text-[var(--color-text-primary)]">Group Expenses</h2>
          
          <div className="panel p-8">
            <div className="data-number text-5xl text-[var(--color-text-primary)] mb-2">
              ₹{totalSpent.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="section-kicker mb-8">Total group spend</div>
            
            <div className="space-y-4">
              {expenses.length === 0 ? (
                <div className="text-center py-12 text-[var(--color-text-muted)]">No expenses in this group yet.</div>
              ) : (
                expenses.map(exp => (
                  <div key={exp.id} className="flex items-center justify-between p-4 panel-soft">
                    <div className="flex flex-col">
                      <span className="text-[var(--color-text-primary)] text-lg">{exp.title}</span>
                      <span className="text-[var(--color-text-muted)] text-sm">{new Date(exp.date).toLocaleDateString()} • {exp.category.name}</span>
                    </div>
                    <div className="text-right">
                      <div className="data-number text-xl text-[var(--color-text-primary)]">₹{parseFloat(exp.amount).toFixed(2)}</div>
                      <div className="text-[var(--color-text-muted)] text-xs mt-1">Paid by {exp.expense_participants.find(p => p.amount_paid > 0)?.profiles?.display_name || 'Someone'}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="space-y-8">
          <h2 className="section-title text-3xl text-[var(--color-text-primary)]">Settlement Status</h2>
          
          <div className="panel p-6 space-y-4">
            <div className="mb-6 p-4 rounded-2xl panel-soft flex items-start gap-3">
              <AlertCircle size={18} className="text-[var(--color-destructive)] shrink-0 mt-0.5" />
              <div className="text-sm text-[var(--color-text-secondary)] font-medium">
                {settlementPlan.length > 0 ? `${settlementPlan.length} settlement suggestions ready.` : 'No outstanding balances in this group.'}
              </div>
            </div>

            {settlementPlan.length === 0 ? (
              <div className="text-center py-8">
                <CheckCircle size={40} className="mx-auto text-[var(--color-success)] mb-3" />
                <p className="text-[var(--color-text-primary)] font-semibold">All settled up</p>
                <p className="text-[var(--color-text-muted)] text-sm mt-2">No outstanding balances in this group.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {settlementPlan.map((txn, index) => (
                  <div key={`${txn.from_user_id}-${txn.to_user_id}-${index}`} className="flex items-center justify-between gap-3 p-4 panel-soft">
                    <div className="flex flex-col">
                      <span className="text-[var(--color-text-primary)] font-medium">{memberMap[txn.from_user_id] || 'Unknown'} → {memberMap[txn.to_user_id] || 'Unknown'}</span>
                      <span className="text-[var(--color-text-muted)] text-xs uppercase tracking-widest mt-1">Suggested payment</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="data-number text-lg text-[var(--color-text-primary)]">₹{Number(txn.amount).toFixed(2)}</span>
                      <button
                        className="px-3 py-1.5 rounded-lg border border-[rgba(46,201,184,0.28)] bg-[rgba(46,201,184,0.10)] text-[var(--color-success)] text-xs font-semibold disabled:opacity-50"
                        onClick={() => handleMarkSettled(txn)}
                        disabled={settlingId === `${txn.from_user_id}-${txn.to_user_id}`}
                      >
                        {settlingId === `${txn.from_user_id}-${txn.to_user_id}` ? 'Settling...' : 'Mark as settled'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <h2 className="section-title text-3xl text-[var(--color-text-primary)] mt-12">Members</h2>
          <div className="panel p-6 space-y-4">
            {group.group_members.map(m => (
              <div key={m.user_id} className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-full panel-soft flex items-center justify-center text-[var(--color-text-muted)] text-sm overflow-hidden shrink-0">
                  {m.profiles?.avatar_url ? (
                    <img src={m.profiles.avatar_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    (m.profiles?.display_name || m.profiles?.full_name || m.profiles?.email || 'U')[0].toUpperCase()
                  )}
                </div>
                <div className="flex flex-col">
                  <span className="text-[var(--color-text-primary)]">{m.profiles?.display_name || m.profiles?.full_name || m.profiles?.email || 'Unknown'} {m.user_id === user.id && '(You)'}</span>
                  <span className="text-[var(--color-text-muted)] text-xs capitalize">{m.role}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
};
