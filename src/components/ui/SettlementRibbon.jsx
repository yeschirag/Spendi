import React from 'react';
import { ArrowRight } from 'lucide-react';

const formatAmount = (amount) => `₹${Number(amount || 0).toFixed(0)}`;

export const SettlementRibbon = ({
  netAmount = 0,
  netLabel = 'Net balance',
  youOweList = [],
  owesYouList = [],
  onSettle,
  className = '',
}) => {
  const positive = netAmount >= 0;
  const netCopy = positive ? 'Money to receive' : 'Money to settle';
  const primaryList = positive ? owesYouList : youOweList;
  const secondaryList = positive ? youOweList : owesYouList;

  const renderChip = (item, tone) => (
    <div
      key={`${item.name}-${item.amount}`}
      className={`chip ${tone === 'positive' ? 'border-[rgba(46,201,184,0.28)] bg-[rgba(46,201,184,0.08)] text-[var(--color-text-primary)]' : 'border-[rgba(242,109,143,0.28)] bg-[rgba(242,109,143,0.08)] text-[var(--color-text-primary)]'}`}
    >
      <span className="truncate max-w-[9rem]">{item.name}</span>
      <span className="data-number text-[0.78rem] opacity-90">{formatAmount(item.amount)}</span>
    </div>
  );

  return (
    <section className={`panel-strong relative overflow-hidden ${className}`}>
      <div className="absolute inset-0 subtle-grid opacity-30" />
      <div className="absolute -right-24 top-0 h-56 w-56 rounded-full bg-[rgba(46,201,184,0.10)] blur-3xl" />
      <div className="absolute -left-20 bottom-0 h-52 w-52 rounded-full bg-[rgba(217,91,138,0.12)] blur-3xl" />

      <div className="relative grid gap-6 lg:grid-cols-[minmax(0,1fr)_240px_minmax(0,1fr)] lg:items-stretch p-6 md:p-8">
        <div className="space-y-3">
          <div className="section-kicker">{positive ? 'Owed to you' : 'You owe'}</div>
          <div className="flex flex-wrap gap-2">
            {primaryList.length > 0 ? (
              primaryList.slice(0, 3).map((item) => renderChip(item, 'positive'))
            ) : (
              <div className="chip border-dashed border-[rgba(221,229,244,0.18)] text-[var(--color-text-muted)]">
                Nothing pending
              </div>
            )}
            {primaryList.length > 3 && (
              <div className="chip border-[rgba(221,229,244,0.16)] text-[var(--color-text-muted)]">
                +{primaryList.length - 3} more
              </div>
            )}
          </div>
        </div>

        <div className="relative flex min-h-[180px] items-center justify-center px-2">
          <div className="absolute inset-y-6 left-1/2 w-px -translate-x-1/2 rail-line" />
          <div className="absolute left-1/2 top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full rail-node shadow-[0_0_0_6px_rgba(255,255,255,0.03)] animate-settlement" />
          <div className="panel-soft relative z-10 w-full max-w-[220px] px-5 py-5 text-center">
            <div className="section-kicker">{netLabel}</div>
            <div className="data-number mt-3 text-4xl md:text-5xl">
              {formatAmount(Math.abs(netAmount))}
            </div>
            <p className="mt-2 text-sm text-[var(--color-text-secondary)]">{netCopy}</p>
            {onSettle && (
              <button type="button" onClick={onSettle} className="button-primary mt-4 w-full px-4 py-3 text-sm font-semibold">
                Settle up
                <ArrowRight size={16} />
              </button>
            )}
          </div>
        </div>

        <div className="space-y-3 lg:text-right">
          <div className="section-kicker">{positive ? 'You owe' : 'Settles in'}</div>
          <div className="flex flex-wrap gap-2 lg:justify-end">
            {secondaryList.length > 0 ? (
              secondaryList.slice(0, 3).map((item) => renderChip(item, 'negative'))
            ) : (
              <div className="chip border-dashed border-[rgba(221,229,244,0.18)] text-[var(--color-text-muted)]">
                No action needed
              </div>
            )}
            {secondaryList.length > 3 && (
              <div className="chip border-[rgba(221,229,244,0.16)] text-[var(--color-text-muted)]">
                +{secondaryList.length - 3} more
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
