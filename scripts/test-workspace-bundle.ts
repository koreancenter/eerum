import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import type { StoredCard } from '../src/types/card.ts';
import { stripSecretsDeep } from '../src/utils/storagePersistence.ts';
import {
  buildCategoryMappings,
  buildWorkspaceBundle,
  readWorkspaceBundleFromDirectory,
  sanitizeRelativeAssetPath,
  validateAndParseWorkspaceBundle,
} from '../src/utils/workspaceBundle.ts';
import {
  WORKSPACE_LOCK_FILENAME,
  acquireWorkspaceLock,
  heartbeatWorkspaceLock,
  inspectWorkspaceLock,
  releaseWorkspaceLock,
  saveWorkspaceBundleWithLock,
} from '../src/utils/workspaceFolderSession.ts';
import {
  decryptAndValidateWorkspaceBundle,
  encryptWorkspaceBundleArchive,
} from '../src/utils/workspaceBundleCrypto.ts';
import {
  applyBundleConflictResolutions,
  detectBundleCardConflicts,
} from '../src/utils/workspaceBundleConflict.ts';
import {
  TAILSCALE_REMOTE_URL_KEY,
  pullRemoteWorkspaceBundle,
  pushRemoteWorkspaceBundle,
  validateRemoteBundleEndpoint,
} from '../src/utils/tailscaleRemoteBundle.ts';
import { isDeviceOnlyKey } from '../src/utils/storagePersistence.ts';
import { extractPaletteFromPixels } from '../src/utils/cardPaletteExtractor.ts';
import { getContrastRatio, parseHexColor } from '../src/utils/cardThemeHarmony.ts';

// Minimal 1x1 PNG data URI for asset deduplication & SHA-256 verification tests
const SAMPLE_PNG_DATA_URI =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';

function makeCard(overrides: Partial<StoredCard> = {}): StoredCard {
  const id = overrides.id ?? 'card-1';
  return {
    id,
    theme: 'pure_white',
    category: 'VIP 파트너',
    isMyCard: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
    data: {
      organization: 'Korean Center',
      organizationKr: '한국센터',
      name: 'Hong Gil Dong',
      nameKr: '홍길동',
      title: 'Director',
      titleKr: '이사',
      phone: '+82 10-1234-5678',
      phoneRaw: '01012345678',
      whatsappUrl: '',
      email: 'hong@example.com',
      website: 'https://example.com',
      websiteDisplay: 'example.com',
      addressLines: ['Seoul'],
      addressKr: '서울시 종로구',
      googleMapsUrl: '',
      naverMapsUrl: '',
      ...(overrides.data ?? {}),
    },
    ...overrides,
  };
}

/**
 * In-memory FileSystemDirectoryHandle mock supporting short-lived streams,
 * atomic move(), removeEntry(), and injectable mid-write disconnect failures.
 */
class MemoryFileEntry {
  bytes: Uint8Array = new Uint8Array(0);
}

class MemoryDirectoryHandle {
  kind = 'directory' as const;
  name: string;
  private dirs = new Map<string, MemoryDirectoryHandle>();
  private files = new Map<string, MemoryFileEntry>();
  failWriteOnName: string | null = null;

  constructor(name: string) {
    this.name = name;
  }

  getFileNames(): string[] {
    return Array.from(this.files.keys());
  }

  async getDirectoryHandle(
    name: string,
    options?: { create?: boolean }
  ): Promise<FileSystemDirectoryHandle> {
    let dir = this.dirs.get(name);
    if (!dir) {
      if (!options?.create) {
        const err = new Error(`Directory not found: ${name}`);
        err.name = 'NotFoundError';
        throw err;
      }
      dir = new MemoryDirectoryHandle(name);
      this.dirs.set(name, dir);
    }
    return dir as unknown as FileSystemDirectoryHandle;
  }

