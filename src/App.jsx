import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useParams, useNavigate } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AppProvider, useAppContext } from './context/AppContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FriendProvider } from './context/FriendContext';
import { Sidebar } from './components/layout/Sidebar';
import { BottomNav } from './components/layout/BottomNav';
import { Header } from './components/layout/Header';
import { ToastProvider } from './components/ui/Toast';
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
import { joinGroup } from './services/db';
import './index.css';

const JoinGroupRoute = () => {
  const { token } = useParams();
  const navigate = useNavigate();
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const handleJoin = async () => {
      try {
        const groupId = await joinGroup(token);
        navigate(`/group/${groupId}`);
      } catch (err) {
        setError(err.message);
        setLoading(false);
      }
    };
    handleJoin();
  }, [token, navigate]);

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-[var(--color-bg)] flex flex-col items-center justify-center gap-4 px-6">
        <SpendiLogo to={null} size="md" />
        <p className="text-sm text-[var(--color-text-secondary)]">Joining group…</p>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[var(--color-bg)] flex flex-col items-center justify-center text-[var(--color-text-primary)] p-6 text-center">
      <div className="panel-strong max-w-md w-full p-6 sm:p-8">
        <h1 className="section-title text-2xl mb-2 text-[var(--color-destructive)]">Could not join group</h1>
        <p className="section-copy text-sm mb-6">{error}</p>
        <button type="button" onClick={() => navigate('/groups')} className="button-primary w-full">
          Go to groups
        </button>
      </div>
    </div>
  );
};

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
      <main className="app-shell flex-1 flex flex-col min-w-0 min-h-[100dvh] pb-24 md:pb-12">
        <Header onToggleMenu={toggleSidebar} />
        <div className="flex-1 flex flex-col min-w-0">{children}</div>
      </main>
      <BottomNav />
    </div>
  );
}

const ProtectedRoute = ({ children }) => {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/auth" />;
  }

  return children;
};

function App() {
  useEffect(() => {
    let audioUrl = null;
    let audio = null;

    fetch('/mouse.mp3')
      .then((res) => res.blob())
      .then((blob) => {
        audioUrl = URL.createObjectURL(blob);
        audio = new Audio(audioUrl);
        audio.volume = 0.2;
      })
      .catch(() => {
        audio = new Audio('/mouse.mp3');
        audio.volume = 0.2;
      });

    const playClick = (e) => {
      const isMobile = window.matchMedia('(max-width: 768px)').matches ||
        ('ontouchstart' in window) ||
        (navigator.maxTouchPoints > 0);
      if (isMobile) return;
      if (!audio) return;
      const target = e.target;
      if (!target) return;

      const isInteractive =
        target.tagName === 'BUTTON' ||
        target.tagName === 'A' ||
        target.closest('button') ||
        target.closest('a') ||
        target.closest('.cursor-pointer') ||
        target.closest('[role="button"]') ||
        (target.tagName === 'INPUT' && ['submit', 'button', 'checkbox', 'radio'].includes(target.type));

      if (isInteractive) {
        audio.currentTime = 0;
        audio.play().catch(() => {});
      }
    };

    window.addEventListener('click', playClick);
    return () => {
      window.removeEventListener('click', playClick);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, []);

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
                  <Route path="/dashboard" element={<ProtectedRoute><MainLayout><Dashboard /></MainLayout></ProtectedRoute>} />
                  <Route path="/add-expense" element={<ProtectedRoute><MainLayout><AddExpensePage /></MainLayout></ProtectedRoute>} />
                  <Route path="/edit-expense/:id" element={<ProtectedRoute><MainLayout><EditExpensePage /></MainLayout></ProtectedRoute>} />
                  <Route path="/friends" element={<ProtectedRoute><MainLayout><FriendsPage /></MainLayout></ProtectedRoute>} />
                  <Route path="/groups" element={<ProtectedRoute><MainLayout><GroupsPage /></MainLayout></ProtectedRoute>} />
                  <Route path="/group/:id" element={<ProtectedRoute><MainLayout><GroupDetailsPage /></MainLayout></ProtectedRoute>} />
                  <Route path="/friend/:id" element={<ProtectedRoute><MainLayout><FriendDetailsPage /></MainLayout></ProtectedRoute>} />
                  <Route path="/history" element={<ProtectedRoute><MainLayout><HistoryPage /></MainLayout></ProtectedRoute>} />
                  <Route path="/profile" element={<ProtectedRoute><MainLayout><ProfilePage /></MainLayout></ProtectedRoute>} />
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
