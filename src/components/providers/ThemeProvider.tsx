'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { ThemeMode } from '@/lib/config';

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  /** False until the client has mounted and applied a stored preference. */
  ready: boolean;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const STORAGE_KEY = 'snapgrid_theme';

export function ThemeProvider({
  initialTheme,
  canPersist,
  children,
}: {
  initialTheme: ThemeMode;
  /** Authenticated users get server-side persistence, mirroring the original
   *  app.js which POSTs to api/save_theme.php. */
  canPersist: boolean;
  children: ReactNode;
}) {
  const [theme, setThemeState] = useState<ThemeMode>(initialTheme);
  const [ready, setReady] = useState(false);

  // Hydrate from localStorage so an anonymous visitor's choice survives a
  // reload — the original lost it on every visit.
  useEffect(() => {
    let next = initialTheme;
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored === 'light' || stored === 'dark') next = stored;
    } catch {
      /* localStorage unavailable — keep the server value */
    }
    setThemeState(next);
    setReady(true);
  }, [initialTheme]);

  // Reflect onto <html data-bs-theme> and <body class="theme-*">, exactly like
  // applyTheme() in the original app.js.
  useEffect(() => {
    if (!ready) return;
    const root = document.documentElement;
    root.setAttribute('data-bs-theme', theme);
    document.body.classList.remove('theme-light', 'theme-dark');
    document.body.classList.add(`theme-${theme}`);
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      /* ignore */
    }
    if (canPersist) {
      void fetch('/api/save-theme', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme_mode: theme }),
      }).catch(() => {
        /* theme persistence is best-effort, never blocks the UI */
      });
    }
  }, [theme, ready, canPersist]);

  const setTheme = useCallback((mode: ThemeMode) => setThemeState(mode), []);
  const toggleTheme = useCallback(
    () => setThemeState((t) => (t === 'dark' ? 'light' : 'dark')),
    [],
  );

  const value = useMemo(
    () => ({ theme, setTheme, toggleTheme, ready }),
    [theme, setTheme, toggleTheme, ready],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}
