import React, { useEffect } from 'react';
import { LogOut, X } from 'lucide-react';
import { useLocale } from '../hooks/useLocale';

interface ExitConfirmModalProps {
  isOpen: boolean;
  onStay: () => void;
  onConfirmExit: () => void;
}

export const ExitConfirmModal: React.FC<ExitConfirmModalProps> = ({
  isOpen,
  onStay,
  onConfirmExit,
}) => {
  const { t } = useLocale();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onStay();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onStay]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[var(--app-overlay)] backdrop-blur-md animate-in fade-in duration-150"
      onClick={onStay}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="exit-confirm-title"
        aria-describedby="exit-confirm-desc"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm max-h-[90dvh] rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text)] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
      >
        <div className="px-5 py-4 border-b border-[var(--app-border)] bg-[var(--app-bg)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--app-surface-subtle)] border border-[var(--app-border)] flex items-center justify-center text-[var(--app-text)] shrink-0">
              <LogOut className="w-4 h-4" />
            </div>
            <h2
              id="exit-confirm-title"
              className="text-sm font-bold tracking-tight text-[var(--app-text)] truncate"
            >
              {t.exitModal.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onStay}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
            aria-label={t.common.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <p
            id="exit-confirm-desc"
            className="text-xs text-[var(--app-text-muted)] leading-relaxed"
          >
            {t.exitModal.description}
          </p>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onStay}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--app-accent)] hover:opacity-90 text-[var(--app-accent-fg)] text-xs font-bold tracking-wide cursor-pointer active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
            >
              {t.exitModal.stayButton}
            </button>
            <button
              type="button"
              onClick={onConfirmExit}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--app-surface-subtle)] hover:bg-[var(--app-border)] border border-[var(--app-border)] text-[var(--app-text)] text-xs font-semibold cursor-pointer active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
            >
              {t.exitModal.exitButton}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ExitConfirmModal;
