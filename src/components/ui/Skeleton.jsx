export const Skeleton = ({
  className = '',
  variant = 'block',
  lines = 3,
  width = '100%',
  height,
}) => {
  if (variant === 'text') {
    return (
      <div className={`flex flex-col gap-2 ${className}`}>
        {Array.from({ length: lines }).map((_, i) => (
          <div
            key={i}
            className="h-3.5 rounded-[var(--radius-xs)] bg-[var(--color-surface-sunken)] animate-pulse"
            style={{ width: i === lines - 1 ? '60%' : '100%' }}
          />
        ))}
      </div>
    );
  }

  if (variant === 'card') {
    return (
      <div
        className={`panel bg-[var(--color-surface)] p-5 animate-pulse ${className}`}
        style={{ width, height: height || '10rem' }}
      />
    );
  }

  if (variant === 'row') {
    return (
      <div
        className={`panel flex items-center gap-3.5 px-4 bg-[var(--color-surface)] animate-pulse ${className}`}
        style={{ width: '100%', height: height || '4.25rem' }}
      >
        <div className="w-10 h-10 rounded-full bg-[var(--color-surface-sunken)] shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="h-3.5 w-2/5 rounded-[var(--radius-xs)] bg-[var(--color-surface-sunken)]" />
          <div className="h-3 w-1/4 rounded-[var(--radius-xs)] bg-[var(--color-surface-sunken)]" />
        </div>
        <div className="h-6 w-16 rounded-[var(--radius-xs)] bg-[var(--color-surface-sunken)] shrink-0" />
      </div>
    );
  }

  return (
    <div
      className={`rounded-[var(--radius-sm)] bg-[var(--color-surface-sunken)] animate-pulse ${className}`}
      style={{ width, height: height || '2rem' }}
    />
  );
};

export const SkeletonGroup = ({ count = 4, variant = 'card', gap = '12px', ...props }) => (
  <div className="flex flex-col" style={{ gap }}>
    {Array.from({ length: count }).map((_, i) => (
      <Skeleton key={i} variant={variant} {...props} />
    ))}
  </div>
);
