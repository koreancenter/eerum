import React, { useEffect, useState } from 'react';
import {
  X,
  Download,
  Share,
  PlusSquare,
  Smartphone,
  Monitor,
  CheckCircle2,
  ExternalLink,
  Copy,
  Check,
} from 'lucide-react';
import { useLocale } from '../hooks/useLocale';

interface PWAInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isInAppBrowser?: boolean;
  onInstall: () => Promise<boolean>;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({
  isOpen,
  onClose,
  isInstallable,
  isInstalled,
  isIOS,
  isInAppBrowser = false,
  onInstall,
}) => {
  const { t } = useLocale();
  const [urlCopied, setUrlCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!urlCopied) return;
    const timer = window.setTimeout(() => setUrlCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [urlCopied]);

  if (!isOpen) return null;

  const pwaCopy = t.pwaInstallModal;

  const handleInstallClick = async () => {
    const success = await onInstall();
    if (success) {
      onClose();
    }
  };

  const handleCopyUrl = async () => {
    if (typeof window === 'undefined') return;
    const targetUrl = window.location.href;
    try {
      await navigator.clipboard.writeText(targetUrl);
      setUrlCopied(true);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[var(--app-overlay)] backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90dvh] flex flex-col rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text)] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pwa-install-title"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--app-border)] flex items-center justify-between gap-3 bg-[var(--app-bg)] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--app-highlight)] border border-[var(--app-border)] flex items-center justify-center text-[var(--app-highlight-fg)] shrink-0">
              <Download className="w-4 h-4 stroke-[2]" />
            </div>
            <div className="min-w-0">
              <h3
                id="pwa-install-title"
                className="text-sm font-bold text-[var(--app-text)] tracking-tight truncate"
              >
                {pwaCopy.title}
              </h3>
              <p className="text-[11px] text-[var(--app-text-muted)] truncate">
                {pwaCopy.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
            aria-label={t.common.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {isInstalled ? (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-center space-y-2">
              <div className="w-10 h-10 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-5 h-5 stroke-[2.2]" />
              </div>
              <h4 className="text-sm font-semibold text-[var(--app-text)]">
                {pwaCopy.alreadyInstalledTitle}
              </h4>
              <p className="text-xs text-[var(--app-text-muted)] leading-relaxed">
                {pwaCopy.alreadyInstalledDesc}
              </p>
            </div>
          ) : isInstallable ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[var(--app-surface-subtle)] border border-[var(--app-border)] space-y-2">
                <h4 className="text-xs font-semibold text-[var(--app-text)] flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-[var(--app-text-muted)] shrink-0" />
                  <span>{pwaCopy.instantInstallTitle}</span>
                </h4>
                <p className="text-xs text-[var(--app-text-muted)] leading-relaxed">
                  {pwaCopy.instantInstallDesc}
                </p>
              </div>

              <button
                type="button"
                onClick={handleInstallClick}
                className="w-full min-h-[44px] py-3 px-4 rounded-xl bg-[var(--app-accent)] hover:opacity-90 text-[var(--app-accent-fg)] text-xs font-bold tracking-wide transition-all cursor-pointer active:scale-[0.98] shadow-md flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
              >
                <Download className="w-4 h-4 stroke-[2.2]" />
                <span>{pwaCopy.installNow}</span>
              </button>
            </div>
          ) : isInAppBrowser ? (
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-[var(--app-surface-subtle)] border border-[var(--app-border)] space-y-2">
                <h4 className="text-xs font-semibold text-[var(--app-text)] flex items-center gap-1.5">
                  <ExternalLink className="w-3.5 h-3.5 text-[var(--app-text-muted)] shrink-0" />
                  <span>{pwaCopy.inAppBrowserTitle}</span>
                </h4>
                <p className="text-xs text-[var(--app-text-muted)] leading-relaxed">
                  {pwaCopy.inAppBrowserDesc}
                </p>
              </div>

              <div className="space-y-2 text-xs">
                <div className="p-3 rounded-xl bg-[var(--app-surface-subtle)] border border-[var(--app-border)] flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-[var(--app-highlight)] text-[var(--app-highlight-fg)] flex items-center justify-center shrink-0 font-bold text-[11px]">
                    1
                  </span>
                  <p className="text-[var(--app-text)] leading-relaxed">{pwaCopy.inAppBrowserStep1}</p>
                </div>
                <div className="p-3 rounded-xl bg-[var(--app-surface-subtle)] border border-[var(--app-border)] flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-[var(--app-highlight)] text-[var(--app-highlight-fg)] flex items-center justify-center shrink-0 font-bold text-[11px]">
                    2
                  </span>
                  <p className="text-[var(--app-text)] leading-relaxed">{pwaCopy.inAppBrowserStep2}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCopyUrl}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[var(--app-accent)] hover:opacity-90 text-[var(--app-accent-fg)] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
              >
                {urlCopied ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>{t.common.copied}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>{pwaCopy.copyAppUrl}</span>
                  </>
                )}
              </button>
            </div>
          ) : isIOS ? (
            <div className="space-y-3">
              <p className="text-xs text-[var(--app-text-muted)] leading-relaxed">
                {pwaCopy.iosIntro}
              </p>

              <div className="space-y-2 text-xs">
                <div className="p-3 rounded-xl bg-[var(--app-surface-subtle)] border border-[var(--app-border)] flex items-start gap-3">
                  <div className="w-6 h-6 rounded-lg bg-[var(--app-highlight)] text-[var(--app-highlight-fg)] flex items-center justify-center shrink-0 font-bold text-[11px]">
                    1
                  </div>
                  <div className="space-y-0.5">
                    <div className="font-medium text-[var(--app-text)] flex items-center gap-1.5 flex-wrap">
                      {pwaCopy.iosStep1Prefix && <span>{pwaCopy.iosStep1Prefix}</span>}
                      <Share className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 inline shrink-0" />
                      <strong>{pwaCopy.iosStep1Strong}</strong>
                      {pwaCopy.iosStep1Suffix && <span>{pwaCopy.iosStep1Suffix}</span>}
                    </div>
                    <div className="text-[11px] text-[var(--app-text-muted)]">
                      {pwaCopy.iosStep1Hint}
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[var(--app-surface-subtle)] border border-[var(--app-border)] flex items-start gap-3">
                  <div className="w-6 h-6 rounded-lg bg-[var(--app-highlight)] text-[var(--app-highlight-fg)] flex items-center justify-center shrink-0 font-bold text-[11px]">
                    2
                  </div>
                  <div className="space-y-0.5">
                    <div className="font-medium text-[var(--app-text)] flex items-center gap-1.5 flex-wrap">
                      {pwaCopy.iosStep2Prefix && <span>{pwaCopy.iosStep2Prefix}</span>}
                      <PlusSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 inline shrink-0" />
                      <strong>{pwaCopy.iosStep2Strong}</strong>
                      {pwaCopy.iosStep2Suffix && <span>{pwaCopy.iosStep2Suffix}</span>}
                    </div>
                    <div className="text-[11px] text-[var(--app-text-muted)]">
                      {pwaCopy.iosStep2Hint}
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[var(--app-surface-subtle)] border border-[var(--app-border)] flex items-start gap-3">
                  <div className="w-6 h-6 rounded-lg bg-[var(--app-highlight)] text-[var(--app-highlight-fg)] flex items-center justify-center shrink-0 font-bold text-[11px]">
                    3
                  </div>
                  <div className="space-y-0.5">
                    <div className="font-medium text-[var(--app-text)] flex items-center gap-1 flex-wrap">
                      {pwaCopy.iosStep3Prefix && <span>{pwaCopy.iosStep3Prefix}</span>}
                      <strong>{pwaCopy.iosStep3Strong}</strong>
                      {pwaCopy.iosStep3Suffix && <span>{pwaCopy.iosStep3Suffix}</span>}
                    </div>
                    <div className="text-[11px] text-[var(--app-text-muted)]">
                      {pwaCopy.iosStep3Hint}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-[var(--app-surface-subtle)] border border-[var(--app-border)] space-y-2">
                <h4 className="text-xs font-semibold text-[var(--app-text)] flex items-center gap-1.5">
                  <Monitor className="w-3.5 h-3.5 text-[var(--app-text-muted)] shrink-0" />
                  <span>{pwaCopy.browserMenuTitle}</span>
                </h4>
                <p className="text-xs text-[var(--app-text-muted)] leading-relaxed">
                  {pwaCopy.browserMenuStepPrefix}{' '}
                  <strong className="text-[var(--app-text)]">
                    {pwaCopy.browserMenuIconStrong}
                  </strong>
                  {pwaCopy.browserMenuMid}{' '}
                  <strong className="text-[var(--app-text)]">{pwaCopy.browserMenuOption1}</strong>{' '}
                  {pwaCopy.browserMenuOr}{' '}
                  <strong className="text-[var(--app-text)]">{pwaCopy.browserMenuOption2}</strong>
                  {pwaCopy.browserMenuSuffix}
                </p>
              </div>
              <ul className="text-[11px] text-[var(--app-text-muted)] space-y-1 list-disc list-inside leading-relaxed pl-1">
                {pwaCopy.benefits.map((benefit) => (
                  <li key={benefit}>{benefit}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[var(--app-border)] bg-[var(--app-bg)] flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[var(--app-surface-subtle)] hover:bg-[var(--app-border)] border border-[var(--app-border)] text-[var(--app-text)] text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
          >
            {t.common.close}
          </button>
        </div>
      </div>
    </div>
  );
};

export default PWAInstallModal;
