/**
 * Sanitizes external website / resource URLs to prevent `javascript:`, `data:`,
 * `vbscript:`, or other dangerous protocol-based XSS injections.
 *
 * - Trims whitespace and strips ASCII control / zero-width characters.
 * - Rejects protocol-relative URLs (`//...`).
 * - Prepends `https://` when no URL scheme is present.
 * - Strictly permits only `http:` and `https:` protocols.
 * - Returns `""` for invalid, malformed, or unsafe URLs.
 */
export function sanitizeExternalUrl(url?: string): string {
  if (!url || typeof url !== 'string') return '';

  // Strip control characters and invisible zero-width chars that could obfuscate schemes like `java\tscript:`
  const cleaned = url.replace(/[\u0000-\u001F\u007F\u200B-\u200D\uFEFF]/g, '').trim();
  if (!cleaned) return '';

  // Reject protocol-relative URLs or whitespace inside the URL authority
  if (cleaned.startsWith('//') || /[\s<>"]/.test(cleaned)) {
    return '';
  }

  let candidate = cleaned;
  const hasExplicitHttpScheme = /^https?:\/\//i.test(cleaned);

  if (!hasExplicitHttpScheme) {
    // Reject any explicit non-http(s) scheme (e.g. javascript:, data:, vbscript:, file:, http:foo)
    // Allow host:port only when preceded by a domain containing a dot or localhost
    const schemeMatch = cleaned.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):(.*)$/);
    if (schemeMatch) {
      const potentialScheme = schemeMatch[1];
      const remainder = schemeMatch[2] || '';
      const isHostPort =
        (potentialScheme.includes('.') || potentialScheme.toLowerCase() === 'localhost') &&
        /^\d+(?:\/|$)/.test(remainder);

      if (!isHostPort) {
        return '';
      }
    }

    candidate = `https://${cleaned}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    if (!parsed.hostname || (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost')) {
      return '';
    }
    return parsed.href;
  } catch {
    return '';
  }
}

const RASTER_DATA_IMAGE_PATTERN =
  /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i;

const UNSAFE_SVG_URI_CONTENT_PATTERN =
  /<script\b|<foreignobject\b|<iframe\b|<object\b|<embed\b|\bon[a-z]+\s*=|(?:javascript|vbscript)\s*:/i;

/**
 * Sanitizes card photo, logo, and custom background image sources.
 * Permits only HTTP(S) URLs, safe local root-relative paths, or base64 raster data URIs.
 * Optionally permits static SVG data URIs (for built-in sample cards) while rejecting active SVG scripts/handlers.
 */
export function sanitizeSafeImageSrc(
  rawUrl?: unknown,
  options?: { allowSvgDataUri?: boolean; maxLength?: number }
): string {
  if (typeof rawUrl !== 'string') return '';
  const maxLength = options?.maxLength ?? 2_000_000;
  const cleaned = rawUrl.replace(/[\u0000-\u001F\u007F\u200B-\u200D\uFEFF]/g, '').trim();
  if (!cleaned || cleaned.length > maxLength) return '';

  // Reject protocol-relative URLs
  if (cleaned.startsWith('//')) return '';

  // Allow safe local root-relative paths (e.g., /assets/logo.png)
  if (cleaned.startsWith('/')) {
    if (/[\s<>"]/.test(cleaned)) return '';
    return cleaned;
  }

  // Allow base64 raster data URIs
  if (/^data:/i.test(cleaned)) {
    if (RASTER_DATA_IMAGE_PATTERN.test(cleaned)) {
      return cleaned;
    }
    if (options?.allowSvgDataUri && /^data:image\/svg\+xml/i.test(cleaned)) {
      let decoded = cleaned;
      try {
        decoded = decodeURIComponent(cleaned);
      } catch {
        decoded = cleaned;
      }
      if (!UNSAFE_SVG_URI_CONTENT_PATTERN.test(decoded) && !UNSAFE_SVG_URI_CONTENT_PATTERN.test(cleaned)) {
        return cleaned;
      }
    }
    return '';
  }

  return sanitizeExternalUrl(cleaned);
}
