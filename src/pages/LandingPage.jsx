import { useState, useMemo, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, ChevronDown, Menu, RotateCcw, X } from 'lucide-react';
import { SpendiLogo } from '../components/ui/SpendiLogo';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { formatINR } from '../utils/format';

const SplitCalculator = () => {
  const [amount, setAmount] = useState('3240');
  const [splitType, setSplitType] = useState('equal');
  const [participants, setParticipants] = useState([
    { name: 'You', exact: '1080', percent: '34', shares: '1' },
    { name: 'Aman', exact: '1080', percent: '33', shares: '1' },
    { name: 'Isha', exact: '1080', percent: '33', shares: '1' },
  ]);

  const amountValue = Math.max(0, Number(amount) || 0);

  const computedShares = useMemo(() => {
    if (splitType === 'equal') {
      const equal = participants.length > 0 ? amountValue / participants.length : 0;
      return participants.map((p) => ({ ...p, computed: equal }));
    }
    if (splitType === 'exact') {
      return participants.map((p) => ({ ...p, computed: Math.max(0, Number(p.exact) || 0) }));
    }
    if (splitType === 'shares') {
      const totalShares = participants.reduce((sum, p) => sum + Math.max(0, Number(p.shares) || 0), 0);
      return participants.map((p) => {
        const w = Math.max(0, Number(p.shares) || 0);
        return { ...p, computed: totalShares > 0 ? amountValue * (w / totalShares) : 0 };
      });
    }
    return participants.map((p) => ({
      ...p,
      computed: amountValue * ((Math.max(0, Number(p.percent) || 0)) / 100),
    }));
  }, [amountValue, participants, splitType]);

  const exactSum = computedShares.reduce((sum, p) => sum + p.computed, 0);
  const percentSum = participants.reduce((sum, p) => sum + (Number(p.percent) || 0), 0);
  const sharesSum = participants.reduce((sum, p) => sum + Math.max(0, Number(p.shares) || 0), 0);

  const isBalanced =
    splitType === 'equal' ||
    (splitType === 'shares' && sharesSum > 0) ||
    (splitType === 'exact' && Math.abs(exactSum - amountValue) < 0.5) ||
    (splitType === 'percent' && Math.abs(percentSum - 100) < 0.1);

  const updateField = (index, field, val) => {
    setParticipants((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: val };
      return next;
    });
  };

  const resetCalculator = () => {
    setAmount('3240');
    setSplitType('equal');
    setParticipants([
      { name: 'You', exact: '1080', percent: '34', shares: '1' },
      { name: 'Aman', exact: '1080', percent: '33', shares: '1' },
      { name: 'Isha', exact: '1080', percent: '33', shares: '1' },
    ]);
  };

  return (
    <div className="panel-strong p-6 sm:p-8 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="section-title text-xl sm:text-2xl">Interactive split calculator</h3>
          <p className="section-copy text-sm mt-1">Adjust the total or switch split modes to check shares before saving.</p>
        </div>
        <button
          type="button"
          onClick={resetCalculator}
          className="button-quiet text-xs px-2.5 py-1.5"
        >
          <RotateCcw size={14} strokeWidth={1.5} />
          <span>Reset</span>
        </button>
      </div>

      <div className="space-y-2">
        <label htmlFor="landing-calc-amount" className="block text-sm font-medium text-[var(--color-text-primary)]">
          Total bill
        </label>
        <div className="focus-well flex items-center rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)]">
          <span className="pl-3.5 pr-2 data-number text-xl text-[var(--color-text-muted)] select-none">₹</span>
          <input
            id="landing-calc-amount"
            type="number"
            min="0"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full bg-transparent border-0 py-3 pr-4 data-number text-2xl text-[var(--color-text-primary)] focus:outline-none"
            placeholder="0"
          />
        </div>
      </div>

      <div className="space-y-2">
        <span className="block text-sm font-medium text-[var(--color-text-primary)]">Split mode</span>
        <div className="segmented-track grid grid-cols-4">
          {[
            ['equal', 'Equal'],
            ['exact', 'Exact'],
            ['percent', 'Percent'],
            ['shares', 'Shares'],
          ].map(([value, label]) => {
            const active = splitType === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => setSplitType(value)}
                className={`relative py-2 text-xs sm:text-sm font-medium rounded-[var(--radius-pill)] transition-colors duration-150 ${
                  active ? 'text-[var(--color-text-primary)]' : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="landing-split-mode"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="segmented-pill"
                  />
                )}
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="divide-y divide-[var(--color-border)] border border-[var(--color-border)] rounded-[var(--radius-md)] overflow-hidden bg-[var(--color-surface-elevated)]">
        {computedShares.map((participant, index) => (
          <div key={participant.name} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <div className="font-medium text-sm text-[var(--color-text-primary)]">{participant.name}</div>
              <div className="text-xs text-[var(--color-text-muted)]">
                {splitType === 'equal'
                  ? 'Even share'
                  : splitType === 'exact'
                  ? 'Exact amount'
                  : splitType === 'shares'
                  ? 'Weighted share'
                  : 'Percentage share'}
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {splitType === 'exact' && (
                <div className="focus-well flex items-center rounded-[var(--radius-xs)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2 py-1">
                  <span className="text-xs text-[var(--color-text-muted)] mr-1">₹</span>
                  <input
                    aria-label={`${participant.name} exact amount`}
                    type="number"
                    min="0"
                    inputMode="decimal"
                    value={participant.exact}
                    onChange={(e) => updateField(index, 'exact', e.target.value)}
                    className="w-16 bg-transparent text-right data-number text-base sm:text-sm focus:outline-none"
                  />
                </div>
              )}

              {splitType === 'percent' && (
                <div className="focus-well flex items-center rounded-[var(--radius-xs)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2 py-1">
                  <input
                    aria-label={`${participant.name} percentage`}
                    type="number"
                    min="0"
                    max="100"
                    inputMode="decimal"
                    value={participant.percent}
                    onChange={(e) => updateField(index, 'percent', e.target.value)}
                    className="w-12 bg-transparent text-right data-number text-base sm:text-sm focus:outline-none"
                  />
                  <span className="text-xs text-[var(--color-text-muted)] ml-1">%</span>
                </div>
              )}

              {splitType === 'shares' && (
                <div className="focus-well flex items-center rounded-[var(--radius-xs)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2 py-1">
                  <input
                    aria-label={`${participant.name} shares`}
                    type="number"
                    min="0"
                    step="0.5"
                    inputMode="decimal"
                    value={participant.shares}
                    onChange={(e) => updateField(index, 'shares', e.target.value)}
                    className="w-12 bg-transparent text-right data-number text-base sm:text-sm focus:outline-none"
                  />
                  <span className="text-xs text-[var(--color-text-muted)] ml-1">x</span>
                </div>
              )}

              <div className="text-right min-w-[5.5rem]">
                <div className="data-number text-sm text-[var(--color-text-primary)]">
                  {formatINR(participant.computed)}
                </div>
                <div className="data-number text-xs text-[var(--color-text-muted)]">
                  {amountValue > 0 ? `${Math.round((participant.computed / amountValue) * 100)}%` : '0%'}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {splitType !== 'equal' && (
        <div
          className={`flex items-center justify-between px-3.5 py-2.5 text-xs font-medium ${
            isBalanced ? 'tag-positive' : 'tag-warning'
          }`}
        >
          <span>
            {splitType === 'exact'
              ? `Allocated ${formatINR(exactSum)} of ${formatINR(amountValue)}`
              : splitType === 'shares'
              ? `${sharesSum} total ${sharesSum === 1 ? 'share' : 'shares'}`
              : `Allocated ${percentSum.toFixed(0)}% of 100%`}
          </span>
          <span className="data-number">
            {splitType === 'shares'
              ? isBalanced
                ? 'Proportional'
                : 'Add share'
              : isBalanced
              ? 'Balanced'
              : splitType === 'exact'
              ? `${formatINR(amountValue - exactSum)} left`
              : `${(100 - percentSum).toFixed(0)}% left`}
          </span>
        </div>
      )}
    </div>
  );
};

const FAQAccordion = () => {
  const [openIndex, setOpenIndex] = useState(0);

  const faqs = [
    {
      q: 'How does Spendi keep track of balances with friends?',
      a: 'Add a shared bill, select who paid and how it splits, and Spendi updates each person’s running net balance automatically without spreadsheets.',
    },
    {
      q: 'Can I split bills unequally or by percentage?',
      a: 'Yes. Every expense supports equal splits, exact amounts, custom percentages, or shares, and validates that every rupee is accounted for.',
    },
    {
      q: 'How do group invite links work?',
      a: 'Create a group for a trip or apartment, copy the invite link, and anyone who joins sees the shared ledger and simplified settlement plan.',
    },
    {
      q: 'Does it work well on a phone?',
      a: 'Yes. The dashboard, expense entry, receipt scanning, and settle-up flows are built for mobile viewports with bottom navigation and readable tables.',
    },
  ];

  return (
    <div className="divide-y divide-[var(--color-border)] border-y border-[var(--color-border)]">
      {faqs.map((faq, idx) => {
        const isOpen = openIndex === idx;
        return (
          <div key={faq.q}>
            <button
              type="button"
              onClick={() => setOpenIndex(isOpen ? null : idx)}
              aria-expanded={isOpen}
              className="flex w-full items-center justify-between gap-4 py-5 text-left transition-colors duration-150 hover:text-[var(--color-accent-ink)]"
            >
              <span className="font-display font-medium text-base sm:text-lg text-[var(--color-text-primary)]">
                {faq.q}
              </span>
              <ChevronDown
                size={18}
                strokeWidth={1.5}
                className={`shrink-0 text-[var(--color-text-muted)] transition-transform duration-200 ${
                  isOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="pb-5 pr-8"
                >
                  <p className="section-copy text-sm sm:text-base max-w-[65ch]">{faq.a}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
};

const HeroLedgerPreview = () => {
  const sampleItems = [
    { title: 'Homestay in Coorg', payer: 'You paid', total: 6400, share: 1600 },
    { title: 'Highway fuel & tolls', payer: 'Aman paid', total: 1480, share: 370 },
    { title: 'Seafood dinner', payer: 'Isha paid', total: 2120, share: 530 },
  ];

  return (
    <div className="panel-strong overflow-hidden">
      <div className="px-5 py-4 border-b border-[var(--color-border)] flex items-center justify-between gap-3 bg-[var(--color-surface)]">
        <div>
          <div className="text-xs text-[var(--color-text-muted)]">Sample ledger</div>
          <div className="font-display font-semibold text-base text-[var(--color-text-primary)]">
            Coorg Weekend · 4 people
          </div>
        </div>
        <span className="tag-accent px-2.5 py-1 text-xs font-medium">3 bills</span>
      </div>

      <div className="divide-y divide-[var(--color-border)] bg-[var(--color-surface-elevated)]">
        {sampleItems.map((item) => (
          <div key={item.title} className="px-5 py-3.5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-sm font-medium text-[var(--color-text-primary)] truncate">{item.title}</div>
              <div className="text-xs text-[var(--color-text-muted)] mt-0.5">{item.payer}</div>
            </div>
            <div className="text-right shrink-0">
              <div className="data-number text-sm text-[var(--color-text-primary)]">{formatINR(item.total)}</div>
              <div className="data-number text-xs text-[var(--color-text-muted)]">{formatINR(item.share)} each</div>
            </div>
          </div>
        ))}
      </div>

      {/* Receipt notch hairline divider */}
      <div className="px-5 py-4 bg-[var(--color-surface)] border-t border-dashed border-[var(--color-border-strong)] space-y-2.5">
        <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
          <span>Aman owes You</span>
          <span className="data-number text-[var(--color-positive)]">+{formatINR(1020)}</span>
        </div>
        <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
          <span>Isha owes You</span>
          <span className="data-number text-[var(--color-positive)]">+{formatINR(380)}</span>
        </div>
        <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
          <span>Rhea owes You</span>
          <span className="data-number text-[var(--color-positive)]">+{formatINR(2500)}</span>
        </div>
        <div className="pt-2.5 border-t border-[var(--color-border)] flex items-center justify-between">
          <span className="text-sm font-medium text-[var(--color-text-primary)]">Your net balance</span>
          <span className="data-number text-lg text-[var(--color-positive)]">+{formatINR(3900)}</span>
        </div>
      </div>
    </div>
  );
};

export const LandingPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const navRef = useRef(null);

  useEffect(() => {
    if (!isMenuOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setIsMenuOpen(false);
    };
    const onClickOutside = (e) => {
      if (navRef.current && !navRef.current.contains(e.target)) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [isMenuOpen]);

  const scrollToSection = (id) => {
    setIsMenuOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="app-shell min-h-[100dvh] overflow-x-hidden bg-[var(--color-bg)] text-[var(--color-text-primary)]">
      <header className="topnav sticky top-0 z-40 h-16 px-4 sm:px-6 lg:px-8">
        <nav ref={navRef} className="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 relative" aria-label="Landing navigation">
          <SpendiLogo to="/" />

          <div className="hidden md:flex items-center gap-1">
            <button type="button" onClick={() => scrollToSection('features')} className="button-quiet">
              How it works
            </button>
            <button type="button" onClick={() => scrollToSection('faq')} className="button-quiet">
              FAQ
            </button>
          </div>

          <div className="hidden md:flex items-center gap-2">
            <ThemeToggle />
            {!user && (
              <Link to="/auth" className="button-quiet">
                Log in
              </Link>
            )}
            <button
              type="button"
              onClick={() => navigate(user ? '/dashboard' : '/auth')}
              className="button-primary"
            >
              {user ? 'Open dashboard' : 'Get started'}
            </button>
          </div>

          <div className="flex items-center gap-1.5 md:hidden">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setIsMenuOpen((value) => !value)}
              className="icon-btn border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text-primary)]"
              aria-label={isMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={isMenuOpen}
            >
              {isMenuOpen ? <X size={18} strokeWidth={1.5} /> : <Menu size={18} strokeWidth={1.5} />}
            </button>
          </div>

          <AnimatePresence>
            {isMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="absolute left-0 right-0 top-[calc(100%+8px)] panel-strong p-3 md:hidden z-50"
              >
                <div className="flex flex-col gap-1.5">
                  <button type="button" onClick={() => scrollToSection('features')} className="button-quiet justify-start w-full">
                    How it works
                  </button>
                  <button type="button" onClick={() => scrollToSection('faq')} className="button-quiet justify-start w-full">
                    FAQ
                  </button>
                  {!user && (
                    <Link to="/auth" onClick={() => setIsMenuOpen(false)} className="button-quiet justify-start w-full">
                      Log in
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      navigate(user ? '/dashboard' : '/auth');
                    }}
                    className="button-primary w-full mt-1"
                  >
                    {user ? 'Open dashboard' : 'Get started'}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </nav>
      </header>

      <main>
        {/* Hero */}
        <section className="px-4 pt-12 pb-16 sm:px-6 lg:px-8 lg:pt-20 lg:pb-24">
          <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-6"
            >
              <h1 className="section-title text-4xl leading-[1.06] sm:text-5xl lg:text-[56px]">
                Split bills without the awkward math
              </h1>
              <p className="section-copy text-base sm:text-lg max-w-[44ch]">
                Track shared dinners, flat rent, and weekend trips. See who owes whom in one clean ledger and settle up fast.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => navigate(user ? '/dashboard' : '/auth')}
                  className="button-primary px-6 py-3"
                >
                  <span>{user ? 'Open dashboard' : 'Get started'}</span>
                  <ArrowRight size={16} strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('features')}
                  className="button-secondary px-6 py-3"
                >
                  Try split calculator
                </button>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            >
              <HeroLedgerPreview />
            </motion.div>
          </div>
        </section>

        {/* Interactive Split + Core Principles */}
        <section id="features" className="px-4 py-14 sm:px-6 lg:px-8 lg:py-20 border-t border-[var(--color-border)]">
          <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-start">
            <SplitCalculator />

            <div className="space-y-8 lg:pt-2">
              <div className="space-y-3">
                <div className="section-label">How it works</div>
                <h2 className="section-title text-3xl sm:text-4xl">
                  Built around settlement, not bookkeeping
                </h2>
                <p className="section-copy text-base max-w-[48ch]">
                  Spendi keeps the running answer at the top so friends and roommates never have to cross-check spreadsheets.
                </p>
              </div>

              <div className="divide-y divide-[var(--color-border)] border-t border-[var(--color-border)]">
                {[
                  ['Balances first', 'Your dashboard opens with net owed and receivable totals before individual rows.'],
                  ['Four split modes', 'Divide equally, assign exact amounts, allocate percentages, or weight by shares.'],
                  ['Receipt OCR and groups', 'Scan printed receipts into expense fields and invite trip groups with a single link.'],
                ].map(([title, copy]) => (
                  <div key={title} className="py-5 space-y-1.5">
                    <h3 className="font-display font-medium text-base text-[var(--color-text-primary)]">{title}</h3>
                    <p className="section-copy text-sm max-w-[50ch]">{copy}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="px-4 py-14 sm:px-6 lg:px-8 lg:py-20 border-t border-[var(--color-border)]">
          <div className="mx-auto max-w-4xl space-y-8">
            <h2 className="section-title text-3xl sm:text-4xl">Frequently asked questions</h2>
            <FAQAccordion />
          </div>
        </section>

        {/* Closing CTA */}
        <section className="px-4 pb-16 pt-4 sm:px-6 lg:px-8 lg:pb-24">
          <div className="mx-auto max-w-6xl panel-strong p-8 sm:p-12 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <h2 className="section-title text-2xl sm:text-3xl">Split the bill, keep the friendship</h2>
              <p className="section-copy text-sm sm:text-base">
                Open Spendi, log shared expenses in seconds, and keep every trip and household clear.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <button
                type="button"
                onClick={() => navigate(user ? '/dashboard' : '/auth')}
                className="button-primary px-6 py-3"
              >
                <span>{user ? 'Open dashboard' : 'Get started'}</span>
                <ArrowRight size={16} strokeWidth={1.5} />
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--color-border)] px-4 py-8 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-[var(--color-text-muted)]">
          <div className="flex items-center gap-3">
            <SpendiLogo to="/" size="sm" />
            <span>© 2026 Spendi</span>
          </div>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => scrollToSection('features')} className="hover:text-[var(--color-text-primary)] transition-colors">
              How it works
            </button>
            <button type="button" onClick={() => scrollToSection('faq')} className="hover:text-[var(--color-text-primary)] transition-colors">
              FAQ
            </button>
            <Link to={user ? '/dashboard' : '/auth'} className="hover:text-[var(--color-text-primary)] transition-colors">
              {user ? 'Dashboard' : 'Sign in'}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