  async getFileHandle(
    name: string,
    options?: { create?: boolean }
  ): Promise<FileSystemFileHandle> {
    let entry = this.files.get(name);
    if (!entry) {
      if (!options?.create) {
        const err = new Error(`File not found: ${name}`);
        err.name = 'NotFoundError';
        throw err;
      }
      entry = new MemoryFileEntry();
      this.files.set(name, entry);
    }

    const parent = this;
    let currentName = name;
    const handle = {
      kind: 'file' as const,
      get name() {
        return currentName;
      },
      async getFile() {
        const copy = new Uint8Array(entry!.bytes.byteLength);
        copy.set(entry!.bytes);
        return new File([copy], currentName);
      },
      async createWritable() {
        const chunks: Uint8Array[] = [];
        return {
          async write(data: string | Uint8Array) {
            if (parent.failWriteOnName && currentName.includes(parent.failWriteOnName)) {
              const err = new Error('Simulated abrupt USB disconnect during write');
              err.name = 'AbortError';
              throw err;
            }
            const chunk =
              typeof data === 'string'
                ? new TextEncoder().encode(data)
                : new Uint8Array(data);
            chunks.push(chunk);
          },
          async close() {
            const totalLen = chunks.reduce((acc, c) => acc + c.byteLength, 0);
            const merged = new Uint8Array(totalLen);
            let offset = 0;
            for (const c of chunks) {
              merged.set(c, offset);
              offset += c.byteLength;
            }
            entry!.bytes = merged;
          },
        };
      },
      async move(newName: string) {
        parent.files.delete(currentName);
        parent.files.set(newName, entry!);
        currentName = newName;
      },
    };
    return handle as unknown as FileSystemFileHandle;
  }

  async removeEntry(name: string): Promise<void> {
    this.files.delete(name);
    this.dirs.delete(name);
  }
}

describe('Workspace Bundle Phase 1 — Schema, Secret Exclusion, Paths & SHA-256', () => {
  it('strips secrets recursively while keeping normal card data intact', () => {
    const dirty = {
      id: 'c1',
      ownerKey: 'secret-owner-key',
      owner_key: 'legacy-owner-key',
      nested: {
        apiKey: 'sk-123',
        oauth_token: 'tok-abc',
        sync_id: '0123456789abcdef',
        note: 'keep-me',
      },
    };
    const { value, strippedCount } = stripSecretsDeep(dirty);
    assert.equal(strippedCount, 5);
    assert.equal('ownerKey' in value, false);
    assert.equal('owner_key' in value, false);
    assert.equal('apiKey' in value.nested, false);
    assert.equal('oauth_token' in value.nested, false);
    assert.equal('sync_id' in value.nested, false);
    assert.equal(value.nested.note, 'keep-me');
  });

  it('strictly accepts only safe relative assets/ paths', () => {
    assert.equal(sanitizeRelativeAssetPath('assets/0123456789abcdef.webp'), 'assets/0123456789abcdef.webp');
    assert.equal(sanitizeRelativeAssetPath('../secret.png'), null);
    assert.equal(sanitizeRelativeAssetPath('/etc/passwd'), null);
    assert.equal(sanitizeRelativeAssetPath('C:\\Users\\a.png'), null);
    assert.equal(sanitizeRelativeAssetPath('https://evil.example/a.png'), null);
    assert.equal(sanitizeRelativeAssetPath('assets/CON.png'), null);
    assert.equal(sanitizeRelativeAssetPath('assets/nested/file.png'), null);
    assert.equal(sanitizeRelativeAssetPath('assets/foo\\bar.png'), null);
  });

  it('creates OS-safe unique category filenames for Korean and duplicate labels', async () => {
    const mapped = await buildCategoryMappings(['VIP 파트너', '글로벌 네트워크', 'VIP 파트너', 'AI/ML Lab']);
    assert.equal(mapped.length, 3);
    for (const entry of mapped) {
      assert.match(entry.safeFileName, /^[a-z0-9._-]+\.json$/);
    }
    assert.equal(new Set(mapped.map((m) => m.safeFileName)).size, 3);
  });

  it('deduplicates identical image assets by SHA-256 and detects tampering on validation', async () => {
    const c1 = makeCard({
      id: 'c1',
      ownerKey: 'MUST_BE_STRIPPED',
      scannedImage: SAMPLE_PNG_DATA_URI,
      notes: 'Met at summit',
    });
    const c2 = makeCard({
      id: 'c2',
      scannedImage: SAMPLE_PNG_DATA_URI, // identical bytes -> deduplicated
    });

    const archive = await buildWorkspaceBundle({ cards: [c1, c2], categories: ['VIP 파트너'] });
    assert.equal(Object.keys(archive.manifest.assets).length, 1);
    assert.equal(archive.manifest.secretPolicy, 'excluded');
    assert.equal('ownerKey' in archive.cards[0], false);
    assert.ok(archive.cards[0].scannedImage?.startsWith('assets/'));
    assert.equal(archive.history.length, 1);

    const validResult = await validateAndParseWorkspaceBundle(JSON.stringify(archive));
    assert.equal(validResult.valid, true);
    assert.equal(validResult.bundle?.verifiedAssetCount, 1);
    assert.equal(validResult.bundle?.cards[0].scannedImage, SAMPLE_PNG_DATA_URI);

    // Tamper with card data without updating manifest checksum -> must fail
    const tampered = structuredClone(archive);
    tampered.cards[0].data.nameKr = '변조됨';
    const tamperedResult = await validateAndParseWorkspaceBundle(JSON.stringify(tampered));
    assert.equal(tamperedResult.valid, false);
    assert.ok(tamperedResult.errors.some((e) => e.includes('checksum')));

    // Tamper with asset payload -> must fail SHA-256 digest verification
    const tamperedAsset = structuredClone(archive);
    const assetKey = Object.keys(tamperedAsset.assetPayloads)[0];
    tamperedAsset.assetPayloads[assetKey] = 'AAAA';
    const tamperedAssetResult = await validateAndParseWorkspaceBundle(JSON.stringify(tamperedAsset));
    assert.equal(tamperedAssetResult.valid, false);
    assert.ok(tamperedAssetResult.errors.some((e) => e.includes('SHA-256')));
  });
});

