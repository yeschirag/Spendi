import { useRef, useState } from 'react';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { LayoutDashboard, Receipt, UserPlus, Users, History, Settings, LogOut, LogIn, X, Sun, Moon } from 'lucide-react';
import { SpendiLogo } from '../ui/SpendiLogo';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useModalFocus } from '../../hooks/useModalFocus';

export const Sidebar = ({ isOpen, onClose }) => {
  const { user, theme = 'dark', toggleTheme } = useAppContext() || { user: null };
  const { logout, profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const drawerRef = useRef(null);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  useModalFocus(isOpen, drawerRef, onClose);

  const isActive = (path) => {
    if (path === '/groups') return location.pathname === '/groups' || location.pathname.startsWith('/group/');
    if (path === '/friends') return location.pathname === '/friends' || location.pathname.startsWith('/friend/');
    return location.pathname === path;
  };

  const handleAuthAction = () => {
    if (user) {
      setConfirmLogoutOpen(true);
    } else {
      navigate('/auth');
      onClose?.();
    }
  };

  const confirmLogout = async () => {
    setConfirmLogoutOpen(false);
    await logout();
    onClose?.();
    navigate('/');
  };

  const handleNav = (path) => {
    navigate(path);
    onClose?.();
  };

  const navRow = (path, label, Icon, extraClass = '') => {
    const active = isActive(path);
    return (
      <button
        key={path}
        type="button"
        onClick={() => handleNav(path)}
        className={`${extraClass} w-full h-10 px-3 rounded-[var(--radius-sm)] flex items-center gap-3 text-sm font-medium text-left transition-colors duration-150 ${
          active
            ? 'bg-[var(--color-surface-sunken)] text-[var(--color-text-primary)]'
            : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-neutral-bg)]'
        }`}
      >
        <Icon size={16} strokeWidth={1.5} className={active ? 'text-[var(--color-accent-ink)]' : 'text-[var(--color-text-muted)]'} />
        <span>{label}</span>
      </button>
    );
  };

  const displayName = profile?.display_name || user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'My Account';
  const avatarUrl = profile?.avatar_url || user?.user_metadata?.avatar_url;

  return (
    <>
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 bg-[var(--color-scrim)] z-50"
            onClick={onClose}
            aria-hidden="true"
          />

          <motion.aside
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Mobile menu"
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="fixed top-0 left-0 bottom-0 w-72 bg-[var(--color-surface)] border-r border-[var(--color-border)] flex flex-col z-50 shadow-[var(--shadow-lg)] overscroll-contain"
          >
            <div className="h-16 px-5 flex items-center justify-between border-b border-[var(--color-border)]">
              <SpendiLogo to="/dashboard" onClick={onClose} />
              <button
                type="button"
                className="icon-btn border border-[var(--color-border-strong)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-sunken)]"
                onClick={onClose}
                aria-label="Close menu"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>

            <nav className="flex-1 px-4 py-4 flex flex-col gap-1 overflow-y-auto">
              <div className="px-3 pb-1 text-xs font-medium text-[var(--color-text-muted)]">Workspace</div>
              {navRow('/dashboard', 'Dashboard', LayoutDashboard)}
              {navRow('/add-expense', 'Add expense', Receipt, 'tour-add-expense')}
              {navRow('/friends', 'Friends', Users, 'tour-network')}
              {navRow('/groups', 'Groups', UserPlus)}
              {navRow('/history', 'History', History)}

              <div className="px-3 pt-6 pb-1 text-xs font-medium text-[var(--color-text-muted)]">Account</div>
              {navRow('/profile', 'Profile', Settings)}
              <button
                type="button"
                onClick={toggleTheme}
                className="w-full h-10 px-3 rounded-[var(--radius-sm)] flex items-center gap-3 text-sm font-medium text-left text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-neutral-bg)] transition-colors duration-150"
              >
                {theme === 'dark' ? (
                  <Sun size={16} strokeWidth={1.5} className="text-[var(--color-text-muted)]" />
                ) : (
                  <Moon size={16} strokeWidth={1.5} className="text-[var(--color-text-muted)]" />
                )}
                <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
              </button>
            </nav>

            <div className="p-4 border-t border-[var(--color-border)]">
              <div className="flex items-center gap-3 p-2.5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)]">
                <div className="w-9 h-9 rounded-full border border-[var(--color-border)] flex items-center justify-center shrink-0 overflow-hidden bg-[var(--color-accent-tint)] text-[var(--color-accent-ink)]">
                  {user ? (
                    avatarUrl ? (
                      <img src={avatarUrl} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                      <span className="font-semibold text-sm">{displayName.charAt(0).toUpperCase()}</span>
                    )
                  ) : (
                    <LogIn size={16} strokeWidth={1.5} />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <span className="block text-sm font-medium text-[var(--color-text-primary)] truncate">
                    {user ? displayName : 'Sign in'}
                  </span>
                  <span className="block text-xs text-[var(--color-text-muted)] truncate">
                    {user ? user.email : 'Sync your ledger'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleAuthAction}
                  className="icon-btn text-[var(--color-text-muted)] hover:text-[var(--color-destructive)] hover:bg-[var(--color-destructive-muted)]"
                  aria-label={user ? 'Sign out' : 'Sign in'}
                >
                  {user ? <LogOut size={16} strokeWidth={1.5} /> : <LogIn size={16} strokeWidth={1.5} />}
                </button>
              </div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>

    <ConfirmDialog
      open={confirmLogoutOpen}
      title="Sign out of Spendi?"
      message="Your saved expenses and groups stay synced to your account."
      confirmLabel="Sign out"
      onConfirm={confirmLogout}
      onCancel={() => setConfirmLogoutOpen(false)}
    />
    </>
  );
};
