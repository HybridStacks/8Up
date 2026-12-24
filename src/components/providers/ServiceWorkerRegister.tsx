'use client';

import { useEffect } from 'react';

/** Registers the PWA service worker on the client (offline app-shell caching). */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        /* offline caching is best-effort */
      });
    }
  }, []);
  return null;
}
