import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Delete, X, AlertCircle, Fingerprint, Check, LogOut, UserCheck } from 'lucide-react';
import { verifyPin, setAppPin, clearAppPin, isPinSet } from '../utils/pinLock';
import { 
  isBiometricSupported, 
  isBiometricRegistered, 
  verifyBiometric, 
  registerBiometric, 
  removeBiometric, 
  getBiometricLabel,
  isBiometricThresholdExpired
} from '../utils/biometrics';
import { useLocale } from '../hooks/useLocale';

export type PinModalMode = 'unlock' | 'setup' | 'change';

interface PinLockModalProps {
  isOpen: boolean;
  mode: PinModalMode;
  onClose?: () => void;
  onSuccess?: () => void;
  onUnlock?: () => void;
  onBiometricUnlock?: () => void;
  allowCancel?: boolean;
  accountName?: string;
  onLogoutToWelcome?: () => void;
  sampleMode?: boolean;
  samplePin?: string | null;
  onSampleSetPin?: (nextPin: string) => void;
  onSampleClearPin?: () => void;
  sampleBiometricRegistered?: boolean;
  onSampleToggleBiometric?: (registered: boolean) => void;
}

export const PinLockModal: React.FC<PinLockModalProps> = ({
  isOpen,
  mode,
  onClose,
  onSuccess,
  onUnlock,
  onBiometricUnlock,
  allowCancel = true,
  accountName,
  onLogoutToWelcome,
  sampleMode = false,
  samplePin = null,
  onSampleSetPin,
  onSampleClearPin,
  sampleBiometricRegistered = false,
  onSampleToggleBiometric,
}) => {
  const { isEn, t } = useLocale();
  const [pin, setPin] = useState<string>('');
  const [step, setStep] = useState<'current' | 'new' | 'confirm'>('new');
  const [newPinCandidate, setNewPinCandidate] = useState<string>('');
  const [isError, setIsError] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [hasExistingPin, setHasExistingPin] = useState<boolean>(false);

  // Biometrics State
  const [biometricSupported, setBiometricSupported] = useState<boolean>(false);
  const [biometricRegistered, setBiometricRegistered] = useState<boolean>(false);
  const [biometricLabel, setBiometricLabel] = useState<string>('Face ID / Touch ID');
  const [isAuthenticatingBio, setIsAuthenticatingBio] = useState<boolean>(false);
  const hasAutoPromptedRef = useRef<boolean>(false);

  const handleFinishUnlock = useCallback(() => {
    if (onUnlock) onUnlock();
    if (onSuccess) onSuccess();
    if (onClose) onClose();
  }, [onUnlock, onSuccess, onClose]);

  const handleFinishSetupOrChange = useCallback(() => {
    if (onSuccess) onSuccess();
    if (onClose) onClose();
  }, [onSuccess, onClose]);

  // Biometric Unlock Trigger
  const triggerBiometricUnlock = useCallback(async () => {
    if (sampleMode) {
      if (onBiometricUnlock) {
        onBiometricUnlock();
      } else {
        handleFinishUnlock();
      }
      return;
    }
    if (isAuthenticatingBio) return;
    setIsAuthenticatingBio(true);
    setErrorMessage('');
    try {
      const res = await verifyBiometric();
      if (res.success) {
        if (onBiometricUnlock) {
          onBiometricUnlock();
        } else {
          handleFinishUnlock();
        }
      } else {
        if (res.error && !res.error.includes('취소') && !res.error.toLowerCase().includes('cancel')) {
          setErrorMessage(res.error);
        }
      }
    } finally {
      setIsAuthenticatingBio(false);
    }
  }, [sampleMode, isAuthenticatingBio, onBiometricUnlock, handleFinishUnlock]);

  // Initialize state based on mode
  useEffect(() => {
    if (isOpen) {
      setPin('');
      setNewPinCandidate('');
      setIsError(false);
      setErrorMessage('');
      hasAutoPromptedRef.current = false;

      if (sampleMode) {
        setHasExistingPin(Boolean(samplePin));
        setBiometricRegistered(sampleBiometricRegistered);
        setBiometricLabel(getBiometricLabel());
        setBiometricSupported(true);
        setStep(mode === 'change' ? 'current' : 'new');
        return;
      }

      setHasExistingPin(isPinSet());

      // Check biometrics capabilities
      const registered = isBiometricRegistered();
      setBiometricRegistered(registered);
      setBiometricLabel(getBiometricLabel());

      isBiometricSupported().then(supported => {
        setBiometricSupported(supported);
        const thresholdExpired = isBiometricThresholdExpired();
        // In unlock mode, if biometrics is registered and supported AND NOT expired, auto prompt once
        if (mode === 'unlock' && supported && registered && !thresholdExpired && !hasAutoPromptedRef.current) {
          hasAutoPromptedRef.current = true;
          setTimeout(() => {
            triggerBiometricUnlock();
          }, 250);
        }
      });

      if (mode === 'change') {
        setStep('current');
      } else {
        setStep('new');
      }
    }
  }, [isOpen, mode, sampleMode, samplePin, sampleBiometricRegistered, triggerBiometricUnlock]);

  useEffect(() => {
    if (!isOpen || !allowCancel || !onClose) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isOpen, allowCancel, onClose]);

  const triggerError = (msg: string) => {
    setIsError(true);
    setErrorMessage(msg);
    setTimeout(() => {
      setPin('');
      setIsError(false);
    }, 650);
  };

  const handleComplete = useCallback(async (finalPin: string) => {
    if (mode === 'unlock') {
      const ok = sampleMode ? finalPin === samplePin : await verifyPin(finalPin);
      if (ok) {
        handleFinishUnlock();
      } else {
        triggerError(isEn ? 'Incorrect PIN.' : 'PIN 번호가 일치하지 않습니다.');
      }
      return;
    }

    if (mode === 'setup') {
      if (step === 'new') {
        setNewPinCandidate(finalPin);
        setPin('');
        setStep('confirm');
      } else if (step === 'confirm') {
        if (finalPin === newPinCandidate) {
          if (sampleMode) {
            onSampleSetPin?.(finalPin);
          } else {
            await setAppPin(finalPin);
          }
          handleFinishSetupOrChange();
        } else {
          triggerError(isEn ? 'Confirmation PIN does not match. Please try again.' : '확인 PIN이 일치하지 않습니다. 다시 입력해 주세요.');
          setStep('new');
          setNewPinCandidate('');
        }
      }
      return;
    }

    if (mode === 'change') {
      if (step === 'current') {
        const ok = sampleMode ? finalPin === samplePin : await verifyPin(finalPin);
        if (ok) {
          setPin('');
          setStep('new');
          setErrorMessage('');
        } else {
          triggerError(isEn ? 'Current PIN is incorrect.' : '현재 PIN 번호가 일치하지 않습니다.');
        }
      } else if (step === 'new') {
        setNewPinCandidate(finalPin);
        setPin('');
        setStep('confirm');
      } else if (step === 'confirm') {
        if (finalPin === newPinCandidate) {
          if (sampleMode) {
            onSampleSetPin?.(finalPin);
          } else {
            await setAppPin(finalPin);
          }
          handleFinishSetupOrChange();
        } else {
          triggerError(isEn ? 'New PIN does not match. Please try again.' : '새 PIN이 일치하지 않습니다. 다시 입력해 주세요.');
          setStep('new');
          setNewPinCandidate('');
        }
      }
    }
  }, [mode, step, newPinCandidate, sampleMode, samplePin, onSampleSetPin, handleFinishUnlock, handleFinishSetupOrChange, isEn]);

  const handleDigit = useCallback((digit: string) => {
    if (pin.length >= 4) return;
    const nextPin = pin + digit;
    setPin(nextPin);
    if (nextPin.length === 4) {
      setTimeout(() => {
        handleComplete(nextPin);
      }, 60);
    }
  }, [pin, handleComplete]);

  const handleBackspace = useCallback(() => {
    setPin(prev => prev.slice(0, -1));
    setIsError(false);
    setErrorMessage('');
  }, []);

  const handleClear = useCallback(() => {
    setPin('');
    setIsError(false);
    setErrorMessage('');
  }, []);

  // Physical keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape' && allowCancel && onClose) {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleDigit, handleBackspace, allowCancel, onClose]);

  const handleDisableAllSecurity = async () => {
    if (sampleMode) {
      onSampleClearPin?.();
      onSampleToggleBiometric?.(false);
      setBiometricRegistered(false);
      if (onSuccess) onSuccess();
      if (onClose) onClose();
      return;
    }
    await clearAppPin();
    removeBiometric();
    setBiometricRegistered(false);
    if (onSuccess) onSuccess();
    if (onClose) onClose();
  };

  const handleRegisterBiometric = async () => {
    if (sampleMode) {
      onSampleToggleBiometric?.(true);
      setBiometricRegistered(true);
      return;
    }
    setIsAuthenticatingBio(true);
    setErrorMessage('');
    try {
      const res = await registerBiometric();
      if (res.success) {
        setBiometricRegistered(true);
      } else {
        if (res.error) setErrorMessage(res.error);
      }
    } finally {
      setIsAuthenticatingBio(false);
    }
  };

  const handleRemoveBiometric = () => {
    if (sampleMode) {
      onSampleToggleBiometric?.(false);
      setBiometricRegistered(false);
      return;
    }
    removeBiometric();
    setBiometricRegistered(false);
  };

  if (!isOpen) return null;

  let title = isEn ? 'Unlock Security' : '보안 잠금 해제';
  let subtitle = isEn
    ? 'Enter your PIN or use biometrics to access your private vault and edit cards.'
    : '비공개 보관함 및 명함 편집을 위해 PIN 또는 생체 인증을 입력하세요.';

  if (mode === 'setup') {
    title =
      step === 'new'
        ? isEn ? 'Set 4-Digit PIN' : '4자리 PIN 번호 설정'
        : isEn ? 'Confirm PIN' : 'PIN 번호 재입력 (확인)';
    subtitle =
      step === 'new'
        ? isEn
          ? 'Protects your vault on shared devices and during screen lock.'
          : '공용 기기 및 화면 전환 시 보관함을 안전하게 보호합니다.'
        : isEn
          ? 'Re-enter the same 4 digits to finish setup.'
          : '설정을 완료하기 위해 동일한 4자리를 다시 입력해 주세요.';
  } else if (mode === 'change') {
    if (step === 'current') {
      title = isEn ? 'Enter Current PIN' : '현재 PIN 번호 입력';
      subtitle = isEn
        ? 'Enter your existing PIN to verify identity.'
        : '보안 인증을 위해 기존에 설정된 PIN을 입력해 주세요.';
    } else if (step === 'new') {
      title = isEn ? 'Enter New 4-Digit PIN' : '새로운 4자리 PIN 입력';
      subtitle = isEn
        ? 'Enter the new 4-digit PIN you want to use.'
        : '앞으로 사용할 새로운 PIN 번호 4자리를 입력해 주세요.';
    } else {
      title = isEn ? 'Confirm New PIN' : '새 PIN 번호 재입력 (확인)';
      subtitle = isEn
        ? 'Re-enter your new PIN to confirm.'
        : '새 PIN이 맞는지 다시 한 번 입력해 주세요.';
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--app-overlay)] backdrop-blur-md animate-in fade-in duration-200"
      onClick={() => {
        if (allowCancel && onClose) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pin-lock-modal-title"
        className="relative w-full max-w-xs sm:max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text)] shadow-[var(--app-shadow)] p-5 sm:p-7 flex flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cancel button if allowed */}
        {allowCancel && onClose && (
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 text-[var(--app-text-muted)] hover:text-[var(--app-text)] rounded-full hover:bg-[var(--app-surface-subtle)] transition-colors cursor-pointer"
            title={t.common.close}
            aria-label={t.common.close}
          >
            <X className="w-5 h-5" />
          </button>
        )}

        {/* Account Badge in Unlock Mode */}
        {mode === 'unlock' && accountName && (
          <div className="mb-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--app-surface-subtle)] border border-[var(--app-border)] text-[11px] font-semibold text-[var(--app-text)]">
            <UserCheck className="w-3.5 h-3.5 text-[var(--app-accent)] shrink-0" />
            <span className="truncate max-w-[180px]">{accountName}</span>
          </div>
        )}

        {/* Header Text */}
        <h3
          id="pin-lock-modal-title"
          className="text-lg font-bold text-[var(--app-text)] mb-1 tracking-tight text-center mt-1"
        >
          {title}
        </h3>
        <p className="text-xs text-[var(--app-text-muted)] mb-5 text-center max-w-[240px] leading-relaxed">
          {subtitle}
        </p>

        {sampleMode && (
          <p className="text-[11px] text-[var(--app-text-muted)] -mt-3 mb-4 text-center">
            {isEn
              ? 'Temporary sample lock · Clears on refresh'
              : '샘플 임시 잠금 · 새로고침 시 해제됩니다'}
          </p>
        )}

        {/* Biometric Quick Unlock Button (In Unlock Mode) */}
        {mode === 'unlock' && biometricSupported && biometricRegistered && (
          !sampleMode && isBiometricThresholdExpired() ? (
            <button
              type="button"
              onClick={() =>
                triggerError(
                  isEn
                    ? 'Security threshold reached: biometrics expired after 7 days without PIN. Please enter your 4-digit PIN.'
                    : '보안 임계치 초과: 7일간 PIN 미입력으로 생체 인증이 만료되었습니다. 4자리 PIN을 입력하세요.'
                )
              }
              className="w-full min-h-[44px] mb-5 py-2 px-3 rounded-2xl bg-[var(--app-surface-subtle)] border border-[var(--app-border)] text-[var(--app-text-muted)] text-xs flex items-center justify-between gap-2 cursor-pointer hover:opacity-90 transition-all shadow-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
              title={
                isEn
                  ? 'Biometrics disabled after 7 days without PIN entry. Please enter your 4-digit PIN.'
                  : '7일 이상 PIN을 입력하지 않아 생체 인증이 무효화되었습니다. 4자리 PIN을 입력해 주세요.'
              }
            >
              <span className="flex items-center gap-2 min-w-0">
                <Fingerprint className="w-4 h-4 text-[var(--app-text-muted)] shrink-0" />
                <span className="text-[11px] font-medium leading-tight">
                  {isEn ? '7-day expiry: PIN required' : '7일 만료: PIN으로 재인증 필요'}
                </span>
              </span>
              <span className="text-[10px] font-bold text-[var(--app-text)] underline underline-offset-2 shrink-0">
                {isEn ? 'Enter PIN' : 'PIN 입력'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={triggerBiometricUnlock}
              disabled={isAuthenticatingBio}
              className="w-full mb-5 py-2.5 px-4 rounded-2xl bg-[var(--app-highlight)] hover:opacity-90 border border-[var(--app-border)] text-[var(--app-highlight-fg)] text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm active:scale-98 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
            >
              <Fingerprint className="w-4 h-4 shrink-0" />
              <span>
                {isEn ? `Unlock with ${biometricLabel}` : `생체 인증으로 잠금 해제 (${biometricLabel})`}
              </span>
            </button>
          )
        )}

        {/* 4 Digit Indicators */}
        <div className={`flex items-center justify-center gap-4 mb-5 transition-transform duration-150 ${isError ? 'animate-bounce scale-105' : ''}`}>
          {[0, 1, 2, 3].map((index) => {
            const isFilled = pin.length > index;
            return (
              <div
                key={index}
                className={`w-4 h-4 rounded-full transition-all duration-200 ${
                  isError
                    ? 'bg-rose-500 ring-4 ring-rose-500/20'
                    : isFilled
                      ? 'bg-[var(--app-accent)] ring-4 ring-[var(--app-accent)]/20 scale-110 shadow-sm'
                      : 'bg-[var(--app-surface-subtle)] border border-[var(--app-border)]'
                }`}
              />
            );
          })}
        </div>

        {/* Error message */}
        {errorMessage ? (
          <div className="flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-300 mb-4 bg-rose-500/10 border border-rose-500/25 px-3 py-1.5 rounded-xl font-medium text-center">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        ) : (
          <div className="h-6 mb-2" />
        )}

        {/* Numeric Keypad (3x4 Layout: 1-9, Backspace, 0, Clear) */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 w-full max-w-[260px] mb-2 sm:mb-3">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleDigit(digit)}
              className="h-12 sm:h-14 rounded-2xl bg-[var(--app-surface-subtle)] hover:bg-[var(--app-highlight)] hover:text-[var(--app-highlight-fg)] active:scale-95 border border-[var(--app-border)] text-[var(--app-text)] font-semibold text-lg sm:text-xl tabular-nums transition-all duration-150 cursor-pointer shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={handleBackspace}
            className="h-12 sm:h-14 rounded-2xl bg-[var(--app-surface-subtle)] hover:bg-[var(--app-highlight)] hover:text-[var(--app-highlight-fg)] active:scale-95 border border-[var(--app-border)] text-[var(--app-text-muted)] flex items-center justify-center transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
            title={isEn ? 'Backspace' : '지우기'}
          >
            <Delete className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-12 sm:h-14 rounded-2xl bg-[var(--app-surface-subtle)] hover:bg-[var(--app-highlight)] hover:text-[var(--app-highlight-fg)] active:scale-95 border border-[var(--app-border)] text-[var(--app-text)] font-semibold text-lg sm:text-xl tabular-nums transition-all duration-150 cursor-pointer shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="h-12 sm:h-14 rounded-2xl bg-[var(--app-surface-subtle)] hover:bg-[var(--app-highlight)] hover:text-[var(--app-highlight-fg)] active:scale-95 border border-[var(--app-border)] text-[var(--app-text-muted)] text-xs font-semibold uppercase tracking-wider transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
            title={isEn ? 'Clear all' : '전체 지우기'}
          >
            Clear
          </button>
        </div>

        {/* Biometrics Setup / Management Section (In Setup / Change mode) */}
        {(mode === 'setup' || mode === 'change') && biometricSupported && (
          <div className="w-full mt-2 pt-3 border-t border-[var(--app-border)] flex flex-col items-center">
            <div className="flex items-center justify-between w-full text-xs mb-2 px-1">
              <span className="text-[var(--app-text-muted)] flex items-center gap-1.5 font-medium">
                <Fingerprint className="w-3.5 h-3.5 text-[var(--app-text)]" />
                <span>{isEn ? `${biometricLabel}` : `${biometricLabel} 연동`}</span>
              </span>
              {biometricRegistered ? (
                <span className="text-[11px] font-semibold text-[var(--app-accent)] flex items-center gap-1">
                  <Check className="w-3 h-3" /> {isEn ? 'Enabled' : '활성화됨'}
                </span>
              ) : (
                <span className="text-[11px] text-[var(--app-text-muted)]">
                  {isEn ? 'Not set' : '미등록'}
                </span>
              )}
            </div>

            {biometricRegistered ? (
              <button
                type="button"
                onClick={handleRemoveBiometric}
                className="w-full py-1.5 px-3 rounded-xl bg-[var(--app-surface-subtle)] hover:opacity-80 border border-[var(--app-border)] text-[var(--app-text-muted)] hover:text-[var(--app-text)] text-[11px] transition-all cursor-pointer"
              >
                {isEn ? `Disconnect ${biometricLabel}` : `${biometricLabel} 연동 해제`}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRegisterBiometric}
                disabled={isAuthenticatingBio}
                className="w-full py-2 px-3 rounded-xl bg-[var(--app-surface-subtle)] hover:bg-[var(--app-highlight)] hover:text-[var(--app-highlight-fg)] border border-[var(--app-border)] text-[var(--app-text)] text-xs font-semibold transition-all cursor-pointer active:scale-98 flex items-center justify-center gap-1.5"
              >
                <Fingerprint className="w-3.5 h-3.5" />
                <span>{isEn ? `Register ${biometricLabel}` : `생체 인증 등록 (${biometricLabel})`}</span>
              </button>
            )}
          </div>
        )}

        {/* Bottom Options (Disable All Security if in Setup or Change mode and PIN exists) */}
        {(mode === 'setup' || mode === 'change') && hasExistingPin && (
          <button
            type="button"
            onClick={handleDisableAllSecurity}
            className="mt-3 text-xs text-[var(--app-text-muted)] hover:text-[var(--app-text)] underline underline-offset-4 cursor-pointer transition-colors"
          >
            {isEn ? 'Disable PIN & Biometric Lock' : 'PIN 및 생체 인증 잠금 해제 (보안 기능 끄기)'}
          </button>
        )}

        {/* Account Switch / Logout escape hatch when locked */}
        {mode === 'unlock' && onLogoutToWelcome && (
          <button
            type="button"
            onClick={onLogoutToWelcome}
            className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{isEn ? 'Switch Account / Log Out' : '다른 계정으로 전환 / 로그아웃'}</span>
          </button>
        )}
      </div>
    </div>
  );
};
