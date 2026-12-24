'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export type ToastType = 'success' | 'danger' | 'warning' | 'info';

/** Colour + icon contract, ported verbatim from showToast() in app.js. */
const META: Record<ToastType, { icon: string; color: string }> = {
  success: { icon: 'bi-check-circle-fill', color: '#22c55e' },
  danger: { icon: 'bi-exclamation-triangle-fill', color: '#ef4444' },
  warning: { icon: 'bi-exclamation-circle-fill', color: '#f59e0b' },
  info: { icon: 'bi-info-circle-fill', color: '#3b82f6' },
};

interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
  leaving?: boolean;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);
const DURATION_MS = 4000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    window.setTimeout(() => {
      setToasts((list) => list.filter((t) => t.id !== id));
    }, 200);
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = 'success') => {
      const id = ++seq.current;
      setToasts((list) => [...list, { id, message, type }]);
      window.setTimeout(() => dismiss(id), DURATION_MS);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-host" role="region" aria-live="polite" aria-label="Notifications">
        {toasts.map((t) => {
          const meta = META[t.type];
          return (
            <div
              key={t.id}
              className={`toast-item${t.leaving ? ' leaving' : ''}`}
              style={{ borderLeftColor: meta.color }}
              role="alert"
            >
              <i className={`bi ${meta.icon}`} style={{ color: meta.color }} aria-hidden="true" />
              <span>{t.message}</span>
              <button
                type="button"
                className="close"
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
              >
                <i className="bi bi-x-lg" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
