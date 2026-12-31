const DEVICE_ID_STORAGE_KEY = 'eerum_device_id_v1';

/**
 * Strictly device-local settings & caches that must NEVER be copied into a portable Workspace Bundle.
 */
export const DEVICE_ONLY_KEY_PREFIXES = [
  'eerum_app_theme',
  'eerum_locale',
  'eerum_device_id_v1',
  'eerum_vault_sort_by',
  'eerum_last_backup_at',
  'eerum_last_folder_backup_at',
  'eerum_backup_nudge_dismissed_at',
  'eerum_backup_dir_handle',
  'eerum_lazy_pin_dismissed',
  'eerum_onboarding_import_prompt_done',
  'eerum_local_snapshots_v1',
  'eerum_session_locked',
  'eerum_pin_last_verified_at',
  'eerum_local_accounts_v1',
  'eerum_active_account_session',
  'eerum_legacy_migrated_v1',
  'eerum_tailscale_remote_url_v1',
  'eerum_card_sync_id',
  'eerum_card_sync_key',
] as const;

/**
 * Portable workspace configuration keys eligible for inclusion in Workspace Bundles.
 */
export const PORTABLE_WORKSPACE_KEY_PREFIXES = [
  'eerum_categories',
  'eerum_card_theme_map_v1',
  'eerum_last_used_card_theme_v1',
] as const;

/**
 * Patterns identifying secret material that must NEVER enter a portable bundle.
 */
const SECRET_KEY_PATTERN =
  /(^|[_-])(api[-_]?key|secret|token|oauth|password|passphrase|private[-_]?key|pin[-_]?hash|pin[-_]?vault|bio[-_]?vault|bio[-_]?credential|owner[-_]?key|sync[-_]?id|sync[-_]?key|access[-_]?token|refresh[-_]?token|client[-_]?secret)($|[_-])/i;

const SECRET_CARD_FIELDS = new Set<string>([
  'ownerKey',
  'owner_key',
  'apiKey',
  'api_key',
  'oauthToken',
  'oauth_token',
  'accessToken',
  'access_token',
  'refreshToken',
  'refresh_token',
  'password',
  'passphrase',
  'privateKey',
  'private_key',
  'clientSecret',
  'client_secret',
]);

export interface StorageHealthInfo {
  supported: boolean;
  persisted: boolean | null;
  usageBytes: number | null;
  quotaBytes: number | null;
}

export function isDeviceOnlyKey(key: string): boolean {
  return DEVICE_ONLY_KEY_PREFIXES.some((prefix) => key === prefix || key.startsWith(`${prefix}_`));
}

export function isPortableWorkspaceKey(key: string): boolean {
  return PORTABLE_WORKSPACE_KEY_PREFIXES.some(
    (prefix) => key === prefix || key.startsWith(`${prefix}_`)
  );
}

export function isSecretKeyName(key: string): boolean {
  if (SECRET_CARD_FIELDS.has(key)) return true;
  return SECRET_KEY_PATTERN.test(key);
}

/**
 * Recursively clones an object while removing any secret-bearing keys.
 * Returns the sanitized value and the total count of stripped keys.
 */
export function stripSecretsDeep<T>(input: T): { value: T; strippedCount: number } {
  let strippedCount = 0;

  const visit = (node: unknown): unknown => {
    if (Array.isArray(node)) {
      return node.map((item) => visit(item));
    }
    if (!node || typeof node !== 'object') {
      return node;
    }

    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(node as Record<string, unknown>)) {
      if (isSecretKeyName(key)) {
        if (val !== undefined && val !== null && val !== '') {
          strippedCount += 1;
        }
        continue;
      }
      out[key] = visit(val);
    }
    return out;
  };

  return {
    value: visit(input) as T,
    strippedCount,
  };
}

/**
 * Returns a stable random identifier for the current browser/device instance.
 * Stored strictly in device-local storage and never overwritten by imported bundles.
 */
export function getOrCreateSourceDeviceId(): string {
  if (typeof window === 'undefined') return 'device-server';
  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
  } catch {
    // Ignore storage read errors
  }

  let generated: string;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    generated = `dev-${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  } else if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    generated = `dev-${Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')}`;
  } else {
    generated = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  try {
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
  } catch {
    // Ignore storage write errors
  }

  return generated;
}

/**
 * Inspects browser persistent storage status and current quota usage.
 */
export async function getStorageHealth(): Promise<StorageHealthInfo> {
  if (typeof navigator === 'undefined' || !navigator.storage) {
    return {
      supported: false,
      persisted: null,
      usageBytes: null,
      quotaBytes: null,
    };
  }

  let persisted: boolean | null = null;
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;

  try {
    if (typeof navigator.storage.persisted === 'function') {
      persisted = await navigator.storage.persisted();
    }
  } catch {
    persisted = null;
  }

  try {
    if (typeof navigator.storage.estimate === 'function') {
      const estimate = await navigator.storage.estimate();
      usageBytes = typeof estimate.usage === 'number' ? estimate.usage : null;
      quotaBytes = typeof estimate.quota === 'number' ? estimate.quota : null;
    }
  } catch {
    usageBytes = null;
    quotaBytes = null;
  }

  return {
    supported: true,
    persisted,
    usageBytes,
    quotaBytes,
  };
}

/**
 * Requests browser persistent storage permission so cached/local data resists eviction.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.persist !== 'function'
  ) {
    return false;
  }

  try {
    if (typeof navigator.storage.persisted === 'function') {
      const already = await navigator.storage.persisted();
      if (already) return true;
    }
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
