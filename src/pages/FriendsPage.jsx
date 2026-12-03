import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAppContext } from '../context/AppContext';
import { lookupContactForFriend, classifyContactInput } from '../services/db';
import { EmptyState } from '../components/shared/EmptyState';
import { useToast } from '../components/ui/toast-context';
import { useFriends } from '../context/FriendContext';
import { SkeletonGroup } from '../components/ui/Skeleton';
import {
  ArrowLeft,
  Search,
  UserPlus,
  Check,
  X,
  Trash2,
  Clock,
  Users,
  UserCheck,
  Link2,
  Copy,
  Mail,
  MessageSquare,
  ShieldBan,
  ShieldCheck,
} from 'lucide-react';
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
  const {
    friends = [],
    incomingRequests = [],
    outgoingRequests = [],
    blockedRelationships = [],
    friendInvites = [],
    loading,
    sendRequest,
    acceptRequest,
    rejectRequest,
    cancelRequest,
    removeFriend,
    blockFriend,
    createInvite,
    revokeInvite,
  } = useFriends() || {};
  const { balances, user: currentUser, refreshData } = useAppContext() || {};
  const toast = useToast();

  const tabFromUrl = searchParams.get('tab');
  const activeTab = tabFromUrl === 'add' || tabFromUrl === 'requests' ? tabFromUrl : 'friends';

  const [contactInput, setContactInput] = useState('');
  const [lookupState, setLookupState] = useState({ status: 'idle', results: [], reason: null });
  const [searching, setSearching] = useState(false);

  const [inviteName, setInviteName] = useState('');
  const [inviteContact, setInviteContact] = useState('');
  const [creatingInvite, setCreatingInvite] = useState(false);

  const [removeConfirm, setRemoveConfirm] = useState(null);
  const [blockConfirm, setBlockConfirm] = useState(null);

  const changeTab = (tabKey) => {
    if (tabKey === 'friends') {
      setSearchParams({});
    } else {
      setSearchParams({ tab: tabKey });
    }
  };

  const handleContactLookup = async (e) => {
    e?.preventDefault?.();
    const raw = contactInput.trim();
    if (!raw) return;

    const classification = classifyContactInput(raw);
    if (classification.type === 'empty' || classification.type === 'invalid_name_only') {
      setLookupState({
        status: 'invalid',
        results: [],
        reason: 'Enter an exact email address, phone number (7+ digits), or @username.',
      });
      return;
    }

    setSearching(true);
    try {
      const results = await lookupContactForFriend(raw);
      const matches = (Array.isArray(results) ? results : []).filter((u) => !currentUser || u.id !== currentUser.id);
      setLookupState({
        status: matches.length > 0 ? 'found' : 'not_found',
        results: matches,
        reason: null,
      });

      if (matches.length === 0) {
        if (classification.type === 'email' || classification.type === 'phone') {
          setInviteContact(raw);
        }
      }
    } catch (err) {
      console.error(err);
      toast.error(err.message || 'Lookup failed');
    } finally {
      setSearching(false);
    }
  };

  const handleSendRequest = async (userId) => {
    try {
      await sendRequest(userId);
      setLookupState((prev) => ({
        ...prev,
        results: prev.results.filter((u) => u.id !== userId),
      }));
      toast.success('Friend request sent');
    } catch (err) {
      toast.error(err?.message || 'Failed to send request');
    }
  };

  const handleCreateInvite = async (e) => {
    e.preventDefault();
    setCreatingInvite(true);
    try {
      const trimmed = inviteContact.trim();
      const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
      const cleanDigits = trimmed.replace(/\D/g, '');
      const isPhone = !isEmail && cleanDigits.length >= 7;

      const invite = await createInvite({
        recipientName: inviteName.trim() || null,
        recipientEmail: isEmail ? trimmed : null,
        recipientPhone: isPhone ? trimmed : null,
      });
      setInviteName('');
      setInviteContact('');
      const shareUrl = `${window.location.origin}/invite/friend/${invite.token}`;
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl).catch(() => {});
        toast.success('Invite created and link copied');
      } else {
        toast.success('Invite link created');
      }
    } catch (err) {
      toast.error(err?.message || 'Could not create invite');
    } finally {
      setCreatingInvite(false);
    }
  };

  const copyInviteUrl = async (token) => {
    const url = `${window.location.origin}/invite/friend/${token}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Invite link copied');
    } catch {
      toast.info(url);
    }
  };

  const handleConfirmRemove = async () => {
    if (!removeConfirm) return;
    await removeFriend(removeConfirm.friendshipId);
    await refreshData?.();
    toast.success('Friend removed');
    setRemoveConfirm(null);
  };

  const handleConfirmBlock = async () => {
    if (!blockConfirm) return;
    try {
      await blockFriend(blockConfirm.userId);
      await refreshData?.();
      toast.success(`${blockConfirm.friendName} blocked`);
    } catch (err) {
      toast.error(err?.message || 'Could not block user');
    } finally {
      setBlockConfirm(null);
    }
  };

  const tabs = [
    { key: 'friends', label: 'My friends', count: friends.length },
    { key: 'add', label: 'Add friend', count: 0 },
    { key: 'requests', label: 'Requests', count: incomingRequests.length + outgoingRequests.length },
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
            <p className="section-copy text-sm mt-1">
              Connect privately by exact contact details or a personal invite link.
            </p>
          </div>

          <button
            type="button"
            onClick={() => changeTab('add')}
            className="button-primary self-start sm:self-auto"
          >
            <UserPlus size={16} strokeWidth={1.5} />
            <span>Add friend</span>
          </button>
        </div>

        {/* Segmented tabs */}
        <div className="segmented-track inline-flex w-full sm:w-auto overflow-x-auto scrollbar-none">
          {tabs.map((t) => {
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => changeTab(t.key)}
                className={`relative flex-1 sm:flex-none px-4 py-2 text-sm font-medium rounded-[var(--radius-pill)] whitespace-nowrap transition-colors ${
                  active ? 'text-[var(--color-text-primary)]' : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="friends-tab-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="segmented-pill"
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
                message="Enter an email, phone number, @username, or send a private invite link."
                primaryCTA="Add friend"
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
                      className="flex items-center justify-between gap-3 p-4 hover:bg-[var(--color-neutral-bg)] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => navigate(`/friend/${friend.id}`)}
                        className="flex items-center gap-3.5 min-w-0 flex-1 text-left"
                      >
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
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isSettled && (
                          <button
                            type="button"
                            onClick={() => navigate(`/friend/${friend.id}`)}
                            className="button-secondary text-xs px-3 py-1.5"
                          >
                            Settle
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setBlockConfirm({ userId: friend.id, friendName })}
                          className="icon-btn text-[var(--color-text-muted)] hover:text-[var(--color-warning)] hover:bg-[var(--color-warning-muted)]"
                          aria-label={`Block ${friendName}`}
                          title="Block user"
                        >
                          <ShieldBan size={16} strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRemoveConfirm({ friendshipId: friend.friendshipId, friendName })}
                          className="icon-btn text-[var(--color-text-muted)] hover:text-[var(--color-negative)] hover:bg-[var(--color-negative-muted)]"
                          aria-label={`Remove ${friendName}`}
                          title="Remove friend"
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

        {/* ADD FRIEND (PRIVACY-FIRST EXACT CONTACT OR INVITE LINK) */}
        {activeTab === 'add' && (
          <div className="space-y-6">
            <section className="panel p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="section-title text-lg">Find by email, phone, or @username</h2>
                <p className="section-copy text-xs mt-1">
                  Profiles are private. You can only look up people whose exact email, phone number, or handle you already know.
                </p>
              </div>

              <form onSubmit={handleContactLookup} className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search size={16} strokeWidth={1.5} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
                  <input
                    type="text"
                    name="contactLookup"
                    autoComplete="off"
                    aria-label="Exact email, phone number, or @username"
                    placeholder="name@example.com, +91 98765 43210, or @handle"
                    value={contactInput}
                    onChange={(e) => {
                      setContactInput(e.target.value);
                      if (lookupState.status !== 'idle') setLookupState({ status: 'idle', results: [], reason: null });
                    }}
                    className="field pl-10 text-base sm:text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searching || !contactInput.trim()}
                  className="button-primary px-5 shrink-0 disabled:opacity-50"
                >
                  {searching ? 'Checking…' : 'Find person'}
                </button>
              </form>

              {lookupState.status === 'invalid' && (
                <div className="panel-soft p-3.5 text-xs text-[var(--color-text-secondary)]">
                  {lookupState.reason}
                </div>
              )}

              {searching ? (
                <SkeletonGroup count={1} variant="row" gap="12px" />
              ) : lookupState.status === 'found' && lookupState.results.length > 0 ? (
                <div className="divide-y divide-[var(--color-border)] panel overflow-hidden">
                  {lookupState.results.map((person) => {
                    const isFriend = friends.some((f) => f.id === person.id);
                    const hasOutgoing = outgoingRequests.some((r) => r.addressee_id === person.id);
                    const hasIncoming = incomingRequests.some((r) => r.requester_id === person.id);
                    const personName = person.display_name || person.full_name || person.username || 'User';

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
                            {person.username && (
                              <div className="text-xs text-[var(--color-text-muted)] truncate">@{person.username}</div>
                            )}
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
                            onClick={async () => {
                              const req = incomingRequests.find((r) => r.requester_id === person.id);
                              if (req) {
                                await acceptRequest(req.id);
                                await refreshData?.();
                              }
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
                            <span>Send request</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : lookupState.status === 'not_found' ? (
                <div className="panel-soft p-4 text-sm text-[var(--color-text-secondary)]">
                  No account matched that contact yet. Generate a one-time invite link below and send it directly to them.
                </div>
              ) : null}
            </section>

            {/* Invite via private link */}
            <section className="panel p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="section-title text-lg">Send a personal invite link</h2>
                <p className="section-copy text-xs mt-1">
                  Anyone you share this link with can join Spendi (or sign in) and connect as your friend in one tap.
                </p>
              </div>

              <form onSubmit={handleCreateInvite} className="grid grid-cols-1 sm:grid-cols-[1fr_1.2fr_auto] gap-2.5">
                <input
                  type="text"
                  aria-label="Friend name (optional)"
                  placeholder="Friend name (optional)"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  className="field text-base sm:text-sm"
                />
                <input
                  type="text"
                  aria-label="Email or phone (optional)"
                  placeholder="Email or phone (optional)"
                  value={inviteContact}
                  onChange={(e) => setInviteContact(e.target.value)}
                  className="field text-base sm:text-sm"
                />
                <button
                  type="submit"
                  disabled={creatingInvite}
                  className="button-secondary px-4 shrink-0"
                >
                  <Link2 size={15} strokeWidth={1.5} />
                  <span>{creatingInvite ? 'Creating…' : 'Create invite'}</span>
                </button>
              </form>

              {friendInvites.filter((inv) => inv.status === 'pending').length > 0 && (
                <div className="divide-y divide-[var(--color-border)] border border-[var(--color-border)] rounded-[var(--radius-md)] overflow-hidden">
                  {friendInvites
                    .filter((inv) => inv.status === 'pending')
                    .map((inv) => {
                      const url = `${window.location.origin}/invite/friend/${inv.token}`;
                      const shareText = encodeURIComponent(`Join me on Spendi to split expenses: ${url}`);
                      return (
                        <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-[var(--color-surface-elevated)]">
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium text-[var(--color-text-primary)] truncate">
                              {inv.recipient_name || inv.recipient_email || inv.recipient_phone || 'Personal invite link'}
                            </div>
                            <div className="text-xs text-[var(--color-text-muted)] truncate mt-0.5">
                              {inv.recipient_email || inv.recipient_phone || url}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => copyInviteUrl(inv.token)}
                              className="button-secondary text-xs px-2.5 py-1.5"
                            >
                              <Copy size={13} strokeWidth={1.5} />
                              <span>Copy</span>
                            </button>
                            {inv.recipient_email && (
                              <a
                                href={`mailto:${encodeURIComponent(inv.recipient_email)}?subject=${encodeURIComponent('Split expenses with me on Spendi')}&body=${shareText}`}
                                className="icon-btn border border-[var(--color-border-strong)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                                aria-label="Send invite by email"
                                title="Send email"
                              >
                                <Mail size={15} strokeWidth={1.5} />
                              </a>
                            )}
                            {inv.recipient_phone && (
                              <a
                                href={`https://wa.me/${inv.recipient_phone.replace(/\D/g, '')}?text=${shareText}`}
                                target="_blank"
                                rel="noreferrer"
                                className="icon-btn border border-[var(--color-border-strong)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                                aria-label="Share on WhatsApp"
                                title="Share on WhatsApp"
                              >
                                <MessageSquare size={15} strokeWidth={1.5} />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={async () => {
                                await revokeInvite(inv.id);
                                toast.info('Invite revoked');
                              }}
                              className="icon-btn text-[var(--color-text-muted)] hover:text-[var(--color-negative)] hover:bg-[var(--color-negative-muted)]"
                              aria-label="Revoke invite"
                              title="Revoke invite"
                            >
                              <X size={15} strokeWidth={1.5} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </section>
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
                    const pName = p?.display_name || p?.full_name || p?.username || 'User';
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
                            {p?.username && (
                              <div className="text-xs text-[var(--color-text-muted)] truncate">@{p.username}</div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              await acceptRequest(req.id);
                              await refreshData?.();
                              toast.success('Friend request accepted');
                            }}
                            className="icon-btn button-primary"
                            aria-label="Accept request"
                          >
                            <Check size={16} strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await rejectRequest(req.id);
                              toast.info('Request declined');
                            }}
                            className="icon-btn button-secondary"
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
                    const pName = p?.display_name || p?.full_name || p?.username || 'User';
                    return (
                      <div key={req.id} className="flex items-center justify-between gap-4 p-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-full border border-[var(--color-border)] bg-[var(--color-surface-sunken)] flex items-center justify-center text-xs font-semibold shrink-0">
                            {pName.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[var(--color-text-primary)] truncate">{pName}</div>
                            {p?.username && (
                              <div className="text-xs text-[var(--color-text-muted)] truncate">@{p.username}</div>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="tag-neutral px-2.5 py-1 text-xs inline-flex items-center gap-1">
                            <Clock size={12} strokeWidth={1.5} />
                            Pending
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              await (cancelRequest || rejectRequest)(req.id);
                              toast.info('Request cancelled');
                            }}
                            className="button-quiet text-xs px-2.5 py-1"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {blockedRelationships.length > 0 && (
              <div className="space-y-3">
                <h2 className="text-sm font-medium text-[var(--color-text-secondary)]">
                  Blocked users ({blockedRelationships.length})
                </h2>
                <div className="divide-y divide-[var(--color-border)] panel overflow-hidden">
                  {blockedRelationships.map((rel) => {
                    const isRequester = currentUser && rel.requester_id === currentUser.id;
                    const p = isRequester ? rel.addressee : rel.requester;
                    const pName = p?.display_name || p?.full_name || p?.username || 'User';
                    const iBlocked = rel.blocked_by === currentUser?.id;
                    return (
                      <div key={rel.id} className="flex items-center justify-between gap-4 p-4">
                        <span className="text-sm text-[var(--color-text-primary)] truncate">{pName}</span>
                        {iBlocked && (
                          <button
                            type="button"
                            onClick={async () => {
                              await removeFriend(rel.id);
                              toast.info(`${pName} unblocked`);
                            }}
                            className="button-secondary text-xs px-3 py-1.5"
                          >
                            <ShieldCheck size={14} strokeWidth={1.5} />
                            <span>Unblock</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!removeConfirm}
        title="Remove friend?"
        message={`Remove ${removeConfirm?.friendName} from your friends? Existing expense history remains preserved.`}
        confirmLabel="Remove"
        destructive
        onConfirm={handleConfirmRemove}
        onCancel={() => setRemoveConfirm(null)}
      />

      <ConfirmDialog
        open={!!blockConfirm}
        title="Block user?"
        message={`Block ${blockConfirm?.friendName}? They will no longer be able to send friend requests or share expenses with you.`}
        confirmLabel="Block"
        destructive
        onConfirm={handleConfirmBlock}
        onCancel={() => setBlockConfirm(null)}
      />
    </div>
  );
};
