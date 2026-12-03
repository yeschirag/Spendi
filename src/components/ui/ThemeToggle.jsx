import { Sun, Moon } from 'lucide-react';
import { motion } from 'framer-motion';
import { useAppContext } from '../../context/AppContext';

export const ThemeToggle = ({ className = '' }) => {
  const { theme = 'dark', toggleTheme } = useAppContext() || {};
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={(e) => toggleTheme?.(e)}
      className={`w-9 h-9 rounded-[var(--radius-sm)] inline-flex items-center justify-center text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-neutral-bg)] active:scale-95 transition-[transform,colors] duration-150 ${className}`}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      <motion.span
        key={isDark ? 'sun' : 'moon'}
        initial={{ scale: 0.78, rotate: -30 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        className="inline-flex items-center justify-center"
      >
        {isDark ? <Sun size={17} strokeWidth={1.5} /> : <Moon size={17} strokeWidth={1.5} />}
      </motion.span>
    </button>
  );
};
