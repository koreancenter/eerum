import type {
  WorkspaceBundleArchive,
  WorkspaceBundleValidationResult,
} from '../types/workspaceBundle';
import { getOrCreateSourceDeviceId } from './storagePersistence';
import {
  readWorkspaceBundleFromDirectory,
  writeWorkspaceBundleToDirectory,
  type DirectoryBundleWriters,
} from './workspaceBundle';

export const WORKSPACE_LOCK_FILENAME = '.eerum-workspace.lock';
export const WORKSPACE_LOCK_TTL_MS = 90_000; // 90 seconds lease TTL
export const WORKSPACE_LOCK_HEARTBEAT_MS = 25_000; // 25 seconds heartbeat interval

export interface WorkspaceLeaseLock {
  app: 'eerum';
  deviceId: string;
  sessionId: string;
  acquiredAt: string;
  heartbeatAt: string;
  ttlMs: number;
}

export type WorkspaceLockStatus =
  | 'unlocked'
  | 'owned'
  | 'active_other'
  | 'stale'
  | 'corrupt';

export interface WorkspaceLockInspection {
  status: WorkspaceLockStatus;
  lock: WorkspaceLeaseLock | null;
  ageMs: number | null;
  error?: string;
}

export interface AtomicWriteResult {
  usedNativeMove: boolean;
}

interface MoveableFileHandle extends FileSystemFileHandle {
  move?: (newName: string) => Promise<void>;
}

interface DirectoryWithPicker extends Window {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: 'read' | 'readwrite';
    startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos';
  }) => Promise<FileSystemDirectoryHandle>;
}

export function isWorkspaceFolderEditingSupported(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

export function createWorkspaceSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `ses-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }
  return `ses-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function makeTempFilename(targetName: string): string {
  const nonce = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return `.${targetName}.tmp.${nonce}`;
}

/**
 * Atomic write procedure with short-lived handles:
 *   1. Open temp file -> write -> close (flush)
 *   2. Prefer native handle.move(targetName) for atomic rename
 *   3. If handle.move is unsupported (e.g., some FUSE/sshfs mounts), write targetName from flushed buffer
 *   4. Always best-effort remove temp file on fallback/failure
 */
export async function writeFileAtomically(
  dirHandle: FileSystemDirectoryHandle,
  targetName: string,
  content: string | Uint8Array
): Promise<AtomicWriteResult> {
  const tempName = makeTempFilename(targetName);
  let tempHandle: MoveableFileHandle | null = null;
  let moved = false;

  const payloadBytes =
    typeof content === 'string'
      ? new TextEncoder().encode(content)
      : (() => {
          const copy = new Uint8Array(content.byteLength);
          copy.set(content);
          return copy;
        })();

  try {
    tempHandle = (await dirHandle.getFileHandle(tempName, {
      create: true,
    })) as MoveableFileHandle;
    const tempWritable = await tempHandle.createWritable();
    try {
      await tempWritable.write(payloadBytes);
    } finally {
      await tempWritable.close();
    }

    if (typeof tempHandle.move === 'function') {
      try {
        await tempHandle.move(targetName);
        moved = true;
        return { usedNativeMove: true };
      } catch {
        // Fall through to safe direct overwrite when underlying FS/mount rejects move()
      }
    }

    const targetHandle = await dirHandle.getFileHandle(targetName, { create: true });
    const targetWritable = await targetHandle.createWritable();
    try {
      await targetWritable.write(payloadBytes);
    } finally {
      await targetWritable.close();
    }
    return { usedNativeMove: false };
  } finally {
    if (!moved && tempHandle) {
      try {
        await dirHandle.removeEntry(tempName);
      } catch {
        // Best-effort temp cleanup
      }
    }
  }
}

export function createAtomicDirectoryWriters(): DirectoryBundleWriters {
  return {
    writeText: async (dir, name, text) => {
      await writeFileAtomically(dir, name, text);
    },
    writeBytes: async (dir, name, bytes) => {
      await writeFileAtomically(dir, name, bytes);
    },
  };
}

function parseLeaseLockObject(raw: unknown): WorkspaceLeaseLock | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (
    obj.app !== 'eerum' ||
    typeof obj.deviceId !== 'string' ||
    !obj.deviceId.trim() ||
    typeof obj.sessionId !== 'string' ||
    !obj.sessionId.trim() ||
    typeof obj.acquiredAt !== 'string' ||
    typeof obj.heartbeatAt !== 'string' ||
    typeof obj.ttlMs !== 'number' ||
    !Number.isFinite(obj.ttlMs) ||
    obj.ttlMs <= 0
  ) {
    return null;
  }
  return {
    app: 'eerum',
    deviceId: obj.deviceId.trim(),
    sessionId: obj.sessionId.trim(),
    acquiredAt: obj.acquiredAt,
    heartbeatAt: obj.heartbeatAt,
    ttlMs: obj.ttlMs,
  };
}

