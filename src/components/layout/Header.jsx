import { useState, useEffect } from 'react';
import { Plus } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useAppContext } from '../../context/AppContext';

export const Header = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile, user } = useAuth();
  const { groups } = useAppContext();
  const avatarUrl = profile?.avatar_url || user?.user_metadata?.avatar_url;

  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Determine dynamic title
  const getTitle = () => {
    const path = location.pathname;
    if (path === '/dashboard') return 'Overview.';
    if (path === '/add-expense') return 'Add Expense.';
    if (path.startsWith('/edit-expense/')) return 'Edit Expense.';
    if (path === '/friends') return 'Network.';
    if (path === '/groups') return 'Trips.';
    if (path.startsWith('/group/')) {
      const groupId = path.split('/')[2];
      const groupObj = groups?.find(g => g.id === groupId);
      return groupObj ? `${groupObj.name}.` : 'Trip Details.';
    }
    if (path.startsWith('/friend/')) return 'Friend Details.';
    if (path === '/history') return 'History.';
    if (path === '/profile') return 'Profile.';
    return 'Spendi.';
  };

  const title = getTitle();

  return (
    <header className={`fixed top-0 left-0 right-0 md:sticky z-40 transition-all duration-150 flex items-center justify-between px-4 md:px-8 lg:px-12 ${
      isScrolled
        ? 'h-[56px] md:h-[92px] nav-shell border-b border-[var(--color-border)]'
        : 'h-[62px] md:h-[92px] bg-transparent border-b border-transparent'
    }`} style={{ marginLeft: location.pathname === '/' ? 0 : undefined }}>
      <div className="flex-1 min-w-0">
        <h1 
          className={`section-title text-[var(--color-text-primary)] transition-all duration-150 ${
            isScrolled ? 'text-[18px] md:text-3xl' : 'text-[20px] md:text-3xl'
          }`} 
          style={{ fontFamily: "var(--font-display)" }}
        >
          {title}
        </h1>
        <p className="hidden md:block section-kicker mt-1">Shared spending, no awkward math.</p>
      </div>
      
      {/* Desktop Add Expense */}
      <div className="flex items-center gap-4">
        <button 
          className="hidden md:flex items-center gap-2.5 px-6 py-3 button-primary text-sm font-semibold active:scale-95" 
          style={{ fontFamily: "var(--font-body)" }} 
          onClick={() => navigate('/add-expense')}
        >
          <Plus size={18} strokeWidth={2.5} />
          <span>Add Expense</span>
        </button>
        
        {/* Mobile Profile Link */}
        <button 
          onClick={() => navigate('/profile')} 
          className="md:hidden w-[44px] h-[44px] flex items-center justify-center shrink-0"
        >
          <div className="w-[32px] h-[32px] rounded-full overflow-hidden flex items-center justify-center bg-white/5 border border-[var(--color-border)]">
            {avatarUrl ? (
              <img src={avatarUrl} alt="Profile" className="w-full h-full object-cover" />
            ) : (
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--color-text-primary)]"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
            )}
          </div>
        </button>
      </div>
    </header>
  );
};
