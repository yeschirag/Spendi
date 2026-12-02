export const EmptyState = ({
  icon: Icon,
  headline,
  message,
  primaryCTA,
  primaryAction,
  secondaryCTA,
  secondaryAction,
}) => {
  return (
    <div className="panel p-8 sm:p-12 flex flex-col items-center justify-center text-center">
      {Icon && (
        <div className="w-12 h-12 rounded-[var(--radius-md)] bg-[var(--color-surface-sunken)] border border-[var(--color-border)] flex items-center justify-center mb-4 text-[var(--color-text-muted)]">
          <Icon size={22} strokeWidth={1.5} />
        </div>
      )}

      <h3 className="section-title text-xl text-[var(--color-text-primary)] mb-1.5">
        {headline}
      </h3>

      <p className="section-copy text-sm max-w-md mx-auto mb-6">
        {message}
      </p>

      {(primaryCTA || secondaryCTA) && (
        <div className="flex flex-col sm:flex-row gap-2.5">
          {primaryCTA && primaryAction && (
            <button type="button" onClick={primaryAction} className="button-primary">
              {primaryCTA}
            </button>
          )}

          {secondaryCTA && secondaryAction && (
            <button type="button" onClick={secondaryAction} className="button-secondary">
              {secondaryCTA}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
