import type { StoredCard } from './card';
import type { CardThemeMap, StoredCardThemePreference } from '../utils/cardThemeStorage';

export const WORKSPACE_BUNDLE_FORMAT = 'eerum_workspace_bundle_v1';
export const WORKSPACE_BUNDLE_SCHEMA_VERSION = 1;
export const WORKSPACE_BUNDLE_EXTENSION = 'eerum-bundle.json';

export type WorkspaceAssetKind =
  | 'card_photo'
  | 'card_back_photo'
  | 'bg_image'
  | 'logo'
  | 'attachment';

export interface WorkspaceCategoryEntry {
  id: string;
  displayName: string;
  safeFileName: string;
  order: number;
}

export interface WorkspaceAssetEntry {
  id: string;
  relativePath: string; // Strictly relative, e.g. "assets/a1b2c3d4e5f60708.webp"
  mimeType: string;
  byteLength: number;
  sha256: string; // Lowercase 64-char hex digest of raw decoded bytes
  kind: WorkspaceAssetKind;
}

/**
 * Future-compatible record for memo/conversation timeline entries.
 * Attachments are referenced by content SHA-256 hash present in manifest.assets.
 */
export interface WorkspaceNoteHistoryEntry {
  id: string;
  cardId: string;
  role: 'user' | 'note' | 'system';
  content: string;
  createdAt: string;
  attachmentRefs?: string[];
}

export interface WorkspaceSettingsPortable {
  categories: string[];
  cardThemeMap?: CardThemeMap;
  lastCardTheme?: StoredCardThemePreference | null;
}

export interface WorkspaceBundleChecksums {
  cardsSha256: string;
  settingsSha256: string;
  historySha256: string;
}

export interface WorkspaceBundleManifest {
  format: typeof WORKSPACE_BUNDLE_FORMAT;
  schemaVersion: typeof WORKSPACE_BUNDLE_SCHEMA_VERSION;
  bundleId: string;
  exportedAt: string;
  sourceDeviceId: string;
  appName: 'eerum';
  secretPolicy: 'excluded';
  excludedCategories: string[];
  historyCompatible: true;
  cardCount: number;
  myCardCount: number;
  vaultCardCount: number;
  categories: WorkspaceCategoryEntry[];
  assets: Record<string, WorkspaceAssetEntry>; // Keyed by content sha256
  checksums: WorkspaceBundleChecksums;
}

/**
 * Self-contained single-file portable workspace archive.
 * Mirrors the exact directory bundle layout so USB/folder and single-file modes share one schema.
 * - manifest.json -> manifest
 * - data/cards.json -> cards (asset fields hold relative paths like "assets/<hash>.webp")
 * - data/settings.json -> settings
 * - data/history.json -> history
 * - assets/<file> -> assetPayloads[relativePath] = pure base64 payload (no data: prefix)
 */
export interface WorkspaceBundleArchive {
  manifest: WorkspaceBundleManifest;
  cards: StoredCard[];
  settings: WorkspaceSettingsPortable;
  history: WorkspaceNoteHistoryEntry[];
  assetPayloads: Record<string, string>;
}

export interface ValidatedWorkspaceBundle {
  manifest: WorkspaceBundleManifest;
  cards: StoredCard[]; // Rehydrated with verified data: URIs
  settings: WorkspaceSettingsPortable;
  history: WorkspaceNoteHistoryEntry[];
  verifiedAssetCount: number;
  strippedSecretCount: number;
}

export interface WorkspaceBundleValidationResult {
  valid: boolean;
  bundle?: ValidatedWorkspaceBundle;
  errors: string[];
}
