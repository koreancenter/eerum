import { StoredCard } from '../types/card';
import { getAccountBioVaultKey } from './accountStorage';
import {
  type EncryptedEnvelope,
  isEncryptedEnvelope,
  setActiveSessionKey,
  getActiveSessionKey,
  getActiveSessionPin,
  clearActiveSessionKey,
} from './vaultSession';

export {
  type EncryptedEnvelope,
  isEncryptedEnvelope,
  setActiveSessionKey,
  getActiveSessionKey,
  getActiveSessionPin,
  clearActiveSessionKey,
};

const PBKDF2_ITERATIONS = 100000;
const VAULT_VERIFY_PAYLOAD = 'GOGUMA_CARD_VAULT_INTEGRITY_CHECK_TOKEN_v1';

// Helpers for Base64 and ArrayBuffer conversion
export function bufferToBase64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.byteLength; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBuffer(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBufferView(view: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy;
}

/**
 * Derives a 256-bit AES-GCM key from user PIN and salt using PBKDF2 with SHA-256
 */
export async function deriveKeyFromPin(pin: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const pinBuffer = enc.encode(`goguma_card_secure_pin_${pin}`);

  const baseKey = await crypto.subtle.importKey(
    'raw',
    pinBuffer,
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBufferView(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    true, // Extractable for enclave wrapping if needed
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypts arbitrary plaintext string into an AES-GCM 256-bit EncryptedEnvelope
 */
export async function encryptTextWithKey(plaintext: string, key: CryptoKey, salt?: Uint8Array): Promise<EncryptedEnvelope> {
  const enc = new TextEncoder();
  const encodedData = enc.encode(plaintext);

  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);

  const saltBytes = salt ? toArrayBufferView(salt) : new Uint8Array(16);
  if (!salt) crypto.getRandomValues(saltBytes);

  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encodedData
  );

  return {
    __encrypted: true,
    version: 1,
    algo: 'AES-GCM-256',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: bufferToBase64(saltBytes),
    iv: bufferToBase64(iv),
    ciphertext: bufferToBase64(encryptedBuffer),
  };
}

/**
 * Decrypts an AES-GCM EncryptedEnvelope using provided CryptoKey
 */
export async function decryptTextWithKey(envelope: EncryptedEnvelope, key: CryptoKey): Promise<string> {
  const iv = base64ToBuffer(envelope.iv);
  const ciphertext = base64ToBuffer(envelope.ciphertext);

  const decryptedBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    ciphertext
  );

  return new TextDecoder().decode(decryptedBuffer);
}

/**
 * Encrypts plaintext string using user PIN directly
 */
export async function encryptTextWithPin(plaintext: string, pin: string): Promise<EncryptedEnvelope> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const key = await deriveKeyFromPin(pin, salt);
  return encryptTextWithKey(plaintext, key, salt);
}

/**
 * Decrypts an EncryptedEnvelope using user PIN
 */
export async function decryptTextWithPin(envelope: EncryptedEnvelope, pin: string): Promise<string> {
  const salt = base64ToBuffer(envelope.salt);
  const key = await deriveKeyFromPin(pin, salt);
  return decryptTextWithKey(envelope, key);
}

/**
 * Creates an integrity verification token for the PIN.
 * This ensures PIN correctness can be verified without storing raw PIN or vulnerable hashes.
 */
export async function createPinVerificationToken(pin: string): Promise<string> {
  const envelope = await encryptTextWithPin(VAULT_VERIFY_PAYLOAD, pin);
  return JSON.stringify(envelope);
}

/**
 * Verifies if entered PIN can decrypt the stored integrity verification token.
 */
export async function verifyPinWithToken(
  enteredPin: string,
  tokenString: string,
  options?: { activateSession?: boolean }
): Promise<{ valid: boolean; key?: CryptoKey }> {
  try {
    const envelope = JSON.parse(tokenString) as EncryptedEnvelope;
    if (!isEncryptedEnvelope(envelope)) return { valid: false };

    const salt = base64ToBuffer(envelope.salt);
    const key = await deriveKeyFromPin(enteredPin, salt);
    const decrypted = await decryptTextWithKey(envelope, key);

    if (decrypted === VAULT_VERIFY_PAYLOAD) {
      if (options?.activateSession !== false) {
        setActiveSessionKey(key, enteredPin);
      }
      return { valid: true, key };
    }
    return { valid: false };
  } catch {
    return { valid: false };
  }
}

