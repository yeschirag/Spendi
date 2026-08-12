import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Search, UserPlus, Check, X, Trash2, Clock, Users } from 'lucide-react';
import { useFriends } from '../context/FriendContext';
import { useAppContext } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { searchUsers } from '../services/db';
import { EmptyState } from '../components/shared/EmptyState';

export const FriendsPage = () => {
  const navigate = useNavigate();
  const { friends, incomingRequests, outgoingRequests, loading, sendRequest, acceptRequest, rejectRequest, removeFriend } = useFriends();
  const { balances } = useAppContext();
  const { user: currentUser } = useAuth();
  
  const [activeTab, setActiveTab] = useState('friends'); // 'friends', 'add', 'requests'
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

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
    }, 500);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery]);

  const handleSendRequest = async (userId) => {
    try {
      await sendRequest(userId);
      setSearchResults(prev => prev.filter(u => u.id !== userId));
    } catch (err) {
      console.error(err);
      alert("Failed to send request.");
    }
  };

  return (
    <div className="flex-1 min-w-0 p-6 md:p-16 flex flex-col max-w-7xl mx-auto w-full bg-transparent min-h-screen animate-fade-in pb-32 md:pb-16">
      
      <button 
        onClick={() => navigate('/dashboard')}
        className="hidden md:flex items-center gap-2 button-quiet mb-12 text-sm font-semibold uppercase tracking-widest w-fit"
      >
        <ArrowLeft size={16} />
        Back
      </button>

      <div className="mb-12 hidden md:block">
        <div className="section-kicker">Friends</div>
        <h1 className="section-title text-6xl md:text-8xl text-[var(--color-text-primary)] font-normal tracking-tight">
          Network.
        </h1>
        <p className="section-copy mt-4 text-lg">Manage your friends and connections.</p>
      </div>
      
      {/* Tabs Header */}
      <div className="flex panel-soft mb-8 overflow-x-auto hide-scrollbar shrink-0 p-1">
        <button
          onClick={() => setActiveTab('friends')}
          className={`relative px-6 py-3 text-sm font-semibold tracking-wide uppercase transition-colors rounded-full ${
            activeTab === 'friends' ? 'bg-[rgba(217,91,138,0.14)] text-[var(--color-text-primary)]' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
          }`}
        >
          My Friends
          {friends.length > 0 && (
            <span className="ml-2 bg-[var(--color-text-primary)] text-[var(--color-bg)] text-xs px-2 py-0.5 rounded-full font-bold">
              {friends.length}
            </span>
          )}
          {activeTab === 'friends' && (
            <div className="absolute bottom-0 left-0 right-0 h-[1px] bg-[var(--color-accent)]"></div>
          )}
        </button>

        <button
          onClick={() => setActiveTab('add')}
          className={`relative px-6 py-3 text-sm font-semibold tracking-wide uppercase transition-colors rounded-full ${
            activeTab === 'add' ? 'bg-[rgba(217,91,138,0.14)] text-[var(--color-text-primary)]' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
          }`}
        >
          Add Friend
          {activeTab === 'add' && (
            <div className="absolute bottom-0 left-0 right-0 h-[1px] bg-[var(--color-accent)]"></div>
          )}
        </button>

        <button
          onClick={() => setActiveTab('requests')}
          className={`relative px-6 py-3 text-sm font-semibold tracking-wide uppercase transition-colors rounded-full ${
            activeTab === 'requests' ? 'bg-[rgba(217,91,138,0.14)] text-[var(--color-text-primary)]' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
          }`}
        >
          Requests
          {incomingRequests.length > 0 && (
            <span className="ml-2 bg-[var(--color-text-primary)] text-[var(--color-bg)] text-xs px-2 py-0.5 rounded-full font-bold">
              {incomingRequests.length}
            </span>
          )}
          {activeTab === 'requests' && (
            <div className="absolute bottom-0 left-0 right-0 h-[1px] bg-[var(--color-accent)]"></div>
          )}
        </button>
      </div>

      <div className="flex-1">
        {/* TAB: MY FRIENDS */}
        {activeTab === 'friends' && (
          <div className="flex flex-col gap-4 animate-fade-in">
            {loading ? (
              <p className="text-white/50">Loading...</p>
            ) : friends.length === 0 ? (
              <EmptyState
                icon={Users}
                headline="Add Your First Friend"
                message="Start tracking shared expenses with friends. Search for their email or name to get connected."
                primaryCTA="Search Friends"
                primaryAction={() => setActiveTab('add')}
                secondaryCTA="Learn More"
                secondaryAction={() => navigate('/dashboard')}
              />
            ) : (
              friends.map(friend => {
                const friendName = friend.display_name || friend.full_name;
                const owesYou = balances?.owesYou?.find(b => b.name === friendName)?.amount || 0;
                const youOwe = balances?.youOwe?.find(b => b.name === friendName)?.amount || 0;
                const isSettled = owesYou === 0 && youOwe === 0;

                return (
                  <div key={friend.friendshipId} onClick={() => navigate(`/friend/${friend.id}`)} className="flex items-center justify-between p-6 panel hover:-translate-y-[1px] transition-all group cursor-pointer">
                    <div className="flex items-center gap-5 flex-1 min-w-0">
                      <div className="w-12 h-12 rounded-full panel-soft border border-[var(--color-border)] flex items-center justify-center overflow-hidden shrink-0">
                        {friend.avatar_url ? (
                          <img src={friend.avatar_url} alt={friend.full_name} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-xl text-[var(--color-text-primary)] font-medium">
                            {(friend.display_name || friend.full_name || friend.email).charAt(0).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="text-lg text-[var(--color-text-primary)] font-medium block truncate">{friendName}</span>
                        <div className="flex items-center gap-3 mt-1 flex-wrap">
                          {isSettled ? (
                            <span className="text-xs text-[var(--color-success)] uppercase tracking-widest font-medium shrink-0">✓ Settled</span>
                          ) : youOwe > 0 ? (
                            <span className="text-xs text-[var(--color-destructive)] font-semibold uppercase tracking-widest shrink-0">You owe ₹{youOwe.toFixed(2)}</span>
                          ) : (
                            <span className="text-xs text-[var(--color-success)] font-semibold uppercase tracking-widest shrink-0">Owes you ₹{owesYou.toFixed(2)}</span>
                          )}
                        </div>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-2">
                      {!isSettled && (
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/friend/${friend.id}`);
                          }}
                          className={`px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-colors shrink-0 ${youOwe > 0 ? 'bg-[rgba(242,109,143,0.12)] text-[var(--color-destructive)] hover:bg-[rgba(242,109,143,0.18)]' : 'bg-[rgba(46,201,184,0.12)] text-[var(--color-success)] hover:bg-[rgba(46,201,184,0.18)]'}`}
                          title="Settle Balance"
                        >
                          Settle
                        </button>
                      )}
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          if(window.confirm(`Remove ${friendName} from friends?`)) {
                            removeFriend(friend.friendshipId);
                          }
                        }}
                        className="p-3 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-white/5 rounded-full transition-colors"
                        title="Remove Friend"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB: ADD FRIENDS */}
        {activeTab === 'add' && (
          <div className="flex flex-col gap-8 animate-fade-in">
              <div className="relative group">
              <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] group-focus-within:text-[var(--color-text-primary)] transition-colors" size={20} />
              <input 
                type="text" 
                placeholder="Search by email or name..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="field w-full py-5 pl-16 pr-6 text-lg"
                autoFocus
              />
            </div>

            <div className="flex flex-col gap-4">
              {searching ? (
                <p className="text-white/50 text-center py-8">Searching...</p>
              ) : searchQuery.length >= 2 && searchResults.length === 0 ? (
                <p className="text-white/50 text-center py-8">No users found.</p>
              ) : (
                searchResults.filter(u => !currentUser || u.id !== currentUser.id).map(user => {
                  const isFriend = friends.some(f => f.id === user.id);
                  const hasOutgoing = outgoingRequests.some(r => r.addressee_id === user.id);
                  const hasIncoming = incomingRequests.some(r => r.requester_id === user.id);

                  return (
                  <div key={user.id} className="flex items-center justify-between p-6 bg-brand-graphite/20 border border-border rounded-2xl gap-4">
                    <div className="flex items-center gap-4 md:gap-5 flex-1 min-w-0">
                      <div className="w-12 h-12 rounded-full bg-brand-graphite/30 border border-border flex items-center justify-center overflow-hidden shrink-0">
                        {user.avatar_url ? (
                          <img src={user.avatar_url} alt={user.full_name} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-xl text-white font-medium" style={{ fontFamily: "var(--font-display)" }}>
                            {(user.display_name || user.full_name || user.email).charAt(0).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="text-lg text-white font-medium block truncate">{user.display_name || user.full_name}</span>
                        <span className="text-sm text-white/40 block font-light truncate">{user.email}</span>
                      </div>
                    </div>
                    
                    {isFriend ? (
                      <button disabled className="px-6 py-2.5 bg-brand-graphite/30 text-white/50 rounded-full text-sm font-medium cursor-not-allowed flex items-center gap-2">
                        <Check size={16} />
                        Friends
                      </button>
                    ) : hasOutgoing ? (
                      <button disabled className="px-6 py-2.5 bg-brand-graphite/30 text-white/50 rounded-full text-sm font-medium cursor-not-allowed flex items-center gap-2">
                        <Clock size={16} />
                        Request Sent
                      </button>
                    ) : hasIncoming ? (
                      <button 
                        onClick={() => {
                          const req = incomingRequests.find(r => r.requester_id === user.id);
                          if(req) acceptRequest(req.id);
                        }}
                        className="px-6 py-2.5 bg-brand-porcelain text-brand-black rounded-full text-sm font-medium hover:scale-[1.02] transition-transform flex items-center gap-2 shadow-[0_0_20px_rgba(255,255,255,0.1)]"
                      >
                        <Check size={16} />
                        Accept
                      </button>
                    ) : (
                      <button 
                        onClick={() => handleSendRequest(user.id)}
                        className="px-6 py-2.5 bg-brand-porcelain text-brand-black rounded-full text-sm font-medium hover:scale-[1.02] transition-transform flex items-center gap-2 shadow-[0_0_20px_rgba(255,255,255,0.1)]"
                      >
                        <UserPlus size={16} />
                        Add
                      </button>
                    )}
                  </div>
                )})
              )}
            </div>
          </div>
        )}

        {/* TAB: REQUESTS */}
        {activeTab === 'requests' && (
          <div className="flex flex-col gap-12 animate-fade-in">
            
            {/* Incoming */}
            <div>
              <h3 className="text-sm font-light text-white/40 uppercase tracking-widest mb-6" style={{ fontFamily: "var(--font-body)" }}>Incoming Requests ({incomingRequests.length})</h3>
              <div className="flex flex-col gap-4">
                {incomingRequests.length === 0 ? (
                  <p className="text-white/30 text-sm font-light italic">No pending incoming requests.</p>
                ) : (
                  incomingRequests.map(req => {
                    const profile = req.requester;
                    return (
                      <div key={req.id} className="flex items-center justify-between p-6 bg-brand-graphite/20 border border-border rounded-2xl gap-4">
                        <div className="flex items-center gap-4 md:gap-5 flex-1 min-w-0">
                          <div className="w-12 h-12 rounded-full bg-brand-graphite/30 border border-border flex items-center justify-center overflow-hidden shrink-0">
                            {profile?.avatar_url ? (
                              <img src={profile.avatar_url} alt={profile.full_name} className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-xl text-white font-medium" style={{ fontFamily: "var(--font-display)" }}>
                                {(profile?.display_name || profile?.full_name || profile?.email || '?').charAt(0).toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <span className="text-lg text-white font-medium block truncate">{profile?.display_name || profile?.full_name}</span>
                            <span className="text-sm text-white/40 block font-light truncate">{profile?.email}</span>
                          </div>
                        </div>
                        
                        <div className="flex items-center gap-2">
                          <button 
                            onClick={() => acceptRequest(req.id)}
                            className="p-3 bg-brand-porcelain text-brand-black rounded-full hover:scale-105 transition-transform"
                            title="Accept"
                          >
                            <Check size={18} />
                          </button>
                          <button 
                            onClick={() => rejectRequest(req.id)}
                            className="p-3 bg-brand-graphite/30 text-white hover:bg-brand-graphite/50 rounded-full transition-colors border border-border"
                            title="Decline"
                          >
                            <X size={18} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Outgoing */}
            <div>
              <h3 className="text-sm font-light text-white/40 uppercase tracking-widest mb-6" style={{ fontFamily: "var(--font-body)" }}>Sent Requests ({outgoingRequests.length})</h3>
              <div className="flex flex-col gap-4">
                {outgoingRequests.length === 0 ? (
                  <p className="text-white/30 text-sm font-light italic">No pending outgoing requests.</p>
                ) : (
                  outgoingRequests.map(req => {
                    const profile = req.addressee;
                    return (
                      <div key={req.id} className="flex items-center justify-between p-4 bg-transparent border border-border/40 rounded-2xl opacity-70 gap-4">
                        <div className="flex items-center gap-4 flex-1 min-w-0">
                          <div className="w-10 h-10 rounded-full bg-brand-graphite/20 border border-border flex items-center justify-center overflow-hidden shrink-0">
                            {profile?.avatar_url ? (
                              <img src={profile.avatar_url} alt={profile.full_name} className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-lg text-white font-medium" style={{ fontFamily: "var(--font-display)" }}>
                                {(profile?.display_name || profile?.full_name || profile?.email || '?').charAt(0).toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <span className="text-white font-medium block truncate">{profile?.display_name || profile?.full_name}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 text-white/30 text-sm">
                          <Clock size={14} />
                          Pending
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

          </div>
        )}

      </div>
    </div>
  );
};
