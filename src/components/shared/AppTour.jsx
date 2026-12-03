import { useState, useEffect } from 'react';
import { Joyride } from 'react-joyride';
import { useAppContext } from '../../context/AppContext';

const CustomTooltip = ({
  index,
  step,
  backProps,
  primaryProps,
  skipProps,
  isLastStep,
  tooltipProps,
}) => {
  return (
    <div
      {...tooltipProps}
      className="panel-strong bg-[var(--color-surface)] p-5 sm:p-6 max-w-sm w-full"
    >
      <div className="mb-5 text-[var(--color-text-primary)] text-left">
        {step.content}
      </div>
      <div className="flex items-center justify-between gap-3">
        {!isLastStep && (
          <button
            type="button"
            {...skipProps}
            onClick={(e) => {
              localStorage.setItem('spendi_tour_completed', 'true');
              if (skipProps?.onClick) skipProps.onClick(e);
            }}
            className="button-quiet text-xs px-2"
          >
            Skip
          </button>
        )}
        <div className="flex items-center gap-2 ml-auto">
          {index > 0 && (
            <button type="button" {...backProps} className="button-secondary text-xs px-3 py-1.5">
              Back
            </button>
          )}
          <button
            type="button"
            {...primaryProps}
            onClick={(e) => {
              if (isLastStep) {
                localStorage.setItem('spendi_tour_completed', 'true');
              }
              if (primaryProps?.onClick) primaryProps.onClick(e);
            }}
            className="button-primary text-xs px-4 py-1.5"
          >
            {isLastStep ? 'Finish' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
};

export const AppTour = () => {
  const { tourReplayKey = 0 } = useAppContext() || {};
  const [run, setRun] = useState(false);

  useEffect(() => {
    const hasCompletedTour = localStorage.getItem('spendi_tour_completed');
    if (!hasCompletedTour || tourReplayKey > 0) {
      const timer = setTimeout(() => {
        setRun(true);
      }, tourReplayKey > 0 ? 150 : 900);
      return () => clearTimeout(timer);
    }
  }, [tourReplayKey]);

  const handleJoyrideCallback = (data) => {
    const { status, type, action } = data;
    if (['finished', 'skipped'].includes(status) || ['close', 'skip'].includes(action) || type === 'tour:end') {
      localStorage.setItem('spendi_tour_completed', 'true');
      setRun(false);
    }
  };

  const isDesktop = typeof window !== 'undefined' ? window.innerWidth >= 768 : true;

  const steps = [
    {
      target: 'body',
      content: (
        <div className="space-y-1.5">
          <h3 className="section-title text-lg">Welcome to Spendi</h3>
          <p className="section-copy text-sm">A quick look at where your balances, expenses, and friends live.</p>
        </div>
      ),
      placement: 'center',
      disableBeacon: true,
      tooltipComponent: CustomTooltip,
    },
    {
      target: '.tour-balances',
      content: (
        <div className="space-y-1">
          <h4 className="section-title text-base">Net balances</h4>
          <p className="section-copy text-sm">See who owes you and what you owe at the top of your dashboard.</p>
        </div>
      ),
      placement: 'bottom',
      tooltipComponent: CustomTooltip,
    },
    {
      target: isDesktop ? 'a[href="/add-expense"]' : '.tour-add-expense',
      content: (
        <div className="space-y-1">
          <h4 className="section-title text-base">Log an expense</h4>
          <p className="section-copy text-sm">Tap here to add a shared bill or scan a receipt.</p>
        </div>
      ),
      placement: isDesktop ? 'bottom' : 'top',
      tooltipComponent: CustomTooltip,
    },
    {
      target: isDesktop ? 'a[href="/friends"]' : '.tour-network',
      content: (
        <div className="space-y-1">
          <h4 className="section-title text-base">Friends and groups</h4>
          <p className="section-copy text-sm">Manage friend requests, shared ledgers, and one-tap settlements here.</p>
        </div>
      ),
      placement: isDesktop ? 'bottom' : 'top',
      tooltipComponent: CustomTooltip,
    },
  ];

  return (
    <Joyride
      key={tourReplayKey}
      steps={steps}
      run={run}
      continuous
      scrollToFirstStep
      showProgress={false}
      showSkipButton
      hideCloseButton
      disableScrolling
      disableOverlayClose={false}
      callback={handleJoyrideCallback}
      styles={{
        options: {
          zIndex: 10000,
          overlayColor: 'rgba(0, 0, 0, 0.65)',
        },
      }}
    />
  );
};
