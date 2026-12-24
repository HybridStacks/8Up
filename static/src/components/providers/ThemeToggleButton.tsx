'use client';

import { useTheme } from './ThemeProvider';

/** Theme switch used by both the public topbar and the admin topbar. */
export function ThemeToggleButton({
  id,
  icon,
}: {
  id: string;
  icon: React.ReactNode;
}) {
  const { toggleTheme, theme } = useTheme();
  return (
    <button
      type="button"
      className="btn btn-link"
      id={id}
      onClick={toggleTheme}
      title="Toggle theme"
      aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
    >
      {icon}
    </button>
  );
}
