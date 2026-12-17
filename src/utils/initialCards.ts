import { StoredCard } from '../types/card';
import { CARD_DATA } from '../constants/masterCardData';
export { SAMPLE_MY_CARDS, SAMPLE_VAULT_CARDS } from '../constants/sampleCards';
import {
  isEncryptedEnvelope,
  getActiveSessionKey,
  getActiveSessionPin,
  clearActiveSessionKey,
} from './vaultSession';
import { isPinSet, getSessionLocked } from './pinLock';
import { sanitizeExternalUrl, sanitizeSafeImageSrc } from './sanitizeUrl';
import { generateOwnerKey } from './ownerKey';
import {
  clearCardThemePreferences,
  resolveCardsWithStoredThemes,
} from './cardThemeStorage';
import {
  LOCAL_ACCOUNTS_KEY,
  LEGACY_MIGRATED_FLAG_KEY,
  readStoredAccountsList,
  resolveAccountId,
  getAccountCardsKey,
  clearAllAccountScopedStorage,
  setActiveAccountSessionId,
} from './accountStorage';

export const LEGACY_CARDS_STORAGE_KEYS = [
  'my_cards',
  'user_cards',
  'koreancenter_stored_cards_v2',
  'saved_cards',
] as const;

// In-memory decrypted cards cache scoped per signed-in accountId
let memoryDecryptedCards: StoredCard[] | null = null;
let memoryDecryptedAccountId: string | null = null;

/**
 * Immediately wipes decrypted cards and session cryptographic keys from runtime memory.
 */
export function clearMemoryDecryptedCards(): void {
  memoryDecryptedCards = null;
  memoryDecryptedAccountId = null;
  clearActiveSessionKey();
}

const LEGACY_BACK_TITLES = new Set(['고구마 AI 스튜디오', 'GOGUMA AI STUDIO']);
const LEGACY_BACK_SUBTITLES = new Set(['GOGUMA AI STUDIO', 'AI EXPERT GROUP']);
const LEGACY_HQ_ADDRESS = 'Gangnam-gu, Seoul, Republic of Korea';

function isLegacyCheongdamAddress(addr: string): boolean {
  return (
    addr.includes('77 Cheongdam-ro') &&
    (addr.includes('06015') || addr.includes('Republic of Korea'))
  );
}