describe('Workspace Bundle Phase 2 — Disconnect Safety & Stale/Corrupt Lease Lock', () => {
  it('preserves previous valid manifest snapshot when USB disconnects mid-save', async () => {
    const root = new MemoryDirectoryHandle('usb-bundle');
    const dirHandle = root as unknown as FileSystemDirectoryHandle;

    const v1Archive = await buildWorkspaceBundle({
      cards: [makeCard({ id: 'v1-card', data: { ...makeCard().data, nameKr: '초기 명함' } })],
      categories: ['VIP 파트너'],
    });
    const firstSave = await saveWorkspaceBundleWithLock(dirHandle, v1Archive, 'ses-A');
    assert.equal(firstSave.saved, true);

    // Inject abrupt disconnect while writing v2 data/cards.json
    const dataDir = (await root.getDirectoryHandle('data')) as unknown as MemoryDirectoryHandle;
    dataDir.failWriteOnName = 'cards.json';

    const v2Archive = await buildWorkspaceBundle({
      cards: [makeCard({ id: 'v2-card', data: { ...makeCard().data, nameKr: '저장중 끊김' } })],
      categories: ['VIP 파트너'],
    });

    await assert.rejects(() => saveWorkspaceBundleWithLock(dirHandle, v2Archive, 'ses-A'));

    // Temp files must be cleaned up, and v1 bundle must still read & pass SHA-256!
    assert.equal(
      dataDir.getFileNames().some((n) => n.includes('.tmp.')),
      false
    );
    dataDir.failWriteOnName = null;
    const afterDisconnect = await readWorkspaceBundleFromDirectory(dirHandle);
    assert.equal(afterDisconnect.valid, true);
    assert.equal(afterDisconnect.bundle?.cards[0].id, 'v1-card');
    assert.equal(afterDisconnect.bundle?.cards[0].data.nameKr, '초기 명함');
  });

  it('blocks silent overwrite on active, stale, and corrupt locks and allows explicit recovery', async () => {
    const root = new MemoryDirectoryHandle('lock-dir');
    const dirHandle = root as unknown as FileSystemDirectoryHandle;

    // 1. Active lock from another device
    await acquireWorkspaceLock(dirHandle, 'ses-other', { deviceId: 'dev-other', ttlMs: 60_000 });
    const blockedActive = await acquireWorkspaceLock(dirHandle, 'ses-me', { deviceId: 'dev-me' });
    assert.equal(blockedActive.acquired, false);
    assert.equal(blockedActive.inspection.status, 'active_other');

    // Release from non-owner must be refused
    const badRelease = await releaseWorkspaceLock(dirHandle, 'ses-me', 'dev-me');
    assert.equal(badRelease, false);

    // 2. Stale lock (expired TTL heartbeat)
    const staleLock = {
      app: 'eerum',
      deviceId: 'dev-crashed',
      sessionId: 'ses-old',
      acquiredAt: '2026-01-01T00:00:00.000Z',
      heartbeatAt: '2026-01-01T00:00:00.000Z',
      ttlMs: 30_000,
    };
    const fh = await dirHandle.getFileHandle(WORKSPACE_LOCK_FILENAME, { create: true });
    const w = await fh.createWritable();
    await w.write(JSON.stringify(staleLock));
    await w.close();

    const staleCheck = await inspectWorkspaceLock(dirHandle, 'ses-me', Date.now(), 'dev-me');
    assert.equal(staleCheck.status, 'stale');

    const refusedStale = await acquireWorkspaceLock(dirHandle, 'ses-me', { deviceId: 'dev-me' });
    assert.equal(refusedStale.acquired, false);
    assert.equal(refusedStale.inspection.status, 'stale');

    const recovered = await acquireWorkspaceLock(dirHandle, 'ses-me', {
      deviceId: 'dev-me',
      forceTakeover: true,
    });
    assert.equal(recovered.acquired, true);
    assert.equal(recovered.inspection.status, 'owned');

    const hbOk = await heartbeatWorkspaceLock(dirHandle, 'ses-me', 'dev-me');
    assert.equal(hbOk, true);
    const released = await releaseWorkspaceLock(dirHandle, 'ses-me', 'dev-me');
    assert.equal(released, true);

    // 3. Corrupt lock file
    const corruptFh = await dirHandle.getFileHandle(WORKSPACE_LOCK_FILENAME, { create: true });
    const corruptW = await corruptFh.createWritable();
    await corruptW.write('{broken-json');
    await corruptW.close();

    const corruptCheck = await acquireWorkspaceLock(dirHandle, 'ses-me', { deviceId: 'dev-me' });
    assert.equal(corruptCheck.acquired, false);
    assert.equal(corruptCheck.inspection.status, 'corrupt');
  });
});

