import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import {
  getFriendships,
  sendFriendRequest,
  updateFriendRequestStatus,
  deleteFriendship,
  blockUser,
  getFriendInvites,
  createFriendInvite,
  revokeFriendInvite,
} from '../services/db';

const FriendContext = createContext({});

export const FriendProvider = ({ children }) => {
  const { user } = useAuth();
  const [friendships, setFriendships] = useState([]);
  const [friendInvites, setFriendInvites] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadFriendships = useCallback(async () => {
    if (!user) {
      setFriendships([]);
      setFriendInvites([]);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const [data, invitesData] = await Promise.all([
        getFriendships(),
        getFriendInvites().catch(() => []),
      ]);
      setFriendships(data || []);
      setFriendInvites(invitesData || []);
    } catch (err) {
      console.error('Failed to load friendships:', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    let isMounted = true;
    if (user) {
      Promise.all([getFriendships(), getFriendInvites().catch(() => [])])
        .then(([data, invitesData]) => {
          if (isMounted) {
            setFriendships(data || []);
            setFriendInvites(invitesData || []);
          }
        })
        .catch((err) => console.error('Failed to load friendships:', err))
        .finally(() => {
          if (isMounted) setLoading(false);
        });
    } else {
      setTimeout(() => {
        if (isMounted) {
          setFriendships([]);
          setFriendInvites([]);
          setLoading(false);
        }
      }, 0);
    }
    return () => {
      isMounted = false;
    };
  }, [user]);

  const friends = friendships
    .filter((f) => f.status === 'accepted')
    .map((f) => {
      const profile = f.requester_id === user?.id ? f.addressee : f.requester;
      return { ...profile, friendshipId: f.id };
    });

  const incomingRequests = friendships.filter((f) => f.status === 'pending' && f.addressee_id === user?.id);
  const outgoingRequests = friendships.filter((f) => f.status === 'pending' && f.requester_id === user?.id);
  const blockedRelationships = friendships.filter((f) => f.status === 'blocked');

  const sendRequest = async (targetUserId) => {
    const newRequest = await sendFriendRequest(targetUserId);
    await loadFriendships();
    return newRequest;
  };

  const acceptRequest = async (friendshipId) => {
    await updateFriendRequestStatus(friendshipId, 'accepted');
    await loadFriendships();
  };

  const rejectRequest = async (friendshipId) => {
    await updateFriendRequestStatus(friendshipId, 'rejected');
    await loadFriendships();
  };

  const cancelRequest = async (friendshipId) => {
    await deleteFriendship(friendshipId);
    await loadFriendships();
  };

  const removeFriend = async (friendshipId) => {
    await deleteFriendship(friendshipId);
    await loadFriendships();
  };

  const blockFriend = async (targetUserId) => {
    await blockUser(targetUserId);
    await loadFriendships();
  };

  const createInvite = async (payload) => {
    const res = await createFriendInvite(payload);
    await loadFriendships();
    return res;
  };

  const revokeInvite = async (inviteId) => {
    await revokeFriendInvite(inviteId);
    await loadFriendships();
  };

  return (
    <FriendContext.Provider
      value={{
        friendships,
        friends,
        incomingRequests,
        outgoingRequests,
        blockedRelationships,
        friendInvites,
        loading,
        sendRequest,
        acceptRequest,
        rejectRequest,
        cancelRequest,
        removeFriend,
        blockFriend,
        createInvite,
        revokeInvite,
        refresh: loadFriendships,
      }}
    >
      {children}
    </FriendContext.Provider>
  );
};

export const useFriends = () => useContext(FriendContext);
