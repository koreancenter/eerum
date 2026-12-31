import {
  WORKSPACE_BUNDLE_EXTENSION,
  WORKSPACE_BUNDLE_SCHEMA_VERSION,
  type WorkspaceBundleArchive,
  type WorkspaceBundleValidationResult,
} from '../types/workspaceBundle';
import {
  decryptTextWithPin,
  encryptTextWithPin,
  isEncryptedEnvelope,
  type EncryptedEnvelope,
} from './cryptoVault';
import { validateAndParseWorkspaceBundle } from './workspaceBundle';

export const ENCRYPTED_WORKSPACE_BUNDLE_FORMAT = 'eerum_workspace_bundle_encrypted_v1';
export const MIN_BUNDLE_PASSPHRASE_LENGTH = 4;

export interface EncryptedWorkspaceBundleFile extends EncryptedEnvelope {
  format: typeof ENCRYPTED_WORKSPACE_BUNDLE_FORMAT;
  schemaVersion: typeof WORKSPACE_BUNDLE_SCHEMA_VERSION;
  exportedAt: string;
  sourceDeviceId: string;
  cardCount: number;
}

/**
 * Encrypts a complete Workspace Bundle archive with AEAD (AES-GCM 256)
 * using PBKDF2-SHA256 (100,000 iterations) key derivation from a user passphrase.
 */
export async function encryptWorkspaceBundleArchive(
  archive: WorkspaceBundleArchive,
  passphrase: string
): Promise<EncryptedWorkspaceBundleFile> {
  const cleanSecret = passphrase.trim();
  if (cleanSecret.length < MIN_BUNDLE_PASSPHRASE_LENGTH) {
    throw new Error(
      `Passphrase must be at least ${MIN_BUNDLE_PASSPHRASE_LENGTH} characters.`
    );
  }

  const plaintext = JSON.stringify(archive);
  const envelope = await encryptTextWithPin(plaintext, cleanSecret);

  return {
    ...envelope,
    format: ENCRYPTED_WORKSPACE_BUNDLE_FORMAT,
    schemaVersion: WORKSPACE_BUNDLE_SCHEMA_VERSION,
    exportedAt: archive.manifest.exportedAt,
    sourceDeviceId: archive.manifest.sourceDeviceId,
    cardCount: archive.manifest.cardCount,
  };
}

export function isEncryptedWorkspaceBundleText(rawText: string): boolean {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith('{')) return false;
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    return (
      parsed.format === ENCRYPTED_WORKSPACE_BUNDLE_FORMAT &&
      isEncryptedEnvelope(parsed)
    );
  } catch {
    return false;
  }
}

export function parseEncryptedWorkspaceBundleEnvelope(
  rawText: string
): EncryptedWorkspaceBundleFile | null {
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (
      parsed.format !== ENCRYPTED_WORKSPACE_BUNDLE_FORMAT ||
      !isEncryptedEnvelope(parsed)
    ) {
      return null;
    }
    return parsed as unknown as EncryptedWorkspaceBundleFile;
  } catch {
    return null;
  }
}

/**
 * Decrypts an AEAD-encrypted workspace bundle and immediately runs full Phase 1
 * manifest schema, relative-path, secret-policy, and SHA-256 asset verification.
 * Never mutates local state if decryption or checksum validation fails.
 */
export async function decryptAndValidateWorkspaceBundle(
  envelope: EncryptedWorkspaceBundleFile,
  passphrase: string
): Promise<WorkspaceBundleValidationResult> {
  const cleanSecret = passphrase.trim();
  if (!cleanSecret) {
    return { valid: false, errors: ['Passphrase is required to decrypt this bundle.'] };
  }

  let decryptedText = '';
  try {
    decryptedText = await decryptTextWithPin(envelope, cleanSecret);
  } catch {
    return {
      valid: false,
      errors: ['Incorrect passphrase or tampered encrypted bundle (AES-GCM authentication failed).'],
    };
  }

  return validateAndParseWorkspaceBundle(decryptedText);
}

export function buildEncryptedWorkspaceBundleFilename(): string {
  const dateStr = new Date().toISOString().slice(0, 10);
  return `eerum-workspace-encrypted-${dateStr}.${WORKSPACE_BUNDLE_EXTENSION}`;
}

export function downloadEncryptedWorkspaceBundleFile(
  encryptedFile: EncryptedWorkspaceBundleFile
): string {
  const filename = buildEncryptedWorkspaceBundleFilename();
  const content = JSON.stringify(encryptedFile, null, 2);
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
