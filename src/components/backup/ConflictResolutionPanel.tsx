import React from 'react';
import { AlertTriangle } from 'lucide-react';
import type {
  BundleConflictResolution,
  WorkspaceCardConflict,
} from '../../utils/workspaceBundleConflict';

interface ConflictResolutionPanelProps {
  isEn: boolean;
  conflicts: WorkspaceCardConflict[];
  resolutions: Record<string, BundleConflictResolution>;
  defaultStrategy: BundleConflictResolution;
  onSelectDefaultStrategy: (strategy: BundleConflictResolution) => void;
  onSelectCardResolution: (key: string, choice: BundleConflictResolution) => void;
  onConfirm: () => void;
}

export const ConflictResolutionPanel: React.FC<ConflictResolutionPanelProps> = ({
  isEn,
  conflicts,
  resolutions,
  defaultStrategy,
  onSelectDefaultStrategy,
  onSelectCardResolution,
  onConfirm,
}) => {
  const bulkOptions: Array<[BundleConflictResolution, string]> = [
    ['keep_both', isEn ? 'All Keep Both' : '전체 양쪽 보관'],
    ['merge_fields', isEn ? 'All Merge' : '전체 병합'],
    ['overwrite_incoming', isEn ? 'All Overwrite' : '전체 덮어쓰기'],
    ['keep_local', isEn ? 'All Keep Local' : '전체 로컬 유지'],
  ];

  const itemOptions: Array<[BundleConflictResolution, string]> = [
    ['keep_both', isEn ? 'Fork' : '양쪽 보관'],
    ['merge_fields', isEn ? 'Merge' : '병합'],
    ['overwrite_incoming', isEn ? 'Replace' : '덮어쓰기'],
    ['keep_local', isEn ? 'Keep' : '유지'],
  ];

  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 p-3 space-y-2">
        <div className="flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold text-[var(--app-text)]">
              {isEn
                ? `${conflicts.length} Diverged Card Conflict(s) Detected`
                : `내용이 다른 명함 충돌 ${conflicts.length}건 감지`}
            </p>
            <p className="text-[11px] text-[var(--app-text-muted)] leading-relaxed">
              {isEn
                ? 'Choose how to handle each conflict. A safety snapshot is created before applying.'
                : '조용히 덮어쓰지 않습니다. 각 명함의 처리 방식을 선택하면 적용 전 안전 스냅샷을 자동 저장합니다.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-1">
          {bulkOptions.map(([strategy, label]) => (
            <button
              key={strategy}
              type="button"
              onClick={() => onSelectDefaultStrategy(strategy)}
              className={`px-2 py-1 rounded-md border text-[10px] font-medium cursor-pointer transition-colors ${
                defaultStrategy === strategy
                  ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)] border-[var(--app-accent)]'
                  : 'bg-[var(--app-surface)] text-[var(--app-text)] border-[var(--app-border)] hover:bg-[var(--app-surface-subtle)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-h-56 overflow-y-auto divide-y divide-[var(--app-border)] rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)]">
        {conflicts.map((conflict) => {
          const selected = resolutions[conflict.key] ?? defaultStrategy;
          return (
            <div key={conflict.key} className="p-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-[var(--app-text)] truncate">
                  {conflict.displayName}
                </span>
                <span className="shrink-0 font-mono text-[10px] text-[var(--app-text-muted)]">
                  {conflict.newerSide === 'incoming'
                    ? isEn
                      ? 'Bundle newer'
                      : '번들 최신'
                    : conflict.newerSide === 'local'
                      ? isEn
                        ? 'Local newer'
                        : '로컬 최신'
                      : isEn
                        ? 'Diverged'
                        : '동시 수정'}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {itemOptions.map(([choice, label]) => (
                  <button
                    key={choice}
                    type="button"
                    onClick={() => onSelectCardResolution(conflict.key, choice)}
                    className={`py-1 rounded-md border text-[10px] font-medium cursor-pointer transition-colors ${
                      selected === choice
                        ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)] border-[var(--app-accent)]'
                        : 'bg-[var(--app-surface)] text-[var(--app-text-muted)] border-[var(--app-border)] hover:text-[var(--app-text)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onConfirm}
        className="w-full py-3 px-4 rounded-xl bg-[var(--app-accent)] hover:opacity-90 text-[var(--app-accent-fg)] font-semibold text-xs cursor-pointer active:scale-[0.99] shadow-md"
      >
        {isEn
          ? `Apply Conflict Resolutions (${conflicts.length} resolved)`
          : `선택대로 안전하게 반영 (충돌 ${conflicts.length}건)`}
      </button>
    </div>
  );
};
