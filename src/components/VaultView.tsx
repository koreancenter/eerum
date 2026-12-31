import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { StoredCard } from '../types/card';
import {
  X,
  ArrowUpDown,
  ShieldAlert,
  Download,
  Trash2,
  FolderInput,
  UserPlus,
  FileSpreadsheet,
  CheckSquare,
} from 'lucide-react';
import { downloadBatchVCard, downloadCsv } from '../utils/cardExporter';

import { PhotoArchiveModal } from './PhotoArchiveModal';
import {
  VaultCardItem,
  VaultCardListRow,
  VaultCardMobileListItem,
} from './VaultCardItem';
import { CategoryManagementPanel } from './CategoryManagementPanel';
import { DuplicateMergeModal } from './DuplicateMergeModal';
import { LockedAccountView } from './LockedAccountView';
import { VaultToolbar } from './vault/VaultToolbar';
import { VaultEmptyState } from './vault/VaultEmptyState';
import {
  CATEGORIES_UPDATED_EVENT,
  DEFAULT_VAULT_CATEGORIES,
  loadVaultCategories,
  addVaultCategory,
  renameVaultCategory,
  mergeVaultCategories,
  deleteVaultCategory,
  resetVaultCategories,
} from '../utils/categories';
import { getAccountScopedKey, getAccountVaultSortKey } from '../utils/accountStorage';
import { matchesAnySearchField } from '../utils/koreanSearch';
import { detectDuplicateVaultGroups } from '../utils/duplicateDetector';
import {
  BACKUP_UPDATED_EVENT,
  getLastBackupAt,
  shouldShowBackupNudge,
  dismissBackupNudge,
} from '../utils/vaultBackup';
import {
  type VaultQuickFilter,
  type VaultSortOption,
  computeVaultQuickFilterCounts,
  matchesVaultQuickFilter,
  sortVaultCards,
} from '../utils/cardSorting';
import { useLocale } from '../hooks/useLocale';

export type { VaultSortOption };
export type VaultViewMode = 'grid' | 'list';

const VAULT_VIEW_MODE_SESSION_KEY = 'eerum_vault_view_mode';
const VAULT_CATEGORY_SESSION_PREFIX = 'eerum_vault_selected_category';
const VAULT_SORT_SESSION_PREFIX = 'eerum_vault_sort_by';

const isValidVaultSortOption = (val: string | null): val is VaultSortOption =>
  val === 'smart' ||
  val === 'frequency' ||
  val === 'newest' ||
  val === 'oldest' ||
  val === 'name' ||
  val === 'company';

const getVaultSessionKey = (prefix: string, isSampleMode: boolean): string => {
  if (isSampleMode) return `${prefix}_sample`;
  return getAccountScopedKey(prefix) || prefix;
};

interface IWindowSpeechRecognition extends Window {
  SpeechRecognition?: any;
  webkitSpeechRecognition?: any;
}

const getSpeechRecognitionClass = () => {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as IWindowSpeechRecognition;
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
};

interface VaultViewProps {
  cards: StoredCard[];
  onSelectCard: (card: StoredCard) => void;
  onEditCard: (card: StoredCard) => void;
  onDeleteCard: (cardId: string) => void;
  onExportCard: (card: StoredCard) => void;
  onRecordInteraction?: (cardId: string) => void;
  onOpenScan: () => void;
  onOpenEditor: () => void;
  onOpenImportContacts?: () => void;
  onDropVCardFile?: (file: File) => void;
  onOpenSync?: () => void;
  isLocked?: boolean;
  onUnlockRequest?: () => void;
  onRenameCategory?: (oldName: string, newName: string) => void;
  onMergeCategories?: (sourceCategory: string, targetCategory: string) => void;
  onDeleteCategory?: (deletedName: string, fallbackCategory: string) => void;
  onMergeDuplicateCards?: (mergedCard: StoredCard, duplicateCardIds: string[]) => void;
  onShowToast?: (msg: string) => void;
  totalSavedCardsCount?: number;
  onOpenBackup?: (tab?: 'export' | 'restore') => void;
  isSampleMode?: boolean;
  onRequestCreateAccount?: () => void;
  externalCategories?: string[];
  onSampleAddCategory?: (name: string) => ReturnType<typeof addVaultCategory>;
  onSampleRenameCategory?: (oldName: string, newName: string) => ReturnType<typeof renameVaultCategory>;
  onSampleMergeCategories?: (
    sourceCategory: string,
    targetCategory: string
  ) => ReturnType<typeof mergeVaultCategories>;
  onSampleDeleteCategory?: (targetCategory: string) => ReturnType<typeof deleteVaultCategory>;
  onSampleResetCategories?: () => void;
  onBulkDeleteCards?: (cardIds: string[]) => void;
  onBulkMoveCategory?: (cardIds: string[], targetCategory: string) => void;
}

