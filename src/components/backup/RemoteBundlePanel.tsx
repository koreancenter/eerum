import React from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Download,
  Globe,
  Upload,
} from 'lucide-react';

interface RemoteBundlePanelProps {
  isEn: boolean;
  isOpen: boolean;
  onToggleOpen: () => void;
  remoteBundleUrl: string;
  onChangeUrl: (url: string) => void;
  remoteBearerToken: string;
  onChangeToken: (token: string) => void;
  remoteBundleError: string | null;
  isBusy: boolean;
  hasCards: boolean;
  onPull: () => void;
  onPush: () => void;
}

export const RemoteBundlePanel: React.FC<RemoteBundlePanelProps> = ({
  isEn,
  isOpen,
  onToggleOpen,
  remoteBundleUrl,
  onChangeUrl,
  remoteBearerToken,
  onChangeToken,
  remoteBundleError,
  isBusy,
  hasCards,
  onPull,
  onPush,
}) => {
  return (
    <div className="pt-2 border-t border-[var(--app-border)] space-y-2">
      <button
        type="button"
        onClick={onToggleOpen}
        className="w-full flex items-center justify-between text-[11px] font-medium text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer transition-colors"
      >
        <span className="inline-flex items-center gap-1.5">
          <Globe className="w-3.5 h-3.5 shrink-0" />
          <span>
            {isEn ? 'Tailscale · Remote Bundle (Optional)' : 'Tailscale · 원격 번들 연동 (선택)'}
          </span>
        </span>
        {isOpen ? (
          <ChevronUp className="w-3.5 h-3.5" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5" />
        )}
      </button>

      {isOpen && (
        <div className="space-y-2 pt-0.5">
          <input
            type="url"
            value={remoteBundleUrl}
            onChange={(e) => onChangeUrl(e.target.value)}
            placeholder="https://main-pc.tailxxxx.ts.net/bundle"
            className="w-full h-9 px-3 rounded-lg bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text)] placeholder:text-[var(--app-text-muted)]/60 focus:outline-none focus:border-[var(--app-accent)] text-[11px] font-mono"
          />
          <input
            type="password"
            autoComplete="off"
            value={remoteBearerToken}
            onChange={(e) => onChangeToken(e.target.value)}
            placeholder={
              isEn
                ? 'Optional Bearer token (memory only)'
                : '선택형 Bearer 토큰 (메모리 전용 · 미저장)'
            }
            className="w-full h-9 px-3 rounded-lg bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text)] placeholder:text-[var(--app-text-muted)]/60 focus:outline-none focus:border-[var(--app-accent)] text-[11px]"
          />

          {remoteBundleError && (
            <div
              role="alert"
              className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-2.5 py-1.5 text-[11px] text-rose-700 dark:text-rose-200 flex items-start gap-1.5"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <span>{remoteBundleError}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onPull}
              disabled={isBusy || !remoteBundleUrl.trim()}
              className="py-2 px-3 rounded-lg border border-[var(--app-border)] hover:bg-[var(--app-surface-subtle)] text-[var(--app-text)] font-medium text-[11px] flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5 text-[var(--app-text-muted)]" />
              <span>{isEn ? 'Pull Bundle' : '원격 가져오기'}</span>
            </button>
            <button
              type="button"
              onClick={onPush}
              disabled={isBusy || !remoteBundleUrl.trim() || !hasCards}
              className="py-2 px-3 rounded-lg bg-[var(--app-accent)] hover:opacity-90 text-[var(--app-accent-fg)] font-semibold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer transition-opacity disabled:opacity-40"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{isEn ? 'Push Bundle' : '원격 보내기'}</span>
            </button>
          </div>

          <p className="text-[10px] text-[var(--app-text-muted)] leading-relaxed">
            {isEn
              ? 'Run scripts/tailscale-bundle-server.mjs behind `tailscale serve` for mobile + desktop sync. OS sshfs mounts also work via Open Bundle Folder above.'
              : '메인 PC에서 scripts/tailscale-bundle-server.mjs + `tailscale serve`로 모바일·PC 동기화가 가능합니다. OS sshfs 마운트 폴더는 위 번들 폴더 열기로 연결하세요.'}
          </p>
        </div>
      )}
    </div>
  );
};
