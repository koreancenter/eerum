import type { StoredCard } from '../types/card';
import {
  WORKSPACE_BUNDLE_EXTENSION,
  WORKSPACE_BUNDLE_FORMAT,
  WORKSPACE_BUNDLE_SCHEMA_VERSION,
  type ValidatedWorkspaceBundle,
  type WorkspaceAssetEntry,
  type WorkspaceAssetKind,
  type WorkspaceBundleArchive,
  type WorkspaceBundleManifest,
  type WorkspaceBundleValidationResult,
  type WorkspaceCategoryEntry,
  type WorkspaceNoteHistoryEntry,
  type WorkspaceSettingsPortable,
} from '../types/workspaceBundle';
import { loadCardThemeMap, getMostRecentCardTheme } from './cardThemeStorage';
import { loadVaultCategories } from './categories';
import { normalizeStoredCards } from './initialCards';
import { getOrCreateSourceDeviceId, stripSecretsDeep } from './storagePersistence';
import type { VaultBackupPayloadV1 } from './vaultBackup';

const WINDOWS_RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

const MIME_TO_EXT: Record<string, string> = {
  'image/webp': 'webp',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

const TOP_LEVEL_ASSET_FIELDS: Array<{ field: keyof StoredCard; kind: WorkspaceAssetKind }> = [
  { field: 'scannedImage', kind: 'card_photo' },
  { field: 'scannedImageBack', kind: 'card_back_photo' },
  { field: 'photo_url', kind: 'card_photo' },
  { field: 'back_photo_url', kind: 'card_back_photo' },
  { field: 'front_image_url', kind: 'card_photo' },
  { field: 'back_image_url', kind: 'card_back_photo' },
];

const EXCLUDED_RUNTIME_CATEGORIES = [
  'service_worker_app_shell_cache',
  'search_index',
  'device_ui_preferences',
  'pin_and_biometric_credentials',
  'api_keys_and_oauth_tokens',
];

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export async function computeSha256Hex(input: string | Uint8Array): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Web Crypto API (SHA-256) is unavailable in this environment.');
  }
  const rawBytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const normalizedBuffer = new ArrayBuffer(rawBytes.byteLength);
  new Uint8Array(normalizedBuffer).set(rawBytes);
  const digest = await crypto.subtle.digest('SHA-256', normalizedBuffer);
  return bytesToHex(new Uint8Array(digest));
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function parseRasterOrSvgDataUri(
  value: string
): { mimeType: string; base64: string; bytes: Uint8Array; ext: string } | null {
  const trimmed = value.trim();
  const match = trimmed.match(/^data:(image\/(?:webp|png|jpe?g|gif|svg\+xml));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return null;
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const ext = MIME_TO_EXT[mimeType];
  if (!ext) return null;
  const compactBase64 = match[2].replace(/\s+/g, '');
  try {
    const bytes = base64ToBytes(compactBase64);
    if (bytes.byteLength === 0) return null;
    return { mimeType, base64: compactBase64, bytes, ext };
  } catch {
    return null;
  }
}

/**
 * Strictly validates that an asset path is relative, normalized, and free of OS-specific escapes.
 */
export function sanitizeRelativeAssetPath(rawPath: string): string | null {
  if (typeof rawPath !== 'string') return null;
  const normalized = rawPath.trim().normalize('NFC');
  if (!normalized || normalized.length > 200) return null;
  if (/[\x00-\x1f\x7f\\]/.test(normalized)) return null;
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) return null;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(normalized)) return null;
  const segments = normalized.split('/');
  if (segments.length !== 2 || segments[0] !== 'assets') return null;
  const fileName = segments[1];
  if (!fileName || fileName === '.' || fileName === '..' || !/^[a-zA-Z0-9._-]+$/.test(fileName)) {
    return null;
  }
  const stem = fileName.split('.')[0];
  if (WINDOWS_RESERVED_NAMES.test(stem)) return null;
  return `assets/${fileName}`;
}

export async function buildCategoryMappings(categories: string[]): Promise<WorkspaceCategoryEntry[]> {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const raw of categories) {
    const displayName = typeof raw === 'string' ? raw.trim().normalize('NFC') : '';
    if (!displayName || seen.has(displayName)) continue;
    seen.add(displayName);
    unique.push(displayName);
  }

  const entries: WorkspaceCategoryEntry[] = [];
  for (let i = 0; i < unique.length; i += 1) {
    const displayName = unique[i];
    const hash = await computeSha256Hex(displayName);
    const shortHash = hash.slice(0, 8);
    const asciiSlug = displayName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24);
    const safeStem =
      asciiSlug && !WINDOWS_RESERVED_NAMES.test(asciiSlug)
        ? `cat-${asciiSlug}-${shortHash}`
        : `cat-${shortHash}`;
    entries.push({
      id: `cat_${shortHash}`,
      displayName,
      safeFileName: `${safeStem}.json`,
      order: i,
    });
  }
  return entries;
}

