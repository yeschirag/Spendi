import React from 'react';

export const EmptyState = ({ 
  icon: Icon, 
  headline, 
  message, 
  primaryCTA, 
  primaryAction,
  secondaryCTA,
  secondaryAction,
  iconClassName = 'w-16 h-16 md:w-20 md:h-20'
}) => {
  return (
    <div className="w-full py-16 md:py-24 flex flex-col items-center justify-center text-center">
      <div className={`${iconClassName} rounded-full panel-soft flex items-center justify-center mb-6 md:mb-8 text-[var(--color-text-secondary)]`}>
        <Icon size={56} />
      </div>
      
      <h3 className="section-title text-2xl md:text-4xl text-[var(--color-text-primary)] mb-3 md:mb-4">
        {headline}
      </h3>
      
      <p className="section-copy max-w-md mx-auto mb-8 md:mb-12 text-sm md:text-base">
        {message}
      </p>
      
      <div className="flex flex-col sm:flex-row gap-3 md:gap-4">
        {primaryCTA && primaryAction && (
          <button
            onClick={primaryAction}
            className="button-primary px-6 md:px-8 py-2.5 md:py-3 text-sm md:text-base font-semibold"
          >
            {primaryCTA}
          </button>
        )}
        
        {secondaryCTA && secondaryAction && (
          <button
            onClick={secondaryAction}
            className="button-secondary px-6 md:px-8 py-2.5 md:py-3 text-sm md:text-base font-semibold"
          >
            {secondaryCTA}
          </button>
        )}
      </div>
    </div>
  );
};
