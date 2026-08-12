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
      <div className={`${iconClassName} rounded-full bg-brand-graphite/30 flex items-center justify-center mb-6 md:mb-8 text-white/30`}>
        <Icon size={56} />
      </div>
      
      <h3 className="text-2xl md:text-4xl text-white mb-3 md:mb-4 font-normal tracking-tight" style={{ fontFamily: "'Instrument Serif', serif" }}>
        {headline}
      </h3>
      
      <p className="text-white/60 max-w-md mx-auto mb-8 md:mb-12 font-light text-sm md:text-base leading-relaxed" style={{ fontFamily: "'Inter', sans-serif" }}>
        {message}
      </p>
      
      <div className="flex flex-col sm:flex-row gap-3 md:gap-4">
        {primaryCTA && primaryAction && (
          <button
            onClick={primaryAction}
            className="px-6 md:px-8 py-2.5 md:py-3 rounded-lg bg-brand-porcelain text-brand-black hover:bg-white font-medium text-sm md:text-base uppercase tracking-wide transition-colors shadow-lg"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            {primaryCTA}
          </button>
        )}
        
        {secondaryCTA && secondaryAction && (
          <button
            onClick={secondaryAction}
            className="px-6 md:px-8 py-2.5 md:py-3 rounded-lg border border-white/20 text-white hover:border-white/40 hover:bg-white/5 font-medium text-sm md:text-base uppercase tracking-wide transition-colors"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            {secondaryCTA}
          </button>
        )}
      </div>
    </div>
  );
};
