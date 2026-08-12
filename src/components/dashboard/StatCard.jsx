import React from 'react';

export const StatCard = ({ color, title, value, icon, change, isPositive, changeText }) => {
  return (
    <div className="panel-soft flex flex-col gap-2 md:gap-4 p-4 md:p-6 transition-all group">
      <div className="flex items-center gap-2 md:gap-3">
        <div className="text-[var(--color-text-muted)] group-hover:text-[var(--color-text-primary)] transition-colors duration-500 [&>svg]:w-4 [&>svg]:h-4 md:[&>svg]:w-6 md:[&>svg]:h-6">
          {icon}
        </div>
        <span className="text-xs md:text-sm font-medium text-[var(--color-text-secondary)] tracking-wide">{title}</span>
      </div>
      <div>
        <span className="block data-number text-3xl md:text-6xl text-[var(--color-text-primary)]">{value}</span>
        {change && (
          <span className={`inline-block mt-2 md:mt-4 text-[10px] md:text-xs font-medium tracking-wide ${isPositive ? 'text-[var(--color-success)]' : 'text-[var(--color-destructive)]'}`}>
            {change} {changeText}
          </span>
        )}
      </div>
    </div>
  );
};
