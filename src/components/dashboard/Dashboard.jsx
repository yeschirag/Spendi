import { useMemo } from 'react';
import { useAppContext } from '../../context/AppContext';
import { useNavigate } from 'react-router-dom';
import { Wallet, TrendingDown, TrendingUp, Users, ArrowRight, Plus, Receipt, Clock } from 'lucide-react';
import { CategoryIcon } from '../../utils/icons';
import { Chart as ChartJS, ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement } from 'chart.js';
import { Doughnut, Bar } from 'react-chartjs-2';
import { SettlementRibbon } from '../ui/SettlementRibbon';

ChartJS.register(ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement);

export const Dashboard = () => {
  const { expenses, balances, friends, user } = useAppContext();
  const navigate = useNavigate();

  const currentMonth = new Date().getMonth();
  const currentYear = new Date().getFullYear();

  const personalExpenses = expenses
    .filter((expense) => {
      const expenseDate = new Date(expense.date);
      return (
        expense.paidBy === 'You' &&
        expenseDate.getMonth() === currentMonth &&
        expenseDate.getFullYear() === currentYear
      );
    })
    .reduce((total, expense) => total + expense.amount, 0);

  const youOweList = balances?.youOwe || [];
  const owesYouList = balances?.owesYou || [];

  const youOwe = youOweList.reduce((sum, item) => sum + item.amount, 0);
  const othersOwe = owesYouList.reduce((sum, item) => sum + item.amount, 0);
  const netBalance = othersOwe - youOwe;

  const firstName = useMemo(() => {
    const fullName = user?.user_metadata?.full_name || '';
    return fullName ? fullName.split(' ')[0] : (user?.email ? user.email.split('@')[0] : 'there');
  }, [user]);

  const expensesByCategory = expenses.reduce((acc, exp) => {
    if (exp.paidBy === 'You') {
      acc[exp.category] = (acc[exp.category] || 0) + exp.amount;
    }
    return acc;
  }, {});

  const categoryLabels = Object.keys(expensesByCategory);
  const categoryData = Object.values(expensesByCategory);

  const doughnutData = {
    labels: categoryLabels.length ? categoryLabels : ['No Data'],
    datasets: [
      {
        data: categoryData.length ? categoryData : [1],
        backgroundColor: categoryData.length
          ? ['#F5F1E8', '#D95B8A', '#2EC9B8', '#F4B54A', '#8A94B4', '#92A1D3']
          : ['#8A94B4'],
        borderWidth: 0,
      },
    ],
  };

  const weeklyData = [0, 0, 0, 0, 0, 0, 0];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  expenses.forEach((exp) => {
    if (exp.paidBy === 'You') {
      const expDate = new Date(exp.date);
      expDate.setHours(0, 0, 0, 0);
      const diffTime = Math.abs(today - expDate);
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      if (diffDays < 7) {
        const index = 6 - diffDays;
        weeklyData[index] += exp.amount;
      }
    }
  });

  const weekLabels = [...Array(7)].map((_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (6 - i));
    return d.toLocaleDateString('en-US', { weekday: 'short' });
  });

  const barData = {
    labels: weekLabels,
    datasets: [
      {
        label: 'Spending',
        data: weeklyData,
        backgroundColor: '#D95B8A',
        borderRadius: 10,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: { color: 'rgba(211,218,238,0.7)' },
      },
      y: {
        grid: { color: 'rgba(221,229,244,0.06)' },
        border: { display: false },
        ticks: { display: false },
      },
    },
  };

  const metricCards = [
    {
      title: 'Net balance',
      value: `${netBalance >= 0 ? '+' : '-'}₹${Math.abs(netBalance).toFixed(0)}`,
      icon: Wallet,
      tone: netBalance >= 0 ? 'text-[var(--color-success)]' : 'text-[var(--color-destructive)]',
      note: netBalance >= 0 ? 'Money to receive' : 'Money to settle',
    },
    {
      title: 'You owe',
      value: `₹${youOwe.toFixed(0)}`,
      icon: TrendingDown,
      tone: 'text-[var(--color-destructive)]',
      note: `${youOweList.length} people waiting`,
    },
    {
      title: 'Owed to you',
      value: `₹${othersOwe.toFixed(0)}`,
      icon: TrendingUp,
      tone: 'text-[var(--color-success)]',
      note: `${owesYouList.length} people paying`,
    },
    {
      title: 'This month',
      value: `₹${personalExpenses.toFixed(0)}`,
      icon: Receipt,
      tone: 'text-[var(--color-warning)]',
      note: 'Personal spend',
    },
  ];

  const recentExpenses = expenses.slice(0, 6);

  return (
    <div className="flex-1 mx-auto w-full max-w-7xl px-4 pb-32 pt-6 md:px-8 lg:px-12">
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="space-y-3">
          <div className="section-kicker">Dashboard</div>
          <h1 className="section-title text-4xl md:text-6xl">
            Good to see you, {firstName}.
          </h1>
          <p className="section-copy max-w-2xl text-sm md:text-lg">
            A clear read on who owes what, what changed today, and the fastest path to settle it.
          </p>
        </div>
        <div className="hidden md:block text-right">
          <div className="section-kicker">Updated</div>
          <div className="data-number mt-1 text-xl text-[var(--color-text-primary)]">Just now</div>
        </div>
      </div>

      <SettlementRibbon
        netAmount={netBalance}
        youOweList={youOweList}
        owesYouList={owesYouList}
        onSettle={() => navigate('/friends')}
        className="mb-6"
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4 mb-6">
        {metricCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.title} className="panel-soft p-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="section-kicker">{card.title}</div>
                  <div className={`data-number mt-3 text-3xl md:text-4xl ${card.tone}`}>{card.value}</div>
                  <div className="section-copy mt-2 text-sm">{card.note}</div>
                </div>
                <div className="h-12 w-12 rounded-full panel-soft flex items-center justify-center text-[var(--color-text-primary)]">
                  <Icon size={20} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mb-8 flex flex-col gap-3 sm:flex-row">
        <button onClick={() => navigate('/add-expense')} className="button-primary px-6 py-3.5 text-sm font-semibold">
          <Plus size={16} />
          Add expense
        </button>
        {youOweList.length > 0 && (
          <button onClick={() => navigate('/friends')} className="button-secondary px-6 py-3.5 text-sm font-semibold">
            Settle balances
          </button>
        )}
        <button onClick={() => navigate('/friends')} className="button-secondary px-6 py-3.5 text-sm font-semibold">
          Manage friends
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-6">
          <section className="panel p-5 md:p-8">
            <div className="flex items-center justify-between gap-4 mb-6">
              <div>
                <div className="section-kicker">Spending overview</div>
                <h2 className="section-title mt-2 text-3xl md:text-4xl">How your week is moving.</h2>
              </div>
              <div className="chip">
                <Clock size={14} />
                7 days
              </div>
            </div>
            <div className="h-[240px] md:h-[280px]">
              <Bar data={barData} options={chartOptions} />
            </div>
          </section>

          <section className="panel p-5 md:p-8">
            <div className="flex items-center justify-between gap-4 mb-6">
              <div>
                <div className="section-kicker">Recent activity</div>
                <h2 className="section-title mt-2 text-3xl md:text-4xl">Latest expenses.</h2>
              </div>
              <button onClick={() => navigate('/history')} className="button-quiet text-sm font-semibold">
                View all
                <ArrowRight size={16} />
              </button>
            </div>

            <div className="space-y-3">
              {recentExpenses.length === 0 ? (
                <div className="panel-soft px-5 py-8 text-center">
                  <p className="section-copy">No expenses yet. Add your first split to start the ledger.</p>
                  <button onClick={() => navigate('/add-expense')} className="button-primary mt-4 px-5 py-3 text-sm font-semibold">
                    Add your first expense
                  </button>
                </div>
              ) : (
                recentExpenses.map((expense) => (
                  <button
                    key={expense.id}
                    onClick={() => navigate(`/edit-expense/${expense.id}`)}
                    className="panel-soft flex w-full items-center justify-between gap-4 px-4 py-4 text-left transition-transform hover:-translate-y-[1px]"
                  >
                    <div className="flex min-w-0 items-center gap-4">
                      <div className="hidden sm:flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl panel-soft">
                        <CategoryIcon slug={expense.category} className="h-6 w-6 text-[var(--color-text-primary)]" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-lg font-medium text-[var(--color-text-primary)]">{expense.title}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs uppercase tracking-wider text-[var(--color-text-muted)]">
                          <span>{new Date(expense.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                          <span>•</span>
                          <span className="capitalize">{expense.category}</span>
                          <span>•</span>
                          <span>By {expense.paidBy}</span>
                        </div>
                      </div>
                    </div>
                    <div className="data-number text-2xl text-[var(--color-text-primary)]">₹{expense.amount.toFixed(0)}</div>
                  </button>
                ))
              )}
            </div>
          </section>
        </div>

        <div className="space-y-6">
          <section className="panel p-5 md:p-8">
            <div className="flex items-center justify-between gap-4 mb-6">
              <div>
                <div className="section-kicker">Friends balance</div>
                <h2 className="section-title mt-2 text-3xl md:text-4xl">Who needs attention.</h2>
              </div>
              <button onClick={() => navigate('/friends')} className="button-quiet text-sm font-semibold">
                Manage
                <ArrowRight size={16} />
              </button>
            </div>

            <div className="space-y-3">
              {friends.length === 0 ? (
                <div className="panel-soft px-5 py-8 text-center">
                  <p className="section-copy">Add a few friends and the balance view will fill in here.</p>
                  <button onClick={() => navigate('/friends')} className="button-primary mt-4 px-5 py-3 text-sm font-semibold">
                    Add friends
                  </button>
                </div>
              ) : youOweList.length === 0 && owesYouList.length === 0 ? (
                <div className="panel-soft px-5 py-8 text-center">
                  <p className="section-copy">Everything is settled right now. Nice work.</p>
                  <button onClick={() => navigate('/add-expense')} className="button-primary mt-4 px-5 py-3 text-sm font-semibold">
                    Log an expense
                  </button>
                </div>
              ) : (
                <>
                  {owesYouList.map((item) => (
                    <button key={`owes-${item.name}`} onClick={() => navigate('/friends')} className="panel-soft flex w-full items-center justify-between px-4 py-4 text-left">
                      <span className="text-[var(--color-text-primary)]">{item.name} owes you</span>
                      <span className="data-number text-lg text-[var(--color-success)]">₹{item.amount.toFixed(0)}</span>
                    </button>
                  ))}
                  {youOweList.map((item) => (
                    <button key={`you-owe-${item.name}`} onClick={() => navigate('/friends')} className="panel-soft flex w-full items-center justify-between px-4 py-4 text-left">
                      <span className="text-[var(--color-text-primary)]">You owe {item.name}</span>
                      <span className="data-number text-lg text-[var(--color-destructive)]">₹{item.amount.toFixed(0)}</span>
                    </button>
                  ))}
                </>
              )}
            </div>
          </section>

          <section className="panel p-5 md:p-8">
            <div className="flex items-center justify-between gap-4 mb-6">
              <div>
                <div className="section-kicker">Category mix</div>
                <h2 className="section-title mt-2 text-3xl md:text-4xl">Where the money goes.</h2>
              </div>
            </div>
            <div className="h-[260px]">
              {categoryData.length > 0 ? (
                <Doughnut
                  data={doughnutData}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    cutout: '76%',
                    plugins: {
                      legend: {
                        position: 'bottom',
                        labels: {
                          color: 'rgba(211,218,238,0.82)',
                          boxWidth: 10,
                          usePointStyle: true,
                        },
                      },
                    },
                  }}
                />
              ) : (
                <div className="panel-soft flex h-full items-center justify-center text-center">
                  <p className="section-copy">No categories to chart yet.</p>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
