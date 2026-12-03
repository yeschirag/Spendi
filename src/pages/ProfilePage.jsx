import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAppContext } from '../context/AppContext';
import { ArrowLeft, User, Settings, LogOut, Sun, Moon, ChevronDown } from 'lucide-react';
import { useToast } from '../components/ui/toast-context';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { formatDate } from '../utils/format';

const CURRENCY_OPTIONS = [
  { code: 'INR', label: 'INR (₹)' },
  { code: 'USD', label: 'USD ($)' },
  { code: 'EUR', label: 'EUR (€)' },
  { code: 'GBP', label: 'GBP (£)' },
];

export const ProfilePage = () => {
  const { user, profile, logout, updateProfile } = useAuth();
  const { theme = 'dark', toggleTheme, triggerTourReplay } = useAppContext() || {};
  const navigate = useNavigate();
  const toast = useToast();

  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const fullName = profile?.full_name || user?.user_metadata?.full_name || '';
  const [editedName, setEditedName] = useState(null);
  const [editedPhone, setEditedPhone] = useState(null);
  const displayName = editedName ?? (profile?.display_name || fullName || '');
  const phone = editedPhone ?? (profile?.phone || '');
  const currency = profile?.currency || 'INR';
  const [savingName, setSavingName] = useState(false);
  const [savingPhone, setSavingPhone] = useState(false);
  const [savingCurrency, setSavingCurrency] = useState(false);

  const firstName = fullName ? fullName.split(' ')[0] : user?.email?.split('@')[0] || 'User';
  const avatarUrl = profile?.avatar_url || user?.user_metadata?.avatar_url || null;
  const lastSignIn = user?.last_sign_in_at ? formatDate(user.last_sign_in_at) : '-';

  const handleSaveName = async (e) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSavingName(true);
    try {
      await updateProfile({ display_name: displayName.trim() });
      toast.success('Display name updated');
    } catch {
      toast.error('Could not update profile');
    } finally {
      setSavingName(false);
    }
  };

  const handleSavePhone = async (e) => {
    e.preventDefault();
    setSavingPhone(true);
    try {
      await updateProfile({ phone: phone.trim() || null });
      toast.success(phone.trim() ? 'Phone number updated' : 'Phone number cleared');
    } catch {
      toast.error('Could not update phone number');
    } finally {
      setSavingPhone(false);
    }
  };

  const handleCurrencyChange = async (nextCurrency) => {
    setSavingCurrency(true);
    try {
      await updateProfile({ currency: nextCurrency });
      toast.success(`Default currency set to ${nextCurrency}`);
    } catch {
      toast.error('Could not update currency');
    } finally {
      setSavingCurrency(false);
    }
  };

  return (
    <div className="min-h-full bg-[var(--color-bg)] text-[var(--color-text-primary)]">
      <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="hidden md:inline-flex button-quiet px-2"
        >
          <ArrowLeft size={16} strokeWidth={1.5} />
          <span>Back</span>
        </button>

        {/* Identity card */}
        <section className="panel-strong p-6 flex flex-col sm:flex-row items-center sm:items-center gap-5">
          <div className="w-20 h-20 rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface-sunken)] overflow-hidden flex items-center justify-center shrink-0">
            {avatarUrl ? (
              <img src={avatarUrl} alt="Profile" className="w-full h-full object-cover" />
            ) : (
              <span className="text-2xl font-semibold text-[var(--color-text-primary)]">
                {firstName.charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <div className="text-center sm:text-left min-w-0 flex-1">
            <div className="section-label">Profile</div>
            <h1 className="section-title text-2xl sm:text-3xl truncate">
              {profile?.display_name || fullName || firstName}
            </h1>
            <p className="text-sm text-[var(--color-text-secondary)] truncate mt-0.5">{user?.email}</p>
            {profile?.username && (
              <p className="text-xs text-[var(--color-text-muted)] mt-0.5">@{profile.username}</p>
            )}
          </div>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Account */}
          <section className="panel p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <User size={18} strokeWidth={1.5} className="text-[var(--color-text-muted)]" />
                <h2 className="section-title text-lg">Account</h2>
              </div>

              <div className="divide-y divide-[var(--color-border)] text-sm">
                <div className="py-3 flex justify-between gap-4">
                  <span className="text-[var(--color-text-muted)]">Sign-in provider</span>
                  <span className="font-medium capitalize">{user?.app_metadata?.provider || 'Email'}</span>
                </div>
                <div className="py-3 flex justify-between gap-4">
                  <span className="text-[var(--color-text-muted)]">Status</span>
                  <span className="font-medium text-[var(--color-positive)]">Active</span>
                </div>
                <div className="py-3 flex justify-between gap-4">
                  <span className="text-[var(--color-text-muted)]">Last sign in</span>
                  <span className="data-number text-xs text-[var(--color-text-primary)]">{lastSignIn}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowLogoutConfirm(true)}
              className="button-destructive w-full"
            >
              <LogOut size={16} strokeWidth={1.5} />
              <span>Log out</span>
            </button>
          </section>

          {/* Preferences */}
          <section className="panel p-6 space-y-5">
            <div className="flex items-center gap-2.5">
              <Settings size={18} strokeWidth={1.5} className="text-[var(--color-text-muted)]" />
              <h2 className="section-title text-lg">Preferences</h2>
            </div>

            <form onSubmit={handleSaveName} className="space-y-2.5">
              <label htmlFor="profile-display-name" className="block text-sm font-medium text-[var(--color-text-primary)]">
                Display name
              </label>
              <div className="flex gap-2">
                <input
                  id="profile-display-name"
                  name="displayName"
                  type="text"
                  autoComplete="name"
                  value={displayName}
                  onChange={(e) => setEditedName(e.target.value)}
                  className="field text-base sm:text-sm py-2"
                  placeholder="Your name"
                />
                <button
                  type="submit"
                  disabled={savingName || !displayName.trim()}
                  className="button-secondary text-xs px-3.5 py-2 shrink-0 disabled:opacity-50"
                >
                  {savingName ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>

            <form onSubmit={handleSavePhone} className="space-y-2.5">
              <label htmlFor="profile-phone" className="block text-sm font-medium text-[var(--color-text-primary)]">
                Phone number <span className="text-xs font-normal text-[var(--color-text-muted)]">(for friend lookup)</span>
              </label>
              <div className="flex gap-2">
                <input
                  id="profile-phone"
                  name="tel"
                  type="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setEditedPhone(e.target.value)}
                  className="field text-base sm:text-sm py-2"
                  placeholder="+91 98765 43210"
                />
                <button
                  type="submit"
                  disabled={savingPhone}
                  className="button-secondary text-xs px-3.5 py-2 shrink-0 disabled:opacity-50"
                >
                  {savingPhone ? 'Saving…' : 'Save phone'}
                </button>
              </div>
            </form>

            <div className="divide-y divide-[var(--color-border)] text-sm border-t border-[var(--color-border)]">
              <div className="py-3 flex justify-between items-center gap-4">
                <span className="text-[var(--color-text-muted)]">Appearance</span>
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="button-secondary text-xs px-3 py-1.5"
                >
                  {theme === 'dark' ? (
                    <>
                      <Moon size={14} strokeWidth={1.5} />
                      <span>Dark mode</span>
                    </>
                  ) : (
                    <>
                      <Sun size={14} strokeWidth={1.5} />
                      <span>Light mode</span>
                    </>
                  )}
                </button>
              </div>
              <div className="py-3 flex justify-between items-center gap-4">
                <label htmlFor="profile-currency" className="text-[var(--color-text-muted)]">Currency</label>
                <div className="relative">
                  <select
                    id="profile-currency"
                    value={currency}
                    disabled={savingCurrency}
                    onChange={(e) => handleCurrencyChange(e.target.value)}
                    className="field appearance-none pr-8 py-1.5 text-base sm:text-sm data-number cursor-pointer w-auto"
                  >
                    {CURRENCY_OPTIONS.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} strokeWidth={1.5} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
                </div>
              </div>
              <div className="py-3 flex justify-between items-center gap-4">
                <span className="text-[var(--color-text-muted)]">App walkthrough</span>
                <button
                  type="button"
                  onClick={() => {
                    if (triggerTourReplay) {
                      triggerTourReplay();
                    } else {
                      window.localStorage.removeItem('spendi_tour_completed');
                    }
                    navigate('/dashboard');
                  }}
                  className="text-sm font-medium text-[var(--color-accent-ink)] hover:underline"
                >
                  Replay tour
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={showLogoutConfirm}
        title="Log out?"
        message="You will be signed out of Spendi on this browser."
        confirmLabel="Log out"
        destructive
        onConfirm={() => {
          logout();
          toast.success('Logged out');
        }}
        onCancel={() => setShowLogoutConfirm(false)}
      />
    </div>
  );
};
