/**
 * @license
 * EERUM Personal & Non-Profit Use License
 * Copyright (c) 2026 Korean Center. All rights reserved.
 * Permitted for personal and non-profit use. Redistribution, modification, sale, and commercial use prohibited.
 */

import React, { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import { PrintConfig, StoredCard } from './types/card';
import { saveStoredCards } from './utils/initialCards';
import { shareOrCopyLink } from './utils/share';
import { WelcomeCard } from './components/WelcomeCard';
import { lazyWithRetry, LazyErrorBoundary } from './utils/lazyWithRetry';
import {
  APP_BASE_DOMAIN,
  getCardShareUrl,
  getPublicInfoRoute,
  sanitizeCardForVault,
} from '@/utils/cardSerializer';
import {
  PUBLIC_INFO_SEO_META,
  type PublicInfoRoute,
} from './constants/publicInfoContent';
import { DEFAULT_VAULT_CATEGORIES } from './utils/categories';
import { useModalState } from './hooks/useModalState';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useMobileBackNavigation } from './hooks/useMobileBackNavigation';
import { useCardVault, findMatchingVaultCard, type ActiveTab } from './hooks/useCardVault';
import { usePublicCardRoute } from './hooks/usePublicCardRoute';
import { useLocale } from './hooks/useLocale';
import { toBackupPayloadFromP2P, type P2PVaultTransferPayload } from './utils/p2pSync';
import { AppHeader } from './components/AppHeader';
import { SampleModeBanner } from './components/SampleModeBanner';
import { AppModals } from './components/AppModals';
import { ExitConfirmModal } from './components/ExitConfirmModal';
import { LockedAccountView } from './components/LockedAccountView';
import type {
  VaultBackupPayloadV1,
  BackupRestoreMode,
  BackupMergeOptions,
} from './utils/vaultBackup';
import { applyAppTheme, loadStoredAppTheme } from './constants/appThemes';
import { ACCOUNT_CHANGED_EVENT } from './utils/localAccount';
import { getAccountCardThemeMapKey } from './utils/accountStorage';
import {
  CARD_THEME_MAP_UPDATED_EVENT,
  loadCardThemeMap,
  resolveCardWithStoredTheme,
  resolveCardsWithStoredThemes,
  type CardThemeMap,
} from './utils/cardThemeStorage';
import {
  Check,
  ArrowLeft,
  BookmarkPlus,
  X,
  Plus,
} from 'lucide-react';

const DeleteConfirmModal = lazyWithRetry(() =>
  import('./components/DeleteConfirmModal').then((m) => ({ default: m.DeleteConfirmModal }))
);
const CardContainer = lazyWithRetry(() =>
  import('./components/CardContainer').then((m) => ({ default: m.CardContainer }))
);
const CardNavigator = lazyWithRetry(() =>
  import('./components/CardNavigator').then((m) => ({ default: m.CardNavigator }))
);
const ThemeSelector = lazyWithRetry(() =>
  import('./components/ThemeSelector').then((m) => ({ default: m.ThemeSelector }))
);
const PrintSheet = lazyWithRetry(() =>
  import('./components/PrintSheet').then((m) => ({ default: m.PrintSheet }))
);
const VaultView = lazyWithRetry(() =>
  import('./components/VaultView').then((m) => ({ default: m.VaultView }))
);
const CardPersonalMemo = lazyWithRetry(() =>
  import('./components/CardPersonalMemo').then((m) => ({ default: m.CardPersonalMemo }))
);
const PWAInstallModal = lazyWithRetry(() =>
  import('./components/PWAInstallModal').then((m) => ({ default: m.PWAInstallModal }))
);
const PublicInfoPage = lazyWithRetry(() =>
  import('./components/PublicInfoPage').then((m) => ({ default: m.PublicInfoPage }))
);

