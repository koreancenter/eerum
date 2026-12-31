export const TAILSCALE_REMOTE_URL_KEY = 'eerum_tailscale_remote_url_v1';
export const DEFAULT_REMOTE_TIMEOUT_MS = 15_000;
export const MAX_REMOTE_BUNDLE_BYTES = 50 * 1024 * 1024; // 50 MB safety cap

export interface RemoteBundleRequestOptions {
  bearerToken?: string;
  timeoutMs?: number;
}

export interface RemoteEndpointValidation {
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
}

/**
 * Validates a user-provided remote bundle URL (Tailscale Serve HTTPS / WebDAV / loopback test).
 * Strictly enforces HTTPS for non-loopback hosts and rejects embedded credentials or unsafe schemes.
 */
export function validateRemoteBundleEndpoint(rawUrl: string): RemoteEndpointValidation {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'Remote bundle URL is required.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Invalid URL format.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Do not embed credentials inside the URL. Use the optional Bearer token field.' };
  }

  const host = parsed.hostname.toLowerCase();
  const isLoopback = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';

  if (parsed.protocol === 'https:') {
    return { valid: true, normalizedUrl: parsed.toString() };
  }

  if (parsed.protocol === 'http:' && isLoopback) {
    return { valid: true, normalizedUrl: parsed.toString() };
  }

  return {
    valid: false,
    error: 'Remote endpoints must use HTTPS (e.g. Tailscale Serve https://*.ts.net/bundle).',
  };
}

export function loadSavedRemoteBundleUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem(TAILSCALE_REMOTE_URL_KEY) || '';
  } catch {
    return '';
  }
}

export function saveRemoteBundleUrl(rawUrl: string): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = rawUrl.trim();
    if (!trimmed) {
      localStorage.removeItem(TAILSCALE_REMOTE_URL_KEY);
    } else {
      localStorage.setItem(TAILSCALE_REMOTE_URL_KEY, trimmed);
    }
  } catch {
    // Ignore storage errors
  }
}

function buildHeaders(
  options?: RemoteBundleRequestOptions,
  extra?: Record<string, string>
): Record<string, string> {
  const headers: Record<string, string> = {
    'Cache-Control': 'no-store',
    ...(extra ?? {}),
  };
  const token = options?.bearerToken?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function mapRemoteHttpError(status: number): string {
  if (status === 401 || status === 403) {
    return `Authentication rejected (${status}). Check your Bearer token.`;
  }
  if (status === 404) {
    return 'No bundle file found at this endpoint yet (404). Push a bundle first.';
  }
  if (status === 413) {
    return 'Bundle exceeds the remote server size limit (413).';
  }
  return `Remote server returned HTTP ${status}.`;
}

function mapFetchFailure(err: unknown, timeoutMs: number): string {
  if (err instanceof Error && err.name === 'AbortError') {
    return `Request timed out after ${Math.round(timeoutMs / 1000)}s. Check Tailscale connection and main PC power.`;
  }
  return 'Could not reach remote endpoint. Verify Tailscale connection, HTTPS certificate, and CORS allowlist.';
}

/**
 * Fetches a Workspace Bundle (plain or AEAD-encrypted JSON) from a Tailscale HTTPS/WebDAV endpoint.
 * Never mutates local state — caller passes returned text into validate/decrypt/conflict resolution.
 */
export async function pullRemoteWorkspaceBundle(
  rawUrl: string,
  options?: RemoteBundleRequestOptions
): Promise<{ text: string; url: string }> {
  const validated = validateRemoteBundleEndpoint(rawUrl);
  if (!validated.valid || !validated.normalizedUrl) {
    throw new Error(validated.error || 'Invalid remote bundle URL.');
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_REMOTE_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(validated.normalizedUrl, {
      method: 'GET',
      headers: buildHeaders(options, { Accept: 'application/json, text/plain' }),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(mapRemoteHttpError(res.status));
    }

    const contentLength = Number(res.headers.get('content-length') || '0');
    if (contentLength > MAX_REMOTE_BUNDLE_BYTES) {
      throw new Error('Remote bundle exceeds the 50 MB client safety limit.');
    }

    const text = await res.text();
    if (!text.trim()) {
      throw new Error('Remote endpoint returned an empty response.');
    }
    if (text.length > MAX_REMOTE_BUNDLE_BYTES) {
      throw new Error('Remote bundle exceeds the 50 MB client safety limit.');
    }

    return { text, url: validated.normalizedUrl };
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Remote server returned')) throw err;
    if (err instanceof Error && err.message.startsWith('Authentication rejected')) throw err;
    if (err instanceof Error && err.message.startsWith('No bundle file found')) throw err;
    if (err instanceof Error && err.message.startsWith('Bundle exceeds')) throw err;
    if (err instanceof Error && err.message.startsWith('Remote bundle exceeds')) throw err;
    if (err instanceof Error && err.message.startsWith('Remote endpoint returned')) throw err;
    throw new Error(mapFetchFailure(err, timeoutMs));
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Uploads a serialized Workspace Bundle (plain or AEAD-encrypted JSON) via HTTP PUT
 * to a Tailscale Serve companion endpoint or WebDAV file URL.
 */
export async function pushRemoteWorkspaceBundle(
  rawUrl: string,
  content: string,
  options?: RemoteBundleRequestOptions
): Promise<{ url: string; bytesWritten: number }> {
  const validated = validateRemoteBundleEndpoint(rawUrl);
  if (!validated.valid || !validated.normalizedUrl) {
    throw new Error(validated.error || 'Invalid remote bundle URL.');
  }

  const bytesWritten = new TextEncoder().encode(content).byteLength;
  if (bytesWritten > MAX_REMOTE_BUNDLE_BYTES) {
    throw new Error('Bundle exceeds the 50 MB safety limit.');
  }

  const timeoutMs = options?.timeoutMs ?? 20_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(validated.normalizedUrl, {
      method: 'PUT',
      headers: buildHeaders(options, { 'Content-Type': 'application/json; charset=utf-8' }),
      body: content,
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(mapRemoteHttpError(res.status));
    }

    return { url: validated.normalizedUrl, bytesWritten };
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Remote server returned')) throw err;
    if (err instanceof Error && err.message.startsWith('Authentication rejected')) throw err;
    if (err instanceof Error && err.message.startsWith('Bundle exceeds')) throw err;
    throw new Error(mapFetchFailure(err, timeoutMs));
  } finally {
    clearTimeout(timer);
  }
}
