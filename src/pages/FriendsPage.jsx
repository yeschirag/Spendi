import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAppContext } from '../context/AppContext';
import { searchUsers } from '../services/db';
import { EmptyState } from '../components/shared/EmptyState';
import { useToast } from '../components/ui/toast-context';
import { useFriends } from '../context/FriendContext';
import { SkeletonGroup } from '../components/ui/Skeleton';
import { ArrowLeft, Search, UserPlus, Check, X, Trash2, Clock, Users, UserCheck } from 'lucide-react';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { formatINR } from '../utils/format';

const BalanceBadge = ({ type, amount }) => {
  const configs = {
    settled: { cls: 'tag-positive', label: 'Settled' },
    owes_you: { cls: 'tag-positive', label: `Owes you ${formatINR(amount)}` },
    you_owe: { cls: 'tag-negative', label: `You owe ${formatINR(amount)}` },
  };
  const cfg = configs[type] || configs.settled;
  return (
    <span className={`inline-flex items-center text-xs font-medium px-2 py-0.5 ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
};

export const FriendsPage = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { friends = [], incomingRequests = [], outgoingRequests = [], loading, sendRequest, acceptRequest, rejectRequest, removeFriend } = useFriends();
  const { balances, user: currentUser } = useAppContext();
  const toast = useToast();

  const tabFromUrl = searchParams.get('tab');
  const activeTab = tabFromUrl === 'add' || tabFromUrl === 'requests' ? tabFromUrl : 'friends';
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [removeConfirm, setRemoveConfirm] = useState(null);

  const changeTab = (tabKey) => {
    if (tabKey === 'friends') {
      setSearchParams({});
    } else {
      setSearchParams({ tab: tabKey });
    }
  };

  useEffect(() => {
    const delayDebounceFn = setTimeout(async () => {
      if (searchQuery.trim().length >= 2) {
        setSearching(true);
        try {
          const results = await searchUsers(searchQuery);
          setSearchResults(results);
        } catch (err) {
          console.error(err);
        } finally {
          setSearching(false);
        }
      } else {
        setSearchResults([]);
      }
    }, 350);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery]);

  const handleSendRequest = async (userId) => {
    try {
      await sendRequest(userId);
      setSearchResults((prev) => prev.filter((u) => u.id !== userId));
      toast.success('Friend request sent');
    } catch {
      toast.error('Failed to send request');
    }
  };

  const handleConfirmRemove = async () => {
    if (!removeConfirm) return;
    await removeFriend(removeConfirm.friendshipId);
    toast.success('Friend removed');
    setRemoveConfirm(null);
  };

  const tabs = [
    { key: 'friends', label: 'My friends', count: friends.length },
    { key: 'add', label: 'Add friend', count: 0 },
    { key: 'requests', label: 'Requests', count: incomingRequests.length },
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
            <div className="section-label">Network</div>
            <h1 className="section-title text-2xl sm:text-3xl mt-0.5">Friends</h1>
            <p className="section-copy text-sm mt-1">Manage connections, settle balances, and handle requests.</p>
          </div>

          <button
            type="button"
            onClick={() => changeTab('add')}
            className="button-primary self-start sm:self-auto"
          >
            <UserPlus size={16} strokeWidth={1.5} />
            <span>Find friends</span>
          </button>
        </div>

        {/* Segmented tabs */}
        <div className="inline-flex w-full sm:w-auto p-1 rounded-[var(--radius-sm)] bg-[var(--color-surface-sunken)] border border-[var(--color-border)] overflow-x-auto scrollbar-none">
          {tabs.map((t) => {
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => changeTab(t.key)}
                className={`relative flex-1 sm:flex-none px-4 py-2 text-sm font-medium rounded-[calc(var(--radius-sm)-2px)] whitespace-nowrap transition-colors ${
                  active ? 'text-[var(--color-text-primary)]' : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="friends-tab-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 bg-[var(--color-surface-elevated)] rounded-[calc(var(--radius-sm)-2px)] shadow-[var(--shadow-sm)] border border-[var(--color-border)]"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-2">
                  <span>{t.label}</span>
                  {t.count > 0 && (
                    <span className="data-number text-xs px-1.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--color-surface-sunken)] text-[var(--color-text-secondary)]">
                      {t.count}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {/* MY FRIENDS */}
        {activeTab === 'friends' && (
          <div className="space-y-3">
            {loading ? (
              <SkeletonGroup count={3} variant="row" gap="12px" />
            ) : friends.length === 0 ? (
              <EmptyState
                icon={Users}
                headline="Add your first friend"
                message="Search by name or email to connect with people you split bills with."
                primaryCTA="Find friends"
                primaryAction={() => changeTab('add')}
                secondaryCTA="Back to dashboard"
                secondaryAction={() => navigate('/dashboard')}
              />
            ) : (
              <div className="divide-y divide-[var(--color-border)] panel overflow-hidden">
                {friends.map((friend) => {
                  const friendName = friend.display_name || friend.full_name || friend.email || 'Friend';
                  const owesYou =
                    balances?.owesYou?.find((b) => (b.userId && b.userId === friend.id) || b.name === friendName)?.amount || 0;
                  const youOwe =
                    balances?.youOwe?.find((b) => (b.userId && b.userId === friend.id) || b.name === friendName)?.amount || 0;
                  const isSettled = owesYou === 0 && youOwe === 0;

                  return (
                    <div
                      key={friend.friendshipId || friend.id}
                      onClick={() => navigate(`/friend/${friend.id}`)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          navigate(`/friend/${friend.id}`);
                        }
                      }}
                      className="flex items-center justify-between gap-3 p-4 hover:bg-[var(--color-neutral-bg)] cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <div className="w-11 h-11 rounded-full border border-[var(--color-border)] bg-[var(--color-surface-sunken)] flex items-center justify-center overflow-hidden shrink-0">
                          {friend.avatar_url ? (
                            <img src={friend.avatar_url} alt={friendName} className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                              {friendName.charAt(0).toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[var(--color-text-primary)] truncate">{friendName}</div>
                          <div className="mt-1">
                            <BalanceBadge
                              type={isSettled ? 'settled' : youOwe > 0 ? 'you_owe' : 'owes_you'}
                              amount={isSettled ? 0 : youOwe > 0 ? youOwe : owesYou}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {!isSettled && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/friend/${friend.id}`);
                            }}
                            className="button-secondary text-xs px-3 py-1.5"
                          >
                            Settle
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRemoveConfirm({ friendshipId: friend.friendshipId, friendName });
                          }}
                          className="p-2 rounded-[var(--radius-sm)] text-[var(--color-text-muted)] hover:text-[var(--color-negative)] hover:bg-[var(--color-negative-muted)] transition-colors"
                          aria-label={`Remove ${friendName}`}
                        >
                          <Trash2 size={16} strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ADD FRIEND */}
        {activeTab === 'add' && (
          <div className="space-y-4">
            <div className="relative">
              <Search size={16} strokeWidth={1.5} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
              <input
                type="text"
                aria-label="Search users by email or name"
                placeholder="Search by name or email…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="field pl-10"
              />
            </div>

            {searching ? (
              <SkeletonGroup count={2} variant="row" gap="12px" />
            ) : searchQuery.trim().length >= 2 && searchResults.length === 0 ? (
              <div className="panel p-8 text-center text-sm text-[var(--color-text-muted)]">
                No matching users found.
              </div>
            ) : searchResults.length > 0 ? (
              <div className="divide-y divide-[var(--color-border)] panel overflow-hidden">
                {searchResults
                  .filter((u) => !currentUser || u.id !== currentUser.id)
                  .map((person) => {
                    const isFriend = friends.some((f) => f.id === person.id);
                    const hasOutgoing = outgoingRequests.some((r) => r.addressee_id === person.id);
                    const hasIncoming = incomingRequests.some((r) => r.requester_id === person.id);
                    const personName = person.display_name || person.full_name || person.email;

                    return (
                      <div key={person.id} className="flex items-center justify-between gap-4 p-4">
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                          <div className="w-10 h-10 rounded-full border border-[var(--color-border)] bg-[var(--color-surface-sunken)] flex items-center justify-center overflow-hidden shrink-0">
                            {person.avatar_url ? (
                              <img src={person.avatar_url} alt={personName} className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                                {personName.charAt(0).toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[var(--color-text-primary)] truncate">{personName}</div>
                            <div className="text-xs text-[var(--color-text-muted)] truncate">{person.email}</div>
                          </div>
                        </div>

                        {isFriend ? (
                          <span className="tag-positive px-2.5 py-1 text-xs font-medium inline-flex items-center gap-1 shrink-0">
                            <Check size={13} strokeWidth={1.75} />
                            Friends
                          </span>
                        ) : hasOutgoing ? (
                          <span className="tag-neutral px-2.5 py-1 text-xs font-medium inline-flex items-center gap-1 shrink-0">
                            <Clock size={13} strokeWidth={1.5} />
                            Sent
                          </span>
                        ) : hasIncoming ? (
                          <button
                            type="button"
                            onClick={() => {
                              const req = incomingRequests.find((r) => r.requester_id === person.id);
                              if (req) acceptRequest(req.id);
                              toast.success('Friend request accepted');
                            }}
                            className="button-primary text-xs px-3 py-1.5 shrink-0"
                          >
                            <UserCheck size={14} strokeWidth={1.5} />
                            <span>Accept</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSendRequest(person.id)}
                            className="button-secondary text-xs px-3 py-1.5 shrink-0"
                          >
                            <UserPlus size={14} strokeWidth={1.5} />
                            <span>Add</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            ) : (
              <div className="panel p-6 text-sm text-[var(--color-text-muted)]">
                Type at least 2 characters to search for people by name or email.
              </div>
            )}
          </div>
        )}

        {/* REQUESTS */}
        {activeTab === 'requests' && (
          <div className="space-y-6">
            <div className="space-y-3">
              <h2 className="text-sm font-medium text-[var(--color-text-secondary)]">
                Incoming requests ({incomingRequests.length})
              </h2>
              {incomingRequests.length === 0 ? (
                <div className="panel p-6 text-sm text-[var(--color-text-muted)]">No pending incoming requests.</div>
              ) : (
                <div className="divide-y divide-[var(--color-border)] panel overflow-hidden">
                  {incomingRequests.map((req) => {
                    const p = req.requester;
                    const pName = p?.display_name || p?.full_name || p?.email || 'User';
                    return (
                      <div key={req.id} className="flex items-center justify-between gap-4 p-4">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="w-10 h-10 rounded-full border border-[var(--color-border)] bg-[var(--color-surface-sunken)] flex items-center justify-center overflow-hidden shrink-0">
                            {p?.avatar_url ? (
                              <img src={p.avatar_url} alt={pName} className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-sm font-semibold text-[var(--color-text-primary)]">{pName.charAt(0).toUpperCase()}</span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[var(--color-text-primary)] truncate">{pName}</div>
                            <div className="text-xs text-[var(--color-text-muted)] truncate">{p?.email}</div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              acceptRequest(req.id);
                              toast.success('Friend request accepted');
                            }}
                            className="button-primary p-2"
                            aria-label="Accept request"
                          >
                            <Check size={16} strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              rejectRequest(req.id);
                              toast.info('Request declined');
                            }}
                            className="button-secondary p-2"
                            aria-label="Decline request"
                          >
                            <X size={16} strokeWidth={1.5} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <h2 className="text-sm font-medium text-[var(--color-text-secondary)]">
                Sent requests ({outgoingRequests.length})
              </h2>
              {outgoingRequests.length === 0 ? (
                <div className="panel p-6 text-sm text-[var(--color-text-muted)]">No pending outgoing requests.</div>
              ) : (
                <div className="divide-y divide-[var(--color-border)] panel overflow-hidden">
                  {outgoingRequests.map((req) => {
                    const p = req.addressee;
                    const pName = p?.display_name || p?.full_name || p?.email || 'User';
                    return (
                      <div key={req.id} className="flex items-center justify-between gap-4 p-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-full border border-[var(--color-border)] bg-[var(--color-surface-sunken)] flex items-center justify-center text-xs font-semibold shrink-0">
                            {pName.charAt(0).toUpperCase()}
                          </div>
                          <span className="text-sm font-medium text-[var(--color-text-primary)] truncate">{pName}</span>
                        </div>
                        <span className="tag-neutral px-2.5 py-1 text-xs inline-flex items-center gap-1 shrink-0">
                          <Clock size={12} strokeWidth={1.5} />
                          Pending
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!removeConfirm}
        title="Remove friend?"
        message={`Remove ${removeConfirm?.friendName} from your friends? This will also remove shared expense links.`}
        confirmLabel="Remove"
        destructive
        onConfirm={handleConfirmRemove}
        onCancel={() => setRemoveConfirm(null)}
      />
    </div>
  );
};
