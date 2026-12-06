import { useCallback, useEffect, useRef, useState } from 'react';

interface UseMobileBackNavigationOptions {
  enabled?: boolean;
  isStandalonePwa?: boolean;
  onBackStep: () => boolean;
  onShowToast?: (msg: string) => void;
  browserCloseHint: string;
}

interface GuardHistoryState {
  eerumGuard?: boolean;
}

export function useMobileBackNavigation({
  enabled = true,
  isStandalonePwa = false,
  onBackStep,
  onShowToast,
  browserCloseHint,
}: UseMobileBackNavigationOptions) {
  const [isExitConfirmOpen, setIsExitConfirmOpen] = useState(false);

  const onBackStepRef = useRef(onBackStep);
  onBackStepRef.current = onBackStep;

  const onShowToastRef = useRef(onShowToast);
  onShowToastRef.current = onShowToast;

  const browserCloseHintRef = useRef(browserCloseHint);
  browserCloseHintRef.current = browserCloseHint;

  const isExitConfirmOpenRef = useRef(isExitConfirmOpen);
  isExitConfirmOpenRef.current = isExitConfirmOpen;

  const isIntentionalExitRef = useRef(false);

  const armHistoryGuard = useCallback(() => {
    if (typeof window === 'undefined' || !enabled || isIntentionalExitRef.current) return;
    try {
      const state = window.history.state as GuardHistoryState | null;
      if (!state?.eerumGuard) {
        window.history.pushState({ eerumGuard: true }, '', window.location.href);
      }
    } catch {
      // Ignore History API errors in restricted contexts
    }
  }, [enabled]);

  useEffect(() => {
    if (typeof window === 'undefined' || !enabled) return;

    // In standalone PWA mode, guard immediately on mount; in mobile browser tabs,
    // wait for first user activation so Chromium's History Manipulation Intervention
    // does not mark the guard entry as skippable.
    if (isStandalonePwa) {
      armHistoryGuard();
    }

    const handleUserActivation = () => {
      if (isExitConfirmOpenRef.current || isIntentionalExitRef.current) return;
      armHistoryGuard();
    };

    const handlePopState = () => {
      if (isIntentionalExitRef.current) return;

      if (isExitConfirmOpenRef.current) {
        isIntentionalExitRef.current = true;
        setIsExitConfirmOpen(false);
        if (isStandalonePwa) {
          window.close();
        }
        window.history.back();
        return;
      }

      const handledInApp = onBackStepRef.current();
      if (handledInApp) {
        armHistoryGuard();
      } else {
        setIsExitConfirmOpen(true);
      }
    };

    window.addEventListener('pointerdown', handleUserActivation, { capture: true, passive: true });
    window.addEventListener('keydown', handleUserActivation, { capture: true, passive: true });
    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('pointerdown', handleUserActivation, { capture: true });
      window.removeEventListener('keydown', handleUserActivation, { capture: true });
      window.removeEventListener('popstate', handlePopState);
    };
  }, [enabled, isStandalonePwa, armHistoryGuard]);

  const handleStayInApp = useCallback(() => {
    setIsExitConfirmOpen(false);
    armHistoryGuard();
  }, [armHistoryGuard]);

  const handleConfirmExit = useCallback(() => {
    isIntentionalExitRef.current = true;
    setIsExitConfirmOpen(false);

    if (typeof window === 'undefined') return;

    try {
      if (isStandalonePwa) {
        window.close();
      }
      const state = window.history.state as GuardHistoryState | null;
      if (state?.eerumGuard) {
        window.history.go(-2);
      } else {
        window.history.back();
      }
    } catch {
      // Ignore navigation errors
    }

    window.setTimeout(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        isIntentionalExitRef.current = false;
        armHistoryGuard();
        onShowToastRef.current?.(browserCloseHintRef.current);
      }
    }, 300);
  }, [isStandalonePwa, armHistoryGuard]);

  return {
    isExitConfirmOpen,
    handleStayInApp,
    handleConfirmExit,
  };
}

export default useMobileBackNavigation;
