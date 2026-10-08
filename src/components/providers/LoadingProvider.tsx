'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

interface LoadingContextValue {
  loading: boolean;
  loadingText: string;
  showLoading: (text?: string) => void;
  hideLoading: () => void;
}

const LoadingContext = createContext<LoadingContextValue | null>(null);

/** Port of showLoading()/hideLoading() from the original app.js. */
export function LoadingProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState({ loading: false, loadingText: 'Processing…' });

  const showLoading = useCallback((text?: string) => {
    setState({ loading: true, loadingText: text || 'Processing…' });
  }, []);

  const hideLoading = useCallback(() => {
    setState((s) => ({ ...s, loading: false }));
  }, []);

  const value = useMemo(
    () => ({ loading: state.loading, loadingText: state.loadingText, showLoading, hideLoading }),
    [state, showLoading, hideLoading],
  );

  return (
    <LoadingContext.Provider value={value}>
      {children}
      {state.loading && (
        <div className="loading-overlay show" role="status" aria-live="polite">
          <div className="spinner-wrap">
            <div className="spinner-border text-primary" aria-hidden="true">
              <span className="visually-hidden">Loading…</span>
            </div>
            <p className="mt-2 text-muted" style={{ margin: 0 }}>
              {state.loadingText}
            </p>
          </div>
        </div>
      )}
    </LoadingContext.Provider>
  );
}

export function useLoading(): LoadingContextValue {
  const ctx = useContext(LoadingContext);
  if (!ctx) throw new Error('useLoading must be used inside <LoadingProvider>');
  return ctx;
}
