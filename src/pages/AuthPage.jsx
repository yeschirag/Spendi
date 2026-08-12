import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import { Loader2, Shield, Sparkles, Users } from 'lucide-react';
import { SettlementRibbon } from '../components/ui/SettlementRibbon';

export const AuthPage = () => {
  const { login, signUp, signInWithGoogle } = useAuth();
  const navigate = useNavigate();

  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const { error: authError } = isLogin
        ? await login(email, password)
        : await signUp(email, password, fullName, phone);

      if (authError) throw authError;

      navigate('/dashboard');
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      const { error } = await signInWithGoogle();
      if (error) throw error;
    } catch (err) {
      setError(err.message || 'Google sign-in failed');
    }
  };

  return (
    <div className="app-shell min-h-screen px-4 py-4 md:px-6 md:py-6 lg:px-8">
      <div className="mx-auto grid min-h-[calc(100vh-2rem)] max-w-6xl gap-6 lg:grid-cols-[0.92fr_1.08fr]">
        <aside className="panel relative hidden overflow-hidden p-8 lg:flex lg:flex-col lg:justify-between">
          <div className="absolute inset-0 subtle-grid opacity-20" />
          <div className="relative">
            <Link to="/" className="flex items-center gap-3">
              <img src="/logo.png" alt="Spendi" className="h-8 w-8 object-contain" />
              <span className="text-3xl tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
                Spendi
              </span>
            </Link>
            <div className="mt-10 space-y-5">
              <div className="chip w-fit">
                <Sparkles size={14} />
                For shared money between people you trust
              </div>
              <h1 className="section-title max-w-md text-5xl">
                Split the bill, not the friendship.
              </h1>
              <p className="section-copy max-w-md text-base">
                Track dinners, rent, trips, and the quiet one-line settle-up that closes the loop.
              </p>
            </div>
          </div>

          <div className="relative space-y-4">
            <SettlementRibbon
              netAmount={840}
              youOweList={[{ name: 'Aman', amount: 320 }, { name: 'Isha', amount: 220 }]}
              owesYouList={[{ name: 'Rhea', amount: 760 }, { name: 'Kabir', amount: 300 }]}
            />
            <div className="panel-soft flex items-center gap-3 px-4 py-4">
              <div className="h-10 w-10 rounded-full panel-soft flex items-center justify-center text-[var(--color-success)]">
                <Shield size={18} />
              </div>
              <div>
                <div className="font-medium text-[var(--color-text-primary)]">Private by default</div>
                <div className="text-sm text-[var(--color-text-secondary)]">Only your groups and balances stay in view.</div>
              </div>
            </div>
          </div>
        </aside>

        <section className="panel flex flex-col justify-center p-6 md:p-8 lg:p-10">
          <div className="lg:hidden mb-8 flex items-center gap-3">
            <Link to="/" className="flex items-center gap-3">
              <img src="/logo.png" alt="Spendi" className="h-8 w-8 object-contain" />
              <span className="text-2xl tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
                Spendi
              </span>
            </Link>
          </div>

          <div className="max-w-md">
            <div className="space-y-3">
              <div className="section-kicker">{isLogin ? 'Welcome back' : 'Create account'}</div>
              <h2 className="section-title text-4xl md:text-5xl">
                {isLogin ? 'Pick up where you left off.' : 'Start a cleaner settle-up.'}
              </h2>
              <p className="section-copy">
                {isLogin
                  ? 'Open your balances, groups, and recent splits.'
                  : 'Set up a profile for your shared expenses and invite the people who matter.'}
              </p>
            </div>

            {error && (
              <div className="mt-6 rounded-2xl border border-[rgba(242,109,143,0.28)] bg-[rgba(242,109,143,0.10)] px-4 py-3 text-sm text-[var(--color-text-primary)]">
                {error}
              </div>
            )}

            <button
              onClick={handleGoogleSignIn}
              className="button-secondary mt-6 w-full px-4 py-3.5 text-sm font-semibold"
            >
              <Users size={16} />
              Continue with Google
            </button>

            <div className="my-8 flex items-center gap-4">
              <div className="h-px flex-1 bg-[var(--color-border)]" />
              <span className="section-kicker">or use email</span>
              <div className="h-px flex-1 bg-[var(--color-border)]" />
            </div>

            <form className="space-y-4" onSubmit={handleSubmit}>
              {!isLogin && (
                <>
                  <div>
                    <label className="section-kicker mb-2 block">Full name</label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="field px-4 py-3.5"
                      placeholder="Aman Sharma"
                    />
                  </div>
                  <div>
                    <label className="section-kicker mb-2 block">Phone number</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="field px-4 py-3.5"
                      placeholder="+91 98765 43210"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="section-kicker mb-2 block">Email address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="field px-4 py-3.5"
                  placeholder="you@example.com"
                />
              </div>

              <div>
                <label className="section-kicker mb-2 block">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="field px-4 py-3.5"
                  placeholder="••••••••"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="button-primary mt-2 w-full px-4 py-3.5 text-sm font-semibold disabled:opacity-50"
              >
                {loading ? <Loader2 className="animate-spin" size={18} /> : isLogin ? 'Sign in' : 'Create account'}
              </button>
            </form>

            <div className="mt-8 flex items-center justify-between gap-3 text-sm">
              <button
                onClick={() => setIsLogin((value) => !value)}
                className="button-quiet font-semibold"
              >
                {isLogin ? "Don't have an account? Sign up" : 'Already have an account? Sign in'}
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
