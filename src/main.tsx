import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { latchDevBootState } from './utils/lazyWithRetry';

function scheduleServiceWorkerRegistration(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  const register = () => {
    import('virtual:pwa-register')
      .then(({ registerSW }) => {
        const updateSW = registerSW({
          immediate: false,
          onNeedRefresh() {
            window.dispatchEvent(
              new CustomEvent('eerum:sw-update', {
                detail: () => updateSW(true),
              })
            );
          },
        });
      })
      .catch(() => {
        // Ignore registration errors in restricted preview environments
      });
  };

  const triggerIdle = () => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    };
    if (typeof win.requestIdleCallback === 'function') {
      win.requestIdleCallback(register, { timeout: 2500 });
    } else {
      window.setTimeout(register, 1200);
    }
  };

  if (document.readyState === 'complete') {
    triggerIdle();
  } else {
    window.addEventListener('load', triggerIdle, { once: true });
  }
}

function cleanupDevServiceWorkers(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker
    .getRegistrations()
    .then(async (registrations) => {
      if (registrations.length === 0) return false;
      const results = await Promise.all(registrations.map((reg) => reg.unregister()));
      return results.some(Boolean);
    })
    .then(async (unregistered) => {
      if ('caches' in window) {
        const keys = await caches.keys();
        const staleKeys = keys.filter(
          (key) =>
            key.includes('workbox') ||
            key.includes('precache') ||
            key.includes('vite-pwa')
        );
        await Promise.all(staleKeys.map((key) => caches.delete(key)));
      }
      if (unregistered) {
        try {
          const guardKey = 'eerum_dev_sw_cleaned';
          if (!window.sessionStorage.getItem(guardKey)) {
            window.sessionStorage.setItem(guardKey, '1');
            window.location.reload();
          }
        } catch {
          // Ignore sessionStorage restrictions
        }
      }
    })
    .catch(() => {
      // Ignore cleanup failures in restricted contexts
    });
}

createRoot(document.getElementById('root')!).render(<App />);

if (import.meta.env.PROD) {
  scheduleServiceWorkerRegistration();
} else {
  cleanupDevServiceWorkers();
  latchDevBootState();
}