function buildPortableHistoryFromCards(cards: StoredCard[]): WorkspaceNoteHistoryEntry[] {
  const entries: WorkspaceNoteHistoryEntry[] = [];
  for (const card of cards) {
    const noteText = (card.notes || card.memo || '').trim();
    if (!noteText) continue;
    entries.push({
      id: `note_${card.id}`,
      cardId: card.id,
      role: 'note',
      content: noteText,
      createdAt: card.updatedAt || card.createdAt || new Date().toISOString(),
    });
  }
  return entries;
}

function createBundleId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `wb-${crypto.randomUUID()}`;
  }
  return `wb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

async function extractCardAssets(
  cards: StoredCard[]
): Promise<{
  portableCards: StoredCard[];
  assets: Record<string, WorkspaceAssetEntry>;
  assetPayloads: Record<string, string>;
}> {
  const assets: Record<string, WorkspaceAssetEntry> = {};
  const assetPayloads: Record<string, string> = {};

  const registerDataUri = async (rawValue: string, kind: WorkspaceAssetKind): Promise<string> => {
    const parsed = parseRasterOrSvgDataUri(rawValue);
    if (!parsed) return rawValue;

    const sha256 = await computeSha256Hex(parsed.bytes);
    const existing = assets[sha256];
    if (existing) {
      return existing.relativePath;
    }

    const relativePath = `assets/${sha256.slice(0, 16)}.${parsed.ext}`;
    assets[sha256] = {
      id: `ast_${sha256.slice(0, 12)}`,
      relativePath,
      mimeType: parsed.mimeType,
      byteLength: parsed.bytes.byteLength,
      sha256,
      kind,
    };
    assetPayloads[relativePath] = parsed.base64;
    return relativePath;
  };

  const portableCards: StoredCard[] = [];
  for (const card of cards) {
    const clone: StoredCard = {
      ...card,
      ...(card.card_features ? { card_features: { ...card.card_features } } : {}),
    };

    for (const { field, kind } of TOP_LEVEL_ASSET_FIELDS) {
      const value = clone[field];
      if (typeof value === 'string' && value.startsWith('data:image/')) {
        (clone as unknown as Record<string, unknown>)[field] = await registerDataUri(value, kind);
      }
    }

    if (clone.card_features) {
      if (
        typeof clone.card_features.custom_bg_image === 'string' &&
        clone.card_features.custom_bg_image.startsWith('data:image/')
      ) {
        clone.card_features.custom_bg_image = await registerDataUri(
          clone.card_features.custom_bg_image,
          'bg_image'
        );
      }
      if (
        typeof clone.card_features.custom_logo === 'string' &&
        clone.card_features.custom_logo.startsWith('data:image/')
      ) {
        clone.card_features.custom_logo = await registerDataUri(
          clone.card_features.custom_logo,
          'logo'
        );
      }
    }

    portableCards.push(clone);
  }

  return { portableCards, assets, assetPayloads };
}

/**
 * Builds a complete, secret-free, content-hashed Local-First Workspace Bundle archive.
 */
export async function buildWorkspaceBundle(options: {
  cards: StoredCard[];
  categories?: string[];
  accountId?: string | null;
}): Promise<WorkspaceBundleArchive> {
  const effectiveCategories =
    options.categories && options.categories.length > 0
      ? options.categories
      : loadVaultCategories(options.cards, options.accountId);

  const normalizedCards = normalizeStoredCards(options.cards);
  const { value: secretFreeCards } = stripSecretsDeep(normalizedCards);
  const { portableCards, assets, assetPayloads } = await extractCardAssets(secretFreeCards);

  const rawSettings: WorkspaceSettingsPortable = {
    categories: effectiveCategories,
    cardThemeMap: loadCardThemeMap(options.accountId),
    lastCardTheme: getMostRecentCardTheme(options.accountId),
  };
  const { value: settings } = stripSecretsDeep(rawSettings);
  const history = buildPortableHistoryFromCards(secretFreeCards);
  const categoryMappings = await buildCategoryMappings(effectiveCategories);

  const [cardsSha256, settingsSha256, historySha256] = await Promise.all([
    computeSha256Hex(JSON.stringify(portableCards)),
    computeSha256Hex(JSON.stringify(settings)),
    computeSha256Hex(JSON.stringify(history)),
  ]);

  const myCardCount = secretFreeCards.filter((c) => c.isMyCard).length;
  const manifest: WorkspaceBundleManifest = {
    format: WORKSPACE_BUNDLE_FORMAT,
    schemaVersion: WORKSPACE_BUNDLE_SCHEMA_VERSION,
    bundleId: createBundleId(),
    exportedAt: new Date().toISOString(),
    sourceDeviceId: getOrCreateSourceDeviceId(),
    appName: 'eerum',
    secretPolicy: 'excluded',
    excludedCategories: EXCLUDED_RUNTIME_CATEGORIES,
    historyCompatible: true,
    cardCount: secretFreeCards.length,
    myCardCount,
    vaultCardCount: secretFreeCards.length - myCardCount,
    categories: categoryMappings,
    assets,
    checksums: {
      cardsSha256,
      settingsSha256,
      historySha256,
    },
  };

  return {
    manifest,
    cards: portableCards,
    settings,
    history,
    assetPayloads,
  };
}

export function isWorkspaceBundleArchiveText(rawText: string): boolean {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith('{')) return false;
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    const manifest = parsed.manifest as Record<string, unknown> | undefined;
    return Boolean(manifest && manifest.format === WORKSPACE_BUNDLE_FORMAT);
  } catch {
    return false;
  }
}

export async function validateAndParseWorkspaceBundle(
  rawText: string
): Promise<WorkspaceBundleValidationResult> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { valid: false, errors: ['Invalid JSON syntax in workspace bundle file.'] };
  }

  return validateWorkspaceBundleObject(parsed);
}

export async function validateWorkspaceBundleObject(
  parsed: unknown
): Promise<WorkspaceBundleValidationResult> {
  const errors: string[] = [];
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { valid: false, errors: ['Workspace bundle root must be an object.'] };
  }

  const root = parsed as Partial<WorkspaceBundleArchive>;
  const manifest = root.manifest;
  if (!manifest || typeof manifest !== 'object') {
    return { valid: false, errors: ['Missing manifest.json metadata.'] };
  }

  if (manifest.format !== WORKSPACE_BUNDLE_FORMAT) {
    errors.push(`Unsupported bundle format: ${String(manifest.format)}`);
  }
  if (manifest.schemaVersion !== WORKSPACE_BUNDLE_SCHEMA_VERSION) {
    errors.push(`Unsupported schemaVersion: ${String(manifest.schemaVersion)}`);
  }
  if (!Array.isArray(root.cards)) {
    errors.push('Bundle cards payload must be an array.');
  }
  if (!root.settings || typeof root.settings !== 'object') {
    errors.push('Bundle settings payload is missing.');
  }
  const history = Array.isArray(root.history) ? root.history : [];
  const assetPayloads =
    root.assetPayloads && typeof root.assetPayloads === 'object' ? root.assetPayloads : {};

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const [cardsSha256, settingsSha256, historySha256] = await Promise.all([
    computeSha256Hex(JSON.stringify(root.cards)),
    computeSha256Hex(JSON.stringify(root.settings)),
    computeSha256Hex(JSON.stringify(history)),
  ]);

  if (manifest.checksums?.cardsSha256 !== cardsSha256) {
    errors.push('Cards checksum mismatch (SHA-256 verification failed).');
  }
  if (manifest.checksums?.settingsSha256 !== settingsSha256) {
    errors.push('Settings checksum mismatch (SHA-256 verification failed).');
  }
  if (manifest.checksums?.historySha256 && manifest.checksums.historySha256 !== historySha256) {
    errors.push('History checksum mismatch (SHA-256 verification failed).');
  }

  // Validate relative paths and verify SHA-256 digest of every referenced asset
  const verifiedDataUriByPath = new Map<string, string>();
  const assetEntries = Object.values(manifest.assets || {});
  for (const entry of assetEntries) {
    const safePath = sanitizeRelativeAssetPath(entry.relativePath);
    if (!safePath) {
      errors.push(`Invalid or non-relative asset path rejected: ${String(entry.relativePath)}`);
      continue;
    }
    const base64Payload = assetPayloads[safePath];
    if (typeof base64Payload !== 'string' || !base64Payload) {
      errors.push(`Missing asset payload for ${safePath}`);
      continue;
    }
    try {
      const bytes = base64ToBytes(base64Payload);
      const actualHash = await computeSha256Hex(bytes);
      if (actualHash !== entry.sha256) {
        errors.push(`Asset SHA-256 mismatch for ${safePath}`);
        continue;
      }
      verifiedDataUriByPath.set(safePath, `data:${entry.mimeType};base64,${base64Payload}`);
    } catch {
      errors.push(`Corrupted base64 payload for ${safePath}`);
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  // Rehydrate relative asset paths back into verified data URIs
  const rehydrateValue = (val: unknown): unknown => {
    if (typeof val !== 'string') return val;
    if (val.startsWith('assets/')) {
      const safePath = sanitizeRelativeAssetPath(val);
      if (safePath && verifiedDataUriByPath.has(safePath)) {
        return verifiedDataUriByPath.get(safePath);
      }
      return '';
    }
    return val;
  };

  const rehydratedCards: StoredCard[] = (root.cards as StoredCard[]).map((card) => {
    const next: StoredCard = {
      ...card,
      ...(card.card_features ? { card_features: { ...card.card_features } } : {}),
    };
    for (const { field } of TOP_LEVEL_ASSET_FIELDS) {
      if (typeof next[field] === 'string' && (next[field] as string).startsWith('assets/')) {
        (next as unknown as Record<string, unknown>)[field] = rehydrateValue(next[field]);
      }
    }
    if (next.card_features) {
      if (
        typeof next.card_features.custom_bg_image === 'string' &&
        next.card_features.custom_bg_image.startsWith('assets/')
      ) {
        next.card_features.custom_bg_image = rehydrateValue(
          next.card_features.custom_bg_image
        ) as string;
      }
      if (
        typeof next.card_features.custom_logo === 'string' &&
        next.card_features.custom_logo.startsWith('assets/')
      ) {
        next.card_features.custom_logo = rehydrateValue(next.card_features.custom_logo) as string;
      }
    }
    return next;
  });

  // Defense-in-depth: strip any unexpected secret keys found inside imported bundles
  const strippedCards = stripSecretsDeep(normalizeStoredCards(rehydratedCards));
  const strippedSettings = stripSecretsDeep(root.settings as WorkspaceSettingsPortable);

  const bundle: ValidatedWorkspaceBundle = {
    manifest,
    cards: strippedCards.value,
    settings: strippedSettings.value,
    history,
    verifiedAssetCount: verifiedDataUriByPath.size,
    strippedSecretCount: strippedCards.strippedCount + strippedSettings.strippedCount,
  };

  return { valid: true, bundle, errors: [] };
}

/**
 * Adapts a validated Workspace Bundle into VaultBackupPayloadV1 so existing safe restore/merge UI works directly.
 */
export function toVaultBackupPayloadFromBundle(
  bundle: ValidatedWorkspaceBundle
): VaultBackupPayloadV1 {
  const myCardCount = bundle.cards.filter((c) => c.isMyCard).length;
  return {
    version: 1,
    exportedAt: bundle.manifest.exportedAt,
    cards: bundle.cards,
    categories: bundle.settings.categories,
    cardThemeMap: bundle.settings.cardThemeMap,
    metadata: {
      app: 'eerum_card_studio',
      myCardCount,
      vaultCardCount: bundle.cards.length - myCardCount,
      totalCount: bundle.cards.length,
      encryptedWithPin: false,
    },
  };
}

export function buildWorkspaceBundleFilename(): string {
  const dateStr = new Date().toISOString().slice(0, 10);
  return `eerum-workspace-${dateStr}.${WORKSPACE_BUNDLE_EXTENSION}`;
}

export function downloadWorkspaceBundleFile(archive: WorkspaceBundleArchive): string {
  const filename = buildWorkspaceBundleFilename();
  const content = JSON.stringify(archive, null, 2);
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

export interface DirectoryBundleWriters {
  writeText: (dir: FileSystemDirectoryHandle, name: string, text: string) => Promise<void>;
  writeBytes: (dir: FileSystemDirectoryHandle, name: string, bytes: Uint8Array) => Promise<void>;
}

/**
 * Directory-level bundle writer with commit-last manifest ordering:
 *   1. assets/<hash>.<ext>
 *   2. data/cards.json, data/settings.json, data/history.json, data/categories/<safeFileName>.json
 *   3. manifest.json (written last so interrupted USB writes keep the previous manifest intact)
 */
export async function writeWorkspaceBundleToDirectory(
  rootHandle: FileSystemDirectoryHandle,
  archive: WorkspaceBundleArchive,
  writers?: DirectoryBundleWriters
): Promise<void> {
  const writeText =
    writers?.writeText ??
    (async (dir: FileSystemDirectoryHandle, name: string, text: string): Promise<void> => {
      const fileHandle = await dir.getFileHandle(name, { create: true });
      const writable = await fileHandle.createWritable();
      try {
        await writable.write(text);
      } finally {
        await writable.close();
      }
    });

  const writeBytes =
    writers?.writeBytes ??
    (async (dir: FileSystemDirectoryHandle, name: string, bytes: Uint8Array): Promise<void> => {
      const fileHandle = await dir.getFileHandle(name, { create: true });
      const writable = await fileHandle.createWritable();
      try {
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        await writable.write(copy);
      } finally {
        await writable.close();
      }
    });

  const assetEntries = Object.values(archive.manifest.assets);
  if (assetEntries.length > 0) {
    const assetsDir = await rootHandle.getDirectoryHandle('assets', { create: true });
    for (const entry of assetEntries) {
      const safePath = sanitizeRelativeAssetPath(entry.relativePath);
      if (!safePath) continue;
      const base64 = archive.assetPayloads[safePath];
      if (!base64) continue;
      const fileName = safePath.slice('assets/'.length);
      await writeBytes(assetsDir, fileName, base64ToBytes(base64));
    }
  }

  const dataDir = await rootHandle.getDirectoryHandle('data', { create: true });
  await writeText(dataDir, 'cards.json', JSON.stringify(archive.cards, null, 2));
  await writeText(dataDir, 'settings.json', JSON.stringify(archive.settings, null, 2));
  await writeText(dataDir, 'history.json', JSON.stringify(archive.history, null, 2));

  const categoriesDir = await dataDir.getDirectoryHandle('categories', { create: true });
  for (const cat of archive.manifest.categories) {
    if (!/^[a-zA-Z0-9._-]+\.json$/.test(cat.safeFileName)) continue;
    const catCards = archive.cards.filter((c) => c.category === cat.displayName).map((c) => c.id);
    await writeText(
      categoriesDir,
      cat.safeFileName,
      JSON.stringify({ ...cat, cardIds: catCards }, null, 2)
    );
  }

  // Commit manifest.json last so an abrupt disconnect preserves the prior coherent snapshot
  await writeText(rootHandle, 'manifest.json', JSON.stringify(archive.manifest, null, 2));
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Directory-level bundle reader ready for Phase 2 Atomic Write & Lease Lock integration.
 * Strictly validates manifest.json, relative asset paths, and SHA-256 digests before returning.
 */
export async function readWorkspaceBundleFromDirectory(
  rootHandle: FileSystemDirectoryHandle
): Promise<WorkspaceBundleValidationResult> {
  const readJson = async (dir: FileSystemDirectoryHandle, name: string): Promise<unknown> => {
    const fh = await dir.getFileHandle(name);
    const file = await fh.getFile();
    return JSON.parse(await file.text());
  };

  try {
    const manifest = (await readJson(rootHandle, 'manifest.json')) as WorkspaceBundleManifest;
    const dataDir = await rootHandle.getDirectoryHandle('data');
    const cards = (await readJson(dataDir, 'cards.json')) as StoredCard[];
    const settings = (await readJson(dataDir, 'settings.json')) as WorkspaceSettingsPortable;
    let history: WorkspaceNoteHistoryEntry[] = [];
    try {
      history = (await readJson(dataDir, 'history.json')) as WorkspaceNoteHistoryEntry[];
    } catch {
      history = [];
    }

    const assetPayloads: Record<string, string> = {};
    const assetEntries = Object.values(manifest.assets || {});
    if (assetEntries.length > 0) {
      const assetsDir = await rootHandle.getDirectoryHandle('assets');
      for (const entry of assetEntries) {
        const safePath = sanitizeRelativeAssetPath(entry.relativePath);
        if (!safePath) continue;
        const fileName = safePath.slice('assets/'.length);
        try {
          const fh = await assetsDir.getFileHandle(fileName);
          const file = await fh.getFile();
          const bytes = new Uint8Array(await file.arrayBuffer());
          assetPayloads[safePath] = bytesToBase64(bytes);
        } catch {
          // Leave missing; validator will report it explicitly
        }
      }
    }

    return validateWorkspaceBundleObject({
      manifest,
      cards,
      settings,
      history,
      assetPayloads,
    });
  } catch (err) {
    return {
      valid: false,
      errors: [err instanceof Error ? err.message : 'Failed to read workspace bundle directory.'],
    };
  }
}
