import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, EyeOff, Loader2, Lock, Mail, Phone, ShieldCheck, User, ArrowLeft } from 'lucide-react';
import { SettlementRibbon } from '../components/ui/SettlementRibbon';
import { SpendiLogo } from '../components/ui/SpendiLogo';
import { ThemeToggle } from '../components/ui/ThemeToggle';

const GoogleMark = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
  </svg>
);

export const AuthPage = () => {
  const { login, signUp, signInWithGoogle, resetPassword } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget = location.state?.from || '/dashboard';

  const [isLogin, setIsLogin] = useState(true);
  const [resetMode, setResetMode] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const switchMode = (loginMode) => {
    setIsLogin(loginMode);
    setResetMode(false);
    setError(null);
    setNotice(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      if (resetMode) {
        const { error: resetError } = await resetPassword(email.trim());
        if (resetError) throw resetError;
        setNotice(`Password reset link sent to ${email.trim()}. Check your inbox.`);
        setLoading(false);
        return;
      }

      const response = isLogin
        ? await login(email, password)
        : await signUp(email, password, fullName, phone, redirectTarget);

      if (response?.error) throw response.error;

      if (!isLogin && !response?.data?.session) {
        setNotice(`Account created. Check ${email.trim()} for a confirmation link before signing in.`);
        setLoading(false);
        return;
      }

      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setError(err.message || 'Authentication failed. Check your credentials and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setNotice(null);
    try {
      const { error: oauthError } = await signInWithGoogle(redirectTarget);
      if (oauthError) throw oauthError;
    } catch (err) {
      setError(err.message || 'Google sign-in failed.');
    }
  };

  return (
    <div className="app-shell min-h-[100dvh] bg-[var(--color-bg)] px-4 py-6 sm:px-6 lg:px-8 flex items-center">
      <div className="mx-auto grid w-full max-w-6xl gap-6 lg:grid-cols-[0.95fr_1.05fr] lg:items-stretch">
        <aside className="panel-strong hidden lg:flex lg:flex-col lg:justify-between p-8 xl:p-10 animate-fade-rise">
          <div className="space-y-8">
            <div className="flex items-center justify-between gap-4">
              <SpendiLogo to="/" />
              <ThemeToggle />
            </div>

            <div className="space-y-3">
              <h1 className="section-title text-4xl leading-[1.1]">
                Split the bill, not the friendship
              </h1>
              <p className="section-copy text-base max-w-[38ch]">
                Track shared dinners, flat rent, and weekend trips with one calm settlement view.
              </p>
            </div>
          </div>

          <div className="space-y-4 mt-8">
            <SettlementRibbon
              compact
              netAmount={520}
              youOweList={[{ name: 'Aman', amount: 320 }, { name: 'Isha', amount: 220 }]}
              owesYouList={[{ name: 'Rhea', amount: 760 }, { name: 'Kabir', amount: 300 }]}
            />

            <div className="panel-soft flex items-center gap-3 px-4 py-3.5">
              <div className="w-9 h-9 rounded-[var(--radius-sm)] bg-[var(--color-positive-muted)] text-[var(--color-positive)] flex items-center justify-center shrink-0">
                <ShieldCheck size={18} strokeWidth={1.5} />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-medium text-[var(--color-text-primary)]">Private by default</div>
                <div className="text-xs text-[var(--color-text-secondary)]">
                  Only people in your groups and friend list can see shared expenses.
                </div>
              </div>
            </div>
          </div>
        </aside>

        <section className="panel-strong flex flex-col justify-center p-6 sm:p-10 lg:p-12 animate-fade-rise">
          <div className="lg:hidden mb-6 flex items-center justify-between gap-4">
            <SpendiLogo to="/" />
            <ThemeToggle />
          </div>

          <div className="max-w-md w-full mx-auto">
            {!resetMode ? (
              <div className="segmented-track grid grid-cols-2 mb-6">
                {[
                  { label: 'Sign in', value: true },
                  { label: 'Create account', value: false },
                ].map((tab) => {
                  const active = isLogin === tab.value;
                  return (
                    <button
                      key={tab.label}
                      type="button"
                      onClick={() => switchMode(tab.value)}
                      className={`relative py-2 text-sm font-medium rounded-[var(--radius-pill)] transition-colors duration-150 ${
                        active ? 'text-[var(--color-text-primary)]' : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="auth-mode-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="segmented-pill"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setResetMode(false);
                  setError(null);
                  setNotice(null);
                }}
                className="button-quiet px-2 mb-4"
              >
                <ArrowLeft size={16} strokeWidth={1.5} />
                <span>Back to sign in</span>
              </button>
            )}

            <div className="space-y-1.5">
              <h2 className="section-title text-2xl sm:text-3xl">
                {resetMode ? 'Reset password' : isLogin ? 'Sign in to Spendi' : 'Create your account'}
              </h2>
              <p className="section-copy text-sm">
                {resetMode
                  ? 'Enter your email and we will send a recovery link.'
                  : isLogin
                  ? 'Open your balances, groups, and recent splits.'
                  : 'Set up your profile to start tracking shared expenses.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-5 p-3.5 rounded-[var(--radius-sm)] tag-negative text-sm"
              >
                {error}
              </div>
            )}

            {notice && (
              <div
                role="status"
                className="mt-5 p-3.5 rounded-[var(--radius-sm)] tag-positive text-sm"
              >
                {notice}
              </div>
            )}

            {!resetMode && (
              <>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  className="button-secondary mt-6 w-full py-2.5"
                >
                  <GoogleMark />
                  <span>Continue with Google</span>
                </button>

                <div className="my-6 flex items-center gap-3">
                  <div className="h-px flex-1 bg-[var(--color-border)]" />
                  <span className="text-xs text-[var(--color-text-muted)]">or use email</span>
                  <div className="h-px flex-1 bg-[var(--color-border)]" />
                </div>
              </>
            )}

            <form className={`space-y-4 ${resetMode ? 'mt-6' : ''}`} onSubmit={handleSubmit}>
              {!isLogin && !resetMode && (
                <>
                  <div className="space-y-1.5">
                    <label htmlFor="auth-fullname" className="block text-sm font-medium text-[var(--color-text-primary)]">
                      Full name
                    </label>
                    <div className="relative flex items-center">
                      <User size={16} strokeWidth={1.5} className="absolute left-3.5 text-[var(--color-text-muted)] pointer-events-none" />
                      <input
                        id="auth-fullname"
                        name="name"
                        type="text"
                        autoComplete="name"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="field pl-10"
                        placeholder="Aman Sharma"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="auth-phone" className="block text-sm font-medium text-[var(--color-text-primary)]">
                      Phone number <span className="text-[var(--color-text-muted)] font-normal">(optional)</span>
                    </label>
                    <div className="relative flex items-center">
                      <Phone size={16} strokeWidth={1.5} className="absolute left-3.5 text-[var(--color-text-muted)] pointer-events-none" />
                      <input
                        id="auth-phone"
                        name="tel"
                        type="tel"
                        autoComplete="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="field pl-10"
                        placeholder="+91 98765 43210"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="block text-sm font-medium text-[var(--color-text-primary)]">
                  Email address
                </label>
                <div className="relative flex items-center">
                  <Mail size={16} strokeWidth={1.5} className="absolute left-3.5 text-[var(--color-text-muted)] pointer-events-none" />
                  <input
                    id="auth-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    spellCheck={false}
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="field pl-10"
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              {!resetMode && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="auth-password" className="block text-sm font-medium text-[var(--color-text-primary)]">
                      Password
                    </label>
                    {isLogin && (
                      <button
                        type="button"
                        onClick={() => {
                          setResetMode(true);
                          setError(null);
                          setNotice(null);
                        }}
                        className="text-xs font-medium text-[var(--color-accent-ink)] hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative flex items-center">
                    <Lock size={16} strokeWidth={1.5} className="absolute left-3.5 text-[var(--color-text-muted)] pointer-events-none" />
                    <input
                      id="auth-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={isLogin ? 'current-password' : 'new-password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="field pl-10 pr-11"
                      placeholder="Enter your password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="icon-btn absolute right-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="button-primary w-full py-2.5 mt-2 disabled:opacity-50 disabled:pointer-events-none"
              >
                {loading ? (
                  <>
                    <Loader2 className="animate-spin" size={16} strokeWidth={1.5} />
                    <span>{resetMode ? 'Sending link…' : isLogin ? 'Signing in…' : 'Creating account…'}</span>
                  </>
                ) : resetMode ? (
                  'Send reset link'
                ) : isLogin ? (
                  'Sign in'
                ) : (
                  'Create account'
                )}
              </button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
};
