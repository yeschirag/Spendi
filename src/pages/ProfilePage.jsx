import { useAppContext } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { User, Settings, Info } from 'lucide-react';

export const ProfilePage = () => {
  const { user } = useAppContext() || { user: null };
  const { logout } = useAuth();

  const fullName = user?.user_metadata?.full_name || '';
  const firstName = fullName ? fullName.split(' ')[0] : (user?.email ? user.email.split('@')[0] : 'User');
  const avatarUrl = user?.user_metadata?.avatar_url || null;

  return (
    <div className="flex-1 p-6 md:p-16 flex flex-col max-w-7xl mx-auto w-full bg-transparent pb-32 md:pb-16 animate-fade-in">
      
      <div className="mb-12">
        <button 
          onClick={() => window.history.back()}
          className="flex items-center gap-2 button-quiet text-sm font-semibold uppercase tracking-widest w-fit"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>
          Back
        </button>
      </div>

      <div className="max-w-4xl mx-auto w-full flex flex-col gap-12">
        {/* Header */}
        <div className="panel p-6 md:p-8 flex flex-col md:flex-row items-center md:items-end gap-8">
        <div className="w-32 h-32 md:w-40 md:h-40 rounded-full panel-soft overflow-hidden flex items-center justify-center shrink-0 shadow-2xl">
          {avatarUrl ? (
            <img src={avatarUrl} alt="Profile" className="w-full h-full object-cover" />
          ) : (
            <span className="text-6xl text-[var(--color-text-primary)] font-medium">
              {firstName.charAt(0).toUpperCase()}
            </span>
          )}
        </div>
        <div className="flex-1 text-center md:text-left">
          <div className="section-kicker">Profile</div>
          <h1 className="section-title text-5xl md:text-7xl text-[var(--color-text-primary)] font-normal tracking-tight">
            {fullName || firstName}
          </h1>
          <p className="section-copy text-lg mt-2">
            {user?.email}
          </p>
        </div>
      </div>

      {/* Settings Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        
        {/* Account Details */}
        <div className="panel p-8 hover:-translate-y-[1px] transition-all">
          <div className="flex items-center gap-4 mb-6">
            <User size={24} className="text-[var(--color-text-muted)]" />
            <h2 className="section-title text-2xl text-[var(--color-text-primary)]">Account.</h2>
          </div>
          <div className="space-y-4 font-light text-sm">
            <div className="flex justify-between border-b border-[var(--color-border)] pb-4">
              <span className="text-[var(--color-text-muted)]">Provider</span>
              <span className="text-[var(--color-text-primary)] capitalize">{user?.app_metadata?.provider || 'Email'}</span>
            </div>
            <div className="flex justify-between border-b border-[var(--color-border)] pb-4">
              <span className="text-[var(--color-text-muted)]">Status</span>
              <span className="text-[var(--color-success)] font-semibold">Active</span>
            </div>
            <div className="flex justify-between pt-2">
              <span className="text-[var(--color-text-muted)]">Last Sign In</span>
              <span className="text-[var(--color-text-primary)]">{new Date(user?.last_sign_in_at).toLocaleDateString()}</span>
            </div>
            <div className="pt-4 border-t border-[var(--color-border)] mt-4 flex justify-end">
              <button 
                onClick={logout}
                className="button-secondary px-6 py-2.5 text-xs uppercase tracking-widest font-semibold text-[var(--color-destructive)]"
              >
                Log Out
              </button>
            </div>
          </div>
        </div>

        {/* Preferences */}
        <div className="panel p-8 hover:-translate-y-[1px] transition-all">
          <div className="flex items-center gap-4 mb-6">
            <Settings size={24} className="text-[var(--color-text-muted)]" />
            <h2 className="section-title text-2xl text-[var(--color-text-primary)]">Preferences.</h2>
          </div>
          <div className="space-y-4 font-light text-sm">
            <div className="flex justify-between border-b border-[var(--color-border)] pb-4">
              <span className="text-[var(--color-text-muted)]">Currency</span>
              <span className="text-[var(--color-text-primary)]">INR (₹)</span>
            </div>
            <div className="flex justify-between border-b border-[var(--color-border)] pb-4">
              <span className="text-[var(--color-text-muted)]">Theme</span>
              <span className="text-[var(--color-text-primary)]">Monsoon Night</span>
            </div>
            <div className="flex justify-between border-b border-[var(--color-border)] pb-4">
              <span className="text-[var(--color-text-muted)]">Notifications</span>
              <span className="text-[var(--color-text-primary)]">Enabled</span>
            </div>
            <div className="flex justify-between pt-2">
              <span className="text-[var(--color-text-muted)]">App Tour</span>
              <button 
                onClick={() => {
                  localStorage.removeItem('spendi_tour_completed');
                  window.location.href = '/dashboard';
                }}
                className="text-[var(--color-text-primary)] font-medium hover:opacity-80 underline underline-offset-4 transition-colors"
              >
                Replay Walkthrough
              </button>
            </div>
          </div>
        </div>

        {/* About App */}
        <div className="panel p-8 hover:-translate-y-[1px] transition-all md:col-span-2">
          <div className="flex items-center gap-4 mb-6">
            <Info size={24} className="text-[var(--color-text-muted)]" />
            <h2 className="section-title text-2xl text-[var(--color-text-primary)]">About Spendi.</h2>
          </div>
          <p className="section-copy font-light leading-relaxed text-sm max-w-2xl">
            Spendi was crafted to bring clarity to shared expenses. We stripped away the noise and complex spreadsheets, 
            replacing them with an elegant, uncompromising digital ledger. Track your wealth, manage your network, 
            and maintain absolute financial truth.
          </p>
          <div className="mt-8 flex gap-4 text-xs tracking-wider uppercase text-[var(--color-text-muted)] font-medium">
            <span>Version 1.0.0</span>
            <span>•</span>
            <span>Made for you</span>
          </div>
        </div>
      </div>

      </div>
    </div>
  );
};
