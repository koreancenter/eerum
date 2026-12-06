import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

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

createRoot(document.getElementById('root')!).render(<App />);
scheduleServiceWorkerRegistration();
