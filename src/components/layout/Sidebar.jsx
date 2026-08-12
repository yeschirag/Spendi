import React from 'react';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { LayoutDashboard, Receipt, UserPlus, Users, History, Settings, Info, LogOut, LogIn, X } from 'lucide-react';

export const Sidebar = ({ isOpen, onClose }) => {
  const { user } = useAppContext() || { user: null };
  const { logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const isActive = (path) => location.pathname === path;

  const handleAuthAction = async () => {
    if (user) {
      await logout();
      navigate('/');
    } else {
      navigate('/auth');
    }
    onClose?.();
  };

  const handleNav = (path) => {
    navigate(path);
    onClose?.();
  };

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-[rgba(6,10,20,0.72)] backdrop-blur-md z-40 md:hidden"
          onClick={onClose}
        />
      )}

      <aside className={`fixed top-0 left-0 bottom-0 w-[280px] panel-strong flex flex-col z-50 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${isOpen ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0 md:ml-0`}>
        <div className="h-[96px] px-8 flex items-center justify-between border-b border-[var(--color-border)]">
          <Link to="/" className="flex items-center gap-3 hover:opacity-80 transition-opacity" onClick={onClose}>
            <img src="/logo.png" alt="Logo" className="w-8 h-8 object-contain" />
            <div className="text-4xl text-[var(--color-text-primary)] tracking-tight" style={{ fontFamily: "var(--font-display)" }}>Spendi</div>
          </Link>
          <button className="md:hidden w-9 h-9 rounded-full border border-[var(--color-border)] flex items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] transition-colors" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
      
        <nav className="flex-1 px-4 py-8 flex flex-col gap-2 overflow-y-auto" style={{ fontFamily: "var(--font-body)" }}>
          <button onClick={() => handleNav('/dashboard')} className={`nav-item flex items-center gap-4 px-4 py-3 rounded-full text-sm transition-all text-left ${isActive('/dashboard') ? 'nav-item-active font-semibold text-[var(--color-text-primary)]' : 'font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-white/5'}`}>
            <LayoutDashboard size={18} strokeWidth={2} />
            Dashboard
          </button>
          <button onClick={() => handleNav('/add-expense')} className={`tour-add-expense nav-item flex items-center gap-4 px-4 py-3 rounded-full text-sm transition-all text-left ${isActive('/add-expense') ? 'nav-item-active font-semibold text-[var(--color-text-primary)]' : 'font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-white/5'}`}>
            <Receipt size={18} strokeWidth={2} />
            Add Expense
          </button>
          <button onClick={() => handleNav('/friends')} className={`tour-network nav-item flex items-center gap-4 px-4 py-3 rounded-full text-sm transition-all text-left ${isActive('/friends') ? 'nav-item-active font-semibold text-[var(--color-text-primary)]' : 'font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-white/5'}`}>
            <Users size={18} strokeWidth={2} />
            Network
          </button>
          <button onClick={() => handleNav('/groups')} className={`nav-item flex items-center gap-4 px-4 py-3 rounded-full text-sm transition-all text-left ${isActive('/groups') || location.pathname.startsWith('/group/') ? 'nav-item-active font-semibold text-[var(--color-text-primary)]' : 'font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-white/5'}`}>
            <Users size={18} strokeWidth={2} />
            Groups
          </button>
          <button className={`nav-item flex items-center gap-4 px-4 py-3 rounded-full text-sm transition-all text-left ${isActive('/history') ? 'nav-item-active font-semibold text-[var(--color-text-primary)]' : 'font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-white/5'}`} onClick={() => handleNav('/history')}>
            <History size={18} strokeWidth={2} />
            History
          </button>
        
          <div className="h-px bg-[var(--color-border)] my-4 mx-4"></div>
        
          <button className={`nav-item flex items-center gap-4 px-4 py-3 rounded-full text-sm transition-all text-left ${isActive('/profile') ? 'nav-item-active font-semibold text-[var(--color-text-primary)]' : 'font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-white/5'}`} onClick={() => handleNav('/profile')}>
            <Settings size={18} strokeWidth={2} />
            Profile
          </button>
        </nav>
 
        <div className="p-6 border-t border-[var(--color-border)]">
          <div className="flex items-center gap-4 p-4 panel-soft cursor-pointer transition-all" onClick={handleAuthAction}>
            <div className="w-10 h-10 border border-[var(--color-border)] rounded-full flex items-center justify-center shrink-0 text-[var(--color-text-primary)] overflow-hidden bg-white/5">
              {user ? (
                user.user_metadata?.avatar_url ? (
                  <img src={user.user_metadata.avatar_url} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                  <span className="font-medium text-sm" style={{ fontFamily: "var(--font-display)" }}>
                    {(user.user_metadata?.full_name || user.email || 'U').charAt(0).toUpperCase()}
                  </span>
                )
              ) : (
                <LogIn size={16} className="text-[var(--color-text-muted)]" />
              )}
            </div>
            <div className="flex-1 min-w-0" style={{ fontFamily: "var(--font-body)" }}>
              <span className="block text-sm font-medium text-[var(--color-text-primary)] truncate">
                {user ? (user.user_metadata?.full_name || user.email) : 'Guest'}
              </span>
              <span className="block text-xs text-[var(--color-text-muted)] font-light mt-0.5">{user ? 'Sign out' : 'Sign in'}</span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
