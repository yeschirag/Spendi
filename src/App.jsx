import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AppProvider, useAppContext } from './context/AppContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FriendProvider, useFriends } from './context/FriendContext';
import { Sidebar } from './components/layout/Sidebar';
import { BottomNav } from './components/layout/BottomNav';
import { Header } from './components/layout/Header';
import { ToastProvider } from './components/ui/Toast';
import { useToast } from './components/ui/toast-context';
import { SpendiLogo } from './components/ui/SpendiLogo';
import { Dashboard } from './components/dashboard/Dashboard';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { AddExpensePage } from './pages/AddExpensePage';
import { EditExpensePage } from './pages/EditExpensePage';
import { FriendsPage } from './pages/FriendsPage';
import { FriendDetailsPage } from './pages/FriendDetailsPage';
import { ProfilePage } from './pages/ProfilePage';
import { HistoryPage } from './pages/HistoryPage';
import { GroupsPage } from './pages/GroupsPage';
import { GroupDetailsPage } from './pages/GroupDetailsPage';
import { AppTour } from './components/shared/AppTour';
import {
  getGroupInvitePreview,
  joinGroup,
  getFriendInvitePreview,
  acceptFriendInvite,
} from './services/db';
import './index.css';

const JoinGroupRoute = () => {
  const { token } = useParams();
  const navigate = useNavigate();
  const { refreshData } = useAppContext();
  const toast = useToast();
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    let active = true;
    const loadPreview = async () => {
      try {
        const info = await getGroupInvitePreview(token);
        if (!active) return;
        if (!info) {
          setError('This group invite link is invalid or has expired.');
        } else {
          setPreview(info);
        }
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    };
    loadPreview();
    return () => { active = false; };
  }, [token]);

  const handleJoin = async () => {
    setJoining(true);
    try {
      const groupId = await joinGroup(token);
      await refreshData?.();
      toast.success(preview?.groupName ? `Joined ${preview.groupName}` : 'Joined group');
      navigate(`/group/${groupId}`, { replace: true });
    } catch (err) {
      setError(err.message);
      setJoining(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-[var(--color-bg)] flex flex-col items-center justify-center gap-4 px-6">
        <SpendiLogo to={null} size="md" />
        <p className="text-sm text-[var(--color-text-secondary)]">Checking group invite…</p>
      </div>
    );
  }

  if (error || !preview) {
    return (
      <div className="min-h-[100dvh] bg-[var(--color-bg)] flex flex-col items-center justify-center text-[var(--color-text-primary)] p-6 text-center">
        <div className="panel-strong max-w-md w-full p-6 sm:p-8 space-y-4">
          <h1 className="section-title text-2xl text-[var(--color-destructive)]">Could not join group</h1>
          <p className="section-copy text-sm">{error || 'This invite link is no longer active.'}</p>
          <button type="button" onClick={() => navigate('/groups')} className="button-primary w-full">
            Go to groups
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[var(--color-bg)] flex flex-col items-center justify-center text-[var(--color-text-primary)] p-6">
      <div className="panel-strong max-w-md w-full p-6 sm:p-8 space-y-5 text-center">
        <div className="flex justify-center">
          <SpendiLogo to={null} size="md" />
        </div>
        <div className="space-y-1.5">
          <div className="section-label">Group invite</div>
          <h1 className="section-title text-2xl">{preview.groupName}</h1>
          {preview.description && (
            <p className="section-copy text-sm">{preview.description}</p>
          )}
          <p className="text-xs text-[var(--color-text-muted)]">
            {preview.memberCount} {preview.memberCount === 1 ? 'member' : 'members'} in ledger
          </p>
        </div>

        <div className="space-y-2.5 pt-1">
          {preview.alreadyMember ? (
            <button
              type="button"
              onClick={() => navigate(`/group/${preview.groupId}`, { replace: true })}
              className="button-primary w-full"
            >
              Open group
            </button>
          ) : (
            <button
              type="button"
              disabled={joining}
              onClick={handleJoin}
              className="button-primary w-full"
            >
              {joining ? 'Joining…' : 'Join group'}
            </button>
          )}
          <button type="button" onClick={() => navigate('/groups')} className="button-secondary w-full">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};

const JoinFriendRoute = () => {
  const { token } = useParams();
  const navigate = useNavigate();
  const { refresh } = useFriends() || {};
  const { refreshData } = useAppContext() || {};
  const toast = useToast();
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    let active = true;
    const loadPreview = async () => {
      try {
        const info = await getFriendInvitePreview(token);
        if (!active) return;
        if (!info) {
          setError('This friend invite link has expired or already been used.');
        } else {
          setPreview(info);
        }
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    };
    loadPreview();
    return () => { active = false; };
  }, [token]);

  const handleAccept = async () => {
    setAccepting(true);
    try {
      const result = await acceptFriendInvite(token);
      await Promise.all([refresh?.(), refreshData?.()]);
      toast.success(result?.inviterName ? `Connected with ${result.inviterName}` : 'Friend added');
      navigate('/friends', { replace: true });
    } catch (err) {
      setError(err.message);
      setAccepting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-[var(--color-bg)] flex flex-col items-center justify-center gap-4 px-6">
        <SpendiLogo to={null} size="md" />
        <p className="text-sm text-[var(--color-text-secondary)]">Checking friend invite…</p>
      </div>
    );
  }

  if (error || !preview) {
    return (
      <div className="min-h-[100dvh] bg-[var(--color-bg)] flex flex-col items-center justify-center text-[var(--color-text-primary)] p-6 text-center">
        <div className="panel-strong max-w-md w-full p-6 sm:p-8 space-y-4">
          <h1 className="section-title text-2xl text-[var(--color-destructive)]">Invite unavailable</h1>
          <p className="section-copy text-sm">{error || 'This invite link is no longer valid.'}</p>
          <button type="button" onClick={() => navigate('/friends')} className="button-primary w-full">
            Go to friends
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[var(--color-bg)] flex flex-col items-center justify-center text-[var(--color-text-primary)] p-6">
      <div className="panel-strong max-w-md w-full p-6 sm:p-8 space-y-5 text-center">
        <div className="flex justify-center">
          <SpendiLogo to={null} size="md" />
        </div>
        <div className="space-y-1.5">
          <div className="section-label">Friend invite</div>
          <h1 className="section-title text-2xl">{preview.inviterName} wants to split expenses</h1>
          {preview.inviterUsername && (
            <p className="text-xs text-[var(--color-text-muted)]">@{preview.inviterUsername}</p>
          )}
          <p className="section-copy text-sm">
            Accepting connects your ledgers so you can split bills and settle up directly.
          </p>
        </div>

        <div className="space-y-2.5 pt-1">
          {preview.isSelf ? (
            <button type="button" onClick={() => navigate('/friends')} className="button-primary w-full">
              This is your invite link
            </button>
          ) : (
            <button
              type="button"
              disabled={accepting}
              onClick={handleAccept}
              className="button-primary w-full"
            >
              {accepting ? 'Connecting…' : 'Accept and add friend'}
            </button>
          )}
          <button type="button" onClick={() => navigate('/friends')} className="button-secondary w-full">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};

const NotFoundPage = () => (
  <div className="min-h-[100dvh] bg-[var(--color-bg)] flex flex-col items-center justify-center p-6 text-center text-[var(--color-text-primary)]">
    <div className="panel-strong max-w-md w-full p-6 sm:p-8 space-y-4">
      <div className="section-label">404</div>
      <h1 className="section-title text-2xl">Page not found</h1>
      <p className="section-copy text-sm">That route does not exist or may have moved.</p>
      <div className="flex gap-2.5 pt-1">
        <Link to="/dashboard" className="button-primary flex-1">
          Dashboard
        </Link>
        <Link to="/" className="button-secondary flex-1">
          Home
        </Link>
      </div>
    </div>
  </div>
);

function MainLayout({ children }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const { loadingData } = useAppContext();

  const toggleSidebar = () => setIsSidebarOpen((prev) => !prev);
  const closeSidebar = () => setIsSidebarOpen(false);

  if (loadingData) {
    return (
      <div className="min-h-[100dvh] bg-[var(--color-bg)] flex flex-col items-center justify-center gap-4 px-6">
        <SpendiLogo to={null} size="lg" />
        <div className="w-40 h-1 bg-[var(--color-surface-sunken)] rounded-full overflow-hidden">
          <div className="h-full bg-[var(--color-accent)] w-1/2 animate-progress-slide" />
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell flex min-h-[100dvh] bg-[var(--color-bg)] text-[var(--color-text-primary)] font-body relative">
      <AppTour />
      <Sidebar isOpen={isSidebarOpen} onClose={closeSidebar} />
      <main id="main-content" className="app-shell flex-1 flex flex-col min-w-0 min-h-[100dvh] pb-28 md:pb-12">
        <Header onToggleMenu={toggleSidebar} />
        <div className="flex-1 flex flex-col min-w-0">{children}</div>
      </main>
      <BottomNav />
    </div>
  );
}

const ProtectedRoute = ({ children }) => {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/auth" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }

  return children;
};

function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <FriendProvider>
          <AppProvider>
            <ToastProvider>
              <BrowserRouter>
                <Routes>
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/auth" element={<AuthPage />} />
                  <Route path="/join/:token" element={<ProtectedRoute><JoinGroupRoute /></ProtectedRoute>} />
                  <Route path="/invite/friend/:token" element={<ProtectedRoute><JoinFriendRoute /></ProtectedRoute>} />
                  <Route path="/settlements" element={<Navigate to="/history?tab=settlements" replace />} />
                  <Route path="/dashboard" element={<ProtectedRoute><MainLayout><Dashboard /></MainLayout></ProtectedRoute>} />
                  <Route path="/add-expense" element={<ProtectedRoute><MainLayout><AddExpensePage /></MainLayout></ProtectedRoute>} />
                  <Route path="/edit-expense/:id" element={<ProtectedRoute><MainLayout><EditExpensePage /></MainLayout></ProtectedRoute>} />
                  <Route path="/friends" element={<ProtectedRoute><MainLayout><FriendsPage /></MainLayout></ProtectedRoute>} />
                  <Route path="/groups" element={<ProtectedRoute><MainLayout><GroupsPage /></MainLayout></ProtectedRoute>} />
                  <Route path="/group/:id" element={<ProtectedRoute><MainLayout><GroupDetailsPage /></MainLayout></ProtectedRoute>} />
                  <Route path="/friend/:id" element={<ProtectedRoute><MainLayout><FriendDetailsPage /></MainLayout></ProtectedRoute>} />
                  <Route path="/history" element={<ProtectedRoute><MainLayout><HistoryPage /></MainLayout></ProtectedRoute>} />
                  <Route path="/profile" element={<ProtectedRoute><MainLayout><ProfilePage /></MainLayout></ProtectedRoute>} />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </BrowserRouter>
            </ToastProvider>
          </AppProvider>
        </FriendProvider>
      </AuthProvider>
    </MotionConfig>
  );
}

export default App;