describe('Workspace Bundle Phase 3 — AEAD Encryption & Conflict Resolution', () => {
  it('encrypts with AES-GCM 256, rejects wrong passphrase/tampering, and validates SHA-256 on decrypt', async () => {
    const archive = await buildWorkspaceBundle({
      cards: [makeCard({ id: 'enc-1', scannedImage: SAMPLE_PNG_DATA_URI })],
      categories: ['VIP 파트너'],
    });
    const encrypted = await encryptWorkspaceBundleArchive(archive, 'strong-passphrase-123');
    assert.equal(encrypted.format, 'eerum_workspace_bundle_encrypted_v1');

    const wrongPass = await decryptAndValidateWorkspaceBundle(encrypted, 'wrong-passphrase');
    assert.equal(wrongPass.valid, false);

    const tampered = { ...encrypted, ciphertext: 'AAAA' + encrypted.ciphertext.slice(4) };
    const tamperedResult = await decryptAndValidateWorkspaceBundle(
      tampered,
      'strong-passphrase-123'
    );
    assert.equal(tamperedResult.valid, false);

    const ok = await decryptAndValidateWorkspaceBundle(encrypted, 'strong-passphrase-123');
    assert.equal(ok.valid, true);
    assert.equal(ok.bundle?.cards[0].id, 'enc-1');
    assert.equal(ok.bundle?.verifiedAssetCount, 1);
  });

  it('skips identical duplicates and resolves diverged multi-device conflicts cleanly', () => {
    const identicalLocal = makeCard({ id: 'same-id' });
    const identicalIncoming = makeCard({ id: 'same-id' });

    const forkLocal = makeCard({
      id: 'fork-id',
      updatedAt: '2026-12-10T00:00:00.000Z',
      notes: 'Local note',
    });
    const forkIncoming = makeCard({
      id: 'fork-id',
      slug: 'shared-slug',
      updatedAt: '2026-12-12T00:00:00.000Z',
      notes: 'Remote note',
      data: { ...makeCard().data, titleKr: '대표이사' },
    });

    const mergeLocal = makeCard({
      id: 'merge-id',
      updatedAt: '2026-12-10T00:00:00.000Z',
      notes: 'Met in Seoul',
      data: { ...makeCard().data, email: 'merge@example.com', linkedinUrl: 'https://linkedin.com/in/m' },
    });
    const mergeIncoming = makeCard({
      id: 'merge-id',
      updatedAt: '2026-12-15T00:00:00.000Z',
      notes: 'Follow-up in Busan',
      data: { ...makeCard().data, email: 'merge@example.com', linkedinUrl: '', instagramUrl: '@merged' },
    });

    const brandNewIncoming = makeCard({
      id: 'brand-new',
      data: { ...makeCard().data, email: 'new@example.com', phoneRaw: '01099998888' },
    });

    const { conflicts, identicalCount, newCount } = detectBundleCardConflicts(
      [identicalLocal, forkLocal, mergeLocal],
      [identicalIncoming, forkIncoming, mergeIncoming, brandNewIncoming]
    );
    assert.equal(identicalCount, 1);
    assert.equal(newCount, 1);
    assert.equal(conflicts.length, 2);

    const summary = applyBundleConflictResolutions(
      [identicalLocal, forkLocal, mergeLocal],
      [identicalIncoming, forkIncoming, mergeIncoming, brandNewIncoming],
      conflicts,
      {
        'fork-id': 'keep_both',
        'merge-id': 'merge_fields',
      }
    );

    assert.equal(summary.identicalSkippedCount, 1);
    assert.equal(summary.addedCount, 1);
    assert.equal(summary.forkedCount, 1);
    assert.equal(summary.mergedCount, 1);
    assert.equal(summary.cards.length, 5); // 3 original + 1 forked + 1 brand new

    const forkedCard = summary.cards.find((c) => c.id.startsWith('fork-id-fork-'));
    assert.ok(forkedCard);
    assert.equal(forkedCard.slug, undefined); // Slug cleared to avoid collisions

    const mergedCard = summary.cards.find((c) => c.id === 'merge-id');
    assert.ok(mergedCard);
    assert.equal(mergedCard.data.linkedinUrl, 'https://linkedin.com/in/m'); // Preserved from older side
    assert.equal(mergedCard.data.instagramUrl, '@merged'); // Taken from newer side
    assert.ok(mergedCard.notes?.includes('Met in Seoul'));
    assert.ok(mergedCard.notes?.includes('Follow-up in Busan'));
  });
});

