import { StoredCard } from "../types/card";
import {
  type EncryptedSyncEnvelope,
  isValidEncryptedSyncEnvelope,
  isValidSyncId,
  isValidSyncKey,
} from "../types/api";
import {
  getAccountSyncIdKey,
  getAccountSyncKeyStorageKey,
  resolveAccountId,
} from "./accountStorage";
import { base64ToBuffer, bufferToBase64 } from "./cryptoVault";

const SYNC_IV_BYTES = 12;
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToBase64Url(bytes: Uint8Array): string {
  return bufferToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64Url: string): Uint8Array<ArrayBuffer> {
  const padded = b64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return base64ToBuffer(padded + '='.repeat(padLen));
}

async function importSyncAesKey(syncKeyB64Url: string): Promise<CryptoKey> {
  const raw = base64UrlToBytes(syncKeyB64Url);
  if (raw.byteLength !== 32) {
    throw new Error('Sync key must be 256 bits (32 bytes)');
  }
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

/**
 * Encrypts wallet cards into a zero-knowledge AES-GCM 256 envelope.
 * Binds `syncId` as AAD so ciphertext cannot be replayed under a different Sync ID.
 */
export async function encryptWalletEnvelope(
  cards: StoredCard[],
  syncId: string,
  syncKeyB64Url: string
): Promise<EncryptedSyncEnvelope> {
  const key = await importSyncAesKey(syncKeyB64Url);
  const iv = crypto.getRandomValues(new Uint8Array(SYNC_IV_BYTES));
  const plaintext = textEncoder.encode(JSON.stringify(cards));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: textEncoder.encode(syncId) },
    key,
    plaintext
  );
  return {
    v: 1,
    alg: 'AES-GCM',
    iv: bufferToBase64(iv),
    ct: bufferToBase64(new Uint8Array(ciphertext)),
  };
}

/**
 * Decrypts and validates a zero-knowledge AES-GCM 256 wallet envelope.
 * Returns null if the key is wrong, the ciphertext was tampered, or AAD mismatches.
 */
export async function decryptWalletEnvelope(
  envelope: EncryptedSyncEnvelope,
  syncId: string,
  syncKeyB64Url: string
): Promise<StoredCard[] | null> {
  if (!isValidEncryptedSyncEnvelope(envelope) || !isValidSyncKey(syncKeyB64Url)) {
    return null;
  }
  try {
    const key = await importSyncAesKey(syncKeyB64Url);
    const iv = base64ToBuffer(envelope.iv);
    const ct = base64ToBuffer(envelope.ct);
    const plaintextBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: textEncoder.encode(syncId) },
      key,
      ct
    );
    const parsed = JSON.parse(textDecoder.decode(plaintextBuffer));
    return Array.isArray(parsed) ? (parsed as StoredCard[]) : null;
  } catch {
    return null;
  }
}

// 1. 현재 계정의 Sync ID 가져오기 (없으면 새로 생성; 미로그인 시 생성하지 않음)
export function getOrCreateSyncId(accountId?: string | null): string {
  const key = getAccountSyncIdKey(accountId);
  if (!key) return "";
  let id = localStorage.getItem(key);
  if (!id || !isValidSyncId(id)) {
    id = "sync_" + crypto.randomUUID().replace(/-/g, "").slice(0, 24);
    localStorage.setItem(key, id);
  }
  return id;
}

// 1b. 현재 계정의 클라이언트 전용 E2E 암호화 키 가져오기 (서버에 절대 전송하지 않음)
export function getOrCreateSyncKey(accountId?: string | null): string {
  const storageKey = getAccountSyncKeyStorageKey(accountId);
  if (!storageKey) return "";
  let value = localStorage.getItem(storageKey);
  if (!value || !isValidSyncKey(value)) {
    const randomBytes = crypto.getRandomValues(new Uint8Array(32));
    value = bytesToBase64Url(randomBytes);
    localStorage.setItem(storageKey, value);
  }
  return value;
}

/**
 * Builds a zero-knowledge sync link where the decryption key lives strictly inside
 * the URL hash fragment (`#k=...`), which browsers never send to HTTP servers.
 */
export function buildCloudSyncShareUrl(
  origin: string,
  syncId: string,
  syncKey: string
): string {
  const base = `${origin}?sync=${encodeURIComponent(syncId)}`;
  return syncKey && isValidSyncKey(syncKey)
    ? `${base}#k=${encodeURIComponent(syncKey)}`
    : base;
}

export function parseSyncKeyFromHash(hash: string): string | null {
  if (!hash) return null;
  const cleaned = hash.startsWith('#') ? hash.slice(1) : hash;
  const params = new URLSearchParams(cleaned);
  const candidate = params.get('k');
  return candidate && isValidSyncKey(candidate) ? candidate.trim() : null;
}

