import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Home, Users, Plus, Clock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const BottomNav = () => {
  const navigate = useNavigate();
  const { profile, user } = useAuth();

  const getLinkClass = (isActive) => {
    return `nav-item flex flex-col items-center justify-center gap-1 px-2 py-1.5 ${
      isActive
        ? 'nav-item-active text-[var(--color-text-primary)]'
        : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
    }`;
  };

  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 px-4 pb-5 pt-2 pointer-events-none">
      <div
        className="pointer-events-auto max-w-lg mx-auto flex items-center justify-between px-4 h-auto py-3 rounded-[1.35rem] nav-shell"
      >
        {/* Dashboard */}
        <NavLink 
          to="/dashboard" 
          className={({ isActive }) => getLinkClass(isActive)}
        >
          <Home size={20} strokeWidth={2} />
          <span className="text-[9px] font-medium tracking-widest uppercase" style={{ fontFamily: "var(--font-body)" }}>Home</span>
        </NavLink>

        {/* Friends */}
        <NavLink 
          to="/friends" 
          className={({ isActive }) => getLinkClass(isActive)}
        >
          <Users size={20} strokeWidth={2} />
          <span className="text-[9px] font-medium tracking-widest uppercase" style={{ fontFamily: "var(--font-body)" }}>Friends</span>
        </NavLink>

        {/* Add Expense FAB */}
        <button
          onClick={() => navigate('/add-expense')}
          className="tour-add-expense flex flex-col items-center justify-center gap-1 -mt-1 w-14 h-14 button-primary text-[9px] tracking-widest uppercase font-semibold shrink-0"
          style={{ fontFamily: "var(--font-body)" }}
        >
          <Plus size={20} strokeWidth={2.5} />
          <span>Add</span>
        </button>

        {/* Groups */}
        <NavLink 
          to="/groups" 
          className={({ isActive }) => getLinkClass(isActive)}
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"/>
            <path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/>
            <path d="M8 21v-5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v5"/>
            <path d="M8 10h8"/><path d="M8 14h8"/>
          </svg>
          <span className="text-[9px] font-medium tracking-widest uppercase" style={{ fontFamily: "var(--font-body)" }}>Groups</span>
        </NavLink>

        {/* History */}
        <NavLink 
          to="/history" 
          className={({ isActive }) => getLinkClass(isActive)}
        >
          <Clock size={20} strokeWidth={2} />
          <span className="text-[9px] font-medium tracking-widest uppercase" style={{ fontFamily: "var(--font-body)" }}>History</span>
        </NavLink>
      </div>
    </div>
  );
};