describe('Tailscale Remote Bundle Connector', () => {
  it('enforces HTTPS for remote hosts, allows loopback, rejects embedded credentials, and isolates URL key', () => {
    assert.equal(isDeviceOnlyKey(TAILSCALE_REMOTE_URL_KEY), true);
    assert.equal(validateRemoteBundleEndpoint('https://main-pc.tail1234.ts.net/bundle').valid, true);
    assert.equal(validateRemoteBundleEndpoint('http://127.0.0.1:8787/bundle').valid, true);
    assert.equal(validateRemoteBundleEndpoint('http://main-pc.tail1234.ts.net/bundle').valid, false);
    assert.equal(validateRemoteBundleEndpoint('https://user:pass@main-pc.tail1234.ts.net/bundle').valid, false);
    assert.equal(validateRemoteBundleEndpoint('file:///etc/passwd').valid, false);
  });

  it('sends Bearer auth on pull/push and surfaces HTTP 401/404 clearly', async () => {
    const originalFetch = globalThis.fetch;
    const calls: Array<{ url: string; method: string; auth: string | null }> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      calls.push({
        url: String(input),
        method: init?.method || 'GET',
        auth: headers.get('Authorization'),
      });
      if (init?.method === 'PUT') {
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      if (headers.get('Authorization') !== 'Bearer good-token') {
        return new Response('Unauthorized', { status: 401 });
      }
      return new Response('{"manifest":{"format":"eerum_workspace_bundle_v1"}}', {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    try {
      await assert.rejects(
        () => pullRemoteWorkspaceBundle('https://main-pc.tail1234.ts.net/bundle', { bearerToken: 'bad' }),
        /401/
      );

      const pulled = await pullRemoteWorkspaceBundle('https://main-pc.tail1234.ts.net/bundle', {
        bearerToken: 'good-token',
      });
      assert.ok(pulled.text.includes('eerum_workspace_bundle_v1'));

      const pushed = await pushRemoteWorkspaceBundle(
        'https://main-pc.tail1234.ts.net/bundle',
        '{"ok":true}',
        { bearerToken: 'good-token' }
      );
      assert.equal(pushed.bytesWritten, 11);
      assert.equal(calls[1].auth, 'Bearer good-token');
      assert.equal(calls[2].method, 'PUT');
      assert.equal(calls[2].auth, 'Bearer good-token');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe('Cloud Sync 2.2 — Zero-Knowledge E2E Encryption', () => {
  it('encrypts wallet cards with AES-GCM 256, binds syncId as AAD, rejects tampering, and keeps key in #k= fragment', async () => {
    const {
      buildCloudSyncShareUrl,
      decryptWalletEnvelope,
      encryptWalletEnvelope,
      parseSyncKeyFromHash,
    } = await import('../src/utils/syncWallet');
    const { isValidEncryptedSyncEnvelope } = await import('../src/types/api');
    const { isDeviceOnlyKey, isSecretKeyName } = await import('../src/utils/storagePersistence');

    const syncId = 'sync_0123456789abcdef01234567';
    const rawKey = new Uint8Array(32);
    crypto.getRandomValues(rawKey);
    const syncKey = Buffer.from(rawKey)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const cards = [makeCard({ id: 'sync-card-1', notes: '민감한 고객 메모' })];
    const envelope = await encryptWalletEnvelope(cards, syncId, syncKey);

    assert.equal(isValidEncryptedSyncEnvelope(envelope), true);
    assert.equal(JSON.stringify(envelope).includes('민감한 고객 메모'), false);

    // Valid round-trip
    const decrypted = await decryptWalletEnvelope(envelope, syncId, syncKey);
    assert.ok(decrypted);
    assert.equal(decrypted[0].id, 'sync-card-1');
    assert.equal(decrypted[0].notes, '민감한 고객 메모');

    // AAD binding: wrong syncId must fail decryption
    const wrongIdResult = await decryptWalletEnvelope(
      envelope,
      'sync_fedcba9876543210fedcba98',
      syncKey
    );
    assert.equal(wrongIdResult, null);

    // Tampered ciphertext must fail authentication
    const tampered = { ...envelope, ct: 'AAAA' + envelope.ct.slice(4) };
    const tamperedResult = await decryptWalletEnvelope(tampered, syncId, syncKey);
    assert.equal(tamperedResult, null);

    // URL fragment (#k=) never appears in query string sent to server
    const shareUrl = buildCloudSyncShareUrl('https://eerum.goguma.app', syncId, syncKey);
    const parsedUrl = new URL(shareUrl);
    assert.equal(parsedUrl.searchParams.get('sync'), syncId);
    assert.equal(parsedUrl.searchParams.get('k'), null);
    assert.equal(parseSyncKeyFromHash(parsedUrl.hash), syncKey);

    // Sync ID and Sync Key are strictly excluded from Workspace Bundles
    assert.equal(isDeviceOnlyKey('eerum_card_sync_id_acc1'), true);
    assert.equal(isDeviceOnlyKey('eerum_card_sync_key_acc1'), true);
    assert.equal(isSecretKeyName('sync_key'), true);
  });
});

describe('Card Palette Extractor — 2.3 Stage 3', () => {
  function fillRect(
    buf: Uint8ClampedArray,
    w: number,
    h: number,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    r: number,
    g: number,
    b: number
  ) {
    for (let y = Math.max(0, y0); y < Math.min(h, y1); y += 1) {
      for (let x = Math.max(0, x0); x < Math.min(w, x1); x += 1) {
        const i = (y * w + x) * 4;
        buf[i] = r;
        buf[i + 1] = g;
        buf[i + 2] = b;
        buf[i + 3] = 255;
      }
    }
  }

  it('extracts ivory paper background and chromatic teal accent for light cards', () => {
    const w = 40;
    const h = 24;
    const buf = new Uint8ClampedArray(w * h * 4);
    fillRect(buf, w, h, 0, 0, w, h, 246, 243, 236); // ivory paper
    fillRect(buf, w, h, 8, 7, 16, 15, 16, 118, 110); // teal logo mark
    fillRect(buf, w, h, 18, 10, 32, 13, 30, 30, 34); // dark text

    const palette = extractPaletteFromPixels(buf, w, h);
    assert.equal(palette.isLightBackground, true);
    assert.equal(palette.baseTheme, 'pure_white');
    const bg = parseHexColor(palette.backgroundHex, { r: 0, g: 0, b: 0 });
    const ac = parseHexColor(palette.accentHex, { r: 0, g: 0, b: 0 });
    assert.ok(bg.r > 230 && bg.g > 225 && bg.b > 220, `expected light ivory bg, got ${palette.backgroundHex}`);
    assert.ok(ac.g > ac.r && ac.b > ac.r, `expected teal-ish accent, got ${palette.accentHex}`);
    assert.ok(getContrastRatio(ac, bg) >= 3.0);
  });

  it('extracts obsidian background and warm amber accent for dark cards', () => {
    const w = 40;
    const h = 24;
    const buf = new Uint8ClampedArray(w * h * 4);
    fillRect(buf, w, h, 0, 0, w, h, 18, 20, 24); // dark obsidian card
    fillRect(buf, w, h, 6, 8, 14, 16, 217, 154, 62); // warm gold/amber accent

    const palette = extractPaletteFromPixels(buf, w, h);
    assert.equal(palette.isLightBackground, false);
    assert.equal(palette.baseTheme, 'sumi_ink');
    const bg = parseHexColor(palette.backgroundHex, { r: 255, g: 255, b: 255 });
    const ac = parseHexColor(palette.accentHex, { r: 0, g: 0, b: 0 });
    assert.ok(bg.r < 40 && bg.g < 40 && bg.b < 45, `expected dark bg, got ${palette.backgroundHex}`);
    assert.ok(ac.r > ac.b, `expected warm accent, got ${palette.accentHex}`);
    assert.ok(getContrastRatio(ac, bg) >= 3.0);
  });

  it('handles pure monochrome cards cleanly with readable ink contrast', () => {
    const w = 32;
    const h = 20;
    const buf = new Uint8ClampedArray(w * h * 4);
    fillRect(buf, w, h, 0, 0, w, h, 250, 250, 250);
    fillRect(buf, w, h, 8, 8, 24, 12, 24, 24, 27);

    const palette = extractPaletteFromPixels(buf, w, h);
    assert.equal(palette.isLightBackground, true);
    assert.equal(palette.baseTheme, 'pure_white');
    const bg = parseHexColor(palette.backgroundHex, { r: 0, g: 0, b: 0 });
    const ac = parseHexColor(palette.accentHex, { r: 255, g: 255, b: 255 });
    assert.ok(getContrastRatio(ac, bg) >= 3.0);
    assert.ok(palette.swatches.length >= 2);
  });
});

