export const PageHeader = ({
  kicker,
  title,
  subtitle,
  actions,
  className = '',
  titleClassName = '',
  kickerClassName = '',
}) => {
  return (
    <header className={`flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-6 ${className}`}>
      <div className="flex-1 min-w-0">
        {kicker && <div className={`section-label mb-1 ${kickerClassName}`}>{kicker}</div>}
        <h1 className={`section-title text-2xl sm:text-3xl ${titleClassName}`}>{title}</h1>
        {subtitle && <p className="section-copy mt-1 text-sm sm:text-base max-w-2xl">{subtitle}</p>}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {actions}
        </div>
      )}
    </header>
  );
};
