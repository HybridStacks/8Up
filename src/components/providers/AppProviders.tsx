'use client';

import type { ReactNode } from 'react';
import { ThemeProvider, useTheme } from './ThemeProvider';
import { ToastProvider } from './ToastProvider';
import { LoadingProvider } from './LoadingProvider';
import type { ThemeMode } from '@/lib/config';

/**
 * Suppresses the theme-icon flash: the toggle icon depends on the active mode,
 * which is only known after localStorage hydration.
 */
function ThemeIcon({ which }: { which: 'public' | 'admin' }) {
  const { theme, ready } = useTheme();
  const cls = !ready ? 'bi bi-moon-stars-fill' : theme === 'dark' ? 'bi bi-sun-fill' : 'bi bi-moon-stars-fill';
  return <i id={which === 'public' ? 'publicThemeIcon' : 'themeIcon'} className={cls} aria-hidden="true" />;
}

export function AppProviders({
  initialTheme,
  children,
  canPersist = false,
}: {
  initialTheme: ThemeMode;
  children: ReactNode;
  canPersist?: boolean;
}) {
  return (
    <ThemeProvider initialTheme={initialTheme} canPersist={canPersist}>
      <ToastProvider>
        <LoadingProvider>{children}</LoadingProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export { ThemeIcon };