/**
 * Encrypts an array of StoredCards into an AES-GCM 256-bit envelope
 */
export async function encryptCardsVault(cards: StoredCard[], keyOrPin: CryptoKey | string): Promise<EncryptedEnvelope> {
  const jsonStr = JSON.stringify(cards);
  if (typeof keyOrPin === 'string') {
    return encryptTextWithPin(jsonStr, keyOrPin);
  }
  return encryptTextWithKey(jsonStr, keyOrPin);
}

/**
 * Decrypts an encrypted envelope into an array of StoredCards
 */
export async function decryptCardsVault(envelope: EncryptedEnvelope, keyOrPin: CryptoKey | string): Promise<StoredCard[]> {
  let jsonStr = '';
  if (typeof keyOrPin === 'string') {
    jsonStr = await decryptTextWithPin(envelope, keyOrPin);
  } else {
    jsonStr = await decryptTextWithKey(envelope, keyOrPin);
  }
  const parsed = JSON.parse(jsonStr);
  return Array.isArray(parsed) ? parsed : [];
}

const BIO_KEY_DB_NAME = 'eerum_device_enclave_v1';
const BIO_KEY_STORE_NAME = 'wrapping_keys';

function openBiometricKeyDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(BIO_KEY_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(BIO_KEY_STORE_NAME)) {
          db.createObjectStore(BIO_KEY_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function getOrCreateNonExtractableBioKey(storageKey: string): Promise<CryptoKey | null> {
  const db = await openBiometricKeyDb();
  if (!db) return null;
  try {
    const existing = await new Promise<CryptoKey | null>((resolve) => {
      const tx = db.transaction(BIO_KEY_STORE_NAME, 'readonly');
      const req = tx.objectStore(BIO_KEY_STORE_NAME).get(storageKey);
      req.onsuccess = () => resolve((req.result as CryptoKey | undefined) || null);
      req.onerror = () => resolve(null);
    });
    if (existing) return existing;

    const generated = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false, // Non-extractable: key material never exposed to JS or localStorage
      ['encrypt', 'decrypt']
    );

    await new Promise<void>((resolve) => {
      const tx = db.transaction(BIO_KEY_STORE_NAME, 'readwrite');
      tx.objectStore(BIO_KEY_STORE_NAME).put(generated, storageKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });

    return generated;
  } catch {
    return null;
  } finally {
    db.close();
  }
}

async function readNonExtractableBioKey(storageKey: string): Promise<CryptoKey | null> {
  const db = await openBiometricKeyDb();
  if (!db) return null;
  try {
    return await new Promise<CryptoKey | null>((resolve) => {
      const tx = db.transaction(BIO_KEY_STORE_NAME, 'readonly');
      const req = tx.objectStore(BIO_KEY_STORE_NAME).get(storageKey);
      req.onsuccess = () => resolve((req.result as CryptoKey | undefined) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    db.close();
  }
}

async function deleteNonExtractableBioKey(storageKey: string): Promise<void> {
  const db = await openBiometricKeyDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(BIO_KEY_STORE_NAME, 'readwrite');
      tx.objectStore(BIO_KEY_STORE_NAME).delete(storageKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore cleanup failure
  } finally {
    db.close();
  }
}

async function deriveKeyFromPrfSecret(prfSecret: Uint8Array, salt: Uint8Array): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    toArrayBufferView(prfSecret),
    { name: 'HKDF' },
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: toArrayBufferView(salt),
      info: new TextEncoder().encode('eerum-webauthn-vault-wrap-v2'),
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Enclave Key Wrapping for Biometric Authentication:
 * Wraps the vault encryption key using either hardware WebAuthn PRF output
 * or a non-extractable device-bound CryptoKey stored in IndexedDB (never derived from localStorage).
 */
export async function linkBiometricsToVault(
  pin: string,
  credentialId: string,
  accountId?: string | null,
  prfSecret?: ArrayBuffer | Uint8Array | null
): Promise<void> {
  if (typeof window === 'undefined' || !credentialId) return;
  const storageKey = getAccountBioVaultKey(accountId);
  if (!storageKey) return;
  try {
    const salt = new Uint8Array(16);
    crypto.getRandomValues(salt);
    const pinKey = await deriveKeyFromPin(pin, salt);
    const rawPinKey = await crypto.subtle.exportKey('raw', pinKey);

    let wrappingKey: CryptoKey | null = null;
    let wrapMode: 'prf' | 'idb-nonextractable' = 'idb-nonextractable';
    let prfSalt: Uint8Array | null = null;

    if (prfSecret && prfSecret.byteLength >= 16) {
      const saltBytes = toArrayBufferView(new Uint8Array(16));
      crypto.getRandomValues(saltBytes);
      prfSalt = saltBytes;
      const prfBytes = prfSecret instanceof Uint8Array ? prfSecret : new Uint8Array(prfSecret);
      wrappingKey = await deriveKeyFromPrfSecret(prfBytes, saltBytes);
      wrapMode = 'prf';
    } else {
      wrappingKey = await getOrCreateNonExtractableBioKey(storageKey);
      wrapMode = 'idb-nonextractable';
    }

    if (!wrappingKey) return;

    const iv = new Uint8Array(12);
    crypto.getRandomValues(iv);
    const wrappedKeyBuffer = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, wrappingKey, rawPinKey);

    const vaultToken = {
      version: 2,
      mode: wrapMode,
      salt: bufferToBase64(salt),
      ...(prfSalt ? { prfSalt: bufferToBase64(prfSalt) } : {}),
      iv: bufferToBase64(iv),
      wrapped: bufferToBase64(wrappedKeyBuffer),
    };

    localStorage.setItem(storageKey, JSON.stringify(vaultToken));
  } catch (err) {
    console.warn('Biometric vault link notice:', err);
  }
}

/**
 * Unwraps the vault encryption key upon successful WebAuthn biometric assertion.
 */
export async function unlockVaultWithBiometrics(
  credentialId: string,
  accountId?: string | null,
  prfSecret?: ArrayBuffer | Uint8Array | null
): Promise<CryptoKey | null> {
  if (typeof window === 'undefined' || !credentialId) return null;
  const storageKey = getAccountBioVaultKey(accountId);
  if (!storageKey) return null;
  try {
    const rawToken = localStorage.getItem(storageKey);
    if (!rawToken) return null;
    const token = JSON.parse(rawToken) as {
      version?: number;
      mode?: string;
      prfSalt?: string;
      iv?: string;
      wrapped?: string;
    };

    // Reject legacy v1 tokens derived from plaintext localStorage credentialId
    if (token.version !== 2 || !token.iv || !token.wrapped) {
      return null;
    }

    let wrappingKey: CryptoKey | null = null;
    if (token.mode === 'prf') {
      if (!prfSecret || !token.prfSalt) return null;
      const prfBytes = prfSecret instanceof Uint8Array ? prfSecret : new Uint8Array(prfSecret);
      wrappingKey = await deriveKeyFromPrfSecret(prfBytes, base64ToBuffer(token.prfSalt));
    } else if (token.mode === 'idb-nonextractable') {
      wrappingKey = await readNonExtractableBioKey(storageKey);
    }

    if (!wrappingKey) return null;

    const iv = base64ToBuffer(token.iv);
    const wrappedBytes = base64ToBuffer(token.wrapped);

    const rawPinKey = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, wrappingKey, wrappedBytes);
    const importedVaultKey = await crypto.subtle.importKey(
      'raw',
      rawPinKey,
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt']
    );

    setActiveSessionKey(importedVaultKey, null);
    return importedVaultKey;
  } catch (err) {
    console.warn('Biometric vault unlock notice:', err);
    return null;
  }
}

export function getBiometricVaultSalt(accountId?: string | null): Uint8Array<ArrayBuffer> | null {
  if (typeof window === 'undefined') return null;
  const storageKey = getAccountBioVaultKey(accountId);
  if (!storageKey) return null;
  try {
    const rawToken = localStorage.getItem(storageKey);
    if (!rawToken) return null;
    const token = JSON.parse(rawToken) as { salt?: unknown };
    if (typeof token?.salt !== 'string' || !token.salt) return null;
    return base64ToBuffer(token.salt);
  } catch {
    return null;
  }
}

export function clearBiometricVault(accountId?: string | null): void {
  if (typeof window === 'undefined') return;
  const storageKey = getAccountBioVaultKey(accountId);
  if (!storageKey) return;
  localStorage.removeItem(storageKey);
  void deleteNonExtractableBioKey(storageKey);
}