export const VaultView: React.FC<VaultViewProps> = ({
  cards: rawCards,
  onSelectCard,
  onEditCard,
  onDeleteCard,
  onExportCard,
  onRecordInteraction,
  onOpenScan,
  onOpenEditor,
  onOpenImportContacts,
  onDropVCardFile,
  isLocked = false,
  onUnlockRequest,
  onRenameCategory,
  onMergeCategories,
  onDeleteCategory,
  onMergeDuplicateCards,
  onShowToast,
  totalSavedCardsCount,
  onOpenBackup,
  isSampleMode = false,
  onRequestCreateAccount,
  externalCategories,
  onSampleAddCategory,
  onSampleRenameCategory,
  onSampleMergeCategories,
  onSampleDeleteCategory,
  onSampleResetCategories,
  onBulkDeleteCards,
  onBulkMoveCategory,
}) => {
  const { locale, t } = useLocale();
  // Defensive filter: strictly isolate Vault cards from personal cards (`isMyCard: true` belongs exclusively to '내 명함')
  const cards = useMemo(() => rawCards.filter((c) => !c.isMyCard), [rawCards]);
  const cardsRef = useRef<StoredCard[]>(cards);
  cardsRef.current = cards;
  const isEn = locale === 'en';
  const [isDraggingVcf, setIsDraggingVcf] = useState(false);
  const dragDepthRef = useRef(0);

  const handleVcfDragEnter = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      if (!onDropVCardFile) return;
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      e.stopPropagation();
      dragDepthRef.current += 1;
      setIsDraggingVcf(true);
    },
    [onDropVCardFile]
  );

  const handleVcfDragOver = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      if (!onDropVCardFile) return;
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'copy';
    },
    [onDropVCardFile]
  );

  const handleVcfDragLeave = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      if (!onDropVCardFile) return;
      e.preventDefault();
      e.stopPropagation();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsDraggingVcf(false);
      }
    },
    [onDropVCardFile]
  );

  const handleVcfDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      if (!onDropVCardFile) return;
      e.preventDefault();
      e.stopPropagation();
      dragDepthRef.current = 0;
      setIsDraggingVcf(false);
      const files = Array.from(e.dataTransfer?.files || []);
      if (files.length === 0) return;
      const vcfFile = files.find(
        (file) => /\.vcf$/i.test(file.name) || file.type.toLowerCase().includes('vcard')
      );
      if (!vcfFile) {
        onShowToast?.(
          isEn
            ? 'Only .vcf contact files can be dropped here.'
            : '.vcf 연락처 파일만 끌어다 놓을 수 있습니다.'
        );
        return;
      }
      onDropVCardFile(vcfFile);
    },
    [onDropVCardFile, onShowToast, isEn]
  );

  // Non-intrusive Backup Safety Nudge state (disabled in Sample Mode)
  const effectiveTotalCardsCount = totalSavedCardsCount ?? cards.length;
  const [showBackupNudge, setShowBackupNudge] = useState<boolean>(() =>
    isSampleMode ? false : shouldShowBackupNudge(effectiveTotalCardsCount)
  );
  const [lastBackupTimestamp, setLastBackupTimestamp] = useState<number | null>(() =>
    isSampleMode ? null : getLastBackupAt()
  );

  useEffect(() => {
    if (isSampleMode) {
      setShowBackupNudge(false);
      return;
    }
    const syncBackupNudge = () => {
      setLastBackupTimestamp(getLastBackupAt());
      setShowBackupNudge(shouldShowBackupNudge(effectiveTotalCardsCount));
    };
    syncBackupNudge();
    window.addEventListener(BACKUP_UPDATED_EVENT, syncBackupNudge);
    return () => window.removeEventListener(BACKUP_UPDATED_EVENT, syncBackupNudge);
  }, [effectiveTotalCardsCount, isSampleMode]);

  // Duplicate contact detection (Vault-only, normalized phone/email — active in sample mode too)
  const duplicateGroups = useMemo(
    () => detectDuplicateVaultGroups(cards),
    [cards]
  );
  const [isDuplicateModalOpen, setIsDuplicateModalOpen] = useState<boolean>(false);

  const buildSampleCategories = useCallback((sourceCards: StoredCard[]) => {
    const merged = new Set<string>(DEFAULT_VAULT_CATEGORIES);
    for (const c of sourceCards) {
      if (c.category && c.category.trim()) {
        merged.add(c.category.trim());
      }
    }
    return Array.from(merged);
  }, []);

  // Dynamic categories persisted per account (purely in-memory in sample mode)
  const [categories, setCategories] = useState<string[]>(() =>
    isSampleMode
      ? externalCategories && externalCategories.length > 0
        ? externalCategories
        : buildSampleCategories(cards)
      : loadVaultCategories(cards)
  );
  const [selectedCategory, setSelectedCategory] = useState<string>(() => {
    if (isSampleMode || typeof window === 'undefined') return '전체';
    try {
      const saved = sessionStorage.getItem(
        getVaultSessionKey(VAULT_CATEGORY_SESSION_PREFIX, false)
      );
      if (saved && (saved === '전체' || categories.includes(saved))) {
        return saved;
      }
    } catch {
      // Ignore sessionStorage errors
    }
    return '전체';
  });
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [quickFilter, setQuickFilter] = useState<VaultQuickFilter>('all');
  const [viewMode, setViewMode] = useState<VaultViewMode>(() => {
    if (isSampleMode || typeof window === 'undefined') return 'grid';
    try {
      const saved = sessionStorage.getItem(VAULT_VIEW_MODE_SESSION_KEY);
      if (saved === 'list') return 'list';
      if (saved === 'grid' || saved === 'cards') return 'grid';
    } catch {
      // Ignore sessionStorage errors
    }
    return 'grid';
  });
  const [photoArchiveCardId, setPhotoArchiveCardId] = useState<string | null>(null);

  // Sorting state persisted in sessionStorage/localStorage only outside sample mode
  const [sortBy, setSortBy] = useState<VaultSortOption>(() => {
    if (!isSampleMode && typeof window !== 'undefined') {
      try {
        const sessionSaved = sessionStorage.getItem(
          getVaultSessionKey(VAULT_SORT_SESSION_PREFIX, false)
        );
        if (isValidVaultSortOption(sessionSaved)) {
          return sessionSaved;
        }
      } catch {
        // Ignore sessionStorage errors
      }
      const sortKey = getAccountVaultSortKey();
      const saved = sortKey ? localStorage.getItem(sortKey) : null;
      if (isValidVaultSortOption(saved)) {
        return saved;
      }
    }
    return 'smart';
  });

  useEffect(() => {
    if (isSampleMode || typeof window === 'undefined') return;
    try {
      sessionStorage.setItem(VAULT_VIEW_MODE_SESSION_KEY, viewMode);
    } catch {
      // Ignore sessionStorage errors
    }
  }, [viewMode, isSampleMode]);

  useEffect(() => {
    if (isSampleMode || typeof window === 'undefined') return;
    try {
      sessionStorage.setItem(
        getVaultSessionKey(VAULT_CATEGORY_SESSION_PREFIX, false),
        selectedCategory
      );
    } catch {
      // Ignore sessionStorage errors
    }
  }, [selectedCategory, isSampleMode]);

  useEffect(() => {
    if (isSampleMode || typeof window === 'undefined') return;
    try {
      sessionStorage.setItem(
        getVaultSessionKey(VAULT_SORT_SESSION_PREFIX, false),
        sortBy
      );
    } catch {
      // Ignore sessionStorage errors
    }
    const sortKey = getAccountVaultSortKey();
    if (sortKey) {
      localStorage.setItem(sortKey, sortBy);
    }
  }, [sortBy, isSampleMode]);

  // Web Speech API Voice Search States
  const [isListening, setIsListening] = useState<boolean>(false);
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const [localToast, setLocalToast] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Inline `+` Add Category Input State inside the horizontal category scroll bar
  const [isInlineAdding, setIsInlineAdding] = useState<boolean>(false);
  const [inlineCategoryName, setInlineCategoryName] = useState<string>('');
  const [inlineAddError, setInlineAddError] = useState<string | null>(null);
  const categoryScrollRef = useRef<HTMLDivElement>(null);
  const inlineInputRef = useRef<HTMLInputElement>(null);

  // Category Management Panel State
  const [isCategoryPanelOpen, setIsCategoryPanelOpen] = useState<boolean>(false);
  const [focusAddInPanel, setFocusAddInPanel] = useState<boolean>(false);

  // Multi-Select Bulk Action State (minimal: hidden unless user toggles selection mode)
  const [isSelectionMode, setIsSelectionMode] = useState<boolean>(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmBulkDelete, setConfirmBulkDelete] = useState<boolean>(false);
  const [isBulkMoveOpen, setIsBulkMoveOpen] = useState<boolean>(false);
  const bulkMoveRef = useRef<HTMLDivElement>(null);

  // Prune removed card IDs whenever vault cards change
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const validIds = new Set(cards.map((c) => c.id));
      let changed = false;
      const next = new Set<string>();
      prev.forEach((id) => {
        if (validIds.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [cards]);

  // Reset inline confirm & popover when selection changes or selection mode closes
  useEffect(() => {
    if (!isSelectionMode || selectedIds.size === 0) {
      setConfirmBulkDelete(false);
      setIsBulkMoveOpen(false);
    }
  }, [isSelectionMode, selectedIds.size]);

  // Close bulk move popover on outside click
  useEffect(() => {
    if (!isBulkMoveOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (bulkMoveRef.current && !bulkMoveRef.current.contains(e.target as Node)) {
        setIsBulkMoveOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isBulkMoveOpen]);

  const handleExitSelectionMode = useCallback(() => {
    setIsSelectionMode(false);
    setSelectedIds(new Set());
    setConfirmBulkDelete(false);
    setIsBulkMoveOpen(false);
  }, []);

  const handleToggleSelectionMode = useCallback(() => {
    setIsSelectionMode((prev) => {
      if (prev) {
        setSelectedIds(new Set());
        setConfirmBulkDelete(false);
        setIsBulkMoveOpen(false);
        return false;
      }
      return true;
    });
  }, []);

  const handleToggleSelectCard = useCallback((cardId: string) => {
    setConfirmBulkDelete(false);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(cardId)) {
        next.delete(cardId);
      } else {
        next.add(cardId);
      }
      return next;
    });
  }, []);

  // Sync dynamic categories from storage and card changes (ephemeral in sample mode)
  useEffect(() => {
    if (isSampleMode) {
      setCategories(
        externalCategories && externalCategories.length > 0
          ? externalCategories
          : buildSampleCategories(cardsRef.current)
      );
      return;
    }
    const syncCategories = () => {
      setCategories(loadVaultCategories(cardsRef.current));
    };
    syncCategories();
    window.addEventListener(CATEGORIES_UPDATED_EVENT, syncCategories);
    return () => window.removeEventListener(CATEGORIES_UPDATED_EVENT, syncCategories);
  }, [cards, isSampleMode, externalCategories, buildSampleCategories]);

  // Ensure selectedCategory falls back to '전체' if removed externally
  useEffect(() => {
    if (selectedCategory !== '전체' && !categories.includes(selectedCategory)) {
      setSelectedCategory('전체');
    }
  }, [selectedCategory, categories]);

  // Keep latest prop callbacks in a ref so memoized item handlers maintain permanently stable identities
  const latestHandlersRef = useRef({
    onSelectCard,
    onEditCard,
    onDeleteCard,
    onExportCard,
    onRecordInteraction,
  });
  latestHandlersRef.current = {
    onSelectCard,
    onEditCard,
    onDeleteCard,
    onExportCard,
    onRecordInteraction,
  };

  const handleSelectCard = useCallback((card: StoredCard) => {
    latestHandlersRef.current.onSelectCard(card);
  }, []);

  const handleEditCard = useCallback((card: StoredCard) => {
    latestHandlersRef.current.onEditCard(card);
  }, []);

  const handleDeleteCard = useCallback((cardId: string) => {
    latestHandlersRef.current.onDeleteCard(cardId);
  }, []);

  const handleExportCard = useCallback((card: StoredCard) => {
    latestHandlersRef.current.onExportCard(card);
  }, []);

  const handleRecordInteraction = useCallback((cardId: string) => {
    latestHandlersRef.current.onRecordInteraction?.(cardId);
  }, []);

  const handleOpenPhotoArchive = useCallback((card: StoredCard) => {
    latestHandlersRef.current.onRecordInteraction?.(card.id);
    setPhotoArchiveCardId(card.id);
  }, []);

  const handleClosePhotoArchive = useCallback(() => {
    setPhotoArchiveCardId(null);
  }, []);

  const handleClearSearch = useCallback(() => {
    setSearchQuery('');
  }, []);

  // Graceful Toast notification (invokes parent prop and displays local fallback alert)
  const triggerToast = useCallback(
    (msg: string) => {
      if (onShowToast) {
        onShowToast(msg);
      }
      setLocalToast(msg);
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setLocalToast(null);
      }, 2800);
    },
    [onShowToast]
  );

  // Web Speech API lifecycle & unmount cleanup
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {}
        recognitionRef.current = null;
      }
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const stopVoiceSearch = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
    }
    setIsListening(false);
    setVoiceFeedback(null);
  }, []);

  const toggleVoiceSearch = useCallback(() => {
    const SpeechRecognitionClass = getSpeechRecognitionClass();

    if (!SpeechRecognitionClass) {
      triggerToast(t.vault.voiceUnsupported);
      return;
    }

    if (isListening) {
      stopVoiceSearch();
      return;
    }

    try {
      const recognition = new SpeechRecognitionClass();
      const selectedLang: string = locale === 'en' ? 'en-US' : 'ko-KR';
      recognition.lang = selectedLang;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      recognition.onstart = () => {
        setIsListening(true);
        setVoiceFeedback(t.vault.voiceListening);
      };

      recognition.onresult = (event: any) => {
        let finalTranscript = '';
        let interimTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const item = event.results[i];
          if (item.isFinal) {
            finalTranscript += item[0]?.transcript || '';
          } else {
            interimTranscript += item[0]?.transcript || '';
          }
        }

        const activeText = (finalTranscript || interimTranscript).trim();
        if (activeText) {
          // Automatically populate search state (`searchQuery`) upon `onresult` event to filter the card list instantaneously
          setSearchQuery(activeText);
          setVoiceFeedback(t.vault.voiceRecognized(activeText));
        }
      };

      recognition.onerror = (event: any) => {
        console.warn('Voice search error:', event.error);
        setIsListening(false);
        setVoiceFeedback(null);

        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          triggerToast(t.vault.voiceMicDenied);
        } else if (event.error === 'no-speech') {
          triggerToast(t.vault.voiceNoSpeech);
        } else if (event.error === 'network') {
          triggerToast(t.vault.voiceNetworkError);
        } else if (event.error !== 'aborted') {
          triggerToast(t.vault.voiceGenericError(String(event.error)));
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        setTimeout(() => {
          setVoiceFeedback(null);
        }, 1200);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      console.error('Failed to start voice search:', err);
      setIsListening(false);
      setVoiceFeedback(null);
      triggerToast(t.vault.voiceStartFailed);
    }
  }, [isListening, locale, stopVoiceSearch, t.vault, triggerToast]);

  const photoArchiveCard = useMemo(
    () => (photoArchiveCardId ? cards.find((c) => c.id === photoArchiveCardId) || null : null),
    [cards, photoArchiveCardId]
  );

  const filterCategories = useMemo(
    () => ['전체', ...categories],
    [categories]
  );

  // Single-pass memoized category counts
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { 전체: cards.length };
    for (const cat of categories) {
      counts[cat] = 0;
    }
    for (let i = 0; i < cards.length; i++) {
      const cat = cards[i].category;
      if (cat) {
        counts[cat] = (counts[cat] || 0) + 1;
      }
    }
    return counts;
  }, [cards, categories]);

  const quickFilterCounts = useMemo(() => computeVaultQuickFilterCounts(cards), [cards]);

  // Multi-field Korean choseong search + category filter + quick cleanup filter
  const filteredCards = useMemo(() => {
    const q = searchQuery.trim();
    const isAllCategories = selectedCategory === '전체';

    if (isAllCategories && !q && quickFilter === 'all') {
      return cards;
    }

    return cards.filter((c) => {
      if (!isAllCategories && c.category !== selectedCategory) {
        return false;
      }
      if (!matchesVaultQuickFilter(c, quickFilter)) {
        return false;
      }
      if (!q) {
        return true;
      }

      const d = c.data;
      return matchesAnySearchField(
        [
          d.name,
          d.nameKr,
          d.nameEn,
          d.details?.en_name,
          c.details?.en_name,
          d.organization,
          d.organizationKr,
          d.subOrg,
          d.details?.sub_org,
          c.details?.sub_org,
          d.title,
          d.titleKr,
          d.phone,
          d.phoneRaw,
          d.email,
          c.category,
          c.notes,
          c.memo,
          c.metAt,
          c.metLocation,
        ],
        q,
        [d.phone, d.phoneRaw]
      );
    });
  }, [cards, selectedCategory, searchQuery, quickFilter]);

  // Automated sorting by interaction frequency, creation date, name, or company
  const sortedCards = useMemo(
    () => sortVaultCards(filteredCards, sortBy),
    [filteredCards, sortBy]
  );

  // Inline `+` Pill Add Category Handlers
  const handleStartInlineAdd = useCallback(() => {
    setInlineAddError(null);
    setInlineCategoryName('');
    setIsInlineAdding(true);
    window.setTimeout(() => {
      if (categoryScrollRef.current) {
        categoryScrollRef.current.scrollTo({
          left: categoryScrollRef.current.scrollWidth,
          behavior: 'smooth',
        });
      }
      inlineInputRef.current?.focus();
    }, 40);
  }, []);

  const handleCancelInlineAdd = useCallback(() => {
    setIsInlineAdding(false);
    setInlineCategoryName('');
    setInlineAddError(null);
  }, []);

  const handleCommitInlineAdd = useCallback(
    (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      if (isSampleMode) {
        if (onSampleAddCategory) {
          const res = onSampleAddCategory(inlineCategoryName);
          if (!res.ok || !res.added) {
            setInlineAddError(res.error || t.vault.categoryAddFailed);
            return;
          }
          setCategories(res.categories);
          setSelectedCategory(res.added);
        } else {
          const trimmed = inlineCategoryName.trim();
          if (!trimmed || trimmed === '전체') {
            setInlineAddError(t.vault.categoryAddFailed);
            return;
          }
          if (!categories.includes(trimmed)) {
            setCategories((prev) => [...prev, trimmed]);
          }
          setSelectedCategory(trimmed);
        }
        setIsInlineAdding(false);
        setInlineCategoryName('');
        setInlineAddError(null);
        return;
      }
      const res = addVaultCategory(inlineCategoryName, cardsRef.current);
      if (!res.ok || !res.added) {
        setInlineAddError(res.error || t.vault.categoryAddFailed);
        return;
      }
      setCategories(res.categories);
      setSelectedCategory(res.added);
      setIsInlineAdding(false);
      setInlineCategoryName('');
      setInlineAddError(null);
    },
    [inlineCategoryName, isSampleMode, onSampleAddCategory, categories, t.vault.categoryAddFailed]
  );

  // Category Management Panel Callbacks
  const openCategoryPanel = useCallback((focusAdd = false) => {
    setIsInlineAdding(false);
    setInlineAddError(null);
    setFocusAddInPanel(focusAdd);
    setIsCategoryPanelOpen(true);
  }, []);

  const closeCategoryPanel = useCallback(() => {
    setIsCategoryPanelOpen(false);
    setFocusAddInPanel(false);
  }, []);

  useEffect(() => {
    const handleSubOverlayBack = (e: Event) => {
      if (photoArchiveCardId) {
        e.preventDefault();
        setPhotoArchiveCardId(null);
        return;
      }
      if (isCategoryPanelOpen) {
        e.preventDefault();
        closeCategoryPanel();
        return;
      }
      if (isDuplicateModalOpen) {
        e.preventDefault();
        setIsDuplicateModalOpen(false);
        return;
      }
      if (isInlineAdding) {
        e.preventDefault();
        handleCancelInlineAdd();
        return;
      }
      if (isSelectionMode) {
        e.preventDefault();
        handleExitSelectionMode();
      }
    };
    window.addEventListener('eerum:close-top-suboverlay', handleSubOverlayBack);
    return () => window.removeEventListener('eerum:close-top-suboverlay', handleSubOverlayBack);
  }, [
    photoArchiveCardId,
    isCategoryPanelOpen,
    isDuplicateModalOpen,
    isInlineAdding,
    isSelectionMode,
    closeCategoryPanel,
    handleCancelInlineAdd,
    handleExitSelectionMode,
  ]);

  useEffect(() => {
    if (!isSelectionMode) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isBulkMoveOpen) {
          setIsBulkMoveOpen(false);
        } else if (confirmBulkDelete) {
          setConfirmBulkDelete(false);
        } else {
          handleExitSelectionMode();
        }
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isSelectionMode, isBulkMoveOpen, confirmBulkDelete, handleExitSelectionMode]);

  const handlePanelAddCategory = useCallback(
    (rawName: string) => {
      if (isSampleMode) {
        if (onSampleAddCategory) {
          const res = onSampleAddCategory(rawName);
          if (res.ok && res.added) {
            setCategories(res.categories);
            setSelectedCategory(res.added);
          }
          return res;
        }
        return { ok: false, categories, error: t.vault.categoryAddFailed };
      }
      const res = addVaultCategory(rawName, cardsRef.current);
      if (res.ok && res.added) {
        setCategories(res.categories);
        setSelectedCategory(res.added);
      }
      return res;
    },
    [isSampleMode, onSampleAddCategory, categories, t.vault.categoryAddFailed]
  );

  const handlePanelRenameCategory = useCallback(
    (oldName: string, newName: string) => {
      if (isSampleMode) {
        if (onSampleRenameCategory) {
          const res = onSampleRenameCategory(oldName, newName);
          if (res.ok && res.renamed) {
            setCategories(res.categories);
            if (selectedCategory === oldName) {
              setSelectedCategory(res.renamed);
            }
          }
          return res;
        }
        return { ok: false, categories, error: t.vault.sampleEditBlocked };
      }
      const snapshot = cardsRef.current;
      const trimmed = newName.trim();
      const preCheck = renameVaultCategory(oldName, trimmed, snapshot);
      if (!preCheck.ok || !preCheck.renamed) {
        return preCheck;
      }

      const renamed = preCheck.renamed;
      cardsRef.current = snapshot.map((c) =>
        c.category === oldName ? { ...c, category: renamed } : c
      );
      setCategories(preCheck.categories);

      if (selectedCategory === oldName) {
        setSelectedCategory(renamed);
      }
      onRenameCategory?.(oldName, renamed);
      return preCheck;
    },
    [selectedCategory, onRenameCategory, isSampleMode, onSampleRenameCategory, categories, t.vault.sampleEditBlocked]
  );

  const handlePanelMergeCategories = useCallback(
    (sourceCategory: string, targetCategory: string) => {
      if (isSampleMode) {
        if (onSampleMergeCategories) {
          const res = onSampleMergeCategories(sourceCategory, targetCategory);
          if (res.ok && res.target) {
            setCategories(res.categories);
            if (selectedCategory === sourceCategory) {
              setSelectedCategory(res.target);
            }
          }
          return res;
        }
        return { ok: false, categories, movedCount: 0, error: t.vault.sampleEditBlocked };
      }
      const snapshot = cardsRef.current;
      const res = mergeVaultCategories(sourceCategory, targetCategory, snapshot);
      if (!res.ok || !res.target) {
        return res;
      }

      const resolvedTarget = res.target;
      cardsRef.current = snapshot.map((c) =>
        c.category === sourceCategory ? { ...c, category: resolvedTarget } : c
      );
      setCategories(res.categories);

      if (selectedCategory === sourceCategory) {
        setSelectedCategory(resolvedTarget);
      }
      onMergeCategories?.(sourceCategory, resolvedTarget);
      return res;
    },
    [selectedCategory, onMergeCategories, isSampleMode, onSampleMergeCategories, categories, t.vault.sampleEditBlocked]
  );

  const handlePanelDeleteCategory = useCallback(
    (targetCategory: string) => {
      if (isSampleMode) {
        if (onSampleDeleteCategory) {
          const res = onSampleDeleteCategory(targetCategory);
          if (res.ok) {
            setCategories(res.categories);
            if (selectedCategory === targetCategory) {
              setSelectedCategory(res.movedCount > 0 ? res.fallback : '전체');
            }
          }
          return res;
        }
        return { ok: false, categories, movedCount: 0, fallback: '기타', error: t.vault.sampleEditBlocked };
      }
      const snapshot = cardsRef.current;
      const res = deleteVaultCategory(targetCategory, snapshot);
      if (!res.ok) {
        return res;
      }

      cardsRef.current = snapshot.map((c) =>
        c.category === targetCategory ? { ...c, category: res.fallback } : c
      );
      setCategories(res.categories);

      if (selectedCategory === targetCategory) {
        setSelectedCategory(res.movedCount > 0 ? res.fallback : '전체');
      }
      onDeleteCategory?.(targetCategory, res.fallback);
      return res;
    },
    [selectedCategory, onDeleteCategory, isSampleMode, onSampleDeleteCategory, categories, t.vault.sampleEditBlocked]
  );

  const handlePanelResetCategories = useCallback(() => {
    if (isSampleMode) {
      onSampleResetCategories?.();
      setSelectedCategory('전체');
      return;
    }
    resetVaultCategories();
    setCategories(loadVaultCategories(cardsRef.current));
  }, [isSampleMode, onSampleResetCategories]);

  if (isLocked) {
    return <LockedAccountView onUnlock={onUnlockRequest} />;
  }

  const vcfDropOverlay = isDraggingVcf ? (
    <div
      className="fixed inset-4 z-40 rounded-3xl border-2 border-dashed border-[var(--app-accent)] bg-[var(--app-bg)]/90 backdrop-blur-sm flex items-center justify-center pointer-events-none animate-in fade-in duration-150"
      aria-live="polite"
    >
      <div className="px-6 py-4 rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] shadow-[var(--app-shadow)] text-center">
        <p className="text-sm font-semibold text-[var(--app-text)]">
          {isEn ? 'Drop .vcf file to import contacts' : '.vcf 파일을 놓아 연락처 가져오기'}
        </p>
        <p className="text-xs text-[var(--app-text-muted)] mt-1">
          {isEn ? 'Duplicate contacts are checked automatically' : '중복 연락처는 자동으로 감지합니다'}
        </p>
      </div>
    </div>
  ) : null;

  if (cards.length === 0) {
    return (
      <div
        className="w-full relative"
        onDragEnter={handleVcfDragEnter}
        onDragOver={handleVcfDragOver}
        onDragLeave={handleVcfDragLeave}
        onDrop={handleVcfDrop}
      >
        {vcfDropOverlay}
        <VaultEmptyState
          variant="onboarding"
          onOpenImportContacts={onOpenImportContacts}
          onOpenScan={onOpenScan}
          onOpenEditor={onOpenEditor}
        />
      </div>
    );
  }

  return (
    <div
      className="w-full max-w-full min-w-0 flex flex-col gap-3 sm:gap-3.5 animate-in fade-in duration-300 relative"
      onDragEnter={handleVcfDragEnter}
      onDragOver={handleVcfDragOver}
      onDragLeave={handleVcfDragLeave}
      onDrop={handleVcfDrop}
    >
      {vcfDropOverlay}
      {/* 2-Row Header Layout (Row 1: Section Title & Combined Action Bar with Search, Row 2: Category Filter Chips) */}
      <VaultToolbar
        cardsCount={cards.length}
        sortedCards={sortedCards}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
        filterCategories={filterCategories}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        onClearSearch={handleClearSearch}
        isListening={isListening}
        voiceFeedback={voiceFeedback}
        onToggleVoiceSearch={toggleVoiceSearch}
        sortBy={sortBy}
        onSortByChange={setSortBy}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        isCategoryPanelOpen={isCategoryPanelOpen}
        onOpenCategoryPanel={openCategoryPanel}
        onOpenScan={onOpenScan}
        duplicateGroupsCount={duplicateGroups.length}
        onOpenDuplicateModal={() => setIsDuplicateModalOpen(true)}
        categoryScrollRef={categoryScrollRef}
        isInlineAdding={isInlineAdding}
        inlineInputRef={inlineInputRef}
        inlineCategoryName={inlineCategoryName}
        inlineAddError={inlineAddError}
        onInlineCategoryNameChange={setInlineCategoryName}
        onClearInlineAddError={() => setInlineAddError(null)}
        onStartInlineAdd={handleStartInlineAdd}
        onCancelInlineAdd={handleCancelInlineAdd}
        onCommitInlineAdd={handleCommitInlineAdd}
        onTriggerToast={triggerToast}
        isSelectionMode={isSelectionMode}
        onToggleSelectionMode={handleToggleSelectionMode}
        quickFilter={quickFilter}
        quickFilterCounts={quickFilterCounts}
        onQuickFilterChange={setQuickFilter}
      />

      {/* Non-Intrusive Single-Line Local-First Backup Reminder */}
      {showBackupNudge && onOpenBackup && (
        <aside
          aria-label={t.vault.backupNudgeAria}
          className="w-full rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] px-3 py-2 flex items-center justify-between gap-2 animate-in fade-in duration-200"
        >
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert className="w-3.5 h-3.5 text-[var(--app-text-muted)] shrink-0" />
            <p className="text-[11.5px] font-medium text-[var(--app-text)] truncate">
              {lastBackupTimestamp
                ? t.vault.backupNudge30Days
                : t.vault.backupNudgeCards(effectiveTotalCardsCount)}
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onOpenBackup('export')}
              className="h-7 px-2.5 rounded-lg bg-[var(--app-accent)] hover:opacity-90 text-[var(--app-accent-fg)] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer active:scale-95 whitespace-nowrap"
            >
              <Download className="w-3 h-3 stroke-[2]" />
              <span>{t.vault.backupSaveBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                dismissBackupNudge();
                setShowBackupNudge(false);
              }}
              aria-label={t.vault.backupDismissAria}
              title={t.vault.backupDismissTitle}
              className="w-7 h-7 rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5 stroke-[1.75]" />
            </button>
          </div>
        </aside>
      )}

      {/* Content Rendering: Cards Grid or List Table */}
      {sortedCards.length === 0 ? (
        <VaultEmptyState
          variant="filtered"
          selectedCategory={selectedCategory}
          searchQuery={searchQuery}
          hasQuickFilter={quickFilter !== 'all'}
          onResetQuickFilter={() => setQuickFilter('all')}
          onOpenScan={onOpenScan}
        />
      ) : viewMode === 'grid' ? (
        /* ================= CARDS GALLERY VIEW (2-Column Mobile Grid, 3-Column Desktop) ================= */
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3.5 min-w-0">
          {sortedCards.map((card) => (
            <VaultCardItem
              key={card.id}
              card={card}
              searchQuery={searchQuery}
              onSelectCard={handleSelectCard}
              onEditCard={handleEditCard}
              onDeleteCard={handleDeleteCard}
              onExportCard={handleExportCard}
              onOpenPhotoArchive={handleOpenPhotoArchive}
              onRecordInteraction={handleRecordInteraction}
              isSelectionMode={isSelectionMode}
              isSelected={selectedIds.has(card.id)}
              onToggleSelect={handleToggleSelectCard}
            />
          ))}
        </div>
      ) : (
        /* ================= EDITORIAL LIST VIEW (Compact Mobile Rows + Desktop Table) ================= */
        <div className="rounded-xl sm:rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] overflow-hidden shadow-[var(--app-shadow)]">
          {/* Mobile Compact Horizontal List Items (< md) */}
          <div className="md:hidden divide-y divide-[var(--app-border)]">
            {sortedCards.map((card) => (
              <VaultCardMobileListItem
                key={card.id}
                card={card}
                onSelectCard={handleSelectCard}
                onEditCard={handleEditCard}
                onDeleteCard={handleDeleteCard}
                onExportCard={handleExportCard}
                onOpenPhotoArchive={handleOpenPhotoArchive}
                onRecordInteraction={handleRecordInteraction}
                isSelectionMode={isSelectionMode}
                isSelected={selectedIds.has(card.id)}
                onToggleSelect={handleToggleSelectCard}
              />
            ))}
          </div>

          {/* Desktop Editorial Table (md+) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--app-border)] bg-[var(--app-surface-subtle)] text-[var(--app-text-muted)] font-mono text-[10px] uppercase tracking-wider">
                  <th
                    className="py-2.5 px-3.5"
                    aria-sort={sortBy === 'name' ? 'ascending' : 'none'}
                  >
                    <button
                      type="button"
                      onClick={() => setSortBy((prev) => (prev === 'name' ? 'smart' : 'name'))}
                      className={`inline-flex items-center gap-1 cursor-pointer transition-colors hover:text-[var(--app-text)] ${
                        sortBy === 'name' ? 'text-[var(--app-text)] font-semibold' : ''
                      }`}
                      title={t.vault.table.sortByNameTitle}
                    >
                      <span>{t.vault.table.name}</span>
                      <ArrowUpDown className="w-3 h-3 stroke-[1.75]" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3.5">{t.vault.table.title}</th>
                  <th
                    className="py-2.5 px-3.5"
                    aria-sort={sortBy === 'company' ? 'ascending' : 'none'}
                  >
                    <button
                      type="button"
                      onClick={() => setSortBy((prev) => (prev === 'company' ? 'smart' : 'company'))}
                      className={`inline-flex items-center gap-1 cursor-pointer transition-colors hover:text-[var(--app-text)] ${
                        sortBy === 'company' ? 'text-[var(--app-text)] font-semibold' : ''
                      }`}
                      title={t.vault.table.sortByCompanyTitle}
                    >
                      <span>{t.vault.table.company}</span>
                      <ArrowUpDown className="w-3 h-3 stroke-[1.75]" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3.5">{t.vault.table.category}</th>
                  <th className="py-2.5 px-3.5">{t.vault.table.photo}</th>
                  <th className="py-2.5 px-3.5">{t.vault.table.contact}</th>
                  <th className="py-2.5 px-3.5 text-right">{t.vault.table.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--app-border)] text-[var(--app-text)]">
                {sortedCards.map((card) => (
                  <VaultCardListRow
                    key={card.id}
                    card={card}
                    onSelectCard={handleSelectCard}
                    onEditCard={handleEditCard}
                    onDeleteCard={handleDeleteCard}
                    onExportCard={handleExportCard}
                    onOpenPhotoArchive={handleOpenPhotoArchive}
                    onRecordInteraction={handleRecordInteraction}
                    isSelectionMode={isSelectionMode}
                    isSelected={selectedIds.has(card.id)}
                    onToggleSelect={handleToggleSelectCard}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Photo Archive Lightbox Modal */}
      <PhotoArchiveModal
        isOpen={Boolean(photoArchiveCard)}
        card={photoArchiveCard}
        onClose={handleClosePhotoArchive}
      />

      {/* Slide-Over Category Management Panel (Rename, Merge, Add, Delete, Reset) */}
      <CategoryManagementPanel
        isOpen={isCategoryPanelOpen}
        onClose={closeCategoryPanel}
        categories={categories}
        categoryCounts={categoryCounts}
        totalCardCount={cards.length}
        focusAddOnOpen={focusAddInPanel}
        onAddCategory={handlePanelAddCategory}
        onRenameCategory={handlePanelRenameCategory}
        onMergeCategories={handlePanelMergeCategories}
        onDeleteCategory={handlePanelDeleteCategory}
        onResetCategories={handlePanelResetCategories}
      />

      {/* Side-by-Side Duplicate Contact Comparison & Smart Merge Modal */}
      <DuplicateMergeModal
        isOpen={isDuplicateModalOpen}
        onClose={() => setIsDuplicateModalOpen(false)}
        duplicateGroups={duplicateGroups}
        onMergeGroup={(mergedCard, duplicateCardIds) => {
          onMergeDuplicateCards?.(mergedCard, duplicateCardIds);
        }}
      />

      {/* Minimal Floating Multi-Select Action Bar (only rendered in selection mode) */}
      {isSelectionMode && (() => {
        const isEn = locale === 'en';
        const visibleIds = sortedCards.map((c) => c.id);
        const allVisibleSelected =
          visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
        const selectedCards = cards.filter((c) => selectedIds.has(c.id));
        const selectedCount = selectedCards.length;
        const hasSelection = selectedCount > 0;

        const handleToggleAllVisible = () => {
          setConfirmBulkDelete(false);
          setSelectedIds((prev) => {
            const next = new Set(prev);
            if (allVisibleSelected) {
              visibleIds.forEach((id) => next.delete(id));
            } else {
              visibleIds.forEach((id) => next.add(id));
            }
            return next;
          });
        };

        const handleBulkExportVCard = () => {
          if (!hasSelection) return;
          const count = downloadBatchVCard(selectedCards);
          if (count > 0) {
            triggerToast(
              isEn
                ? `Exported ${count} contact${count > 1 ? 's' : ''} (.vcf).`
                : `선택한 ${count}명의 연락처(.vcf)를 저장했습니다.`
            );
          }
        };

        const handleBulkExportCsv = () => {
          if (!hasSelection) return;
          const count = downloadCsv(selectedCards);
          if (count > 0) {
            triggerToast(
              isEn
                ? `Exported ${count} card${count > 1 ? 's' : ''} (.csv).`
                : `선택한 ${count}장의 명함(.csv)을 내보냈습니다.`
            );
          }
        };

        const handleMoveToCategory = (cat: string) => {
          if (!hasSelection) return;
          onBulkMoveCategory?.(
            selectedCards.map((c) => c.id),
            cat
          );
          setIsBulkMoveOpen(false);
          handleExitSelectionMode();
        };

        const handleConfirmDelete = () => {
          if (!hasSelection) return;
          onBulkDeleteCards?.(selectedCards.map((c) => c.id));
          handleExitSelectionMode();
        };

        return (
          <>
            <div className="h-16 shrink-0" aria-hidden="true" />
            <div
              role="region"
              aria-label={isEn ? 'Bulk card actions' : '명함 일괄 작업'}
              className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-2xl rounded-2xl bg-[var(--app-surface)]/95 backdrop-blur-xl border border-[var(--app-border)] shadow-2xl px-2.5 sm:px-3.5 py-2 flex items-center justify-between gap-2 animate-in fade-in slide-in-from-bottom-2 duration-200"
            >
              {/* Left: Toggle all & selected count */}
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleAllVisible}
                  className="h-8 px-2 rounded-xl text-[11px] font-medium text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <CheckSquare className="w-3.5 h-3.5 stroke-[1.9]" />
                  <span>
                    {allVisibleSelected
                      ? isEn
                        ? 'Clear'
                        : '해제'
                      : isEn
                        ? 'All'
                        : '전체'}
                  </span>
                </button>
                <span className="text-[11px] font-semibold tabular-nums text-[var(--app-text)] whitespace-nowrap">
                  {isEn ? `${selectedCount} selected` : `${selectedCount}장 선택`}
                </span>
              </div>

              {/* Right: Actions */}
              {confirmBulkDelete ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="hidden sm:inline text-[11px] font-medium text-rose-500 whitespace-nowrap mr-0.5">
                    {isEn ? 'Delete selected?' : '정말 삭제?'}
                  </span>
                  <button
                    type="button"
                    onClick={handleConfirmDelete}
                    className="h-8 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap active:scale-95 transition-all"
                  >
                    <Trash2 className="w-3.5 h-3.5 stroke-[2]" />
                    <span>{isEn ? 'Delete' : '삭제'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmBulkDelete(false)}
                    className="h-8 px-2.5 rounded-xl bg-[var(--app-surface-subtle)] hover:opacity-90 text-[var(--app-text)] text-[11px] font-medium cursor-pointer whitespace-nowrap"
                  >
                    {isEn ? 'Cancel' : '취소'}
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                  {/* Category Move Popover */}
                  {onBulkMoveCategory && (
                    <div ref={bulkMoveRef} className="relative">
                      <button
                        type="button"
                        disabled={!hasSelection}
                        onClick={() => setIsBulkMoveOpen((prev) => !prev)}
                        className="h-8 px-2 sm:px-2.5 rounded-xl text-[11px] font-medium text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                        title={isEn ? 'Move category' : '카테고리 이동'}
                      >
                        <FolderInput className="w-3.5 h-3.5 stroke-[1.8]" />
                        <span className="hidden sm:inline">{isEn ? 'Move' : '이동'}</span>
                      </button>
                      {isBulkMoveOpen && (
                        <div className="absolute bottom-full right-0 mb-2 min-w-[152px] max-h-56 overflow-y-auto rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] shadow-xl p-1 z-50 animate-in fade-in slide-in-from-bottom-1 duration-150">
                          <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                            {isEn ? 'Move to' : '이동할 카테고리'}
                          </div>
                          {categories.map((cat) => (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => handleMoveToCategory(cat)}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] cursor-pointer transition-colors truncate"
                            >
                              {cat}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Selected vCard Export */}
                  <button
                    type="button"
                    disabled={!hasSelection}
                    onClick={handleBulkExportVCard}
                    className="h-8 px-2 sm:px-2.5 rounded-xl text-[11px] font-medium text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                    title={isEn ? 'Export vCard (.vcf)' : '연락처 내보내기 (.vcf)'}
                  >
                    <UserPlus className="w-3.5 h-3.5 stroke-[1.8]" />
                    <span className="hidden sm:inline">vCard</span>
                  </button>

                  {/* Selected CSV Export */}
                  <button
                    type="button"
                    disabled={!hasSelection}
                    onClick={handleBulkExportCsv}
                    className="h-8 px-2 sm:px-2.5 rounded-xl text-[11px] font-medium text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                    title={isEn ? 'Export Excel CSV (.csv)' : '엑셀·CSV 내보내기 (.csv)'}
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 stroke-[1.8]" />
                    <span className="hidden sm:inline">CSV</span>
                  </button>

                  {/* Delete */}
                  {onBulkDeleteCards && (
                    <button
                      type="button"
                      disabled={!hasSelection}
                      onClick={() => setConfirmBulkDelete(true)}
                      className="h-8 px-2 sm:px-2.5 rounded-xl text-[11px] font-medium text-rose-500 hover:bg-rose-500/10 disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                      title={isEn ? 'Delete selected' : '선택 삭제'}
                    >
                      <Trash2 className="w-3.5 h-3.5 stroke-[1.8]" />
                      <span className="hidden sm:inline">{isEn ? 'Delete' : '삭제'}</span>
                    </button>
                  )}

                  {/* Done / Exit */}
                  <button
                    type="button"
                    onClick={handleExitSelectionMode}
                    className="h-8 px-2.5 sm:px-3 rounded-xl bg-[var(--app-accent)] hover:opacity-90 text-[var(--app-accent-fg)] text-[11px] font-semibold cursor-pointer whitespace-nowrap active:scale-95 transition-all ml-0.5"
                  >
                    {isEn ? 'Done' : '완료'}
                  </button>
                </div>
              )}
            </div>
          </>
        );
      })()}

      {/* Web Speech Voice Search & Mic Permission Toast Notification */}
      {localToast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text)] text-xs font-medium shadow-[var(--app-shadow)] backdrop-blur-xl animate-in fade-in slide-in-from-bottom-2 duration-200 flex items-center gap-2 pointer-events-none ${
            isSelectionMode ? 'bottom-20' : 'bottom-6'
          }`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0 animate-ping" />
          <span>{localToast}</span>
        </div>
      )}
    </div>
  );
};
