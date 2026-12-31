import React, { Suspense } from 'react';
import { StoredCard, PrintConfig } from '../types/card';
import { ModalManager } from '../hooks/useModalState';
import { loadUserCards } from '../utils/initialCards';
import { markLazyPinDismissed } from '../utils/pinLock';
import { loadVaultCategories } from '../utils/categories';
import { getCardShareUrl } from '@/utils/cardSerializer';
import type {
  VaultBackupPayloadV1,
  BackupRestoreMode,
  BackupMergeOptions,
} from '../utils/vaultBackup';
import type { P2PVaultTransferPayload } from '../utils/p2pSync';
import type {
  CreateLocalAccountParams,
  LocalAccountActionResult,
} from '../utils/localAccount';
import { lazyWithRetry, LazyErrorBoundary } from '../utils/lazyWithRetry';
import { useLocale } from '../hooks/useLocale';

const ShareModal = lazyWithRetry(() =>
  import('./ShareModal').then((m) => ({ default: m.ShareModal }))
);
const QrModal = lazyWithRetry(() =>
  import('./QrModal').then((m) => ({ default: m.QrModal }))
);
const QuickQrPassModal = lazyWithRetry(() =>
  import('./QuickQrPassModal').then((m) => ({ default: m.QuickQrPassModal }))
);
const NfcBeamModal = lazyWithRetry(() =>
  import('./NfcBeamModal').then((m) => ({ default: m.NfcBeamModal }))
);
const PrintModal = lazyWithRetry(() =>
  import('./PrintModal').then((m) => ({ default: m.PrintModal }))
);
const ExportModal = lazyWithRetry(() =>
  import('./ExportModal').then((m) => ({ default: m.ExportModal }))
);
const EmailSignatureModal = lazyWithRetry(() =>
  import('./EmailSignatureModal').then((m) => ({ default: m.EmailSignatureModal }))
);
const PhotoArchiveModal = lazyWithRetry(() =>
  import('./PhotoArchiveModal').then((m) => ({ default: m.PhotoArchiveModal }))
);
const CardEditorModal = lazyWithRetry(() =>
  import('./CardEditorModal').then((m) => ({ default: m.CardEditorModal }))
);
const DeviceSyncModal = lazyWithRetry(() =>
  import('./DeviceSyncModal').then((m) => ({ default: m.DeviceSyncModal }))
);
const P2PReceiveModal = lazyWithRetry(() =>
  import('./P2PReceiveModal').then((m) => ({ default: m.P2PReceiveModal }))
);
const PinLockModal = lazyWithRetry(() =>
  import('./PinLockModal').then((m) => ({ default: m.PinLockModal }))
);
const BiometricsSettingModal = lazyWithRetry(() =>
  import('./BiometricsSettingModal').then((m) => ({ default: m.BiometricsSettingModal }))
);
const LazyPinSetupModal = lazyWithRetry(() =>
  import('./LazyPinSetupModal').then((m) => ({ default: m.LazyPinSetupModal }))
);
const ResetDataModal = lazyWithRetry(() =>
  import('./ResetDataModal').then((m) => ({ default: m.ResetDataModal }))
);
const ImportContactsModal = lazyWithRetry(() =>
  import('./ImportContactsModal').then((m) => ({ default: m.ImportContactsModal }))
);
const VaultBackupModal = lazyWithRetry(() =>
  import('./VaultBackupModal').then((m) => ({ default: m.VaultBackupModal }))
);
const CreateLocalAccountModal = lazyWithRetry(() =>
  import('./CreateLocalAccountModal').then((m) => ({ default: m.CreateLocalAccountModal }))
);

export interface AppModalsProps {
  modals: ModalManager;
  activeCard?: StoredCard;
  isOwner: boolean;
  isSamplePreview?: boolean;
  sampleDraftCards?: StoredCard[];
  sampleCategories?: string[];
  sampleCategoryChanged?: boolean;
  samplePin?: string | null;
  onSampleSetPin?: (nextPin: string) => void;
  onSampleClearPin?: () => void;
  sampleBiometricRegistered?: boolean;
  onSampleToggleBiometric?: (registered: boolean) => void;
  activeAccountName?: string;
  onLogoutAccount?: () => void;
  onCreateLocalAccount?: (params: CreateLocalAccountParams) => Promise<LocalAccountActionResult>;
  printConfig: PrintConfig;
  setPrintConfig: React.Dispatch<React.SetStateAction<PrintConfig>>;
  onSaveCard: (card: StoredCard) => void;
  onConfirmReset: () => void;
  isLocked: boolean;
  isPinConfigured: boolean;
  unlockApp: () => void;
  refreshPinStatus: () => void;
  setCards: React.Dispatch<React.SetStateAction<StoredCard[]>>;
  showToast: (msg: string) => void;
  onBiometricUnlock: () => void;
  existingCards?: StoredCard[];
  categories?: string[];
  onImportCards?: (cards: StoredCard[]) => void;
  onDeleteCard?: (cardId: string) => void;
  onRestoreBackup?: (
    payload: VaultBackupPayloadV1,
    mode: BackupRestoreMode,
    mergeOptions?: BackupMergeOptions
  ) => void;
  onApplyP2PPayload?: (payload: P2PVaultTransferPayload, mode: 'merge' | 'replace') => void;
}

