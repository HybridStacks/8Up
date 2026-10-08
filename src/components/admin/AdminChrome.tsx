'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useTheme } from '@/components/providers/ThemeProvider';
import { ThemeIcon } from '@/components/providers/AppProviders';
import { useToast } from '@/components/providers/ToastProvider';

export interface NavItem {
  href: string;
  label: string;
  icon: string;
  adminOnly?: boolean;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export const NAV: NavSection[] = [
  {
    title: 'Main',
    items: [
      { href: '/dashboard', label: 'Dashboard', icon: 'bi-speedometer2' },
      { href: '/converter', label: 'Converter', icon: 'bi-printer' },
      { href: '/jobs', label: 'Jobs', icon: 'bi-folder2-open' },
    ],
  },
  {
    title: 'Manage',
    items: [
      { href: '/users', label: 'Users', icon: 'bi-people', adminOnly: true },
      { href: '/settings', label: 'Settings', icon: 'bi-gear' },
    ],
  },
];

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SidebarNav({
  sections,
  role,
  onNavigate,
}: {
  sections: NavSection[];
  role: 'admin' | 'staff';
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <nav className="sidebar-nav">
      {sections.map((section) => {
        const items = section.items.filter((i) => !i.adminOnly || role === 'admin');
        if (items.length === 0) return null;

        return (
          <div key={section.title}>
            <div className="nav-section-title">{section.title}</div>
            {items.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-link-item${isActive(pathname, item.href) ? ' active' : ''}`}
                onClick={onNavigate}
              >
                <i className={`bi ${item.icon}`} aria-hidden="true" />
                {item.label}
              </Link>
            ))}
          </div>
        );
      })}
    </nav>
  );
}

/** Hamburger, sidebar drawer, fullscreen, theme and account menu. */
export function AdminChrome({
  user,
  siteTitle,
  logoSrc,
  children,
}: {
  user: { username: string; role: 'admin' | 'staff' };
  siteTitle: string;
  logoSrc: string;
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();

  // Close the drawer on navigation.
  useEffect(() => {
    setSidebarOpen(false);
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const signOut = async () => {
    try {
      await fetch('/api/logout', { method: 'POST' });
      showToast('Signed out.', 'success');
      router.replace('/login');
      router.refresh();
    } catch {
      showToast('Could not sign out.', 'danger');
    }
  };

  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen();
  };

  return (
    <>
      <header className="top-navbar">
        <div className="top-navbar-inner">
          <button
            type="button"
            className="sidebar-toggle"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="Toggle navigation"
            aria-expanded={sidebarOpen}
          >
            <i className="bi bi-list" aria-hidden="true" />
          </button>

          <Link href="/dashboard" className="top-navbar-brand">
            {logoSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoSrc} alt="" className="brand-logo" />
            ) : (
              <i className="bi bi-grid-3x3-gap-fill brand-icon" aria-hidden="true" />
            )}
            <span className="brand-text">{siteTitle}</span>
          </Link>

          <div className="top-navbar-actions">
            <button
              type="button"
              className="nav-action-btn"
              onClick={fullscreen}
              title="Fullscreen"
              aria-label="Toggle fullscreen"
            >
              <i className="bi bi-fullscreen" aria-hidden="true" />
            </button>

            <button
              type="button"
              className="nav-action-btn"
              onClick={toggleTheme}
              title="Toggle theme"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              <ThemeIcon which="admin" />
            </button>

            <div className="nav-menu" ref={menuRef}>
              <button
                type="button"
                className="nav-action-btn dropdown-toggle"
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
              >
                <i className="bi bi-person-circle" aria-hidden="true" />
                <span className="d-none d-sm-inline">{user.username}</span>
              </button>

              {menuOpen && (
                <div className="nav-menu-panel" role="menu">
                  <div className="px-3 py-2">
                    <strong style={{ fontSize: '.85rem' }}>{user.username}</strong>
                    <div className="text-secondary" style={{ fontSize: '.7rem' }}>
                      {user.role.toUpperCase()}
                    </div>
                  </div>
                  <div className="nav-menu-sep" />
                  <Link href="/" className="nav-menu-item" role="menuitem">
                    <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
                    Public converter
                  </Link>
                  <button
                    type="button"
                    className="nav-menu-item"
                    role="menuitem"
                    onClick={signOut}
                  >
                    <i className="bi bi-box-arrow-right" aria-hidden="true" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <aside className={`sidebar${sidebarOpen ? ' show' : ''}`}>
        <div className="sidebar-inner">
          <div className="sidebar-user">
            <div className="avatar">{user.username.slice(0, 1).toUpperCase()}</div>
            <div className="meta">
              <strong>{user.username}</strong>
              <span>{user.role}</span>
            </div>
          </div>
          {children}
        </div>
      </aside>

      {/* Visibility is driven purely by `.sidebar.show ~ .sidebar-overlay`
          in app.css, so the dimmer only appears on mobile below 992px. */}
      <div
        className="sidebar-overlay"
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />
    </>
  );
}
