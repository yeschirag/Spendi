export const StatCard = ({ title, value, icon, change, isPositive, changeText }) => {
  return (
    <div className="panel flex flex-col justify-between gap-3 p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-[var(--color-text-secondary)]">{title}</span>
        {icon && (
          <span className="text-[var(--color-text-muted)] shrink-0">{icon}</span>
        )}
      </div>
      <div>
        <div className="data-number text-2xl sm:text-3xl text-[var(--color-text-primary)]">{value}</div>
        {change && (
          <div
            className={`mt-1.5 text-xs font-medium ${
              isPositive ? 'text-[var(--color-positive)]' : 'text-[var(--color-negative)]'
            }`}
          >
            {change} {changeText}
          </div>
        )}
      </div>
    </div>
  );
};
