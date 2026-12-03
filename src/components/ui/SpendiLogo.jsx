import { Link } from 'react-router-dom';

/**
 * Unified flat brand mark and wordmark for Spendi.
 * Adapts cleanly across dark graphite and light paper themes.
 */
export const SpendiLogo = ({ to = '/', size = 'md', onClick, showWordmark = true, className = '' }) => {
  const iconSize = size === 'sm' ? 24 : size === 'lg' ? 32 : 28;
  const textClass =
    size === 'sm'
      ? 'text-[16px]'
      : size === 'lg'
      ? 'text-[20px]'
      : 'text-[18px]';

  const mark = (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="3"
          y="6"
          width="16"
          height="19"
          rx="3.5"
          fill="var(--color-surface-sunken)"
          stroke="var(--color-border-strong)"
          strokeWidth="1.5"
        />
        <rect x="9" y="3" width="16" height="19" rx="3.5" fill="var(--color-accent)" />
        <path
          d="M13.5 9.5H20.5M13.5 13H18.5M15.5 9.5C17.3 9.5 18.2 10.4 18.2 11.7C18.2 13 17.2 13.9 15.4 13.9H14L18.5 17.5"
          stroke="#FFFFFF"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showWordmark && (
        <span
          className={`font-display font-semibold tracking-[-0.02em] leading-none text-[var(--color-text-primary)] ${textClass}`}
          translate="no"
        >
          Spendi
        </span>
      )}
    </span>
  );

  if (!to) return mark;

  return (
    <Link
      to={to}
      onClick={onClick}
      className="inline-flex items-center rounded-[var(--radius-sm)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-ink)]"
      aria-label="Spendi home"
    >
      {mark}
    </Link>
  );
};