export default function App() {
  const { locale, t } = useLocale();
  const [activeTab, setActiveTab] = useState<ActiveTab>('my-card');
  const [isSamplePreview, setIsSamplePreview] = useState<boolean>(false);
  const [sampleMyCards, setSampleMyCards] = useState<StoredCard[]>([]);
  const [sampleVaultCards, setSampleVaultCards] = useState<StoredCard[]>([]);
  const [sampleDraftedIds, setSampleDraftedIds] = useState<string[]>([]);
  const [sampleCategories, setSampleCategories] = useState<string[]>(() => [
    ...DEFAULT_VAULT_CATEGORIES,
  ]);
  const [sampleCategoryDirty, setSampleCategoryDirty] = useState<boolean>(false);
  const [samplePin, setSamplePin] = useState<string | null>(null);
  const [sampleIsLocked, setSampleIsLocked] = useState<boolean>(false);
  const [sampleBioRegistered, setSampleBioRegistered] = useState<boolean>(false);
  const [isSampleExitConfirmOpen, setIsSampleExitConfirmOpen] = useState<boolean>(false);
  const [selectedSampleMyCardId, setSelectedSampleMyCardId] = useState<string>('');
  const [selectedSampleVaultCardId, setSelectedSampleVaultCardId] = useState<string | null>(null);
  const [sampleModalCardId, setSampleModalCardId] = useState<string | null>(null);
  const [isFlipped, setIsFlipped] = useState<boolean>(false);
  const [isMemoOpen, setIsMemoOpen] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const pwa = usePWAInstall();
  const [isPWAInstallOpen, setIsPWAInstallOpen] = useState<boolean>(false);
  const [swUpdateHandler, setSwUpdateHandler] = useState<(() => void) | null>(null);
  const [publicInfoRoute, setPublicInfoRoute] = useState<PublicInfoRoute | null>(() =>
    getPublicInfoRoute()
  );

  useEffect(() => {
    const syncInfoRoute = () => setPublicInfoRoute(getPublicInfoRoute());
    window.addEventListener('popstate', syncInfoRoute);
    window.addEventListener('eerum:routechange', syncInfoRoute);
    return () => {
      window.removeEventListener('popstate', syncInfoRoute);
      window.removeEventListener('eerum:routechange', syncInfoRoute);
    };
  }, []);

  const navigateToPublicPath = useCallback((targetPath: string) => {
    if (typeof window === 'undefined') return;
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
    setPublicInfoRoute(getPublicInfoRoute(targetPath));
    window.dispatchEvent(new CustomEvent('eerum:routechange'));
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const handleSwUpdate = (e: Event) => {
      const detail = (e as CustomEvent<(() => void) | undefined>).detail;
      if (typeof detail === 'function') {
        setSwUpdateHandler(() => detail);
      }
    };
    window.addEventListener('eerum:sw-update', handleSwUpdate);
    return () => window.removeEventListener('eerum:sw-update', handleSwUpdate);
  }, []);

  const [themeMap, setThemeMap] = useState<CardThemeMap>(() => loadCardThemeMap());

  useEffect(() => {
    const syncThemeMap = () => setThemeMap(loadCardThemeMap());
    const handleStorage = (e: StorageEvent) => {
      const accountThemeKey = getAccountCardThemeMapKey();
      if (e.key === null || (accountThemeKey && e.key === accountThemeKey)) {
        syncThemeMap();
      }
    };
    window.addEventListener(CARD_THEME_MAP_UPDATED_EVENT, syncThemeMap);
    window.addEventListener(ACCOUNT_CHANGED_EVENT, syncThemeMap);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(CARD_THEME_MAP_UPDATED_EVENT, syncThemeMap);
      window.removeEventListener(ACCOUNT_CHANGED_EVENT, syncThemeMap);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const [printConfig, setPrintConfig] = useState<PrintConfig>({
    layout: 'single-card',
    size: 'kr-standard',
    theme: 'pure_white',
    showCropMarks: true,
    scale: 1,
  });

  useEffect(() => {
    applyAppTheme(loadStoredAppTheme(), false);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2400);
  }, []);

  const handleClickPwaInstall = useCallback(() => {
    if (pwa.isInstalled) {
      showToast(t.toasts.pwaAlreadyInstalled);
      setIsPWAInstallOpen(true);
    } else if (pwa.isInstallable) {
      pwa.install().then((installed) => {
        if (installed) {
          showToast(t.toasts.pwaInstallSuccess);
        } else {
          setIsPWAInstallOpen(true);
        }
      });
    } else {
      setIsPWAInstallOpen(true);
    }
  }, [pwa, showToast, t.toasts.pwaAlreadyInstalled, t.toasts.pwaInstallSuccess]);

  const modals = useModalState();

  const cleanPublicRouteRef = useRef<() => void>(() => {});
  const handleCleanPublicRoute = useCallback(() => {
    cleanPublicRouteRef.current();
  }, []);

  const activeSampleMyCard =
    sampleMyCards.find((c) => c.id === selectedSampleMyCardId) || sampleMyCards[0] || null;

  const vault = useCardVault({
    modals,
    showToast,
    activeTab,
    setActiveTab,
    setIsSamplePreview,
    setIsFlipped,
    onCleanPublicRoute: handleCleanPublicRoute,
    preferredNewCardTheme: isSamplePreview ? activeSampleMyCard?.theme : undefined,
  });

  useEffect(() => {
    setThemeMap(loadCardThemeMap(vault.activeAccountId));
  }, [vault.activeAccountId]);

  const resetSampleMemoryState = useCallback(() => {
    setIsSamplePreview(false);
    setSampleMyCards([]);
    setSampleVaultCards([]);
    setSampleDraftedIds([]);
    setSampleCategories([...DEFAULT_VAULT_CATEGORIES]);
    setSampleCategoryDirty(false);
    setSamplePin(null);
    setSampleIsLocked(false);
    setSampleBioRegistered(false);
    setIsSampleExitConfirmOpen(false);
    setSelectedSampleMyCardId('');
    setSelectedSampleVaultCardId(null);
    setSampleModalCardId(null);
    setIsFlipped(false);
    setIsMemoOpen(false);
    setActiveTab('my-card');
    // Restore persisted app theme if user experimented with themes in Sample Mode
    applyAppTheme(loadStoredAppTheme(), false);
  }, []);

  // Clear ephemeral sample state once signed into a real local account
  useEffect(() => {
    if (vault.activeAccount && isSamplePreview) {
      resetSampleMemoryState();
    }
  }, [vault.activeAccount, isSamplePreview, resetSampleMemoryState]);

  // Warn only when the user actually edited cards or categories in Sample Mode
  const hasUnsavedSampleChanges =
    isSamplePreview && (sampleDraftedIds.length > 0 || sampleCategoryDirty);

  useEffect(() => {
    if (!hasUnsavedSampleChanges || typeof window === 'undefined') return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedSampleChanges]);

  const enterSampleSandbox = useCallback(async () => {
    const { SAMPLE_MY_CARDS, SAMPLE_VAULT_CARDS } = await import('./constants/sampleCards');
    const clonedMy = SAMPLE_MY_CARDS.map((c) => ({ ...c, data: { ...c.data } }));
    const clonedVault = SAMPLE_VAULT_CARDS.map((c) => ({ ...c, data: { ...c.data } }));
    const initialCats = new Set<string>(DEFAULT_VAULT_CATEGORIES);
    for (const c of clonedVault) {
      if (c.category && c.category.trim()) {
        initialCats.add(c.category.trim());
      }
    }
    setSampleMyCards(clonedMy);
    setSampleVaultCards(clonedVault);
    setSampleDraftedIds([]);
    setSampleCategories(Array.from(initialCats));
    setSampleCategoryDirty(false);
    setSamplePin(null);
    setSampleIsLocked(false);
    setSampleBioRegistered(false);
    setIsSampleExitConfirmOpen(false);
    setSelectedSampleMyCardId(clonedMy[0]?.id || '');
    setSelectedSampleVaultCardId(null);
    setSampleModalCardId(null);
    setIsFlipped(false);
    setIsMemoOpen(false);
    setActiveTab('my-card');
    setIsSamplePreview(true);
  }, []);

  const handleRequestExitSample = useCallback(() => {
    if (sampleDraftedIds.length > 0 || sampleCategoryDirty) {
      setIsSampleExitConfirmOpen(true);
      return;
    }
    resetSampleMemoryState();
  }, [sampleDraftedIds.length, sampleCategoryDirty, resetSampleMemoryState]);

  const handleResetSampleData = useCallback(async () => {
    await enterSampleSandbox();
    showToast(
      locale === 'en'
        ? 'Sample preview reset to default state.'
        : '샘플 데이터가 기본 상태로 초기화되었습니다.'
    );
  }, [enterSampleSandbox, showToast, locale]);

  const exitSampleToCreateAccount = useCallback(
    (toastMsg?: string) => {
      if (toastMsg) {
        showToast(toastMsg);
      }
      modals.openCreateAccount();
    },
    [modals.openCreateAccount, showToast]
  );

  const sampleDraftCards = React.useMemo(() => {
    if (!isSamplePreview || sampleDraftedIds.length === 0) return [];
    const draftedSet = new Set(sampleDraftedIds);
    return [...sampleMyCards, ...sampleVaultCards].filter((c) => draftedSet.has(c.id));
  }, [isSamplePreview, sampleDraftedIds, sampleMyCards, sampleVaultCards]);

  const handleSampleAddCategory = useCallback(
    (rawName: string) => {
      const trimmed = rawName.trim();
      if (!trimmed) {
        return {
          ok: false,
          categories: sampleCategories,
          error: locale === 'en' ? 'Enter a category name.' : '카테고리 이름을 입력해 주세요.',
        };
      }
      if (trimmed === '전체') {
        return {
          ok: false,
          categories: sampleCategories,
          error: locale === 'en' ? 'This name is reserved.' : '사용할 수 없는 이름입니다.',
        };
      }
      if (sampleCategories.includes(trimmed)) {
        return {
          ok: false,
          categories: sampleCategories,
          error: locale === 'en' ? 'Category already exists.' : '이미 존재하는 카테고리입니다.',
        };
      }
      const next = [...sampleCategories, trimmed];
      setSampleCategories(next);
      setSampleCategoryDirty(true);
      return { ok: true, categories: next, added: trimmed };
    },
    [sampleCategories, locale]
  );

  const handleSampleRenameCategory = useCallback(
    (oldName: string, newName: string) => {
      const trimmed = newName.trim();
      if (!trimmed || trimmed === '전체') {
        return {
          ok: false,
          categories: sampleCategories,
          error: locale === 'en' ? 'Enter a valid category name.' : '올바른 카테고리 이름을 입력해 주세요.',
        };
      }
      if (oldName !== trimmed && sampleCategories.includes(trimmed)) {
        return {
          ok: false,
          categories: sampleCategories,
          error: locale === 'en' ? 'Category already exists.' : '이미 존재하는 카테고리입니다.',
        };
      }
      const next = sampleCategories.map((c) => (c === oldName ? trimmed : c));
      setSampleCategories(next);
      setSampleVaultCards((prev) =>
        prev.map((card) => (card.category === oldName ? { ...card, category: trimmed } : card))
      );
      setSampleCategoryDirty(true);
      return { ok: true, categories: next, renamed: trimmed };
    },
    [sampleCategories, locale]
  );

  const handleSampleMergeCategories = useCallback(
    (sourceCategory: string, targetCategory: string) => {
      if (!sourceCategory || !targetCategory || sourceCategory === targetCategory) {
        return {
          ok: false,
          categories: sampleCategories,
          movedCount: 0,
          error: locale === 'en' ? 'Choose two different categories.' : '서로 다른 카테고리를 선택해 주세요.',
        };
      }
      const movedCount = sampleVaultCards.filter((c) => c.category === sourceCategory).length;
      const next = sampleCategories.filter((c) => c !== sourceCategory);
      setSampleCategories(next);
      setSampleVaultCards((prev) =>
        prev.map((card) =>
          card.category === sourceCategory ? { ...card, category: targetCategory } : card
        )
      );
      setSampleCategoryDirty(true);
      return { ok: true, categories: next, target: targetCategory, movedCount };
    },
    [sampleCategories, sampleVaultCards, locale]
  );

  const handleSampleDeleteCategory = useCallback(
    (targetCategory: string) => {
      const fallback = sampleCategories.find((c) => c === '기타') || '기타';
      const movedCount = sampleVaultCards.filter((c) => c.category === targetCategory).length;
      const next = sampleCategories.filter((c) => c !== targetCategory);
      if (movedCount > 0 && !next.includes(fallback)) {
        next.push(fallback);
      }
      setSampleCategories(next);
      setSampleVaultCards((prev) =>
        prev.map((card) =>
          card.category === targetCategory ? { ...card, category: fallback } : card
        )
      );
      setSampleCategoryDirty(true);
      return { ok: true, categories: next, movedCount, fallback };
    },
    [sampleCategories, sampleVaultCards]
  );

  const handleSampleResetCategories = useCallback(() => {
    const initialCats = new Set<string>(DEFAULT_VAULT_CATEGORIES);
    for (const c of sampleVaultCards) {
      if (c.category && c.category.trim()) {
        initialCats.add(c.category.trim());
      }
    }
    setSampleCategories(Array.from(initialCats));
    setSampleCategoryDirty(false);
  }, [sampleVaultCards]);

  const handleMergeSampleDuplicateCards = useCallback(
    (mergedCard: StoredCard, duplicateCardIds: string[]) => {
      const dupSet = new Set(duplicateCardIds);
      setSampleVaultCards((prev) => [
        mergedCard,
        ...prev.filter((c) => c.id !== mergedCard.id && !dupSet.has(c.id)),
      ]);
      setSampleDraftedIds((prev) => {
        const next = prev.filter((id) => !dupSet.has(id));
        return next.includes(mergedCard.id) ? next : [...next, mergedCard.id];
      });
      showToast(
        locale === 'en'
          ? 'Duplicate contacts merged in memory.'
          : '중복 명함이 임시 보관함에서 병합되었습니다.'
      );
    },
    [showToast, locale]
  );

  const handleRestoreSampleBackup = useCallback(
    (
      payload: VaultBackupPayloadV1,
      mode: BackupRestoreMode,
      _mergeOptions?: BackupMergeOptions
    ) => {
      const incomingMy = payload.cards.filter((c) => c.isMyCard);
      const incomingVault = payload.cards.filter((c) => !c.isMyCard);
      if (mode === 'replace') {
        setSampleMyCards(incomingMy);
        setSampleVaultCards(incomingVault);
        setSampleDraftedIds(payload.cards.map((c) => c.id));
        if (incomingMy[0]) setSelectedSampleMyCardId(incomingMy[0].id);
        setSelectedSampleVaultCardId(null);
      } else {
        setSampleMyCards((prev) => {
          const existingIds = new Set(prev.map((c) => c.id));
          return [...incomingMy.filter((c) => !existingIds.has(c.id)), ...prev];
        });
        setSampleVaultCards((prev) => {
          const existingIds = new Set(prev.map((c) => c.id));
          return [...incomingVault.filter((c) => !existingIds.has(c.id)), ...prev];
        });
        setSampleDraftedIds((prev) => {
          const next = new Set(prev);
          payload.cards.forEach((c) => next.add(c.id));
          return Array.from(next);
        });
      }
      if (payload.categories && payload.categories.length > 0) {
        setSampleCategories((prev) => {
          const next = new Set(mode === 'replace' ? DEFAULT_VAULT_CATEGORIES : prev);
          payload.categories.forEach((cat) => {
            if (cat && cat.trim()) next.add(cat.trim());
          });
          return Array.from(next);
        });
        setSampleCategoryDirty(true);
      }
      showToast(
        locale === 'en'
          ? 'Backup restored to temporary sample memory only.'
          : '백업 데이터가 임시 샘플 메모리에 복원되었습니다.'
      );
    },
    [showToast, locale]
  );

  const handleOpenSampleCreateMyCard = useCallback(() => {
    const slugSuffix = String(Date.now()).slice(-4);
    const defaultSlug = `card-${slugSuffix}`;
    const template: StoredCard = {
      id: `sample-my-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      isMyCard: true,
      isDefault: sampleMyCards.length === 0,
      slug: defaultSlug,
      owner_key: '',
      customDomain: '',
      category: '글로벌 네트워크',
      theme: activeSampleMyCard?.theme || 'pure_white',
      layout_type: 'editorial_minimal',
      card_features: {
        show_en_name: true,
        show_sub_org: true,
        show_address: true,
        monogram_text: '',
      },
      createdAt: new Date().toISOString().split('T')[0],
      notes: '',
      data: {
        organization: '',
        organizationKr: '',
        subOrg: '',
        name: '',
        nameEn: '',
        nameKr: '',
        title: '',
        titleKr: '',
        phone: '',
        phoneRaw: '',
        whatsappUrl: '',
        email: '',
        website: `https://${APP_BASE_DOMAIN}/card/${defaultSlug}`,
        websiteDisplay: `${APP_BASE_DOMAIN}/card/${defaultSlug}`,
        addressLines: [],
        addressKr: '',
        address_en: '',
        addressEn: '',
        details: {
          en_name: '',
          sub_org: '',
          address: '',
          address_en: '',
          slogan: '',
          show_address: true,
          show_en_name: true,
        },
        googleMapsUrl: '',
        naverMapsUrl: '',
        backTitle: '',
        backSubtitle: '',
        backTagline: '',
        backHqAddress: '',
      },
    };
    modals.openEditor(template, true);
  }, [sampleMyCards.length, activeSampleMyCard?.theme, modals.openEditor]);

  const handleSaveSampleCard = useCallback(
    (savedCard: StoredCard) => {
      if (savedCard.isMyCard) {
        const normalizedId =
          savedCard.id || `sample-my-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const hadNoMyCards = sampleMyCards.length === 0;
        const shouldBeDefault = Boolean(savedCard.isDefault) || hadNoMyCards;
        const nextMyCard: StoredCard = {
          ...savedCard,
          id: normalizedId,
          isMyCard: true,
          isDefault: shouldBeDefault,
        };

        setSampleMyCards((prev) => {
          const base = shouldBeDefault
            ? prev.map((c) => ({ ...c, isDefault: false }))
            : prev;
          const exists = base.some((c) => c.id === normalizedId);
          return exists
            ? base.map((c) => (c.id === normalizedId ? nextMyCard : c))
            : [nextMyCard, ...base];
        });
        setSelectedSampleMyCardId(normalizedId);
        setIsFlipped(false);
        setSampleDraftedIds((prev) =>
          prev.includes(normalizedId) ? prev : [...prev, normalizedId]
        );
      } else {
        const collidesWithMyCard = sampleMyCards.some((c) => c.id === savedCard.id);
        const safeVaultId =
          savedCard.id && !collidesWithMyCard
            ? savedCard.id
            : `sample-vault-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const nowIso = new Date().toISOString();
        const resolvedMemo = (savedCard.memo ?? savedCard.notes ?? '').trim();
        const sanitizedVaultCard = sanitizeCardForVault(savedCard, {
          id: safeVaultId,
          category: savedCard.category,
          notes: resolvedMemo || undefined,
          memo: resolvedMemo || undefined,
          metAt: savedCard.metAt?.trim() || undefined,
          metLocation: savedCard.metLocation?.trim() || undefined,
          createdAt: savedCard.createdAt || nowIso.split('T')[0],
          created_at: savedCard.created_at || nowIso,
          updatedAt: nowIso,
        });

        setSampleVaultCards((prev) => {
          const exists = prev.some((c) => c.id === sanitizedVaultCard.id);
          return exists
            ? prev.map((c) => (c.id === sanitizedVaultCard.id ? sanitizedVaultCard : c))
            : [sanitizedVaultCard, ...prev];
        });
        setSelectedSampleVaultCardId(sanitizedVaultCard.id);
        setActiveTab('vault');
        setIsFlipped(false);
        setSampleDraftedIds((prev) =>
          prev.includes(sanitizedVaultCard.id) ? prev : [...prev, sanitizedVaultCard.id]
        );
      }

      showToast(t.toasts.sampleSaved);
    },
    [sampleMyCards, showToast, t.toasts.sampleSaved]
  );

  const handleDeleteSampleCard = useCallback(
    (cardId: string) => {
      const isSampleMy = sampleMyCards.some((c) => c.id === cardId);
      if (isSampleMy) {
        setSampleMyCards((prev) => {
          const next = prev.filter((c) => c.id !== cardId);
          if (selectedSampleMyCardId === cardId) {
            setSelectedSampleMyCardId(next[0]?.id || '');
          }
          return next;
        });
      } else {
        setSampleVaultCards((prev) => prev.filter((c) => c.id !== cardId));
        if (selectedSampleVaultCardId === cardId) {
          setSelectedSampleVaultCardId(null);
        }
      }
      setSampleDraftedIds((prev) => prev.filter((id) => id !== cardId));
      showToast(t.toasts.sampleDeleted);
    },
    [sampleMyCards, selectedSampleMyCardId, selectedSampleVaultCardId, showToast, t.toasts.sampleDeleted]
  );

  const handleBulkDeleteSampleCards = useCallback(
    (cardIds: string[]) => {
      if (!cardIds || cardIds.length === 0) return;
      const deleteSet = new Set(cardIds);
      const targets = sampleVaultCards.filter((c) => deleteSet.has(c.id));
      if (targets.length === 0) return;

      const targetIds = new Set(targets.map((c) => c.id));
      setSampleVaultCards((prev) => prev.filter((c) => !targetIds.has(c.id)));
      if (selectedSampleVaultCardId && targetIds.has(selectedSampleVaultCardId)) {
        setSelectedSampleVaultCardId(null);
      }
      setSampleDraftedIds((prev) => prev.filter((id) => !targetIds.has(id)));
      showToast(
        locale === 'en'
          ? `Deleted ${targets.length} sample card${targets.length > 1 ? 's' : ''}.`
          : `샘플 명함 ${targets.length}장을 삭제했습니다.`
      );
    },
    [sampleVaultCards, selectedSampleVaultCardId, showToast, locale]
  );

  const handleBulkMoveSampleCategory = useCallback(
    (cardIds: string[], targetCategory: string) => {
      if (!cardIds || cardIds.length === 0 || !targetCategory.trim()) return;
      const cleanCategory = targetCategory.trim();
      const idSet = new Set(cardIds);
      const targets = sampleVaultCards.filter((c) => idSet.has(c.id));
      if (targets.length === 0) return;

      const moveIds = new Set(targets.map((c) => c.id));
      const nowIso = new Date().toISOString();
      setSampleVaultCards((prev) =>
        prev.map((c) =>
          moveIds.has(c.id) ? { ...c, category: cleanCategory, updatedAt: nowIso } : c
        )
      );
      showToast(
        locale === 'en'
          ? `Moved ${targets.length} card${targets.length > 1 ? 's' : ''} to ${cleanCategory}.`
          : `${targets.length}장의 명함을 '${cleanCategory}'(으)로 이동했습니다.`
      );
    },
    [sampleVaultCards, showToast, locale]
  );

  const handleImportSampleCards = useCallback(
    (importedCards: StoredCard[]) => {
      if (!importedCards || importedCards.length === 0) return;
      const nowIso = new Date().toISOString();
      const sanitizedBatch = importedCards.map((card, index) =>
        sanitizeCardForVault(card, {
          id:
            card.id && !sampleMyCards.some((m) => m.id === card.id)
              ? card.id
              : `sample-vault-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
          createdAt: card.createdAt || nowIso.split('T')[0],
          created_at: card.created_at || nowIso,
          updatedAt: nowIso,
        })
      );
      setSampleVaultCards((prev) => [...sanitizedBatch, ...prev]);
      setSampleDraftedIds((prev) => {
        const next = new Set(prev);
        sanitizedBatch.forEach((c) => next.add(c.id));
        return Array.from(next);
      });
      setTimeout(() => {
        showToast(t.toasts.sampleSaved);
      }, 40);
    },
    [sampleMyCards, showToast, t.toasts.sampleSaved]
  );

  const handleResolveOwnedMyCard = useCallback(
    (ownedCardId?: string) => {
      vault.setSelectedVaultCardId(null);
      if (ownedCardId) {
        vault.setSelectedMyCardId(ownedCardId);
      }
      setActiveTab('my-card');
    },
    [vault.setSelectedVaultCardId, vault.setSelectedMyCardId]
  );

  const handleApplySyncedCards = useCallback(
    (normalized: StoredCard[]) => {
      const withStoredThemes = resolveCardsWithStoredThemes(normalized);
      vault.setCards(withStoredThemes);
      saveStoredCards(withStoredThemes);
      vault.setSelectedVaultCardId(null);
      setActiveTab('vault');
    },
    [vault.setCards, vault.setSelectedVaultCardId]
  );

  const handleDetectP2PRoom = useCallback(
    (roomId: string) => {
      setIsSamplePreview(false);
      modals.openP2PReceive(roomId);
    },
    [modals.openP2PReceive]
  );

  const handleApplyP2PTransfer = useCallback(
    (p2pPayload: P2PVaultTransferPayload, mode: 'merge' | 'replace') => {
      const backupPayload = toBackupPayloadFromP2P(p2pPayload);
      vault.handleRestoreVaultBackup(backupPayload, mode, {
        updateNewerDuplicates: false,
      });
      setIsSamplePreview(false);
      const hasIncomingMyCards = p2pPayload.cards.some((c) => Boolean(c.isMyCard));
      if (!hasIncomingMyCards && vault.myCards.length === 0) {
        setActiveTab('vault');
      }
    },
    [vault.handleRestoreVaultBackup, vault.myCards.length]
  );

  const handleResetFlip = useCallback(() => {
    setIsFlipped(false);
  }, []);

  const {
    publicCard,
    isPublicExternalView,
    isResolvingPublicRoute,
    isUnauthenticatedExternalVisitor,
    cleanPublicUrlToRoot,
  } = usePublicCardRoute({
    hasLocalCards: vault.cards.length > 0,
    isAuthenticatedAccount: Boolean(vault.activeAccount),
    isPinConfigured: vault.isPinConfigured,
    showToast,
    onResolveOwnedMyCard: handleResolveOwnedMyCard,
    onApplySyncedCards: handleApplySyncedCards,
    onDetectP2PRoom: handleDetectP2PRoom,
    onResetFlip: handleResetFlip,
  });

  const [pendingQuickQr, setPendingQuickQr] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('mode') === 'quick-qr';
  });

  // Clean ?mode=quick-qr from URL once captured on mount
  useEffect(() => {
    if (!pendingQuickQr || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('mode') === 'quick-qr') {
      url.searchParams.delete('mode');
      window.history.replaceState({}, document.title, url.pathname + (url.search || ''));
    }
  }, [pendingQuickQr]);

  // Launch Quick-QR Pass immediately once unlocked and personal cards are available
  useEffect(() => {
    if (!pendingQuickQr) return;
    if (vault.isPinConfigured && vault.isLocked) return;

    setIsSamplePreview(false);
    setActiveTab('my-card');

    if (vault.myCards.length > 0) {
      const targetCard =
        vault.myCards.find((c) => c.id === vault.selectedMyCardId) ||
        vault.myCards.find((c) => c.isDefault) ||
        vault.myCards[0];
      if (targetCard) {
        vault.setSelectedMyCardId(targetCard.id);
        vault.setModalTargetCardId(targetCard.id);
        modals.openQuickQr();
      }
      setPendingQuickQr(false);
    } else {
      setPendingQuickQr(false);
      showToast(t.toasts.noMyCardForQuickQr);
    }
  }, [
    pendingQuickQr,
    vault.isPinConfigured,
    vault.isLocked,
    vault.myCards,
    vault.selectedMyCardId,
    vault.setSelectedMyCardId,
    vault.setModalTargetCardId,
    modals.openQuickQr,
    showToast,
    t.toasts.noMyCardForQuickQr,
  ]);

  useEffect(() => {
    cleanPublicRouteRef.current = cleanPublicUrlToRoot;
  }, [cleanPublicUrlToRoot]);

  /**
   * Explicit Tab Change Handler (`handleTabChange`)
   * - Switching to 'my-card' clears any active Vault detail card and force-resets `selectedMyCardId`
   *   to the requested personal card or the user's primary default `isMyCard === true` card.
   * - Switching to 'vault' requires unlock (when PIN is configured) and returns to the Vault list/grid.
   */
  const handleTabChange = (nextTab: ActiveTab, targetMyCardId?: string) => {
    if (isSamplePreview) {
      cleanPublicUrlToRoot();
      setIsFlipped(false);
      setIsMemoOpen(false);
      setSelectedSampleVaultCardId(null);
      setActiveTab(nextTab);
      return;
    }

    if (!vault.activeAccount) {
      modals.openCreateAccount();
      return;
    }

    setIsSamplePreview(false);
    if (nextTab === 'my-card') {
      cleanPublicUrlToRoot();
      vault.setSelectedVaultCardId(null);
      setIsFlipped(false);
      const preferredMyCard =
        (targetMyCardId ? vault.myCards.find((c) => c.id === targetMyCardId) : undefined) ||
        vault.myCards.find((c) => c.isDefault) ||
        vault.myCards[0];
      vault.setSelectedMyCardId(preferredMyCard?.id || '');
      setActiveTab('my-card');
      return;
    }

    vault.requireUnlock(() => {
      cleanPublicUrlToRoot();
      vault.setSelectedVaultCardId(null);
      setIsFlipped(false);
      setActiveTab('vault');
    });
  };

  const handleCreateMyOwnCard = () => {
    cleanPublicUrlToRoot();
    if (!vault.activeAccount) {
      setIsSamplePreview(false);
      modals.openCreateAccount();
      return;
    }
    handleTabChange('my-card');
    vault.handleOpenCreateModal();
  };

  const resolvedMyCards = React.useMemo(
    () => vault.myCards.map((c) => resolveCardWithStoredTheme(c, themeMap)),
    [vault.myCards, themeMap]
  );

  const resolvedVaultCards = React.useMemo(
    () => vault.vaultCards.map((c) => resolveCardWithStoredTheme(c, themeMap)),
    [vault.vaultCards, themeMap]
  );

  const resolvedSelectedVaultCard = React.useMemo(
    () =>
      vault.selectedVaultCard
        ? resolveCardWithStoredTheme(vault.selectedVaultCard, themeMap)
        : undefined,
    [vault.selectedVaultCard, themeMap]
  );

  const resolvedPublicCard = React.useMemo(
    () => (publicCard ? resolveCardWithStoredTheme(publicCard, themeMap) : null),
    [publicCard, themeMap]
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;

    document.documentElement.lang = locale;

    const setMetaTag = (attr: 'name' | 'property', key: string, content: string) => {
      const el = document.querySelector(`meta[${attr}="${key}"]`);
      if (el) el.setAttribute('content', content);
    };

    const setCanonical = (href: string) => {
      let canonical = document.querySelector('link[rel="canonical"]');
      if (!canonical) {
        canonical = document.createElement('link');
        canonical.setAttribute('rel', 'canonical');
        document.head.appendChild(canonical);
      }
      canonical.setAttribute('href', href);
    };

    const defaultOgImage = `https://${APP_BASE_DOMAIN}/og-card.png`;
    setMetaTag('property', 'og:locale', locale === 'en' ? 'en_US' : 'ko_KR');

    if (isPublicExternalView && resolvedPublicCard) {
      const data = resolvedPublicCard.data;
      const namePrimary = (data.nameKr || data.name || resolvedPublicCard.slug || '디지털 명함').trim();
      const org = (data.organizationKr || data.organization || '').trim();
      const role = (data.titleKr || data.title || '').trim();
      const slug = (resolvedPublicCard.slug || resolvedPublicCard.id || '').trim().toLowerCase();
      const customHost = resolvedPublicCard.customDomain
        ? resolvedPublicCard.customDomain
            .trim()
            .toLowerCase()
            .replace(/^https?:\/\//, '')
            .replace(/\/.*$/, '')
        : '';
      const isCustomHost = Boolean(customHost) && customHost !== APP_BASE_DOMAIN && customHost !== 'card.goguma.app';
      const canonicalUrl = isCustomHost
        ? `https://${customHost}/`
        : `https://${APP_BASE_DOMAIN}/card/${slug}`;

      const pageTitle = `${[namePrimary, org].filter(Boolean).join(' · ')} — eerum 이룸`;
      const pageDesc = [namePrimary, org, role, locale === 'en' ? 'Digital Business Card' : 'eerum 디지털 명함 · QR 공유 · 연락처 저장']
        .filter(Boolean)
        .join(' · ')
        .slice(0, 158);
      const imageCandidate = [
        resolvedPublicCard.front_image_url,
        resolvedPublicCard.photo_url,
        resolvedPublicCard.scannedImage,
        resolvedPublicCard.card_features?.custom_bg_image,
      ].find((src) => typeof src === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(src.trim()));
      const cardOgImage = imageCandidate ? imageCandidate.trim() : defaultOgImage;
      const cardOgAlt =
        locale === 'en'
          ? `${namePrimary} — eerum Digital Business Card`
          : `${namePrimary} — eerum 이룸 디지털 명함`;

      document.title = pageTitle;
      setMetaTag('name', 'description', pageDesc);
      setMetaTag('property', 'og:type', 'profile');
      setMetaTag('property', 'og:title', pageTitle);
      setMetaTag('property', 'og:description', pageDesc);
      setMetaTag('property', 'og:url', canonicalUrl);
      setMetaTag('property', 'og:image', cardOgImage);
      setMetaTag('property', 'og:image:alt', cardOgAlt);
      setMetaTag('name', 'twitter:title', pageTitle);
      setMetaTag('name', 'twitter:description', pageDesc);
      setMetaTag('name', 'twitter:image', cardOgImage);
      setMetaTag('name', 'twitter:image:alt', cardOgAlt);
      setCanonical(canonicalUrl);
      return;
    }

    if (publicInfoRoute) {
      const meta = PUBLIC_INFO_SEO_META[publicInfoRoute];
      const infoTitle = locale === 'en' ? meta.titleEn : meta.titleKo;
      const infoDesc = locale === 'en' ? meta.descriptionEn : meta.descriptionKo;
      const infoUrl = `https://${APP_BASE_DOMAIN}/${publicInfoRoute}`;
      const infoOgAlt = `${locale === 'en' ? meta.breadcrumbEn : meta.breadcrumbKo} — ${locale === 'en' ? 'eerum' : 'eerum 이룸'}`;

      document.title = infoTitle;
      setMetaTag('name', 'description', infoDesc);
      setMetaTag('property', 'og:type', 'website');
      setMetaTag('property', 'og:title', infoTitle);
      setMetaTag('property', 'og:description', infoDesc);
      setMetaTag('property', 'og:url', infoUrl);
      setMetaTag('property', 'og:image', defaultOgImage);
      setMetaTag('property', 'og:image:alt', infoOgAlt);
      setMetaTag('name', 'twitter:title', infoTitle);
      setMetaTag('name', 'twitter:description', infoDesc);
      setMetaTag('name', 'twitter:image', defaultOgImage);
      setMetaTag('name', 'twitter:image:alt', infoOgAlt);
      setCanonical(infoUrl);
      return;
    }

    const defaultTitle =
      locale === 'en'
        ? 'eerum — Digital Business Card · QR & NFC · Private Vault'
        : 'eerum 이룸 — 디지털 명함 · QR·NFC 공유 · 명함 보관함';
    const defaultDesc =
      locale === 'en'
        ? 'Create your private digital business card on eerum with no sign-up. Instant offline QR and NFC sharing, PIN-encrypted vault, and 300 DPI print export.'
        : '가입 없이 바로 만드는 프라이빗 디지털 명함 이룸(eerum). 오프라인 QR·NFC 공유, 기기 내 PIN·생체인증 암호화 보관함, 300 DPI 인쇄용 PDF 제작을 기기에서 바로 시작하세요.';
    const rootUrl = `https://${APP_BASE_DOMAIN}/`;
    const defaultOgAlt =
      locale === 'en'
        ? 'eerum — On-Device Digital Business Card and Private Vault'
        : 'eerum 이룸 — 디지털 명함 및 온디바이스 명함 보관함';

    document.title = defaultTitle;
    setMetaTag('name', 'description', defaultDesc);
    setMetaTag('property', 'og:type', 'website');
    setMetaTag('property', 'og:title', defaultTitle);
    setMetaTag('property', 'og:description', defaultDesc);
    setMetaTag('property', 'og:url', rootUrl);
    setMetaTag('property', 'og:image', defaultOgImage);
    setMetaTag('property', 'og:image:alt', defaultOgAlt);
    setMetaTag('name', 'twitter:title', defaultTitle);
    setMetaTag('name', 'twitter:description', defaultDesc);
    setMetaTag('name', 'twitter:image', defaultOgImage);
    setMetaTag('name', 'twitter:image:alt', defaultOgAlt);
    setCanonical(rootUrl);
  }, [isPublicExternalView, resolvedPublicCard, publicInfoRoute, locale]);

  const activeSampleVaultCard = React.useMemo(
    () =>
      selectedSampleVaultCardId
        ? sampleVaultCards.find((c) => c.id === selectedSampleVaultCardId)
        : undefined,
    [sampleVaultCards, selectedSampleVaultCardId]
  );

  // Resolved personal card strictly from `myCards` (`isMyCard === true`), or sample card when `isSamplePreview` is active
  const currentMyCard: StoredCard | undefined = isSamplePreview
    ? activeSampleMyCard || undefined
    : resolvedMyCards.length > 0
      ? resolvedMyCards.find((c) => c.id === vault.selectedMyCardId) ||
        resolvedMyCards.find((c) => c.isDefault) ||
        resolvedMyCards[0]
      : undefined;

  // Target card for Share / QR / Print / Export modals
  const modalTargetCard: StoredCard | undefined = isSamplePreview
    ? (sampleModalCardId
        ? [...sampleMyCards, ...sampleVaultCards].find((c) => c.id === sampleModalCardId)
        : undefined) ||
      (activeTab === 'vault' && activeSampleVaultCard ? activeSampleVaultCard : currentMyCard)
    : (vault.modalTargetCardId
        ? (() => {
            const found = vault.cards.find((c) => c.id === vault.modalTargetCardId);
            return found ? resolveCardWithStoredTheme(found, themeMap) : undefined;
          })()
        : undefined) ||
      (isPublicExternalView && resolvedPublicCard
        ? resolvedPublicCard
        : activeTab === 'vault' && resolvedSelectedVaultCard
          ? resolvedSelectedVaultCard
          : currentMyCard);

  // Automatically sync print theme when viewing a card in detail view
  const activeDetailCard: StoredCard | undefined =
    isPublicExternalView && resolvedPublicCard
      ? resolvedPublicCard
      : isSamplePreview
        ? activeTab === 'vault' && activeSampleVaultCard
          ? activeSampleVaultCard
          : currentMyCard
        : activeTab === 'vault' && resolvedSelectedVaultCard
          ? resolvedSelectedVaultCard
          : activeTab === 'my-card'
            ? currentMyCard
            : undefined;

  useEffect(() => {
    if (!activeDetailCard?.theme) return;
    setPrintConfig((prev) =>
      prev.theme === activeDetailCard.theme ? prev : { ...prev, theme: activeDetailCard.theme }
    );
  }, [activeDetailCard?.id, activeDetailCard?.theme]);

  useEffect(() => {
    if (!modals.isPrintOpen || !modalTargetCard?.theme) return;
    setPrintConfig((prev) =>
      prev.theme === modalTargetCard.theme ? prev : { ...prev, theme: modalTargetCard.theme }
    );
  }, [modals.isPrintOpen, modalTargetCard?.id, modalTargetCard?.theme]);

  const handleShare = async (cardToShare?: StoredCard) => {
    const targetCard = cardToShare || modalTargetCard;
    if (!targetCard) return;
    const targetUrl = getCardShareUrl(targetCard);
    const displayUrl = targetCard.data.websiteDisplay || targetUrl;
    const displayName = targetCard.data.name || targetCard.data.nameKr;
    const displayOrg = targetCard.data.organizationKr || targetCard.data.organization;
    const displayTitle = targetCard.data.titleKr || targetCard.data.title;

    await shareOrCopyLink({
      title: displayOrg ? `${displayName} — ${displayOrg}` : displayName,
      text: [displayOrg, displayTitle, displayName, locale === 'en' ? 'Digital Card' : '디지털 명함']
        .filter(Boolean)
        .join(' '),
      url: targetUrl,
      onCopied: () => showToast(t.toasts.sharedLinkCopiedWithUrl(displayUrl)),
      onCopyError: () => showToast(t.cardActions.linkCopyFailedToast),
    });
  };

  const handleMobileBackStep = useCallback((): boolean => {
    if (isPWAInstallOpen) {
      setIsPWAInstallOpen(false);
      return true;
    }

    if (vault.cardPendingDelete) {
      vault.setCardPendingDelete(null);
      return true;
    }

    if (isSampleExitConfirmOpen) {
      setIsSampleExitConfirmOpen(false);
      return true;
    }

    const isLockScreenActive =
      (vault.isLocked && vault.isPinConfigured && Boolean(vault.activeAccount)) ||
      (isSamplePreview && sampleIsLocked && Boolean(samplePin));

    if (!isLockScreenActive) {
      if (modals.isSettingsOpen) {
        modals.closeSettings();
        return true;
      }
      if (modals.isPinConfigOpen) {
        modals.closePinConfig();
        return true;
      }
      if (modals.isBiometricsOpen) {
        modals.closeBiometrics();
        return true;
      }
      if (modals.isLazyPinOpen) {
        modals.closeLazyPin();
        return true;
      }
      if (modals.isCreateAccountOpen) {
        modals.closeCreateAccount();
        return true;
      }
      if (modals.isResetOpen) {
        modals.closeReset();
        return true;
      }
      if (modals.isBackupOpen) {
        modals.closeBackup();
        return true;
      }
      if (modals.isSyncOpen) {
        modals.closeSync();
        return true;
      }
      if (modals.p2pReceiveRoomId) {
        modals.closeP2PReceive();
        return true;
      }
      if (modals.isImportContactsOpen) {
        modals.closeImportContacts();
        return true;
      }
      if (modals.isScanOpen) {
        modals.closeScan();
        return true;
      }
      if (modals.isEditorOpen) {
        modals.closeEditor();
        return true;
      }
      if (modals.isQrOpen) {
        modals.closeQr();
        return true;
      }
      if (modals.isPrintOpen) {
        modals.closePrint();
        return true;
      }
      if (modals.isExportOpen) {
        modals.closeExport();
        return true;
      }
      if (modals.isEmailSignatureOpen) {
        modals.closeEmailSignature();
        return true;
      }
      if (modals.isQuickQrOpen) {
        modals.closeQuickQr();
        return true;
      }
      if (modals.isNfcOpen) {
        modals.closeNfc();
        return true;
      }
      if (modals.isShareOpen) {
        modals.closeShare();
        return true;
      }
    }

    if (typeof window !== 'undefined') {
      const subOverlayEvent = new CustomEvent('eerum:close-top-suboverlay', {
        cancelable: true,
      });
      window.dispatchEvent(subOverlayEvent);
      if (subOverlayEvent.defaultPrevented) {
        return true;
      }
    }

    if (isMemoOpen) {
      setIsMemoOpen(false);
      return true;
    }

    if (isSamplePreview && activeTab === 'vault' && selectedSampleVaultCardId) {
      setIsFlipped(false);
      setSelectedSampleVaultCardId(null);
      return true;
    }

    if (!isSamplePreview && activeTab === 'vault' && vault.selectedVaultCardId) {
      setIsFlipped(false);
      vault.setSelectedVaultCardId(null);
      return true;
    }

    if (isFlipped) {
      setIsFlipped(false);
      return true;
    }

    if (activeTab === 'vault' && (isSamplePreview || Boolean(vault.activeAccount))) {
      cleanPublicUrlToRoot();
      setIsFlipped(false);
      setIsMemoOpen(false);
      setSelectedSampleVaultCardId(null);
      vault.setSelectedVaultCardId(null);
      setActiveTab('my-card');
      return true;
    }

    if (isSamplePreview) {
      handleRequestExitSample();
      return true;
    }

    if (isPublicExternalView && !isUnauthenticatedExternalVisitor) {
      cleanPublicUrlToRoot();
      return true;
    }

    return false;
  }, [
    isPWAInstallOpen,
    vault,
    modals,
    isMemoOpen,
    isSamplePreview,
    sampleIsLocked,
    samplePin,
    isSampleExitConfirmOpen,
    handleRequestExitSample,
    activeTab,
    selectedSampleVaultCardId,
    isFlipped,
    isPublicExternalView,
    isUnauthenticatedExternalVisitor,
    cleanPublicUrlToRoot,
  ]);

  const isExitGuardEnabled =
    !publicInfoRoute &&
    !isUnauthenticatedExternalVisitor &&
    (pwa.isInstalled ||
      isSamplePreview ||
      Boolean(vault.activeAccount) ||
      Boolean(vault.selectedVaultCardId) ||
      isMemoOpen ||
      isFlipped ||
      modals.isSettingsOpen ||
      modals.isCreateAccountOpen ||
      modals.isEditorOpen ||
      modals.isScanOpen ||
      modals.isShareOpen ||
      modals.isQrOpen ||
      modals.isQuickQrOpen ||
      modals.isNfcOpen ||
      modals.isEmailSignatureOpen ||
      modals.isPrintOpen ||
      modals.isExportOpen ||
      modals.isBackupOpen ||
      modals.isSyncOpen ||
      modals.isPinConfigOpen ||
      modals.isBiometricsOpen ||
      modals.isLazyPinOpen ||
      modals.isResetOpen ||
      modals.isImportContactsOpen ||
      Boolean(modals.p2pReceiveRoomId) ||
      isPWAInstallOpen);

  const { isExitConfirmOpen, handleStayInApp, handleConfirmExit } = useMobileBackNavigation({
    enabled: isExitGuardEnabled,
    isStandalonePwa: pwa.isInstalled,
    onBackStep: handleMobileBackStep,
    onShowToast: showToast,
    browserCloseHint: t.exitModal.browserCloseHint,
  });

  // Keyboard shortcut: Space to flip card in active single-card views
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      const isSingleCardViewport =
        isPublicExternalView ||
        activeTab === 'my-card' ||
        (activeTab === 'vault' && Boolean(vault.selectedVaultCard));
      if (e.code === 'Space' && isSingleCardViewport) {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTab, vault.selectedVaultCard, isPublicExternalView]);

  // Global modal scroll-lock & scrollbar-width compensation (covers all modals, including nested VaultView overlays)
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    let prevBodyPaddingRight = '';
    let isLocked = false;

    const syncModalLock = () => {
      const hasOpenModal = Boolean(document.querySelector('[aria-modal="true"]'));
      if (hasOpenModal && !isLocked) {
        const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
        prevBodyPaddingRight = document.body.style.paddingRight;
        if (scrollbarWidth > 0) {
          document.body.style.paddingRight = `${scrollbarWidth}px`;
        }
        document.documentElement.setAttribute('data-modal-open', 'true');
        document.body.setAttribute('data-modal-open', 'true');
        isLocked = true;
      } else if (!hasOpenModal && isLocked) {
        document.documentElement.removeAttribute('data-modal-open');
        document.body.removeAttribute('data-modal-open');
        document.body.style.paddingRight = prevBodyPaddingRight;
        isLocked = false;
      }
    };

    syncModalLock();
    const observer = new MutationObserver(syncModalLock);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-modal'],
    });

    return () => {
      observer.disconnect();
      if (isLocked) {
        document.documentElement.removeAttribute('data-modal-open');
        document.body.removeAttribute('data-modal-open');
        document.body.style.paddingRight = prevBodyPaddingRight;
      }
    };
  }, []);

  const isMyCardTabActive = !isPublicExternalView && activeTab === 'my-card';
  const isVaultTabActive = !isPublicExternalView && activeTab === 'vault';
  const isVaultDetailActive =
    isVaultTabActive &&
    (isSamplePreview
      ? Boolean(activeSampleVaultCard)
      : Boolean(vault.selectedVaultCardId) &&
        (Boolean(vault.selectedVaultCard) || (vault.isPinConfigured && vault.isLocked)));
  const isLoggedOutLanding =
    !isPublicExternalView && !isResolvingPublicRoute && !vault.activeAccount && !isSamplePreview;
  const headerVaultCount = isSamplePreview ? sampleVaultCards.length : vault.vaultCards.length;

  return (
    <>
      {/* SCREEN UI CONTAINER */}
      <div
        id="screen-app-container"
        className="min-h-[100dvh] overflow-x-clip w-full max-w-[100vw] bg-[var(--app-bg)] text-[var(--app-text)] flex flex-col justify-between selection:bg-[var(--app-accent)] selection:text-[var(--app-accent-fg)] font-sans pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)]"
      >
        {/* Top Minimalist Header */}
        <AppHeader
          isUnauthenticatedExternalVisitor={isUnauthenticatedExternalVisitor}
          isLoggedOutLanding={isLoggedOutLanding}
          isSamplePreview={isSamplePreview}
          isMyCardTabActive={isMyCardTabActive}
          isVaultTabActive={isVaultTabActive}
          headerVaultCount={headerVaultCount}
          activeAccount={vault.activeAccount}
          accountsList={vault.accountsList}
          myCardsCount={vault.myCards.length}
          vaultCardsCount={vault.vaultCards.length}
          isPinConfigured={isSamplePreview ? Boolean(samplePin) : vault.isPinConfigured}
          isLocked={isSamplePreview ? sampleIsLocked : vault.isLocked}
          isSettingsOpen={modals.isSettingsOpen}
          settingsMenuRef={modals.settingsMenuRef}
          isPwaInstalled={pwa.isInstalled}
          isPwaInstallable={pwa.isInstallable}
          onTabChange={handleTabChange}
          onExitSampleToCreateAccount={() => exitSampleToCreateAccount()}
          onExitSample={handleRequestExitSample}
          onLoginAccount={vault.handleLoginAccount}
          onLogoutAccount={vault.handleLogoutAccount}
          onLockApp={
            isSamplePreview
              ? () => {
                  if (samplePin) setSampleIsLocked(true);
                }
              : vault.lockApp
          }
          onOpenCreateAccount={modals.openCreateAccount}
          onOpenPinConfig={modals.openPinConfig}
          onOpenBackup={(tab) => {
            if (isSamplePreview) {
              modals.openBackup(tab);
              return;
            }
            vault.requireUnlock(() => {
              modals.openBackup(tab);
            });
          }}
          onToggleSettings={modals.toggleSettings}
          onCloseSettings={modals.closeSettings}
          onOpenBiometrics={modals.openBiometrics}
          onOpenSync={modals.openSync}
          onClickPwaInstall={handleClickPwaInstall}
          onOpenReset={modals.openReset}
          onShowToast={showToast}
          isPublicInfoPage={Boolean(publicInfoRoute)}
          onNavigatePath={navigateToPublicPath}
        />

        {/* Minimal Sample Mode Non-Persistence Notice Bar */}
        {isSamplePreview && !publicInfoRoute && (
          <SampleModeBanner
            draftCount={sampleDraftCards.length}
            hasCategoryChanges={sampleCategoryDirty}
            onCreateAccount={() => exitSampleToCreateAccount()}
            onExitSample={handleRequestExitSample}
          />
        )}

        {/* Main Showcase Viewport */}
        <main
          className={`flex-1 flex flex-col items-center ${
            publicInfoRoute
              ? 'justify-start px-0 py-0'
              : isLoggedOutLanding
                ? 'justify-center px-4 sm:px-6 py-4 sm:py-6'
                : activeTab === 'vault' && !isVaultDetailActive && !isPublicExternalView
                  ? 'justify-start px-3 sm:px-4 py-2 sm:py-5'
                  : 'justify-center px-3 sm:px-4 py-2 sm:py-5'
          } max-w-6xl mx-auto w-full min-w-0`}
        >
          {publicInfoRoute ? (
            <LazyErrorBoundary resetKey={publicInfoRoute}>
              <Suspense
                fallback={<div className="w-full max-w-4xl mx-auto min-h-[320px]" aria-hidden="true" />}
              >
                <PublicInfoPage
                  doc={publicInfoRoute}
                  onNavigate={navigateToPublicPath}
                  onStartApp={() => {
                    navigateToPublicPath('/');
                    if (!vault.activeAccount) {
                      modals.openCreateAccount();
                    }
                  }}
                  onExploreSample={async () => {
                    await enterSampleSandbox();
                    navigateToPublicPath('/');
                  }}
                  onShowToast={showToast}
                />
              </Suspense>
            </LazyErrorBoundary>
          ) : isPublicExternalView && resolvedPublicCard ? (
            /* ================= PUBLIC SHARED CARD LANDING VIEW (/card/:slug) ================= */
            <div className="w-full flex flex-col items-center animate-in fade-in duration-300">
              <div className="w-full max-w-[540px] flex justify-center">
                <LazyErrorBoundary resetKey={resolvedPublicCard.id}>
                  <Suspense
                    fallback={
                      <div
                        className="w-full aspect-[9/5] rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)]"
                        aria-hidden="true"
                      />
                    }
                  >
                    <CardContainer
                      data={resolvedPublicCard.data}
                      theme={resolvedPublicCard.theme}
                      layout_type={resolvedPublicCard.layout_type}
                      card_features={resolvedPublicCard.card_features}
                      isPhotoCard={resolvedPublicCard.isPhotoCard || resolvedPublicCard.creation_mode === 'photo'}
                      photoUrl={resolvedPublicCard.scannedImage || resolvedPublicCard.front_image_url}
                      backPhotoUrl={resolvedPublicCard.scannedImageBack || resolvedPublicCard.back_image_url}
                      html_front={resolvedPublicCard.html_front}
                      html_back={resolvedPublicCard.html_back}
                      isFlipped={isFlipped}
                      onFlip={() => setIsFlipped((prev) => !prev)}
                      onOpenShare={() => handleShare(resolvedPublicCard)}
                      isOwner={false}
                      cardUrl={getCardShareUrl(resolvedPublicCard)}
                      onShowToast={showToast}
                    />
                  </Suspense>
                </LazyErrorBoundary>
              </div>

              <div className="mt-6 mb-2 flex flex-col items-center gap-3 text-center">
                {/* Save Shared Card to Internal Vault Action (or jump straight to existing copy) */}
                {(() => {
                  const existingSavedCopy = vault.activeAccountId
                    ? findMatchingVaultCard(vault.cards, resolvedPublicCard)
                    : undefined;
                  if (existingSavedCopy) {
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          handleCleanPublicRoute();
                          setIsSamplePreview(false);
                          setIsFlipped(false);
                          setActiveTab('vault');
                          vault.setSelectedVaultCardId(existingSavedCopy.id);
                        }}
                        className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/30 transition-all tracking-wide py-2.5 px-5 rounded-xl active:scale-95 cursor-pointer shadow-sm"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[2]" />
                        <span>{locale === 'en' ? 'Already saved in Vault · View' : '이미 보관함에 저장됨 · 보기'}</span>
                      </button>
                    );
                  }
                  return (
                    <button
                      type="button"
                      onClick={() => vault.handleRegisterSharedCardToVault(resolvedPublicCard)}
                      className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--app-accent-fg)] bg-[var(--app-accent)] hover:opacity-90 transition-all tracking-wide py-2.5 px-5 rounded-xl active:scale-95 cursor-pointer shadow-[var(--app-shadow)]"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5 stroke-[1.75]" />
                      <span>{t.onboarding.saveSharedToVault}</span>
                    </button>
                  );
                })()}

                {/* External Landing Viral CTA: STRICTLY shown ONLY to unauthenticated external visitors */}
                {isUnauthenticatedExternalVisitor && (
                  <a
                    href="/"
                    onClick={(e) => {
                      e.preventDefault();
                      handleCreateMyOwnCard();
                    }}
                    className="inline-flex items-center gap-2 text-xs text-[var(--app-text)] bg-[var(--app-surface)] hover:bg-[var(--app-surface-subtle)] transition-all tracking-wide py-2.5 px-5 rounded-full border border-[var(--app-border)] active:scale-95 group cursor-pointer shadow-sm"
                  >
                    <span>{t.onboarding.createOwnCardCta}</span>
                    <span className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 font-sans">
                      ↗
                    </span>
                  </a>
                )}

                <a
                  href="https://nettodot.org/pages/chapter01/abstract"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pt-1 text-[10px] font-mono tracking-[0.14em] text-[var(--app-text-muted)] hover:text-[var(--app-text)] transition-colors"
                >
                  eerum · Net to Dot Movement ↗
                </a>
              </div>
            </div>
          ) : isResolvingPublicRoute ? (
            <div
              className="w-full max-w-[540px] aspect-[9/5] rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)]"
              aria-hidden="true"
            />
          ) : isLoggedOutLanding ? (
            /* ================= UNAUTHENTICATED LOCAL VAULT ENTRY / LOGIN SCREEN ================= */
            <WelcomeCard
              accounts={vault.accountsList}
              onOpenCreateAccount={modals.openCreateAccount}
              onExploreSample={enterSampleSandbox}
              onLoginAccount={vault.handleLoginAccount}
              onBiometricLoginAccount={vault.handleBiometricLoginAccount}
              onDeleteAccount={vault.handleDeleteLocalAccount}
            />
          ) : isSamplePreview ? (
            /* ================= EPHEMERAL INTERACTIVE SAMPLE SANDBOX (MY CARD + VAULT) ================= */
            activeTab === 'vault' ? (
              activeSampleVaultCard ? (
                <div className="w-full flex flex-col items-center space-y-2 sm:space-y-4 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between w-full max-w-[460px] sm:max-w-[500px] md:max-w-[540px] text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setIsFlipped(false);
                        setSelectedSampleVaultCardId(null);
                      }}
                      className="flex items-center gap-1.5 text-[var(--app-text-muted)] hover:text-[var(--app-text)] transition-colors cursor-pointer py-1.5 px-2 -ml-2 rounded-lg hover:bg-[var(--app-surface-subtle)]"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>{t.onboarding.backToSampleVault}</span>
                    </button>
                  </div>

                  <div className="w-full flex flex-col items-center gap-3 pb-6">
                    <LazyErrorBoundary resetKey={activeSampleVaultCard.id}>
                      <Suspense
                        fallback={
                          <div
                            className="w-full max-w-[540px] aspect-[9/5] rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)]"
                            aria-hidden="true"
                          />
                        }
                      >
                        <CardNavigator
                          variant="vault"
                          cards={sampleVaultCards}
                          activeCardId={activeSampleVaultCard.id}
                          onSelectCard={(selectedId) => {
                            setIsFlipped(false);
                            setSelectedSampleVaultCardId(selectedId);
                          }}
                          onOpenShare={(cardToShare) => {
                            setSampleModalCardId(cardToShare.id);
                            modals.openShare();
                          }}
                          onOpenEdit={(cardToEdit) => {
                            modals.openScan(cardToEdit);
                          }}
                          getCardUrl={getCardShareUrl}
                          onShowToast={showToast}
                          mode="carousel"
                        />
                      </Suspense>
                    </LazyErrorBoundary>
                  </div>
                </div>
              ) : (
                <LazyErrorBoundary resetKey="sample-vault">
                  <Suspense
                    fallback={<div className="w-full max-w-6xl min-h-[320px]" aria-hidden="true" />}
                  >
                    <VaultView
                      isSampleMode={true}
                      onRequestCreateAccount={() => exitSampleToCreateAccount()}
                      externalCategories={sampleCategories}
                      onSampleAddCategory={handleSampleAddCategory}
                      onSampleRenameCategory={handleSampleRenameCategory}
                      onSampleMergeCategories={handleSampleMergeCategories}
                      onSampleDeleteCategory={handleSampleDeleteCategory}
                      onSampleResetCategories={handleSampleResetCategories}
                      onMergeDuplicateCards={handleMergeSampleDuplicateCards}
                      cards={sampleVaultCards}
                      onSelectCard={(selected) => {
                        setIsFlipped(false);
                        setSelectedSampleVaultCardId(selected.id);
                      }}
                      onEditCard={(cardToEdit) => {
                        modals.openScan(cardToEdit);
                      }}
                      onDeleteCard={handleDeleteSampleCard}
                      onBulkDeleteCards={handleBulkDeleteSampleCards}
                      onBulkMoveCategory={handleBulkMoveSampleCategory}
                      onExportCard={(cardToExport) => {
                        setSampleModalCardId(cardToExport.id);
                        modals.openExport();
                      }}
                      onOpenScan={() => modals.openScan()}
                      onOpenEditor={() => modals.openScan()}
                      onOpenImportContacts={modals.openImportContacts}
                      onShowToast={showToast}
                    />
                  </Suspense>
                </LazyErrorBoundary>
              )
            ) : (
              /* Sample Sandbox: My Card View with Ephemeral ThemeSelector + CardNavigator */
              <div className="w-full min-h-0 flex flex-col items-center gap-3 sm:gap-4">
                {activeSampleMyCard ? (
                  <>
                    <Suspense fallback={null}>
                      <ThemeSelector
                        currentTheme={activeSampleMyCard.theme}
                        onSelectTheme={(nextTheme) => {
                          setSampleMyCards((prev) =>
                            prev.map((c) =>
                              c.id === activeSampleMyCard.id
                                ? {
                                    ...c,
                                    theme: nextTheme,
                                    card_features: c.card_features
                                      ? { ...c.card_features, custom_bg_color: '' }
                                      : undefined,
                                  }
                                : c
                            )
                          );
                        }}
                      />
                    </Suspense>

                    <LazyErrorBoundary resetKey={activeSampleMyCard.id}>
                      <Suspense
                        fallback={
                          <div
                            className="w-full max-w-[540px] aspect-[9/5] rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)]"
                            aria-hidden="true"
                          />
                        }
                      >
                        <CardNavigator
                          cards={sampleMyCards}
                          activeCardId={activeSampleMyCard.id}
                          onSelectCard={(selectedId) => {
                            setIsFlipped(false);
                            setSelectedSampleMyCardId(selectedId);
                          }}
                          onCreateNewCard={handleOpenSampleCreateMyCard}
                          onOpenEdit={(cardToEdit) => {
                            modals.openEditor(cardToEdit, false);
                          }}
                          onOpenShare={(cardToShare) => {
                            setSampleModalCardId(cardToShare.id);
                            modals.openShare();
                          }}
                          onOpenQuickQr={(cardForQuickQr) => {
                            setSampleModalCardId(cardForQuickQr.id);
                            modals.openQuickQr();
                          }}
                          onOpenNfc={(cardForNfc) => {
                            setSampleModalCardId(cardForNfc.id);
                            modals.openNfc();
                          }}
                          onOpenPrint={(cardForPrint) => {
                            setSampleModalCardId(cardForPrint.id);
                            modals.openPrint();
                          }}
                          onDeleteCard={(cardToDelete) => {
                            handleDeleteSampleCard(cardToDelete.id);
                          }}
                          onShowToast={showToast}
                          mode="carousel"
                        />
                      </Suspense>
                    </LazyErrorBoundary>
                  </>
                ) : (
                  <section
                    aria-label={t.onboarding.sampleEmptyAria}
                    className="w-full max-w-[460px] sm:max-w-[500px] md:max-w-[540px] mx-auto rounded-3xl bg-[var(--app-surface)] border border-[var(--app-border)] shadow-[var(--app-shadow)] px-6 py-12 sm:px-10 sm:py-16 flex flex-col items-center text-center animate-in fade-in duration-300"
                  >
                    <h2 className="text-base sm:text-lg font-semibold tracking-tight text-[var(--app-text)]">
                      {t.onboarding.sampleEmptyTitle}
                    </h2>
                    <p className="text-xs text-[var(--app-text-muted)] mt-1.5 leading-relaxed max-w-xs">
                      {t.onboarding.sampleEmptyDesc}
                    </p>
                    <button
                      type="button"
                      onClick={handleOpenSampleCreateMyCard}
                      className="mt-6 h-11 px-6 rounded-xl bg-[var(--app-accent)] hover:opacity-90 text-[var(--app-accent-fg)] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
                    >
                      <Plus className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
                      <span>{t.onboarding.createMyCard}</span>
                    </button>
                  </section>
                )}
              </div>
            )
          ) : isVaultDetailActive ? (
            /* ================= INTERNAL VAULT DETAIL VIEW (`activeTab === 'vault' && !card.isMyCard`) ================= */
            <div className="w-full flex flex-col items-center space-y-2 sm:space-y-4 animate-in fade-in duration-200">
              {/* Vault Header Rail Guard Clause: Rendered ONLY when activeTab === 'vault' and viewing a non-MyCard Vault entry */}
              {activeTab === 'vault' && (!vault.selectedVaultCard || !vault.selectedVaultCard.isMyCard) && (
                <div className="flex items-center justify-between w-full max-w-[460px] sm:max-w-[500px] md:max-w-[540px] text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setIsFlipped(false);
                      setIsMemoOpen(false);
                      vault.setSelectedVaultCardId(null);
                    }}
                    className="flex items-center gap-1.5 text-[var(--app-text-muted)] hover:text-[var(--app-text)] transition-colors cursor-pointer py-1.5 px-2 -ml-2 rounded-lg hover:bg-[var(--app-surface-subtle)]"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{t.onboarding.backToVaultList}</span>
                  </button>
                </div>
              )}

              {vault.isPinConfigured && vault.isLocked ? (
                <LockedAccountView
                  accountName={vault.activeAccount?.displayName}
                  onUnlock={vault.lockApp}
                />
              ) : resolvedSelectedVaultCard && !resolvedSelectedVaultCard.isMyCard ? (
                <div className="w-full flex flex-col items-center gap-3 sm:gap-4 pb-6">
                  <LazyErrorBoundary resetKey={resolvedSelectedVaultCard.id}>
                    <Suspense
                      fallback={
                        <div
                          className="w-full max-w-[540px] aspect-[9/5] rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)]"
                          aria-hidden="true"
                        />
                      }
                    >
                      <CardNavigator
                        variant="vault"
                        cards={resolvedVaultCards}
                        activeCardId={resolvedSelectedVaultCard.id}
                        onSelectCard={(selectedId) => {
                          setIsFlipped(false);
                          setIsMemoOpen(false);
                          vault.setSelectedVaultCardId(selectedId);
                        }}
                        onOpenShare={(cardToShare) => {
                          vault.handleRecordCardInteraction(cardToShare.id);
                          vault.setModalTargetCardId(cardToShare.id);
                          modals.openShare();
                        }}
                        onOpenEdit={(cardToEdit) => {
                          vault.requireUnlock(() => {
                            modals.openScan(cardToEdit);
                          });
                        }}
                        getCardUrl={getCardShareUrl}
                        onShowToast={showToast}
                        onInteraction={(interactedCard) => {
                          vault.handleRecordCardInteraction(interactedCard.id);
                        }}
                        onToggleMemo={() => setIsMemoOpen((prev) => !prev)}
                        isMemoOpen={isMemoOpen}
                        mode="carousel"
                      />
                    </Suspense>
                  </LazyErrorBoundary>

                  {/* Personal Memo Editor (hidden by default; toggled via Memo button) */}
                  {isMemoOpen && (
                    <Suspense fallback={null}>
                      <CardPersonalMemo
                        card={resolvedSelectedVaultCard}
                        onSaveContext={(context) =>
                          vault.handleUpdateVaultContext(resolvedSelectedVaultCard.id, context)
                        }
                      />
                    </Suspense>
                  )}
                </div>
              ) : null}
            </div>
          ) : activeTab === 'vault' ? (
            /* ================= INTERNAL VAULT LIST / GRID VIEW ================= */
            <LazyErrorBoundary resetKey="vault">
              <Suspense
                fallback={<div className="w-full max-w-6xl min-h-[320px]" aria-hidden="true" />}
              >
                <VaultView
                  cards={resolvedVaultCards}
                  isLocked={vault.isPinConfigured && vault.isLocked}
                  onUnlockRequest={vault.lockApp}
                  onSelectCard={(selected) => {
                    if (selected.isMyCard) {
                      handleTabChange('my-card', selected.id);
                    } else {
                      vault.handleRecordCardInteraction(selected.id);
                      setIsFlipped(false);
                      setIsMemoOpen(false);
                      vault.setSelectedVaultCardId(selected.id);
                      setActiveTab('vault');
                    }
                  }}
                  onEditCard={(cardToEdit) => {
                    vault.requireUnlock(() => {
                      modals.openScan(cardToEdit);
                    });
                  }}
                  onDeleteCard={(id) => {
                    vault.requireUnlock(() => {
                      const c = vault.cards.find((x) => x.id === id);
                      if (c) {
                        vault.handleRequestDeleteCard(c);
                      } else {
                        vault.handleDeleteCard(id);
                      }
                    });
                  }}
                  onBulkDeleteCards={(ids) => {
                    vault.requireUnlock(() => {
                      vault.handleBulkDeleteCards(ids);
                    });
                  }}
                  onBulkMoveCategory={(ids, targetCategory) => {
                    vault.requireUnlock(() => {
                      vault.handleBulkMoveCategory(ids, targetCategory);
                    });
                  }}
                  onExportCard={(cardToExport) => {
                    vault.handleRecordCardInteraction(cardToExport.id);
                    vault.setModalTargetCardId(cardToExport.id);
                    modals.openExport();
                  }}
                  onRecordInteraction={vault.handleRecordCardInteraction}
                  onOpenScan={() => {
                    vault.requireUnlock(() => {
                      modals.openScan();
                    });
                  }}
                  onOpenImportContacts={() => {
                    vault.requireUnlock(() => {
                      modals.openImportContacts();
                    });
                  }}
                  onDropVCardFile={(file) => {
                    vault.requireUnlock(() => {
                      modals.openImportContactsWithFile(file);
                    });
                  }}
                  onOpenSync={modals.openSync}
                  onOpenEditor={() => {
                    vault.requireUnlock(() => {
                      modals.openScan();
                    });
                  }}
                  onRenameCategory={(oldName, newName) => {
                    vault.requireUnlock(() => {
                      vault.handleRenameCategory(oldName, newName);
                    });
                  }}
                  onMergeCategories={(sourceCategory, targetCategory) => {
                    vault.requireUnlock(() => {
                      vault.handleMergeCategories(sourceCategory, targetCategory);
                    });
                  }}
                  onDeleteCategory={(deletedName, fallbackCategory) => {
                    vault.requireUnlock(() => {
                      vault.handleDeleteCategory(deletedName, fallbackCategory);
                    });
                  }}
                  onMergeDuplicateCards={vault.handleMergeDuplicateCards}
                  onShowToast={showToast}
                  totalSavedCardsCount={vault.cards.length}
                  onOpenBackup={(tab = 'export') => {
                    vault.requireUnlock(() => {
                      modals.openBackup(tab);
                    });
                  }}
                />
              </Suspense>
            </LazyErrorBoundary>
          ) : (
            /* ================= MY CARDS STUDIO & CAROUSEL VIEW (`activeTab === 'my-card'`) ================= */
            <div className="w-full min-h-0 flex flex-col items-center justify-center">
              {resolvedMyCards.length === 0 && !(vault.isPinConfigured && vault.isLocked) ? (
                <section
                  aria-label={t.onboarding.myCardEmptyAria}
                  className="w-full max-w-[460px] sm:max-w-[500px] md:max-w-[540px] mx-auto rounded-3xl bg-[var(--app-surface)] border border-[var(--app-border)] shadow-[var(--app-shadow)] px-6 py-12 sm:px-10 sm:py-16 flex flex-col items-center text-center animate-in fade-in duration-300"
                >
                  <h2 className="text-base sm:text-lg font-semibold tracking-tight text-[var(--app-text)]">
                    {t.onboarding.myCardEmptyTitle}
                  </h2>
                  <p className="text-xs text-[var(--app-text-muted)] mt-1.5 leading-relaxed max-w-xs">
                    {t.onboarding.myCardEmptyDesc}
                  </p>

                  <button
                    type="button"
                    onClick={vault.handleOpenCreateModal}
                    className="mt-6 h-11 px-6 rounded-xl bg-[var(--app-accent)] hover:opacity-90 text-[var(--app-accent-fg)] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
                  >
                    <Plus className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />
                    <span>{t.onboarding.createMyCard}</span>
                  </button>

                  <div className="mt-5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-[var(--app-text-muted)]">
                    <button
                      type="button"
                      onClick={() => {
                        vault.requireUnlock(() => {
                          modals.openImportContacts();
                        });
                      }}
                      className="hover:text-[var(--app-text)] underline underline-offset-4 decoration-[var(--app-border)] hover:decoration-[var(--app-text-muted)] transition-colors cursor-pointer py-1 whitespace-nowrap"
                    >
                      {t.onboarding.importVcfLink}
                    </button>
                    <span aria-hidden="true" className="opacity-45">·</span>
                    <button
                      type="button"
                      onClick={() => {
                        vault.requireUnlock(() => {
                          modals.openBackup('restore');
                        });
                      }}
                      className="hover:text-[var(--app-text)] underline underline-offset-4 decoration-[var(--app-border)] hover:decoration-[var(--app-text-muted)] transition-colors cursor-pointer py-1 whitespace-nowrap"
                    >
                      {t.onboarding.restoreBackupLink}
                    </button>
                  </div>
                </section>
              ) : (
                <>
                  <LazyErrorBoundary resetKey={currentMyCard?.id || 'my-card-empty'}>
                    <Suspense
                      fallback={
                        <div
                          className="w-full max-w-[540px] aspect-[9/5] rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)]"
                          aria-hidden="true"
                        />
                      }
                    >
                      <CardNavigator
                        cards={resolvedMyCards}
                        activeCardId={currentMyCard?.id || ''}
                        onSelectCard={vault.handleSelectMyCard}
                        onCreateNewCard={vault.handleOpenCreateModal}
                        onOpenEdit={(cardToEdit) => {
                          vault.requireUnlock(() => {
                            modals.openEditor(cardToEdit, false);
                          });
                        }}
                        onOpenShare={(cardToShare) => {
                          vault.setModalTargetCardId(cardToShare.id);
                          modals.openShare();
                        }}
                        onOpenQuickQr={(cardForQuickQr) => {
                          vault.setModalTargetCardId(cardForQuickQr.id);
                          modals.openQuickQr();
                        }}
                        onOpenNfc={(cardForNfc) => {
                          vault.setModalTargetCardId(cardForNfc.id);
                          modals.openNfc();
                        }}
                        onOpenPrint={(cardForPrint) => {
                          vault.setModalTargetCardId(cardForPrint.id);
                          modals.openPrint();
                        }}
                        onDeleteCard={(cardToDelete) => {
                          vault.handleRequestDeleteCard(cardToDelete);
                        }}
                        onShowToast={showToast}
                        mode="carousel"
                      />
                    </Suspense>
                  </LazyErrorBoundary>

                  {vault.showOnboardingImportPrompt &&
                    vault.vaultCards.length === 0 &&
                    !(vault.isPinConfigured && vault.isLocked) && (
                      <aside
                        aria-label={t.onboarding.nextStepAria}
                        className="w-full max-w-[460px] sm:max-w-[500px] md:max-w-[540px] mt-5 rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] shadow-[var(--app-shadow)] p-4 sm:p-5 relative animate-in fade-in slide-in-from-bottom-2 duration-200"
                      >
                        <button
                          type="button"
                          onClick={vault.dismissOnboardingImportPrompt}
                          aria-label={t.onboarding.dismissAria}
                          title={t.common.close}
                          className="absolute top-3.5 right-3.5 w-7 h-7 rounded-full flex items-center justify-center text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] transition-colors cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5 stroke-[1.75]" />
                        </button>

                        <div className="pr-8">
                          <h3 className="text-sm font-semibold tracking-tight text-[var(--app-text)]">
                            {t.onboarding.nextStepTitle}
                          </h3>
                          <p className="text-xs text-[var(--app-text-muted)] mt-1 leading-relaxed">
                            {t.onboarding.nextStepDesc}
                          </p>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              vault.requireUnlock(() => {
                                modals.openImportContacts();
                              });
                            }}
                            className="h-9 px-3.5 rounded-xl bg-[var(--app-accent)] hover:opacity-90 text-[var(--app-accent-fg)] text-xs font-semibold transition-all cursor-pointer active:scale-[0.98] whitespace-nowrap"
                          >
                            {t.onboarding.importContactsBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              vault.requireUnlock(() => {
                                modals.openScan();
                              });
                            }}
                            className="h-9 px-3.5 rounded-xl bg-[var(--app-surface-subtle)] hover:bg-[var(--app-highlight)]/60 border border-[var(--app-border)] text-[var(--app-text)] text-xs font-medium transition-colors cursor-pointer active:scale-[0.98] whitespace-nowrap"
                          >
                            {t.onboarding.scanCardBtn}
                          </button>
                        </div>
                      </aside>
                    )}
                </>
              )}
            </div>
          )}
        </main>

        {/* Footer */}
        <footer className="shrink-0 border-t border-[var(--app-border)] py-2.5 sm:py-3 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] px-4 sm:px-8 font-sans">
          <div className="max-w-5xl mx-auto w-full flex flex-col sm:flex-row items-center justify-between gap-1 sm:gap-4">
            {isUnauthenticatedExternalVisitor ? (
              <a
                href="https://nettodot.org/pages/chapter01/abstract"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-mono tracking-[0.12em] text-[var(--app-text-muted)] hover:text-[var(--app-text)] transition-colors py-1 px-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
              >
                eerum · Net to Dot Movement ↗
              </a>
            ) : (
              <a
                href="/about"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  navigateToPublicPath('/about');
                }}
                className="text-[11px] font-mono tracking-[0.12em] text-[var(--app-text-muted)] hover:text-[var(--app-text)] transition-colors py-1 px-2 rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
              >
                eerum · Net to Dot Movement
              </a>
            )}

            <nav
              aria-label={t.footer.navAria}
              className="flex flex-wrap items-center justify-center gap-x-1 gap-y-0.5 text-[11px] text-[var(--app-text-muted)]"
            >
              <a
                href="/about"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  navigateToPublicPath('/about');
                }}
                className="px-2 py-1 rounded-md hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
              >
                {t.header.aboutShort}
              </a>
              <span aria-hidden="true" className="opacity-40 select-none">
                ·
              </span>
              <a
                href="/privacy"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  navigateToPublicPath('/privacy');
                }}
                className="px-2 py-1 rounded-md hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
              >
                {t.footer.privacy}
              </a>
              <span aria-hidden="true" className="opacity-40 select-none">
                ·
              </span>
              <a
                href="/terms"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  navigateToPublicPath('/terms');
                }}
                className="px-2 py-1 rounded-md hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
              >
                {t.footer.terms}
              </a>
              <span aria-hidden="true" className="opacity-40 select-none">
                ·
              </span>
              <a
                href="/licenses"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  navigateToPublicPath('/licenses');
                }}
                className="px-2 py-1 rounded-md hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
              >
                {t.footer.licenses}
              </a>
              <span aria-hidden="true" className="opacity-40 select-none">
                ·
              </span>
              <a
                href="/business"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  navigateToPublicPath('/business');
                }}
                className="px-2 py-1 rounded-md hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
              >
                {t.footer.business}
              </a>
            </nav>
          </div>
        </footer>

        {/* Service Worker Update Banner */}
        {swUpdateHandler && !toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-[calc(1.5rem+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text)] text-xs font-medium shadow-[var(--app-shadow)] flex items-center gap-3 animate-in fade-in slide-in-from-bottom-2 duration-200"
          >
            <span className="whitespace-nowrap">{t.toasts.swUpdateReady}</span>
            <button
              type="button"
              onClick={() => {
                const applyUpdate = swUpdateHandler;
                setSwUpdateHandler(null);
                applyUpdate();
              }}
              className="px-2.5 py-1 rounded-lg bg-[var(--app-accent)] text-[var(--app-accent-fg)] text-[11px] font-semibold cursor-pointer hover:opacity-90 whitespace-nowrap"
            >
              {t.toasts.swUpdateAction}
            </button>
          </div>
        )}

        {/* Toast Notification */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-[calc(1.5rem+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text)] text-xs font-medium shadow-[var(--app-shadow)] flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-200"
          >
            <Check className="w-4 h-4 text-[var(--app-accent)] shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}
      </div>

      {/* GLOBAL MODAL LAYER (Rendered outside #screen-app-container to avoid overflow/flex jitter) */}
      <div className="no-print modal-layer">
        {/* Declarative Centralized Modals Container */}
        {((vault.isLocked && vault.isPinConfigured && Boolean(vault.activeAccount)) ||
          (isSamplePreview && sampleIsLocked && Boolean(samplePin)) ||
          modals.isCreateAccountOpen ||
          modals.isShareOpen ||
          modals.isQrOpen ||
          modals.isQuickQrOpen ||
          modals.isNfcOpen ||
          modals.isEmailSignatureOpen ||
          modals.isPrintOpen ||
          modals.isExportOpen ||
          modals.isScanOpen ||
          modals.isImportContactsOpen ||
          modals.isEditorOpen ||
          modals.isSyncOpen ||
          Boolean(modals.p2pReceiveRoomId) ||
          modals.isPinConfigOpen ||
          modals.isBiometricsOpen ||
          modals.isLazyPinOpen ||
          modals.isResetOpen ||
          modals.isBackupOpen) && (
          <AppModals
            modals={modals}
            activeCard={modalTargetCard}
            existingCards={isSamplePreview ? sampleVaultCards : vault.cards}
            categories={isSamplePreview ? sampleCategories : undefined}
            isSamplePreview={isSamplePreview}
            sampleDraftCards={isSamplePreview ? sampleDraftCards : undefined}
            sampleCategories={isSamplePreview ? sampleCategories : undefined}
            sampleCategoryChanged={isSamplePreview ? sampleCategoryDirty : false}
            samplePin={isSamplePreview ? samplePin : null}
            onSampleSetPin={(nextPin) => setSamplePin(nextPin)}
            onSampleClearPin={() => {
              setSamplePin(null);
              setSampleIsLocked(false);
              setSampleBioRegistered(false);
            }}
            sampleBiometricRegistered={isSamplePreview ? sampleBioRegistered : false}
            onSampleToggleBiometric={(registered) => setSampleBioRegistered(registered)}
            activeAccountName={vault.activeAccount?.displayName}
            onLogoutAccount={isSamplePreview ? resetSampleMemoryState : vault.handleLogoutAccount}
            onCreateLocalAccount={vault.handleCreateLocalAccount}
            onImportCards={isSamplePreview ? handleImportSampleCards : vault.handleImportCards}
            onRestoreBackup={isSamplePreview ? handleRestoreSampleBackup : vault.handleRestoreVaultBackup}
            onApplyP2PPayload={
              isSamplePreview
                ? (payload, mode) =>
                    handleRestoreSampleBackup(toBackupPayloadFromP2P(payload), mode)
                : handleApplyP2PTransfer
            }
            isOwner={!isPublicExternalView}
            printConfig={printConfig}
            setPrintConfig={setPrintConfig}
            onSaveCard={isSamplePreview ? handleSaveSampleCard : vault.handleSaveCard}
            onDeleteCard={
              isSamplePreview
                ? handleDeleteSampleCard
                : (cardId) => {
                    const c = vault.cards.find((x) => x.id === cardId);
                    if (c) {
                      vault.handleRequestDeleteCard(c);
                    }
                  }
            }
            onConfirmReset={isSamplePreview ? handleResetSampleData : vault.handleConfirmReset}
            isLocked={isSamplePreview ? sampleIsLocked : vault.isLocked}
            isPinConfigured={isSamplePreview ? Boolean(samplePin) : vault.isPinConfigured}
            unlockApp={isSamplePreview ? () => setSampleIsLocked(false) : vault.unlockApp}
            refreshPinStatus={isSamplePreview ? () => {} : vault.refreshPinStatus}
            setCards={vault.setCards}
            showToast={showToast}
            onBiometricUnlock={
              isSamplePreview ? () => setSampleIsLocked(false) : vault.handleBiometricUnlock
            }
          />
        )}

        {/* Card Deletion Confirmation Modal */}
        {vault.cardPendingDelete && (
          <Suspense fallback={null}>
            <DeleteConfirmModal
              isOpen={Boolean(vault.cardPendingDelete)}
              onClose={() => vault.setCardPendingDelete(null)}
              onConfirm={() => {
                if (vault.cardPendingDelete) {
                  vault.handleDeleteCard(vault.cardPendingDelete.id);
                  vault.setCardPendingDelete(null);
                }
              }}
              title={
                vault.cardPendingDelete?.isMyCard
                  ? t.modals.deleteMyCardTitle
                  : t.modals.deleteVaultCardTitle
              }
              cardName={vault.cardPendingDelete?.data?.name || vault.cardPendingDelete?.data?.nameKr}
              description={
                vault.cardPendingDelete?.isMyCard
                  ? t.modals.deleteMyCardDesc
                  : t.modals.deleteVaultCardDesc
              }
            />
          </Suspense>
        )}

        {/* PWA Installation & Step-by-Step Guide Modal */}
        {isPWAInstallOpen && (
          <Suspense fallback={null}>
            <PWAInstallModal
              isOpen={isPWAInstallOpen}
              onClose={() => setIsPWAInstallOpen(false)}
              isInstallable={pwa.isInstallable}
              isInstalled={pwa.isInstalled}
              isIOS={pwa.isIOS}
              isInAppBrowser={pwa.isInAppBrowser}
              onInstall={pwa.install}
            />
          </Suspense>
        )}

        {/* Mobile Back-Button Exit Confirmation Dialog */}
        <ExitConfirmModal
          isOpen={isExitConfirmOpen}
          onStay={handleStayInApp}
          onConfirmExit={handleConfirmExit}
        />

        {/* Sample Mode Unsaved Edits Exit Confirmation Dialog */}
        {isSampleExitConfirmOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--app-overlay)] backdrop-blur-md animate-in fade-in duration-150"
            onClick={() => setIsSampleExitConfirmOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="sample-exit-confirm-title"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text)] shadow-[var(--app-shadow)] p-6 space-y-4"
            >
              <div className="space-y-1.5">
                <h3
                  id="sample-exit-confirm-title"
                  className="text-base font-semibold tracking-tight text-[var(--app-text)]"
                >
                  {locale === 'en' ? 'Exit Sample Mode?' : '샘플 모드를 나가시겠어요?'}
                </h3>
                <p className="text-xs text-[var(--app-text-muted)] leading-relaxed">
                  {locale === 'en'
                    ? 'Cards and categories edited in Sample Mode are not saved and will be cleared if you leave.'
                    : '샘플에서 수정한 명함과 카테고리는 저장되지 않으며, 지금 나가면 모두 초기화됩니다.'}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsSampleExitConfirmOpen(false);
                    exitSampleToCreateAccount();
                  }}
                  className="flex-1 h-10 px-4 rounded-xl bg-[var(--app-accent)] text-[var(--app-accent-fg)] text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
                >
                  {locale === 'en' ? 'Create Account & Keep' : '계정 만들고 이어가기'}
                </button>
                <button
                  type="button"
                  onClick={resetSampleMemoryState}
                  className="h-10 px-4 rounded-xl border border-[var(--app-border)] text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  {locale === 'en' ? 'Leave' : '나가기'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* PRINT-ONLY VECTOR CONTAINER (Triggered on window.print()) */}
      {modalTargetCard && (
        <LazyErrorBoundary variant="silent" resetKey={modalTargetCard.id}>
          <Suspense fallback={null}>
            <PrintSheet
              data={modalTargetCard.data}
              config={printConfig}
              originalTheme={modalTargetCard.theme}
              card_features={modalTargetCard.card_features}
              layout_type={modalTargetCard.layout_type}
              photoUrl={
                modalTargetCard.photo_url ||
                modalTargetCard.front_image_url ||
                modalTargetCard.scannedImage
              }
              backPhotoUrl={
                modalTargetCard.back_photo_url ||
                modalTargetCard.back_image_url ||
                modalTargetCard.scannedImageBack
              }
              isPhotoCard={Boolean(
                modalTargetCard.isPhotoCard || modalTargetCard.creation_mode === 'photo'
              )}
              html_front={modalTargetCard.html_front}
              html_back={modalTargetCard.html_back}
            />
          </Suspense>
        </LazyErrorBoundary>
      )}
    </>
  );
}
