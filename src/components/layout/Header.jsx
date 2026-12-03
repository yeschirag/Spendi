import { useState, useEffect, useRef } from 'react';
import { Bell, HelpCircle, Menu, Plus, ArrowRight, UserPlus } from 'lucide-react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { useAppContext } from '../../context/AppContext';
import { useFriends } from '../../context/FriendContext';
import { SpendiLogo } from '../ui/SpendiLogo';
import { ThemeToggle } from '../ui/ThemeToggle';
import { formatINR } from '../../utils/format';

export const Header = ({ onToggleMenu }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile, user } = useAuth();
  const { groups, balances } = useAppContext();
  const { incomingRequests = [] } = useFriends();

  const avatarUrl = profile?.avatar_url || user?.user_metadata?.avatar_url;
  const initials = (profile?.display_name || user?.user_metadata?.full_name || user?.email || 'U').charAt(0).toUpperCase();

  const [isScrolled, setIsScrolled] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const actionsRef = useRef(null);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 12);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (actionsRef.current && !actionsRef.current.contains(e.target)) {
        setNotifOpen(false);
        setHelpOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setHelpOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const getTitle = () => {
    const p = location.pathname;
    if (p === '/dashboard') return 'Dashboard';
    if (p === '/add-expense') return 'Add expense';
    if (p.startsWith('/edit-expense/')) return 'Expense';
    if (p === '/friends') return 'Friends';
    if (p === '/groups') return 'Groups';
    if (p.startsWith('/group/')) {
      const g = groups?.find((x) => x.id === p.split('/')[2]);
      return g ? g.name : 'Group';
    }
    if (p.startsWith('/friend/')) return 'Friend';
    if (p === '/history') return 'History';
    if (p === '/profile') return 'Profile';
    return 'Spendi';
  };

  const navItems = [
    { label: 'Dashboard', path: '/dashboard' },
    { label: 'Add expense', path: '/add-expense' },
    { label: 'Friends', path: '/friends' },
    { label: 'Groups', path: '/groups' },
    { label: 'History', path: '/history' },
  ];

  const isNavActive = (path) => {
    if (path === '/groups') {
      return location.pathname === '/groups' || location.pathname.startsWith('/group/');
    }
    if (path === '/friends') {
      return location.pathname === '/friends' || location.pathname.startsWith('/friend/');
    }
    return location.pathname === path;
  };

  const youOweCount = balances?.youOwe?.length || 0;
  const owesYouCount = balances?.owesYou?.length || 0;
  const totalYouOwe = (balances?.youOwe || []).reduce((sum, item) => sum + item.amount, 0);
  const notificationCount = incomingRequests.length + youOweCount;

  return (
    <header
      className={`topnav sticky top-0 z-40 w-full h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between transition-shadow duration-150 ${
        isScrolled ? 'shadow-[var(--shadow-sm)]' : ''
      }`}
    >
      <div className="flex items-center gap-6 min-w-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onToggleMenu}
            className="md:hidden button-secondary p-2"
            aria-label="Open menu"
          >
            <Menu size={18} strokeWidth={1.5} />
          </button>

          <SpendiLogo to="/dashboard" size="sm" showWordmark={false} className="sm:hidden" />
          <SpendiLogo to="/dashboard" size="md" className="hidden sm:inline-flex" />

          <span className="sm:hidden text-sm font-medium text-[var(--color-text-primary)] truncate">
            {getTitle()}
          </span>
        </div>

        <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
          {navItems.map((item) => {
            const active = isNavActive(item.path);
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`relative px-3 py-2 text-sm font-medium rounded-[var(--radius-sm)] transition-colors duration-150 whitespace-nowrap ${
                  active
                    ? 'text-[var(--color-text-primary)]'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-neutral-bg)]'
                }`}
              >
                {item.label}
                {active && (
                  <motion.span
                    layoutId="header-nav-underline"
                    transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                    className="absolute left-3 right-3 -bottom-[13px] h-0.5 bg-[var(--color-accent)] rounded-full"
                  />
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      <div ref={actionsRef} className="flex items-center gap-1.5 sm:gap-2 relative shrink-0">
        <ThemeToggle />

        {/* Notifications dropdown */}
        <div className="relative">
          <button
            type="button"
            aria-label="Notifications"
            aria-expanded={notifOpen}
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setHelpOpen(false);
            }}
            className="relative w-9 h-9 rounded-[var(--radius-sm)] inline-flex items-center justify-center text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-neutral-bg)] transition-colors"
          >
            <Bell size={18} strokeWidth={1.5} />
            {notificationCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--color-accent)]" />
            )}
          </button>

          <AnimatePresence>
            {notifOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.98 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="absolute right-0 mt-2 w-72 sm:w-80 panel-strong p-4 z-50 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[var(--color-text-primary)]">Activity alerts</span>
                  <span className="data-number text-xs text-[var(--color-text-muted)]">{notificationCount}</span>
                </div>

                {notificationCount === 0 ? (
                  <p className="text-xs text-[var(--color-text-secondary)] py-2">
                    No pending friend requests or balances to settle.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {incomingRequests.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          navigate('/friends?tab=requests');
                        }}
                        className="w-full flex items-center justify-between gap-3 p-2.5 rounded-[var(--radius-sm)] bg-[var(--color-surface-sunken)] hover:bg-[var(--color-surface-sunken-hover)] text-left transition-colors"
                      >
                        <span className="flex items-center gap-2 text-xs font-medium text-[var(--color-text-primary)]">
                          <UserPlus size={15} strokeWidth={1.5} className="text-[var(--color-accent-ink)]" />
                          <span>{incomingRequests.length} friend request{incomingRequests.length > 1 ? 's' : ''}</span>
                        </span>
                        <ArrowRight size={14} strokeWidth={1.5} className="text-[var(--color-text-muted)]" />
                      </button>
                    )}

                    {youOweCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          navigate('/friends');
                        }}
                        className="w-full flex items-center justify-between gap-3 p-2.5 rounded-[var(--radius-sm)] bg-[var(--color-negative-muted)] text-left transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[var(--color-negative)]">
                            You owe {youOweCount} {youOweCount === 1 ? 'person' : 'people'}
                          </div>
                          <div className="data-number text-xs text-[var(--color-text-secondary)]">
                            Total {formatINR(totalYouOwe)}
                          </div>
                        </div>
                        <ArrowRight size={14} strokeWidth={1.5} className="text-[var(--color-negative)]" />
                      </button>
                    )}

                    {owesYouCount > 0 && (
                      <div className="px-2.5 py-2 rounded-[var(--radius-sm)] bg-[var(--color-positive-muted)] text-xs text-[var(--color-positive)]">
                        {owesYouCount} {owesYouCount === 1 ? 'person owes' : 'people owe'} you
                      </div>
                    )}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Help popover */}
        <div className="relative hidden sm:block">
          <button
            type="button"
            aria-label="Help and shortcuts"
            aria-expanded={helpOpen}
            onClick={() => {
              setHelpOpen((prev) => !prev);
              setNotifOpen(false);
            }}
            className="w-9 h-9 rounded-[var(--radius-sm)] inline-flex items-center justify-center text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-neutral-bg)] transition-colors"
          >
            <HelpCircle size={18} strokeWidth={1.5} />
          </button>

          <AnimatePresence>
            {helpOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.98 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="absolute right-0 mt-2 w-64 panel-strong p-4 z-50 space-y-3"
              >
                <div className="text-sm font-semibold text-[var(--color-text-primary)]">Quick tips</div>
                <div className="space-y-2 text-xs text-[var(--color-text-secondary)]">
                  <div className="flex items-center justify-between">
                    <span>Focus dashboard search</span>
                    <kbd className="keycap">⌘K</kbd>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Close dialogs</span>
                    <kbd className="keycap">Esc</kbd>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setHelpOpen(false);
                    window.localStorage.removeItem('spendi_tour_completed');
                    window.location.href = '/dashboard';
                  }}
                  className="button-secondary w-full text-xs py-2"
                >
                  Replay walkthrough
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <Link
          to="/add-expense"
          className="hidden sm:inline-flex button-primary px-3.5 py-2 text-sm"
        >
          <Plus size={16} strokeWidth={1.75} />
          <span>Add expense</span>
        </Link>

        <Link
          to="/profile"
          className="w-9 h-9 rounded-full overflow-hidden border border-[var(--color-border-strong)] bg-[var(--color-surface)] shrink-0 inline-flex items-center justify-center hover:border-[var(--color-accent)] transition-colors"
          aria-label="Profile"
        >
          {avatarUrl ? (
            <img src={avatarUrl} alt="Profile" className="w-full h-full object-cover" />
          ) : (
            <span className="text-sm font-semibold text-[var(--color-text-primary)]">{initials}</span>
          )}
        </Link>
      </div>
    </header>
  );
};