/**
 * AppModals
 * Centralized declarative container for all application modals.
 * Loads only the active modal on demand with automatic retry, sub-modal return flow, and error boundary isolation.
 */
export const AppModals: React.FC<AppModalsProps> = ({
  modals,
  activeCard,
  isOwner,
  isSamplePreview = false,
  sampleDraftCards = [],
  sampleCategories,
  sampleCategoryChanged = false,
  samplePin = null,
  onSampleSetPin,
  onSampleClearPin,
  sampleBiometricRegistered = false,
  onSampleToggleBiometric,
  activeAccountName,
  onLogoutAccount,
  onCreateLocalAccount,
  printConfig,
  setPrintConfig,
  onSaveCard,
  onConfirmReset,
  isLocked,
  isPinConfigured,
  unlockApp,
  refreshPinStatus,
  setCards,
  showToast,
  onBiometricUnlock,
  existingCards = [],
  categories,
  onImportCards,
  onDeleteCard,
  onRestoreBackup,
  onApplyP2PPayload,
}) => {
  const { t } = useLocale();
  const isLockScreenActive =
    isLocked && isPinConfigured && (Boolean(activeAccountName) || isSamplePreview);

  const handleImport = (importedCards: StoredCard[]) => {
    if (onImportCards) {
      onImportCards(importedCards);
    } else {
      setCards((prev) => [...importedCards, ...prev]);
    }
  };

  const handlePinUnlock = () => {
    unlockApp();
    if (!isSamplePreview) {
      setCards(loadUserCards());
    }
    showToast(t.toasts.unlocked);
  };

  const handlePinConfigSuccess = () => {
    refreshPinStatus();
    if (!isSamplePreview) {
      const decrypted = loadUserCards();
      if (decrypted && decrypted.length > 0) {
        setCards(decrypted);
      }
    }
    showToast(
      modals.pinModalMode === 'setup'
        ? t.toasts.pinSetup
        : t.toasts.pinChanged
    );
  };

  const handleDismissLazyPin = () => {
    markLazyPinDismissed();
    modals.closeLazyPin();
    showToast(t.toasts.lazyPinDismissed);
  };

  const handleProceedLazyPinSetup = () => {
    markLazyPinDismissed();
    modals.closeLazyPin();
    modals.openPinConfig('setup');
  };

  const handleOpenImportFromScan = () => {
    modals.closeScan();
    modals.openImportContacts();
  };

  const resolvedCategories = React.useMemo(
    () => (isSamplePreview ? categories || [] : categories || loadVaultCategories(existingCards)),
    [categories, existingCards, isSamplePreview]
  );

  return (
    <LazyErrorBoundary
      variant="modal"
      onDismiss={isLockScreenActive ? undefined : modals.closeAll}
    >
      <Suspense fallback={null}>
        {/* Modals (Owner Mode Only) */}
        {isOwner && activeCard && modals.isShareOpen && (
          <ShareModal
            isOpen={modals.isShareOpen}
            onClose={modals.closeShare}
            data={activeCard.data}
            theme={activeCard.theme}
            layout_type={activeCard.layout_type}
            card_features={activeCard.card_features}
            photoUrl={activeCard.photo_url || activeCard.front_image_url || activeCard.scannedImage}
            backPhotoUrl={activeCard.back_photo_url || activeCard.back_image_url || activeCard.scannedImageBack}
            isPhotoCard={Boolean(activeCard.isPhotoCard || activeCard.creation_mode === 'photo')}
            html_front={activeCard.html_front}
            html_back={activeCard.html_back}
            cardUrl={getCardShareUrl(activeCard)}
            isMyCard={Boolean(activeCard.isMyCard)}
            onOpenPrint={activeCard.isMyCard ? () => modals.openPrint(true) : undefined}
            onOpenExport={activeCard.isMyCard ? () => modals.openExport(true) : undefined}
            onOpenEmailSignature={
              activeCard.isMyCard ? () => modals.openEmailSignature(true) : undefined
            }
            onShowToast={showToast}
            isSampleMode={isSamplePreview}
          />
        )}

        {isOwner && activeCard && modals.isQuickQrOpen && (
          <QuickQrPassModal
            isOpen={modals.isQuickQrOpen}
            onClose={modals.closeQuickQr}
            card={activeCard}
            onShowToast={showToast}
          />
        )}

        {isOwner && activeCard && modals.isNfcOpen && (
          <NfcBeamModal
            isOpen={modals.isNfcOpen}
            onClose={modals.closeNfc}
            card={activeCard}
            onOpenQuickQr={modals.openQuickQr}
            onShowToast={showToast}
          />
        )}

        {isOwner && activeCard && modals.isQrOpen && (
          <QrModal
            isOpen={modals.isQrOpen}
            onClose={modals.closeQr}
            data={activeCard.data}
          />
        )}

        {isOwner && activeCard && modals.isPrintOpen && (
          <PrintModal
            isOpen={modals.isPrintOpen}
            onClose={modals.closePrint}
            data={activeCard.data}
            config={printConfig}
            onConfigChange={setPrintConfig}
            isSubModal={modals.isFromShare}
            card_features={activeCard.card_features}
            layout_type={activeCard.layout_type}
            originalTheme={activeCard.theme}
            photoUrl={activeCard.photo_url || activeCard.front_image_url || activeCard.scannedImage}
            backPhotoUrl={activeCard.back_photo_url || activeCard.back_image_url || activeCard.scannedImageBack}
            isPhotoCard={Boolean(activeCard.isPhotoCard || activeCard.creation_mode === 'photo')}
            html_front={activeCard.html_front}
            html_back={activeCard.html_back}
          />
        )}

        {isOwner && activeCard && modals.isExportOpen && (
          <ExportModal
            isOpen={modals.isExportOpen}
            onClose={modals.closeExport}
            card={activeCard.data}
            theme={activeCard.theme}
            layout_type={activeCard.layout_type}
            card_features={activeCard.card_features}
            photoUrl={activeCard.photo_url || activeCard.front_image_url || activeCard.scannedImage}
            backPhotoUrl={activeCard.back_photo_url || activeCard.back_image_url || activeCard.scannedImageBack}
            isPhotoCard={Boolean(activeCard.isPhotoCard || activeCard.creation_mode === 'photo')}
            html_front={activeCard.html_front}
            html_back={activeCard.html_back}
            slug={activeCard.slug}
            isSubModal={modals.isFromShare}
            isMyCard={Boolean(activeCard.isMyCard)}
            onOpenEmailSignature={
              activeCard.isMyCard
                ? () => modals.openEmailSignature(modals.isFromShare)
                : undefined
            }
            onShowToast={showToast}
          />
        )}

        {isOwner && activeCard && activeCard.isMyCard && modals.isEmailSignatureOpen && (
          <EmailSignatureModal
            isOpen={modals.isEmailSignatureOpen}
            onClose={modals.closeEmailSignature}
            card={activeCard}
            isSubModal={modals.isFromShare}
            onShowToast={showToast}
          />
        )}

        {/* Photo Archiving & Card Scan / Vault Edit Modal */}
        {modals.isScanOpen && (
          <PhotoArchiveModal
            isOpen={modals.isScanOpen}
            onClose={modals.closeScan}
            editingCard={modals.scanEditingCard}
            onSaveCard={onSaveCard}
            onDeleteCard={onDeleteCard}
            onOpenAdvancedEditor={(cardToDesign) => {
              modals.closeScan();
              modals.openEditor(cardToDesign, false);
            }}
            existingCards={existingCards}
            categories={resolvedCategories}
            isSampleMode={isSamplePreview}
            onImportCards={handleImport}
            showToast={showToast}
            onOpenImportContacts={handleOpenImportFromScan}
          />
        )}

        {/* Device Cross-Sync Modal */}
        {modals.isSyncOpen && (
          <DeviceSyncModal
            isOpen={modals.isSyncOpen}
            onClose={modals.closeSync}
            cards={existingCards}
            categories={resolvedCategories}
            onJoinP2PRoom={modals.openP2PReceive}
            onShowToast={showToast}
            sampleMode={isSamplePreview}
          />
        )}

        {/* P2P Direct Vault Transfer Confirmation Modal */}
        {modals.p2pReceiveRoomId && onApplyP2PPayload && (
          <P2PReceiveModal
            isOpen={Boolean(modals.p2pReceiveRoomId)}
            roomId={modals.p2pReceiveRoomId}
            existingCards={existingCards}
            existingCategories={resolvedCategories}
            isLocked={isLocked}
            isPinConfigured={isPinConfigured}
            onApplyPayload={onApplyP2PPayload}
            onClose={modals.closeP2PReceive}
          />
        )}

        {/* Fullscreen Lock Screen Overlay when app is locked */}
        {isLockScreenActive && (
          <PinLockModal
            isOpen={true}
            mode="unlock"
            allowCancel={false}
            accountName={activeAccountName}
            onLogoutToWelcome={onLogoutAccount}
            onUnlock={handlePinUnlock}
            onBiometricUnlock={onBiometricUnlock}
            sampleMode={isSamplePreview}
            samplePin={samplePin}
            sampleBiometricRegistered={sampleBiometricRegistered}
          />
        )}

        {/* Create Local Vault Account Modal */}
        {modals.isCreateAccountOpen && onCreateLocalAccount && (
          <CreateLocalAccountModal
            isOpen={modals.isCreateAccountOpen}
            onClose={modals.closeCreateAccount}
            sampleDraftCount={isSamplePreview ? sampleDraftCards.length : 0}
            sampleCategoryChanged={isSamplePreview ? sampleCategoryChanged : false}
            onCreateAccount={async ({ includeSampleDrafts, ...params }) =>
              onCreateLocalAccount({
                ...params,
                ...(includeSampleDrafts && sampleDraftCards.length > 0
                  ? { initialCards: sampleDraftCards }
                  : {}),
                ...(isSamplePreview && sampleCategoryChanged && sampleCategories && sampleCategories.length > 0
                  ? { initialCategories: sampleCategories }
                  : {}),
              })
            }
          />
        )}

        {/* PIN Configuration Modal (Setup / Change / Disable) */}
        {modals.isPinConfigOpen && (
          <PinLockModal
            isOpen={modals.isPinConfigOpen}
            mode={modals.pinModalMode}
            allowCancel={true}
            onClose={modals.closePinConfig}
            onSuccess={handlePinConfigSuccess}
            sampleMode={isSamplePreview}
            samplePin={samplePin}
            onSampleSetPin={onSampleSetPin}
            onSampleClearPin={onSampleClearPin}
            sampleBiometricRegistered={sampleBiometricRegistered}
            onSampleToggleBiometric={onSampleToggleBiometric}
          />
        )}

        {/* Dedicated Register Biometrics UI Setting Modal */}
        {modals.isBiometricsOpen && (
          <BiometricsSettingModal
            isOpen={modals.isBiometricsOpen}
            onClose={modals.closeBiometrics}
            onOpenPinSetup={() => {
              modals.openPinConfig(isPinConfigured ? 'change' : 'setup');
            }}
            onStatusChange={refreshPinStatus}
            sampleMode={isSamplePreview}
            sampleHasPin={Boolean(samplePin)}
            sampleIsRegistered={sampleBiometricRegistered}
            onSampleRegister={() => onSampleToggleBiometric?.(true)}
            onSampleRemove={() => onSampleToggleBiometric?.(false)}
          />
        )}

        {/* Lazy PIN Setup Modal (triggers only after user creates and saves first card) */}
        {modals.isLazyPinOpen && (
          <LazyPinSetupModal
            isOpen={modals.isLazyPinOpen}
            onClose={handleDismissLazyPin}
            onProceedSetup={handleProceedLazyPinSetup}
          />
        )}

        {/* Local Data Reset Confirmation Modal */}
        {modals.isResetOpen && (
          <ResetDataModal
            isOpen={modals.isResetOpen}
            onClose={modals.closeReset}
            onConfirmReset={onConfirmReset}
            sampleMode={isSamplePreview}
          />
        )}

        {/* Import Contacts Modal */}
        {modals.isImportContactsOpen && (
          <ImportContactsModal
            isOpen={modals.isImportContactsOpen}
            onClose={modals.closeImportContacts}
            existingCards={existingCards}
            onImportCards={handleImport}
            categories={resolvedCategories}
            showToast={showToast}
            initialFile={modals.pendingImportFile}
          />
        )}

        {/* Encrypted Local Vault Backup & Restore Modal */}
        {modals.isBackupOpen && onRestoreBackup && (
          <VaultBackupModal
            isOpen={modals.isBackupOpen}
            initialTab={modals.backupInitialTab}
            onClose={modals.closeBackup}
            cards={existingCards}
            categories={resolvedCategories}
            isPinConfigured={isPinConfigured}
            onRestoreBackup={onRestoreBackup}
            onShowToast={showToast}
            sampleMode={isSamplePreview}
          />
        )}

        {/* Multi-mode Card Editor Modal */}
        {modals.isEditorOpen && (
          <CardEditorModal
            isOpen={modals.isEditorOpen}
            onClose={modals.closeEditor}
            card={modals.editingCard || undefined}
            editingCard={modals.editingCard}
            initialData={modals.editingCard}
            onSave={onSaveCard}
            onDelete={onDeleteCard}
            isMyCardMode={Boolean(modals.editingCard?.isMyCard)}
            isCreating={modals.isCreatingCard}
          />
        )}
      </Suspense>
    </LazyErrorBoundary>
  );
};
