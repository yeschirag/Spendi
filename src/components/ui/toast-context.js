import { createContext, useContext } from 'react';

/**
 * Toast context + hook, separated from the ToastProvider component so the
 * module can fast-refresh (react-refresh/only-export-components).
 */
export const ToastContext = createContext(null);

export const useToast = () => useContext(ToastContext);
