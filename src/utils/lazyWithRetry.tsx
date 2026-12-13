import React, { Component } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { getCurrentLocale } from '../hooks/useLocale';

interface DevBootState {
  bootId?: string;
  depHash?: string | null;
}

type DevWindow = Window & {
  __VITE_DEV_BOOT__?: DevBootState;
};

const DEV_RELOAD_COOLDOWN_MS = 3000;
const DEV_RELOAD_TS_KEY = 'eerum_dev_reload_ts';

function triggerGuardedDevReload(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const lastTs = Number(window.sessionStorage.getItem(DEV_RELOAD_TS_KEY) || 0);
    const now = Date.now();
    if (lastTs && now - lastTs < DEV_RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(DEV_RELOAD_TS_KEY, String(now));
  } catch {
    // Proceed with reload if sessionStorage is unavailable
  }
  window.location.reload();
  return true;
}

export async function ensureDevBundleConsistency(): Promise<boolean> {
  if (!import.meta.env.DEV || typeof window === 'undefined') return true;
  const bootState = (window as DevWindow).__VITE_DEV_BOOT__;
  if (!bootState?.bootId) return true;

  try {
    const res = await fetch('/__vite_dev_state', { cache: 'no-store' });
    if (!res.ok) return true;
    const latest = (await res.json()) as DevBootState;

    if (!bootState.depHash && latest.depHash && latest.bootId === bootState.bootId) {
      bootState.depHash = latest.depHash;
    }

    const bootChanged = Boolean(latest.bootId && latest.bootId !== bootState.bootId);
    const depHashChanged = Boolean(
      bootState.depHash && latest.depHash && latest.depHash !== bootState.depHash
    );

    if (bootChanged || depHashChanged) {
      const reloaded = triggerGuardedDevReload();
      return !reloaded;
    }
  } catch {
    // Ignore transient network errors
  }

  return true;
}

export function latchDevBootState(): void {
  if (!import.meta.env.DEV || typeof window === 'undefined') return;
  const bootState = (window as DevWindow).__VITE_DEV_BOOT__;
  if (!bootState || bootState.depHash) return;
  void ensureDevBundleConsistency();
}

function isDualReactHookError(error: unknown): boolean {
  const msg =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === 'string'
        ? error
        : '';
  return (
    msg.includes('Invalid hook call') ||
    msg.includes("reading 'useState'") ||
    msg.includes("reading 'useEffect'") ||
    msg.includes("reading 'useContext'") ||
    msg.includes("reading 'useRef'") ||
    msg.includes("reading 'useMemo'") ||
    msg.includes("reading 'useCallback'")
  );
}

async function retryDynamicImport<T>(
  importer: () => Promise<T>,
  retries = 4,
  baseDelayMs = 350
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await importer();
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        const jitter = Math.floor(Math.random() * 160);
        const delay = Math.round(baseDelayMs * Math.pow(1.8, attempt)) + jitter;
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }
  throw lastError;
}

/**
 * Wraps React.lazy with automatic exponential-backoff retries and
 * resets the cached lazy reference on terminal failure so subsequent
 * renders (e.g., via LazyErrorBoundary retry or modal reopen) re-fetch cleanly.
 */
export function lazyWithRetry<T extends React.ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): React.FC<React.ComponentProps<T>> {
  const loadModule = async (): Promise<{ default: T }> => {
    if (import.meta.env.DEV) {
      const isConsistent = await ensureDevBundleConsistency();
      if (!isConsistent) {
        return new Promise<{ default: T }>(() => {});
      }
    }
    return retryDynamicImport(importer);
  };

  const createLazy = () =>
    React.lazy(() =>
      loadModule().catch((err) => {
        LazyTarget = createLazy();
        throw err;
      })
    );

  let LazyTarget = createLazy();

  const ResilientLazyComponent: React.FC<React.ComponentProps<T>> = (props) => {
    const CurrentComponent = LazyTarget as unknown as React.ComponentType<
      React.ComponentProps<T>
    >;
    return <CurrentComponent {...props} />;
  };

  return ResilientLazyComponent;
}

interface LazyErrorBoundaryProps {
  children: React.ReactNode;
  variant?: 'inline' | 'modal' | 'silent';
  onDismiss?: () => void;
  resetKey?: string | number | boolean;
}

interface LazyErrorBoundaryState {
  hasError: boolean;
}

export class LazyErrorBoundary extends Component<
  LazyErrorBoundaryProps,
  LazyErrorBoundaryState
> {
  state: LazyErrorBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError(): LazyErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    if (import.meta.env.DEV && isDualReactHookError(error)) {
      triggerGuardedDevReload();
      return;
    }
    console.warn('Dynamic module load failed after retries:', error);
  }

  componentDidUpdate(prevProps: LazyErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { variant = 'inline', onDismiss } = this.props;
    const isEn = getCurrentLocale() === 'en';

    if (variant === 'silent') {
      return null;
    }

    if (variant === 'modal') {
      return (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
          onClick={onDismiss}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[#121214] border border-white/10 p-5 text-center space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">
                {isEn ? 'Module Load Delayed' : '모듈 연결 지연'}
              </span>
              {onDismiss && (
                <button
                  type="button"
                  onClick={onDismiss}
                  className="p-1 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                  aria-label={isEn ? 'Close' : '닫기'}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              {isEn
                ? 'Could not load this view due to a temporary network delay. Please try again.'
                : '일시적인 네트워크 지연으로 화면 모듈을 불러오지 못했습니다. 다시 시도해 주세요.'}
            </p>
            <div className="flex items-center justify-center gap-2">
              {onDismiss && (
                <button
                  type="button"
                  onClick={onDismiss}
                  className="px-3.5 py-2 rounded-xl text-xs text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  {isEn ? 'Close' : '닫기'}
                </button>
              )}
              <button
                type="button"
                onClick={this.handleRetry}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-zinc-200 text-neutral-950 font-bold text-xs cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{isEn ? 'Retry' : '다시 시도'}</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="w-full max-w-md rounded-2xl bg-[#121214] border border-white/10 p-6 text-center space-y-3">
        <p className="text-xs text-zinc-400">
          {isEn
            ? 'Could not load this view due to a temporary network delay.'
            : '일시적인 네트워크 지연으로 화면 구성을 불러오지 못했습니다.'}
        </p>
        <button
          type="button"
          onClick={this.handleRetry}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-zinc-200 text-neutral-950 font-bold text-xs cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{isEn ? 'Retry' : '다시 시도'}</span>
        </button>
      </div>
    );
  }
}
