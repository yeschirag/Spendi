import { useCallback, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, XCircle, Info, X } from 'lucide-react';
import { ToastContext } from './toast-context';

let idSeq = 0;

const TONE_STYLES = {
  success: {
    icon: CheckCircle2,
    accent: 'text-[var(--color-positive)]',
  },
  error: {
    icon: XCircle,
    accent: 'text-[var(--color-negative)]',
  },
  info: {
    icon: Info,
    accent: 'text-[var(--color-text-secondary)]',
  },
};

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message, tone = 'success') => {
      const id = ++idSeq;
      setToasts((prev) => [...prev, { id, message, tone }]);
      window.setTimeout(() => dismiss(id), 3200);
    },
    [dismiss]
  );

  const toast = {
    success: (message) => showToast(message, 'success'),
    error: (message) => showToast(message, 'error'),
    info: (message) => showToast(message, 'info'),
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div
        className="fixed top-20 right-4 z-[140] flex flex-col items-end gap-2 pointer-events-none"
        aria-live="polite"
        aria-label="Notifications"
      >
        <AnimatePresence>
          {toasts.map((t) => {
            const Tone = TONE_STYLES[t.tone] || TONE_STYLES.info;
            const Icon = Tone.icon;
            return (
              <motion.div
                key={t.id}
                role="status"
                initial={{ opacity: 0, y: -8, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.97 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-auto flex items-center gap-2.5 panel-strong px-3.5 py-2.5 text-[var(--color-text-primary)] max-w-[calc(100vw-2rem)]"
              >
                <Icon size={16} strokeWidth={1.75} className={`shrink-0 ${Tone.accent}`} />
                <span className="text-sm font-medium">{t.message}</span>
                <button
                  type="button"
                  onClick={() => dismiss(t.id)}
                  className="ml-1 p-1 rounded-[var(--radius-xs)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                  aria-label="Dismiss notification"
                >
                  <X size={14} strokeWidth={1.5} />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
};
