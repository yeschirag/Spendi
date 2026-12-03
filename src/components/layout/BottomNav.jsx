import { NavLink, useNavigate } from 'react-router-dom';
import { Home, Users, Plus, Clock, FolderKanban } from 'lucide-react';

export const BottomNav = () => {
  const navigate = useNavigate();

  const linkClass = ({ isActive }) =>
    `flex flex-col items-center justify-center gap-1 min-w-[48px] min-h-[44px] px-2 py-1 rounded-[var(--radius-sm)] transition-colors duration-150 ${
      isActive
        ? 'text-[var(--color-accent-ink)]'
        : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
    }`;

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--color-surface)]/95 backdrop-blur-md border-t border-[var(--color-border)] px-3 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto max-w-md flex items-center justify-between gap-1">
        <NavLink to="/dashboard" className={linkClass}>
          <Home size={18} strokeWidth={1.5} />
          <span className="text-[11px] font-medium leading-none">Home</span>
        </NavLink>

        <NavLink to="/friends" className={linkClass}>
          <Users size={18} strokeWidth={1.5} />
          <span className="text-[11px] font-medium leading-none">Friends</span>
        </NavLink>

        <button
          type="button"
          onClick={() => navigate('/add-expense')}
          className="tour-add-expense inline-flex items-center justify-center w-11 h-11 rounded-[var(--radius-sm)] bg-[var(--color-accent)] text-white shadow-[var(--shadow-sm)] active:scale-[0.97] transition-transform"
          aria-label="Add expense"
        >
          <Plus size={20} strokeWidth={1.75} />
        </button>

        <NavLink to="/groups" className={linkClass}>
          <FolderKanban size={18} strokeWidth={1.5} />
          <span className="text-[11px] font-medium leading-none">Groups</span>
        </NavLink>

        <NavLink to="/history" className={linkClass}>
          <Clock size={18} strokeWidth={1.5} />
          <span className="text-[11px] font-medium leading-none">History</span>
        </NavLink>
      </div>
    </nav>
  );
};
