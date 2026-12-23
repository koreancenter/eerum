import React from 'react';
import { X } from 'lucide-react';
import { useLocale } from '../hooks/useLocale';

export interface SampleModeBannerProps {
  draftCount: number;
  hasCategoryChanges?: boolean;
  onCreateAccount: () => void;
  onExitSample: () => void;
}

/**
 * Minimal single-row notice bar shown directly below the header during Sample Mode.
 * Communicates non-persistence clearly while keeping the primary Create Account action reachable.
 */
export const SampleModeBanner: React.FC<SampleModeBannerProps> = ({
  draftCount,
  hasCategoryChanges = false,
  onCreateAccount,
  onExitSample,
}) => {
  const { isEn } = useLocale();

  const statusText = isEn
    ? 'Sample mode · Clears on refresh'
    : '샘플 모드 · 새로고침 시 초기화';

  const draftSummary =
    draftCount > 0
      ? isEn
        ? `${draftCount} edited`
        : `편집 ${draftCount}장`
      : hasCategoryChanges
        ? isEn
          ? 'Categories edited'
          : '카테고리 변경됨'
        : null;

  return (
    <div
      role="region"
      aria-label={isEn ? 'Sample mode notice' : '샘플 모드 안내'}
      className="w-full shrink-0 bg-[var(--app-surface-subtle)] border-b border-[var(--app-border)] px-3 sm:px-6 min-h-[38px] sm:min-h-[36px] flex items-center justify-between gap-2 text-[11px] sm:text-xs"
    >
      <p className="text-[var(--app-text-muted)] truncate min-w-0">
        <span className="font-medium text-[var(--app-text)]">{statusText}</span>
        {draftSummary && (
          <>
            <span className="mx-1.5 opacity-50" aria-hidden="true">
              ·
            </span>
            <span className="tabular-nums">{draftSummary}</span>
          </>
        )}
      </p>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onCreateAccount}
          className="h-7 px-2.5 sm:px-3 rounded-lg bg-[var(--app-accent)] text-[var(--app-accent-fg)] text-[11px] font-semibold hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--app-surface-subtle)]"
        >
          {isEn ? 'Create Account' : '계정 만들기'}
        </button>
        <button
          type="button"
          onClick={onExitSample}
          title={isEn ? 'Exit sample mode' : '샘플 나가기'}
          aria-label={isEn ? 'Exit sample mode' : '샘플 나가기'}
          className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface)] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

export default SampleModeBanner;