function enrichCard(c: StoredCard): StoredCard {
  const rawData = c.data;
  const primaryName = (rawData?.name || rawData?.nameKr || '').trim();
  const rawNameKr = (rawData?.nameKr || '').trim();
  const rawNameEn = (rawData?.nameEn || rawData?.details?.en_name || c.details?.en_name || '').trim();
  const cleanNameKr =
    rawNameKr && rawNameKr.toLowerCase() !== primaryName.toLowerCase() ? rawNameKr : '';
  const cleanNameEn =
    rawNameEn && rawNameEn.toLowerCase() !== primaryName.toLowerCase() ? rawNameEn : '';

  const rawOrg = (rawData?.organization || '').trim();
  const rawOrgKr = (rawData?.organizationKr || '').trim();
  const cleanOrg =
    rawOrg && rawOrgKr && rawOrg.toLowerCase() === rawOrgKr.toLowerCase()
      ? ''
      : (rawData?.organization || '');

  const rawTitle = (rawData?.title || '').trim();
  const rawTitleKr = (rawData?.titleKr || '').trim();
  const cleanTitle =
    rawTitle && rawTitleKr && rawTitle.toLowerCase() === rawTitleKr.toLowerCase()
      ? ''
      : (rawData?.title || '');

  const cleanSubOrg = (rawData?.subOrg || rawData?.details?.sub_org || c.details?.sub_org || '').trim();
  const cleanAddressKr = (rawData?.addressKr || rawData?.details?.address || c.details?.address || '').trim();

  const rawAddressEn = (
    rawData?.address_en ||
    rawData?.details?.address_en ||
    c.details?.address_en ||
    rawData?.addressEn ||
    (rawData?.addressLines && rawData.addressLines.length > 0 ? rawData.addressLines.join(', ') : '')
  ).trim();
  const cleanAddressEn =
    !rawAddressEn ||
    isLegacyCheongdamAddress(rawAddressEn) ||
    (cleanAddressKr && rawAddressEn.toLowerCase() === cleanAddressKr.toLowerCase())
      ? ''
      : rawAddressEn;
  const cleanAddressLines = cleanAddressEn
    ? rawData?.addressLines &&
      rawData.addressLines.length > 0 &&
      rawData.addressLines.join(', ').trim() === cleanAddressEn
      ? rawData.addressLines
      : [cleanAddressEn]
    : [];

  const rawBackTitle = (rawData?.backTitle || '').trim();
  const cleanBackTitle = LEGACY_BACK_TITLES.has(rawBackTitle) ? '' : rawBackTitle;

  const rawBackSubtitle = (rawData?.backSubtitle || '').trim();
  const cleanBackSubtitle = LEGACY_BACK_SUBTITLES.has(rawBackSubtitle) ? '' : rawBackSubtitle;

  const rawBackTagline = (rawData?.backTagline || rawData?.details?.slogan || c.details?.slogan || '').trim();
  const cleanSlogan = LEGACY_BACK_SUBTITLES.has(rawBackTagline) ? '' : rawBackTagline;

  const rawBackHqAddress = (rawData?.backHqAddress || '').trim();
  const cleanBackHqAddress = rawBackHqAddress === LEGACY_HQ_ADDRESS ? '' : rawBackHqAddress;

  const showAddress =
    rawData?.details?.show_address ??
    c.details?.show_address ??
    c.card_features?.show_address ??
    true;
  const showEnName =
    rawData?.details?.show_en_name ??
    c.details?.show_en_name ??
    c.card_features?.show_en_name ??
    true;

  const canonicalDetails = {
    en_name: cleanNameEn,
    sub_org: cleanSubOrg,
    address: cleanAddressKr,
    address_en: cleanAddressEn,
    slogan: cleanSlogan,
    show_address: showAddress,
    show_en_name: showEnName,
  };

  const resolvedOwnerKey = c.isMyCard
    ? (c.ownerKey || c.owner_key || generateOwnerKey())
    : undefined;

  const resolvedMemo = (c.memo ?? c.notes ?? '').trim();
  const resolvedMetAt = c.metAt ? c.metAt.trim() : undefined;
  const resolvedMetLocation = c.metLocation ? c.metLocation.trim() : undefined;
  const resolvedInteractionCount =
    typeof c.interactionCount === 'number' && Number.isFinite(c.interactionCount) && c.interactionCount > 0
      ? Math.floor(c.interactionCount)
      : undefined;
  const resolvedLastInteractedAt =
    typeof c.lastInteractedAt === 'string' && c.lastInteractedAt.trim()
      ? c.lastInteractedAt.trim()
      : undefined;

  const safePhotoUrl = c.photo_url ? sanitizeSafeImageSrc(c.photo_url, { allowSvgDataUri: true }) : undefined;
  const safeBackPhotoUrl = c.back_photo_url ? sanitizeSafeImageSrc(c.back_photo_url, { allowSvgDataUri: true }) : undefined;
  const safeFrontImageUrl = c.front_image_url ? sanitizeSafeImageSrc(c.front_image_url, { allowSvgDataUri: true }) : undefined;
  const safeBackImageUrl = c.back_image_url ? sanitizeSafeImageSrc(c.back_image_url, { allowSvgDataUri: true }) : undefined;
  const safeScannedImage = c.scannedImage ? sanitizeSafeImageSrc(c.scannedImage, { allowSvgDataUri: true }) : undefined;
  const safeScannedImageBack = c.scannedImageBack ? sanitizeSafeImageSrc(c.scannedImageBack, { allowSvgDataUri: true }) : undefined;
  const safeCardFeatures = c.card_features
    ? {
        ...c.card_features,
        custom_bg_image: c.card_features.custom_bg_image
          ? sanitizeSafeImageSrc(c.card_features.custom_bg_image, { allowSvgDataUri: true })
          : undefined,
        custom_logo: c.card_features.custom_logo
          ? sanitizeSafeImageSrc(c.card_features.custom_logo, { allowSvgDataUri: true })
          : undefined,
      }
    : undefined;

  const enriched: StoredCard = {
    ...c,
    isMyCard: Boolean(c.isMyCard),
    isDefault: c.isMyCard ? Boolean(c.isDefault) : false,
    ownerKey: resolvedOwnerKey,
    owner_key: resolvedOwnerKey,
    slug: c.isMyCard ? c.slug : undefined,
    customDomain: c.isMyCard ? c.customDomain : undefined,
    photo_url: safePhotoUrl || undefined,
    back_photo_url: safeBackPhotoUrl || undefined,
    front_image_url: safeFrontImageUrl || undefined,
    back_image_url: safeBackImageUrl || undefined,
    scannedImage: safeScannedImage || undefined,
    scannedImageBack: safeScannedImageBack || undefined,
    card_features: safeCardFeatures,
    interactionCount: resolvedInteractionCount,
    lastInteractedAt: resolvedLastInteractedAt,
    notes: resolvedMemo || undefined,
    memo: resolvedMemo || undefined,
    metAt: resolvedMetAt || undefined,
    metLocation: resolvedMetLocation || undefined,
    details: canonicalDetails,
    data: rawData
      ? (() => {
          const rawWeb = rawData.website || '';
          const safeWeb = rawWeb ? sanitizeExternalUrl(rawWeb) : '';
          const safeDisplay =
            rawWeb && !safeWeb ? '' : (rawData.websiteDisplay || '');
          return {
            ...rawData,
            name: primaryName || rawData.name || '',
            nameEn: cleanNameEn,
            nameKr: cleanNameKr,
            organization: cleanOrg,
            subOrg: cleanSubOrg,
            title: cleanTitle,
            addressKr: cleanAddressKr,
            address_en: cleanAddressEn,
            addressEn: cleanAddressEn,
            addressLines: cleanAddressLines,
            backTitle: cleanBackTitle,
            backSubtitle: cleanBackSubtitle,
            backTagline: cleanSlogan,
            backHqAddress: cleanBackHqAddress,
            details: canonicalDetails,
            website: safeWeb,
            websiteDisplay: safeDisplay,
            whatsappUrl: rawData.whatsappUrl ? sanitizeExternalUrl(rawData.whatsappUrl) : '',
            linkedinUrl: rawData.linkedinUrl ? sanitizeExternalUrl(rawData.linkedinUrl) : undefined,
            googleMapsUrl: rawData.googleMapsUrl
              ? sanitizeExternalUrl(rawData.googleMapsUrl)
              : rawData.googleMapsUrl,
            naverMapsUrl: rawData.naverMapsUrl
              ? sanitizeExternalUrl(rawData.naverMapsUrl)
              : rawData.naverMapsUrl,
          };
        })()
      : c.data,
  };
  const isLegacyMasterSample =
    c.isMyCard &&
    (c.id === 'sample-card-alexander-vance' ||
      c.slug === 'vance' ||
      ((c.id === 'sample-card-goguma-master' || c.slug === 'master') &&
        (c.data?.organization === 'GOGUMA AI STUDIO' || c.data?.organizationKr === '고구마 AI 스튜디오')));

  if (isLegacyMasterSample) {
    return {
      ...enriched,
      id: 'sample-card-goguma-master',
      slug: 'master',
      ownerKey: c.ownerKey || c.owner_key || 'owner_master_sample',
      owner_key: c.ownerKey || c.owner_key || 'owner_master_sample',
      customDomain: 'eerum.goguma.app/card/master',
      category: c.category || '글로벌 네트워크',
      theme: c.theme || 'pure_white',
      data: {
        ...CARD_DATA,
        website: 'https://eerum.goguma.app/card/master',
        websiteDisplay: 'eerum.goguma.app/card/master'
      }
    };
  }

  // Auto-migrate legacy card.goguma.app domain references in saved user cards
  if (
    enriched.customDomain?.includes('card.goguma.app') ||
    enriched.data?.website?.includes('card.goguma.app') ||
    enriched.data?.websiteDisplay?.includes('card.goguma.app')
  ) {
    return {
      ...enriched,
      customDomain: enriched.customDomain?.replace(/card\.goguma\.app/g, 'eerum.goguma.app'),
      data: enriched.data
        ? {
            ...enriched.data,
            website: enriched.data.website?.replace(/card\.goguma\.app/g, 'eerum.goguma.app') || '',
            websiteDisplay: enriched.data.websiteDisplay?.replace(/card\.goguma\.app/g, 'eerum.goguma.app') || '',
          }
        : enriched.data,
    };
  }

  return enriched;
}