// 2. 다른 기기의 Sync ID(+ URL #k= 프래그먼트 키)로 복호화하여 최신 보관함 가져오기
export async function pullWalletFromEdge(
  syncId: string,
  accountId?: string | null,
  syncKeyOverride?: string | null
): Promise<StoredCard[] | null> {
  if (!isValidSyncId(syncId)) return null;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(`/api/sync?id=${encodeURIComponent(syncId)}`, {
      signal: controller.signal,
      headers: { 'Accept': 'application/json' }
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      if (!data || !data.success) return null;

      const syncIdStorageKey = getAccountSyncIdKey(accountId);
      const syncKeyStorageKey = getAccountSyncKeyStorageKey(accountId);

      // Preferred zero-knowledge encrypted envelope path
      if (data.encrypted && isValidEncryptedSyncEnvelope(data.envelope)) {
        const effectiveKey =
          (syncKeyOverride && isValidSyncKey(syncKeyOverride) ? syncKeyOverride.trim() : '') ||
          (syncKeyStorageKey ? localStorage.getItem(syncKeyStorageKey) || '' : '');
        if (!effectiveKey || !isValidSyncKey(effectiveKey)) {
          return null;
        }
        const decrypted = await decryptWalletEnvelope(data.envelope, syncId, effectiveKey);
        if (!decrypted) return null;

        if (syncIdStorageKey) localStorage.setItem(syncIdStorageKey, syncId);
        if (syncKeyStorageKey) localStorage.setItem(syncKeyStorageKey, effectiveKey);
        return decrypted;
      }

      // Legacy plaintext fallback (upgraded to encrypted automatically on next push)
      if (Array.isArray(data.cards)) {
        if (syncIdStorageKey) {
          localStorage.setItem(syncIdStorageKey, syncId);
        }
        return data.cards;
      }
    }
  } catch {
    // Non-blocking local-first fallback
    clearTimeout(timeoutId);
  }
  return null;
}

// 3. 현재 로컬 보관함 목록을 종단간 암호화하여 백그라운드 동기화 (오프라인/에러/미로그인 시 조용히 스킵)
export async function pushWalletToEdge(
  cards: StoredCard[],
  accountId?: string | null
): Promise<void> {
  if (!resolveAccountId(accountId)) return;
  if (!cards || !Array.isArray(cards) || cards.length === 0) return;
  if (typeof crypto === 'undefined' || !crypto.subtle) return;
  const syncId = getOrCreateSyncId(accountId);
  const syncKey = getOrCreateSyncKey(accountId);
  if (!syncId || !syncKey) return;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const envelope = await encryptWalletEnvelope(cards, syncId, syncKey);
    const res = await fetch("/api/sync", {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify({ syncId, envelope }),
    });
    clearTimeout(timeoutId);

    if (!res.ok) {
      // Local fallback without throwing
      return;
    }
  } catch {
    // Quiet fail-safe: local-first storage preserves all cards in browser localStorage
    clearTimeout(timeoutId);
  }
}

export interface PublishCardResult {
  ok: boolean;
  forbidden?: boolean;
  ownerKey?: string;
  id?: string;
  slug?: string;
  error?: string;
}

/**
 * Publishes or updates a personal public card (`isMyCard === true` with a `slug`)
 * to `/api/cards`, sending the card's secret `ownerKey` in both the `X-Owner-Key` header
 * and JSON payload for SHA-256 ownership verification.
 */
export async function publishPublicCardToEdge(
  card: StoredCard
): Promise<PublishCardResult> {
  if (!card?.isMyCard || !card.slug) {
    return { ok: false, error: 'Not a public personal card' };
  }

  const ownerKey = (card.ownerKey || card.owner_key || '').trim();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (ownerKey) {
      headers['X-Owner-Key'] = ownerKey;
    }

    const res = await fetch('/api/cards', {
      method: 'POST',
      signal: controller.signal,
      headers,
      body: JSON.stringify({
        ...card,
        ownerKey: ownerKey || undefined,
        owner_key: ownerKey || undefined,
      }),
    });
    clearTimeout(timeoutId);

    const payload = await res.json().catch(() => null);
    if (res.status === 403) {
      return {
        ok: false,
        forbidden: true,
        error: payload?.error || 'Forbidden: invalid ownerKey for slug',
      };
    }

    if (!res.ok || !payload?.success) {
      return {
        ok: false,
        error: payload?.error || `HTTP ${res.status}`,
      };
    }

    return {
      ok: true,
      id: payload.id,
      slug: payload.slug,
      ownerKey: payload.ownerKey || ownerKey || undefined,
    };
  } catch {
    clearTimeout(timeoutId);
    // Quiet local-first fallback when offline
    return { ok: false, error: 'Network unavailable' };
  }
}
