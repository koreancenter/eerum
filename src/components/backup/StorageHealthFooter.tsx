import React from 'react';
import { HardDrive } from 'lucide-react';
import type { StorageHealthInfo } from '../../utils/storagePersistence';
import { formatBytesReadable } from '../../utils/vaultBackup';

interface StorageHealthFooterProps {
  isEn: boolean;
  storageHealth: StorageHealthInfo | null;
  lastBackupAt: number | null;
  lastFolderBackupAt: number | null;
  isRequestingPersist: boolean;
  onRequestPersist: () => void;
  formatDateTime: (input: string | number | null, isEn: boolean) => string;
}

export const StorageHealthFooter: React.FC<StorageHealthFooterProps> = ({
  isEn,
  storageHealth,
  lastBackupAt,
  lastFolderBackupAt,
  isRequestingPersist,
  onRequestPersist,
  formatDateTime,
}) => {
  const latestBackupAt =
    lastBackupAt && lastFolderBackupAt
      ? Math.max(lastBackupAt, lastFolderBackupAt)
      : lastBackupAt || lastFolderBackupAt || null;

  const usageLabel =
    storageHealth?.supported && storageHealth.usageBytes !== null
      ? formatBytesReadable(storageHealth.usageBytes)
      : isEn
        ? 'Local'
        : '로컬 저장소';

  const persistLabel = storageHealth?.supported
    ? storageHealth.persisted
      ? isEn
        ? 'Persistent'
        : '영구 허용됨'
      : isEn
        ? 'Standard'
        : '일반 모드'
    : isEn
      ? 'Browser default'
      : '브라우저 기본';

  const backupLabel = latestBackupAt
    ? formatDateTime(latestBackupAt, isEn)
    : isEn
      ? 'No backup'
      : '백업 없음';

  return (
    <footer
      aria-label={isEn ? 'Storage health summary' : '저장소 상태 요약'}
      className="px-5 py-2.5 border-t border-[var(--app-border)] bg-[var(--app-bg)] flex items-center justify-between gap-2 text-[10.5px] text-[var(--app-text-muted)] shrink-0"
    >
      <div className="flex items-center gap-1.5 min-w-0 truncate">
        <HardDrive className="w-3 h-3 shrink-0 opacity-80" />
        <span className="truncate font-mono tabular-nums">
          {usageLabel} · {persistLabel} ·{' '}
          {isEn ? `Backup ${backupLabel}` : `최근 백업 ${backupLabel}`}
        </span>
      </div>

      {storageHealth?.supported && !storageHealth.persisted && (
        <button
          type="button"
          onClick={onRequestPersist}
          disabled={isRequestingPersist}
          className="shrink-0 font-semibold underline underline-offset-2 text-[var(--app-text)] hover:opacity-75 disabled:opacity-50 cursor-pointer whitespace-nowrap"
        >
          {isRequestingPersist
            ? isEn
              ? 'Requesting...'
              : '요청 중...'
            : isEn
              ? 'Allow persist'
              : '영구 허용'}
        </button>
      )}
    </footer>
  );
};