/**
 * Enforces strict wallet invariants across personal cards (`isMyCard: true`) and Vault cards (`isMyCard: false`):
 * 1. Normalizes dual schema fields (`details`, `address_en`/`addressEn`, `name`/`nameEn`/`nameKr`) and strips legacy placeholders once.
 * 2. Prevents any Vault card from colliding with an existing personal card's ID or carrying `isDefault: true` / `slug` / `owner_key`.
 * 3. Ensures exactly one personal card has `isDefault: true` whenever at least one personal card exists.
 */
export function normalizeStoredCards(rawCards: StoredCard[]): StoredCard[] {
  if (!Array.isArray(rawCards) || rawCards.length === 0) return [];

  const enrichedList = rawCards.map(enrichCard);
  const usedIds = new Set<string>();

  // Reserve personal card IDs first so third-party Vault cards can never overwrite them
  for (const card of enrichedList) {
    if (card.isMyCard && card.id) {
      usedIds.add(card.id);
    }
  }

  let defaultAssigned = false;
  const hasExplicitDefaultMyCard = enrichedList.some((c) => c.isMyCard && c.isDefault);

  return enrichedList.map((card, idx) => {
    const rawWebsite = card.data?.website || '';
    const sanitizedWebsite = rawWebsite ? sanitizeExternalUrl(rawWebsite) : '';
    const sanitizedData = card.data
      ? {
          ...card.data,
          website: sanitizedWebsite,
          websiteDisplay:
            rawWebsite && !sanitizedWebsite ? '' : (card.data.websiteDisplay || ''),
          whatsappUrl: card.data.whatsappUrl ? sanitizeExternalUrl(card.data.whatsappUrl) : '',
          linkedinUrl: card.data.linkedinUrl ? sanitizeExternalUrl(card.data.linkedinUrl) : undefined,
          googleMapsUrl: card.data.googleMapsUrl
            ? sanitizeExternalUrl(card.data.googleMapsUrl)
            : card.data.googleMapsUrl,
          naverMapsUrl: card.data.naverMapsUrl
            ? sanitizeExternalUrl(card.data.naverMapsUrl)
            : card.data.naverMapsUrl,
        }
      : card.data;

    if (card.isMyCard) {
      let id = card.id || `my-card-${Date.now()}-${idx}`;
      const shouldBeDefault = hasExplicitDefaultMyCard
        ? Boolean(card.isDefault) && !defaultAssigned
        : !defaultAssigned;
      if (shouldBeDefault) {
        defaultAssigned = true;
      }
      return {
        ...card,
        id,
        isMyCard: true,
        isDefault: shouldBeDefault,
        data: sanitizedData,
      };
    }

    let safeVaultId = card.id || `vault-card-${Date.now()}-${idx}`;
    if (usedIds.has(safeVaultId)) {
      safeVaultId = `vault-card-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
    }
    usedIds.add(safeVaultId);

    return {
      ...card,
      id: safeVaultId,
      isMyCard: false,
      isDefault: false,
      ownerKey: undefined,
      owner_key: undefined,
      slug: undefined,
      customDomain: undefined,
      data: sanitizedData,
    };
  });
}

/**
 * Checks whether this browser has an initialized local wallet (any local account, active PIN, or legacy single-vault data).
 */
export function hasLocalWalletInitialized(): boolean {
  if (typeof window === 'undefined') return false;
  if (readStoredAccountsList().length > 0) return true;
  if (memoryDecryptedCards && memoryDecryptedCards.length > 0) return true;
  if (isPinSet()) return true;

  try {
    if (localStorage.getItem('app_pin_hash') || localStorage.getItem('app_pin_vault_token')) {
      return true;
    }
    for (const key of LEGACY_CARDS_STORAGE_KEYS) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (isEncryptedEnvelope(parsed)) return true;
      if (Array.isArray(parsed) && parsed.length > 0) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function loadUserCards(accountId?: string | null): StoredCard[] {
  if (typeof window === 'undefined') return [];

  const resolvedId = resolveAccountId(accountId);
  if (!resolvedId) return [];

  // Never expose plaintext cards from memory or storage while session lock is active
  if (isPinSet(resolvedId) && getSessionLocked(resolvedId)) {
    return [];
  }

  // 1. If cards have been decrypted into memory during the authenticated session for this account, return them
  if (memoryDecryptedCards !== null && memoryDecryptedAccountId === resolvedId) {
    return memoryDecryptedCards;
  }

  const cardsKey = getAccountCardsKey(resolvedId);
  if (!cardsKey) return [];

  try {
    const raw = localStorage.getItem(cardsKey);
    if (!raw) return [];

    const parsed = JSON.parse(raw);

    // 2. If storage holds an AES-GCM Encrypted Envelope, return empty until asynchronously decrypted
    if (isEncryptedEnvelope(parsed)) {
      return [];
    }

    // 3. Unencrypted cards (when no PIN is configured for this account)
    if (Array.isArray(parsed) && parsed.length > 0) {
      const normalized = resolveCardsWithStoredThemes(normalizeStoredCards(parsed), resolvedId);
      memoryDecryptedCards = normalized;
      memoryDecryptedAccountId = resolvedId;
      return normalized;
    }
    return [];
  } catch (e) {
    console.warn('Notice loading cards from storage', e);
    return [];
  }
}

export const loadStoredCards = loadUserCards;

/**
 * Asynchronously decrypts AES-GCM encrypted cards for the active (or specified) account upon authentication.
 */
export async function decryptStoredCards(
  keyOrPin?: CryptoKey | string,
  accountId?: string | null
): Promise<StoredCard[]> {
  if (typeof window === 'undefined') return [];

  const resolvedId = resolveAccountId(accountId);
  if (!resolvedId) return [];

  const cardsKey = getAccountCardsKey(resolvedId);
  if (!cardsKey) return [];

  try {
    const raw = localStorage.getItem(cardsKey);
    if (!raw) {
      memoryDecryptedCards = [];
      memoryDecryptedAccountId = resolvedId;
      return [];
    }

    const parsed = JSON.parse(raw);

    if (isEncryptedEnvelope(parsed)) {
      const key = keyOrPin || getActiveSessionKey() || getActiveSessionPin();
      if (!key) {
        console.warn('No active cryptographic key available to decrypt cards vault');
        return [];
      }

      const { decryptCardsVault } = await import('./cryptoVault');
      const decrypted = await decryptCardsVault(parsed, key);
      const normalized = resolveCardsWithStoredThemes(normalizeStoredCards(decrypted), resolvedId);
      memoryDecryptedCards = normalized;
      memoryDecryptedAccountId = resolvedId;
      return normalized;
    }

    if (Array.isArray(parsed)) {
      const normalized = resolveCardsWithStoredThemes(normalizeStoredCards(parsed), resolvedId);
      memoryDecryptedCards = normalized;
      memoryDecryptedAccountId = resolvedId;
      return normalized;
    }

    return [];
  } catch (err) {
    console.warn('Notice decrypting stored cards vault:', err);
    return [];
  }
}

/**
 * Saves cards to per-account storage. Strictly performs ZERO writes when no local account is signed in.
 */
export function saveUserCards(cards: StoredCard[], accountId?: string | null): void {
  if (typeof window === 'undefined') return;

  const resolvedId = resolveAccountId(accountId);
  if (!resolvedId) return;

  const cardsKey = getAccountCardsKey(resolvedId);
  if (!cardsKey) return;

  const pinActive = isPinSet(resolvedId);
  const activeKey = getActiveSessionKey();
  const activePin = getActiveSessionPin();

  // Guard: Never overwrite or delete an encrypted localStorage vault while the session is locked
  if (pinActive && !activeKey && !activePin) {
    try {
      const existingRaw = localStorage.getItem(cardsKey);
      if (existingRaw) {
        const parsed = JSON.parse(existingRaw);
        if (isEncryptedEnvelope(parsed)) {
          return;
        }
      }
    } catch {
      return;
    }
    if (!cards || cards.length === 0) {
      return;
    }
  }

  const normalizedCards = cards && cards.length > 0 ? normalizeStoredCards(cards) : [];
  memoryDecryptedCards = normalizedCards;
  memoryDecryptedAccountId = resolvedId;

  try {
    if (normalizedCards.length === 0) {
      localStorage.removeItem(cardsKey);
      return;
    }

    if (pinActive && (activeKey || activePin)) {
      import('./cryptoVault')
        .then(({ encryptCardsVault }) => encryptCardsVault(normalizedCards, activeKey || activePin!))
        .then((envelope) => {
          localStorage.setItem(cardsKey, JSON.stringify(envelope));
        })
        .catch((err) => {
          console.warn('Background encryption save notice:', err);
        });
      return;
    }

    // Default unencrypted write when PIN protection is disabled for this account
    localStorage.setItem(cardsKey, JSON.stringify(normalizedCards));
  } catch (e) {
    console.warn('Notice saving cards to storage', e);
  }
}

export const saveStoredCards = saveUserCards;

/**
 * Re-encrypts all current cards when a new PIN is created or changed for the active account.
 */
export async function reEncryptCardsOnPinChange(
  pin: string,
  accountId?: string | null
): Promise<void> {
  const resolvedId = resolveAccountId(accountId);
  if (!resolvedId) return;
  const cardsKey = getAccountCardsKey(resolvedId);
  if (!cardsKey) return;

  const currentCards =
    memoryDecryptedCards !== null && memoryDecryptedAccountId === resolvedId
      ? memoryDecryptedCards
      : loadUserCards(resolvedId);
  if (!currentCards || currentCards.length === 0) return;

  try {
    const { encryptCardsVault } = await import('./cryptoVault');
    const envelope = await encryptCardsVault(currentCards, pin);
    localStorage.setItem(cardsKey, JSON.stringify(envelope));
  } catch (err) {
    console.warn('Notice re-encrypting cards on PIN change:', err);
  }
}

/**
 * Re-saves cards in plain text format when PIN lock is completely removed for the active account.
 */
export function reSaveUnencryptedCards(accountId?: string | null): void {
  const resolvedId = resolveAccountId(accountId);
  if (!resolvedId) return;
  const cardsKey = getAccountCardsKey(resolvedId);
  if (!cardsKey) return;

  const currentCards =
    memoryDecryptedCards !== null && memoryDecryptedAccountId === resolvedId
      ? memoryDecryptedCards
      : loadUserCards(resolvedId);
  if (!currentCards || currentCards.length === 0) return;

  localStorage.setItem(cardsKey, JSON.stringify(currentCards));
}

/**
 * Completely clears all local data stored by eerum (all accounts, legacy single-vault keys, sessionStorage, and folder handles).
 */
export function clearAllLocalData(): void {
  if (typeof window === 'undefined') return;
  try {
    const accounts = readStoredAccountsList();
    clearMemoryDecryptedCards();
    setActiveAccountSessionId(null);

    for (const account of accounts) {
      clearAllAccountScopedStorage(account.id);
    }

    localStorage.removeItem(LOCAL_ACCOUNTS_KEY);
    localStorage.removeItem(LEGACY_MIGRATED_FLAG_KEY);
    localStorage.removeItem('my_cards');
    localStorage.removeItem('user_cards');
    localStorage.removeItem('koreancenter_stored_cards_v2');
    localStorage.removeItem('saved_cards');
    localStorage.removeItem('app_pin_hash');
    localStorage.removeItem('app_pin_vault_token');
    localStorage.removeItem('app_pin_last_verified_at');
    localStorage.removeItem('app_biometric_credential_id');
    localStorage.removeItem('app_biometric_vault_token');
    localStorage.removeItem('biometric_credential_id');
    localStorage.removeItem('wallet_sync_id');
    localStorage.removeItem('card_sync_id');
    localStorage.removeItem('lazy_pin_dismissed');
    localStorage.removeItem('vault_categories_v1');
    localStorage.removeItem('eerum_first_launch_done');
    localStorage.removeItem('eerum_last_backup_at');
    localStorage.removeItem('eerum_last_folder_backup_at');
    localStorage.removeItem('eerum_backup_nudge_dismissed_at');
    localStorage.removeItem('eerum_vault_sort_by');
    localStorage.removeItem('eerum_vault_view_scope');
    clearCardThemePreferences();
    sessionStorage.clear();
    void import('./localFolderBackup')
      .then(async ({ removeDirectoryHandleForAccount }) => {
        for (const account of accounts) {
          await removeDirectoryHandleForAccount(account.id);
        }
      })
      .catch(() => {});
  } catch (e) {
    console.warn('Notice resetting local data', e);
  }
}