/**
 * Reads .eerum-workspace.lock using a short handle lifetime and classifies ownership/staleness.
 * Never modifies or deletes the lock file.
 */
export async function inspectWorkspaceLock(
  dirHandle: FileSystemDirectoryHandle,
  sessionId: string,
  nowMs = Date.now(),
  deviceId = getOrCreateSourceDeviceId()
): Promise<WorkspaceLockInspection> {
  let lockFile: File;
  try {
    const lockHandle = await dirHandle.getFileHandle(WORKSPACE_LOCK_FILENAME, { create: false });
    lockFile = await lockHandle.getFile();
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotFoundError') {
      return { status: 'unlocked', lock: null, ageMs: null };
    }
    return {
      status: 'corrupt',
      lock: null,
      ageMs: null,
      error: err instanceof Error ? err.message : 'Unable to inspect lock file.',
    };
  }

  let parsed: WorkspaceLeaseLock | null = null;
  try {
    const text = await lockFile.text();
    parsed = parseLeaseLockObject(JSON.parse(text));
  } catch {
    parsed = null;
  }

  if (!parsed) {
    return {
      status: 'corrupt',
      lock: null,
      ageMs: null,
      error: 'Lock file is malformed or unreadable.',
    };
  }

  const heartbeatMs = Date.parse(parsed.heartbeatAt);
  const ageMs = Number.isFinite(heartbeatMs) ? Math.max(0, nowMs - heartbeatMs) : null;

  if (parsed.deviceId === deviceId && parsed.sessionId === sessionId) {
    return { status: 'owned', lock: parsed, ageMs };
  }

  if (ageMs === null || ageMs >= parsed.ttlMs) {
    return { status: 'stale', lock: parsed, ageMs };
  }

  return { status: 'active_other', lock: parsed, ageMs };
}

/**
 * Acquires the workspace lease lock.
 * Refuses to silently overwrite active, stale, or corrupt locks unless forceTakeover is explicitly true.
 */
export async function acquireWorkspaceLock(
  dirHandle: FileSystemDirectoryHandle,
  sessionId: string,
  options?: { forceTakeover?: boolean; ttlMs?: number; deviceId?: string }
): Promise<{ acquired: boolean; inspection: WorkspaceLockInspection; lock?: WorkspaceLeaseLock }> {
  const deviceId = options?.deviceId ?? getOrCreateSourceDeviceId();
  const ttlMs = options?.ttlMs ?? WORKSPACE_LOCK_TTL_MS;
  const inspection = await inspectWorkspaceLock(dirHandle, sessionId, Date.now(), deviceId);

  if (
    inspection.status !== 'unlocked' &&
    inspection.status !== 'owned' &&
    !options?.forceTakeover
  ) {
    return { acquired: false, inspection };
  }

  const nowIso = new Date().toISOString();
  const nextLock: WorkspaceLeaseLock = {
    app: 'eerum',
    deviceId,
    sessionId,
    acquiredAt: inspection.status === 'owned' && inspection.lock ? inspection.lock.acquiredAt : nowIso,
    heartbeatAt: nowIso,
    ttlMs,
  };

  await writeFileAtomically(dirHandle, WORKSPACE_LOCK_FILENAME, JSON.stringify(nextLock, null, 2));
  return {
    acquired: true,
    lock: nextLock,
    inspection: { status: 'owned', lock: nextLock, ageMs: 0 },
  };
}

