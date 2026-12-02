import { ArrowRight } from 'lucide-react';
import { formatINR } from '../../utils/format';

export const SettlementRibbon = ({
  netAmount = 0,
  netLabel = 'Net balance',
  youOweList = [],
  owesYouList = [],
  onSettle,
  compact = false,
  className = '',
}) => {
  const positive = netAmount >= 0;
  const isZero = Math.abs(netAmount) < 0.01 && youOweList.length === 0 && owesYouList.length === 0;
  const netCopy = isZero
    ? 'All balances settled'
    : positive
    ? 'Money to receive'
    : 'Money to settle';

  const renderChip = (item, semantic) => {
    const tone = semantic === 'positive' ? 'tag-positive' : 'tag-negative';
    return (
      <div
        key={`${item.userId || item.name}-${item.amount}`}
        className={`inline-flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs font-medium ${tone}`}
      >
        <span className="truncate max-w-[9rem]">{item.name}</span>
        <span className="data-number text-xs shrink-0">{formatINR(item.amount)}</span>
      </div>
    );
  };

  if (compact) {
    return (
      <section
        className={`panel p-5 space-y-4 ${className}`}
        aria-label="Settlement summary"
      >
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-[var(--color-border)]">
          <div>
            <div className="section-label">{netLabel}</div>
            <div
              className={`data-number text-2xl mt-0.5 ${
                isZero
                  ? 'text-[var(--color-text-primary)]'
                  : positive
                  ? 'text-[var(--color-positive)]'
                  : 'text-[var(--color-negative)]'
              }`}
            >
              {formatINR(Math.abs(netAmount))}
            </div>
          </div>
          <span className={`px-2.5 py-1 text-xs font-medium ${positive ? 'tag-positive' : 'tag-negative'}`}>
            {netCopy}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="section-label">Owed to you</div>
            <div className="flex flex-wrap gap-1.5">
              {owesYouList.length > 0 ? (
                owesYouList.slice(0, 3).map((item) => renderChip(item, 'positive'))
              ) : (
                <span className="text-xs text-[var(--color-text-muted)]">None pending</span>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <div className="section-label">You owe</div>
            <div className="flex flex-wrap gap-1.5">
              {youOweList.length > 0 ? (
                youOweList.slice(0, 3).map((item) => renderChip(item, 'negative'))
              ) : (
                <span className="text-xs text-[var(--color-text-muted)]">Nothing owed</span>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      className={`panel-strong overflow-hidden ${className}`}
      aria-label="Settlement summary"
    >
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:items-center p-5 sm:p-6">
        <div className="space-y-2.5 min-w-0">
          <div className="section-label">Owed to you</div>
          <div className="flex flex-wrap gap-2">
            {owesYouList.length > 0 ? (
              owesYouList.slice(0, 4).map((item) => renderChip(item, 'positive'))
            ) : (
              <span className="inline-flex items-center px-3 py-1.5 text-xs text-[var(--color-text-muted)] bg-[var(--color-surface-sunken)] rounded-[var(--radius-xs)]">
                Nothing pending
              </span>
            )}
            {owesYouList.length > 4 && (
              <span className="inline-flex items-center px-2.5 py-1.5 text-xs text-[var(--color-text-muted)] tag-neutral">
                +{owesYouList.length - 4} more
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col items-start md:items-center justify-center md:px-8 md:border-x border-[var(--color-border)] py-3 md:py-1">
          <div className="section-label">{netLabel}</div>
          <div
            className={`data-number mt-1 text-3xl sm:text-4xl ${
              isZero
                ? 'text-[var(--color-text-primary)]'
                : positive
                ? 'text-[var(--color-positive)]'
                : 'text-[var(--color-negative)]'
            }`}
          >
            {formatINR(Math.abs(netAmount))}
          </div>
          <p className="mt-1 text-xs text-[var(--color-text-secondary)]">{netCopy}</p>
          {onSettle && (
            <button
              type="button"
              onClick={onSettle}
              className="button-secondary mt-3 text-xs px-3.5 py-2"
            >
              <span>Review balances</span>
              <ArrowRight size={14} strokeWidth={1.5} />
            </button>
          )}
        </div>

        <div className="space-y-2.5 min-w-0 md:text-right">
          <div className="section-label">You owe</div>
          <div className="flex flex-wrap gap-2 md:justify-end">
            {youOweList.length > 0 ? (
              youOweList.slice(0, 4).map((item) => renderChip(item, 'negative'))
            ) : (
              <span className="inline-flex items-center px-3 py-1.5 text-xs text-[var(--color-text-muted)] bg-[var(--color-surface-sunken)] rounded-[var(--radius-xs)]">
                All clear
              </span>
            )}
            {youOweList.length > 4 && (
              <span className="inline-flex items-center px-2.5 py-1.5 text-xs text-[var(--color-text-muted)] tag-neutral">
                +{youOweList.length - 4} more
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
