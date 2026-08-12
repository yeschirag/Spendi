import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { motion, AnimatePresence } from 'framer-motion';
import { GlassButton } from '../components/ui/GlassButton';
import { SettlementRibbon } from '../components/ui/SettlementRibbon';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Menu,
  Shield,
  Sparkles,
  Users,
  X,
} from 'lucide-react';

const heroBalances = {
  netAmount: -1240,
  youOweList: [
    { name: 'Aman', amount: 420 },
    { name: 'Isha', amount: 360 },
    { name: 'Rhea', amount: 460 },
  ],
  owesYouList: [
    { name: 'Kabir', amount: 900 },
    { name: 'Meera', amount: 340 },
  ],
};

const SplitCalculator = () => {
  const [amount, setAmount] = useState('3240');
  const [splitType, setSplitType] = useState('equal');
  const [participants, setParticipants] = useState([
    { name: 'You', share: 1 },
    { name: 'Aman', share: 1 },
    { name: 'Isha', share: 1 },
  ]);

  const amountValue = Number(amount) || 0;
  const equalShare = amountValue / participants.length || 0;

  const totalShare = participants.reduce((sum, participant) => sum + (Number(participant.share) || 0), 0) || 1;

  const shares = participants.map((participant) => {
    if (splitType === 'equal') {
      return { ...participant, value: equalShare };
    }
    return { ...participant, value: amountValue * (participant.share / totalShare) };
  });

  return (
    <div className="panel relative overflow-hidden p-6 md:p-8">
      <div className="absolute inset-0 subtle-grid opacity-25" />
      <div className="relative space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="section-kicker">Live split</div>
            <h3 className="section-title mt-2 text-3xl md:text-4xl text-[var(--color-text-primary)]">
              See the math before you tap save.
            </h3>
          </div>
          <div className="hidden sm:flex items-center gap-2 chip">
            <Shield size={14} />
            UPI-ready
          </div>
        </div>

        <div>
          <label className="section-kicker mb-2 block">Total bill</label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl text-[var(--color-text-muted)] data-number">₹</span>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="field data-number w-full py-4 pl-10 pr-4 text-2xl md:text-3xl"
              placeholder="0"
            />
          </div>
        </div>

        <div>
          <label className="section-kicker mb-2 block">Split mode</label>
          <div className="grid grid-cols-3 gap-2">
            {[
              ['equal', 'Equal'],
              ['exact', 'Exact'],
              ['share', 'Custom'],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setSplitType(value)}
                className={`chip justify-center py-3 ${splitType === value ? 'chip-active' : ''}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {shares.map((participant, index) => (
            <div key={participant.name} className="panel-soft flex items-center justify-between gap-4 px-4 py-3">
              <div>
                <div className="font-medium text-[var(--color-text-primary)]">{participant.name}</div>
                <div className="text-xs text-[var(--color-text-muted)]">
                  {splitType === 'equal' ? 'Even split' : 'Custom share'}
                </div>
              </div>
              <div className="text-right">
                <div className="data-number text-lg text-[var(--color-text-primary)]">₹{participant.value.toFixed(0)}</div>
                <div className="text-xs text-[var(--color-text-muted)]">
                  {splitType === 'equal' ? `${participants.length} people` : `${Math.round((participant.share / totalShare) * 100)}%`}
                </div>
              </div>
              {splitType !== 'equal' && (
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={participant.share}
                  onChange={(e) => {
                    const next = [...participants];
                    next[index].share = Number(e.target.value);
                    setParticipants(next);
                  }}
                  className="hidden sm:block w-24 accent-[var(--color-accent)]"
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const FAQAccordion = () => {
  const [openIndex, setOpenIndex] = useState(0);

  const faqs = [
    {
      q: 'How does Spendi help with friends?',
      a: 'It keeps the balance sheet simple: add the bill, choose who was involved, and see exactly who owes whom without mental math.',
    },
    {
      q: 'Is this built for India?',
      a: 'Yes. The flow is tuned for shared dinners, trips, roommates, and UPI-style settling between people who already know each other.',
    },
    {
      q: 'Can I settle quickly on mobile?',
      a: 'That is the point. The mobile layout keeps the add-expense flow and settle-up actions in thumb reach.',
    },
    {
      q: 'What makes it different?',
      a: 'The interface treats balances like a live conversation, not a spreadsheet. The result is faster decisions and less awkward back-and-forth.',
    },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-3">
      {faqs.map((faq, idx) => (
        <div key={faq.q} className="panel px-5 md:px-6">
          <button
            onClick={() => setOpenIndex(openIndex === idx ? null : idx)}
            className="flex w-full items-center justify-between gap-4 py-5 text-left"
          >
            <span className="section-title text-xl md:text-2xl text-[var(--color-text-primary)]">{faq.q}</span>
            <span className="text-[var(--color-text-muted)]">{openIndex === idx ? '−' : '+'}</span>
          </button>
          <div className={`grid transition-all duration-300 ${openIndex === idx ? 'grid-rows-[1fr] pb-5' : 'grid-rows-[0fr]'}`}>
            <p className="overflow-hidden section-copy">{faq.a}</p>
          </div>
        </div>
      ))}
    </div>
  );
};

export const LandingPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const closeMenu = () => setIsMenuOpen(false);

  return (
    <div className="app-shell min-h-screen overflow-x-hidden text-[var(--color-text-primary)]">
      <header className="sticky top-0 z-40 px-4 pt-4 md:px-6 lg:px-8">
        <nav className="nav-shell mx-auto flex max-w-6xl items-center justify-between rounded-[1.5rem] px-4 py-3 md:px-6">
          <Link to="/" className="flex items-center gap-3">
            <img src="/logo.png" alt="Spendi" className="h-8 w-8 object-contain" />
            <div className="text-3xl tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
              Spendi
            </div>
          </Link>

          <div className="hidden md:flex items-center gap-2">
            <button onClick={() => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })} className="button-quiet px-4 py-2 text-sm font-medium">
              Features
            </button>
            <button onClick={() => document.getElementById('faq')?.scrollIntoView({ behavior: 'smooth' })} className="button-quiet px-4 py-2 text-sm font-medium">
              FAQ
            </button>
          </div>

          <div className="hidden md:flex items-center gap-3">
            {!user && (
              <GlassButton onClick={() => navigate('/auth')} className="button-quiet px-4 py-2 text-sm font-medium">
                Log in
              </GlassButton>
            )}
            <button
              onClick={() => navigate(user ? '/dashboard' : '/auth')}
              className="button-primary px-5 py-2.5 text-sm font-semibold"
            >
              {user ? 'Open dashboard' : 'Get started'}
            </button>
          </div>

          <button
            onClick={() => setIsMenuOpen((value) => !value)}
            className="md:hidden button-secondary h-10 w-10"
            aria-label="Toggle menu"
          >
            {isMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>

          <AnimatePresence>
            {isMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="absolute left-4 right-4 top-full mt-3 rounded-[1.4rem] panel p-4 md:hidden"
              >
                <div className="flex flex-col gap-2">
                  <button onClick={() => { closeMenu(); document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' }); }} className="button-secondary px-4 py-3 text-sm font-semibold">
                    Features
                  </button>
                  <button onClick={() => { closeMenu(); document.getElementById('faq')?.scrollIntoView({ behavior: 'smooth' }); }} className="button-secondary px-4 py-3 text-sm font-semibold">
                    FAQ
                  </button>
                  <button
                    onClick={() => { closeMenu(); navigate(user ? '/dashboard' : '/auth'); }}
                    className="button-primary px-4 py-3 text-sm font-semibold"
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
        <section className="px-4 pt-10 md:px-6 lg:px-8">
          <div className="mx-auto grid max-w-6xl items-center gap-8 py-10 md:py-16 lg:grid-cols-[1.05fr_0.95fr]">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: 'easeOut' }}
              className="space-y-6"
            >
              <div className="inline-flex items-center gap-2 chip">
                <Sparkles size={14} />
                Split bills without the awkward math
              </div>
              <h1 className="section-title max-w-2xl text-5xl leading-[0.92] sm:text-6xl md:text-7xl">
                One glance shows who owes whom, and one tap settles it.
              </h1>
              <p className="section-copy max-w-2xl text-base md:text-lg">
                Built for Indian friend groups, roommate life, weekend trips, and the UPI settle-up that should have happened already.
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <button onClick={() => navigate(user ? '/dashboard' : '/auth')} className="button-primary px-6 py-3.5 text-sm font-semibold">
                  {user ? 'Go to dashboard' : 'Start free'}
                  <ArrowRight size={16} />
                </button>
                <button onClick={() => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })} className="button-secondary px-6 py-3.5 text-sm font-semibold">
                  See how it works
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-sm text-[var(--color-text-secondary)]">
                <div className="chip">
                  <Users size={14} />
                  Trip groups
                </div>
                <div className="chip">
                  <Clock size={14} />
                  Fast add flow
                </div>
                <div className="chip">
                  <CheckCircle2 size={14} />
                  Clear settle-up state
                </div>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: 'easeOut', delay: 0.1 }}
              className="space-y-4"
            >
              <SettlementRibbon
                netAmount={-1240}
                youOweList={heroBalances.youOweList}
                owesYouList={heroBalances.owesYouList}
                className="shadow-[0_24px_72px_rgba(4,8,20,0.3)]"
              />
              <div className="panel-soft p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="section-kicker">What Spendi is for</div>
                    <p className="mt-2 section-copy text-sm">
                      Dinner splits, rent shares, and trips where nobody wants to keep a spreadsheet open.
                    </p>
                  </div>
                  <div className="h-12 w-12 rounded-full panel-soft flex items-center justify-center text-[var(--color-success)]">
                    <Shield size={18} />
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        <section id="features" className="px-4 py-8 md:px-6 lg:px-8 md:py-12">
          <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[1fr_1fr]">
            <SplitCalculator />

            <div className="space-y-6">
              <div className="panel p-6 md:p-8">
                <div className="section-kicker">Why it feels different</div>
                <h2 className="section-title mt-3 text-3xl md:text-4xl">
                  The interface is built around settlement, not bookkeeping.
                </h2>
                <p className="section-copy mt-4">
                  That means the UI gives you the answer first, then the actions that resolve it. The result is less scanning, less second-guessing, and a quicker settle-up.
                </p>
              </div>

              <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-1">
                {[
                  ['Balances first', 'The dashboard opens with the net view, then the details underneath.'],
                  ['Fast entry', 'Add an expense with a bill amount, participants, and a split mode without clutter.'],
                  ['Made for groups', 'Trips, rooms, and recurring circles stay readable as the list grows.'],
                ].map(([title, copy]) => (
                  <div key={title} className="panel-soft p-5">
                    <div className="section-kicker">{title}</div>
                    <p className="section-copy mt-2 text-sm">{copy}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section id="faq" className="px-4 py-8 md:px-6 lg:px-8 md:py-14">
          <div className="mx-auto max-w-6xl">
            <div className="mb-6 md:mb-8">
              <div className="section-kicker">Frequently asked</div>
              <h2 className="section-title mt-2 text-3xl md:text-5xl">A few quick questions.</h2>
            </div>
            <FAQAccordion />
          </div>
        </section>

        <section className="px-4 pb-16 md:px-6 lg:px-8 md:pb-24">
          <div className="mx-auto max-w-6xl panel p-6 md:p-8 text-center">
            <h2 className="section-title text-3xl md:text-5xl">Split the bill, keep the friendship.</h2>
            <p className="section-copy mx-auto mt-4 max-w-2xl">
              Open Spendi, add the bill, and settle the balance while the conversation is still easy.
            </p>
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <button onClick={() => navigate(user ? '/dashboard' : '/auth')} className="button-primary px-6 py-3.5 text-sm font-semibold">
                {user ? 'Open dashboard' : 'Try it now'}
                <ArrowRight size={16} />
              </button>
              <button onClick={() => document.getElementById('faq')?.scrollIntoView({ behavior: 'smooth' })} className="button-secondary px-6 py-3.5 text-sm font-semibold">
                Read the FAQ
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