/**
 * Refreshes heartbeat timestamp only if this device/session still owns the lock.
 */
export async function heartbeatWorkspaceLock(
  dirHandle: FileSystemDirectoryHandle,
  sessionId: string,
  deviceId = getOrCreateSourceDeviceId()
): Promise<boolean> {
  const inspection = await inspectWorkspaceLock(dirHandle, sessionId, Date.now(), deviceId);
  if (inspection.status !== 'owned' || !inspection.lock) {
    return false;
  }
  const updated: WorkspaceLeaseLock = {
    ...inspection.lock,
    heartbeatAt: new Date().toISOString(),
  };
  await writeFileAtomically(dirHandle, WORKSPACE_LOCK_FILENAME, JSON.stringify(updated, null, 2));
  return true;
}

/**
 * Releases the workspace lease lock only if still owned by this device/session.
 */
export async function releaseWorkspaceLock(
  dirHandle: FileSystemDirectoryHandle,
  sessionId: string,
  deviceId = getOrCreateSourceDeviceId()
): Promise<boolean> {
  const inspection = await inspectWorkspaceLock(dirHandle, sessionId, Date.now(), deviceId);
  if (inspection.status !== 'owned') {
    return false;
  }
  try {
    await dirHandle.removeEntry(WORKSPACE_LOCK_FILENAME);
    return true;
  } catch {
    return false;
  }
}

export async function pickWorkspaceDirectory(): Promise<FileSystemDirectoryHandle | null> {
  if (!isWorkspaceFolderEditingSupported()) return null;
  const picker = (window as DirectoryWithPicker).showDirectoryPicker;
  if (typeof picker !== 'function') return null;
  try {
    return await picker({
      id: 'eerum-workspace-bundle',
      mode: 'readwrite',
      startIn: 'documents',
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return null;
    }
    throw err;
  }
}

/**
 * Safely opens a workspace bundle folder: checks lock status first, then reads & validates manifest.
 * Short handle lifetime — caller keeps only the directory handle and re-acquires files per operation.
 */
export async function inspectAndReadWorkspaceDirectory(
  dirHandle: FileSystemDirectoryHandle,
  sessionId: string
): Promise<{
  lockInspection: WorkspaceLockInspection;
  hasManifest: boolean;
  validation: WorkspaceBundleValidationResult | null;
}> {
  const lockInspection = await inspectWorkspaceLock(dirHandle, sessionId);

  let hasManifest = false;
  try {
    await dirHandle.getFileHandle('manifest.json', { create: false });
    hasManifest = true;
  } catch {
    hasManifest = false;
  }

  if (!hasManifest) {
    return { lockInspection, hasManifest: false, validation: null };
  }

  const validation = await readWorkspaceBundleFromDirectory(dirHandle);
  return { lockInspection, hasManifest: true, validation };
}

/**
 * Commits a full workspace bundle atomically while enforcing lease lock ownership.
 * Writes data/ and assets/ atomically BEFORE updating manifest.json last.
 */
export async function saveWorkspaceBundleWithLock(
  dirHandle: FileSystemDirectoryHandle,
  archive: WorkspaceBundleArchive,
  sessionId: string
): Promise<{ saved: boolean; reason?: WorkspaceLockStatus }> {
  const inspection = await inspectWorkspaceLock(dirHandle, sessionId);
  if (inspection.status === 'unlocked') {
    const acquired = await acquireWorkspaceLock(dirHandle, sessionId);
    if (!acquired.acquired) {
      return { saved: false, reason: acquired.inspection.status };
    }
  } else if (inspection.status !== 'owned') {
    return { saved: false, reason: inspection.status };
  }

  await writeWorkspaceBundleToDirectory(dirHandle, archive, createAtomicDirectoryWriters());
  await heartbeatWorkspaceLock(dirHandle, sessionId);
  return { saved: true };
}
