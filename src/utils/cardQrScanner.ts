/**
 * On-Device QR Code Detection & Safe Contact Parsing for Physical Business Cards (Stage 3)
 * Uses native `BarcodeDetector` when available (zero bundle bloat, zero network calls).
 */

import { sanitizeExternalUrl } from './sanitizeUrl';

export interface ParsedQrCardFields {
  name?: string;
  organization?: string;
  title?: string;
  phone?: string;
  email?: string;
  website?: string;
  address?: string;
}

export interface DetectedQrPayload {
  rawValue: string;
  kind: 'vcard' | 'url' | 'email' | 'phone' | 'text';
  fields: ParsedQrCardFields;
}

interface NativeBarcodeResult {
  rawValue?: string;
  format?: string;
}

interface NativeBarcodeDetector {
  detect: (source: ImageBitmapSource) => Promise<NativeBarcodeResult[]>;
}

let cachedDetector: NativeBarcodeDetector | null | undefined = undefined;

function getQrBarcodeDetector(): NativeBarcodeDetector | null {
  if (cachedDetector !== undefined) return cachedDetector;
  if (typeof window === 'undefined') {
    cachedDetector = null;
    return null;
  }
  const Ctor = (
    window as unknown as {
      BarcodeDetector?: new (opts: { formats: string[] }) => NativeBarcodeDetector;
    }
  ).BarcodeDetector;

  if (typeof Ctor !== 'function') {
    cachedDetector = null;
    return null;
  }
  try {
    cachedDetector = new Ctor({ formats: ['qr_code'] });
  } catch {
    cachedDetector = null;
  }
  return cachedDetector;
}

export function isQrDetectionSupported(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

/**
 * Unfolds folded vCard lines (RFC 6350) and decodes basic escaped characters.
 */
function unescapeVCardValue(raw: string): string {
  return raw
    .replace(/\\n/gi, ', ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function parseVCardQr(raw: string): ParsedQrCardFields {
  const unfolded = raw.replace(/\r?\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);
  const fields: ParsedQrCardFields = {};

  for (const line of lines) {
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;
    const keyPart = line.slice(0, colonIdx).toUpperCase();
    const key = keyPart.split(';')[0];
    const value = unescapeVCardValue(line.slice(colonIdx + 1));
    if (!value) continue;

    if (key === 'FN' && !fields.name) {
      fields.name = value;
    } else if (key === 'N' && !fields.name) {
      const parts = value.split(';').map((p) => p.trim()).filter(Boolean);
      if (parts.length >= 2) {
        fields.name = `${parts[0]}${/[가-힣]/.test(parts[0]) ? '' : ' '}${parts[1]}`.trim();
      } else if (parts[0]) {
        fields.name = parts[0];
      }
    } else if (key === 'ORG' && !fields.organization) {
      fields.organization = value.split(';')[0].trim();
    } else if (key === 'TITLE' && !fields.title) {
      fields.title = value;
    } else if (key === 'TEL' && !fields.phone) {
      fields.phone = value;
    } else if (key === 'EMAIL' && !fields.email) {
      fields.email = value;
    } else if (key === 'URL' && !fields.website) {
      const safe = sanitizeExternalUrl(value);
      if (safe) fields.website = safe;
    } else if (key === 'ADR' && !fields.address) {
      const adrText = value
        .split(';')
        .map((p) => p.trim())
        .filter(Boolean)
        .join(' ');
      if (adrText) fields.address = adrText;
    }
  }
  return fields;
}

/**
 * Classifies and safely parses a scanned QR code string.
 */
export function parseQrPayload(rawValue: string): DetectedQrPayload | null {
  const trimmed = (rawValue || '').trim();
  if (!trimmed) return null;

  if (/^BEGIN:VCARD/i.test(trimmed)) {
    return {
      rawValue: trimmed,
      kind: 'vcard',
      fields: parseVCardQr(trimmed),
    };
  }

  if (/^MECARD:/i.test(trimmed)) {
    const body = trimmed.slice(7);
    const fields: ParsedQrCardFields = {};
    for (const token of body.split(';')) {
      const idx = token.indexOf(':');
      if (idx <= 0) continue;
      const k = token.slice(0, idx).toUpperCase();
      const v = token.slice(idx + 1).trim();
      if (!v) continue;
      if (k === 'N' && !fields.name) fields.name = v.replace(',', ' ').trim();
      if (k === 'ORG' && !fields.organization) fields.organization = v;
      if (k === 'TEL' && !fields.phone) fields.phone = v;
      if (k === 'EMAIL' && !fields.email) fields.email = v;
      if (k === 'URL' && !fields.website) {
        const safe = sanitizeExternalUrl(v);
        if (safe) fields.website = safe;
      }
      if (k === 'ADR' && !fields.address) fields.address = v;
    }
    return {
      rawValue: trimmed,
      kind: 'vcard',
      fields,
    };
  }

  if (/^mailto:/i.test(trimmed)) {
    const email = trimmed.slice(7).split('?')[0].trim();
    if (email.includes('@')) {
      return { rawValue: trimmed, kind: 'email', fields: { email } };
    }
  }

  if (/^tel:/i.test(trimmed)) {
    const phone = trimmed.slice(4).trim();
    if (phone) {
      return { rawValue: trimmed, kind: 'phone', fields: { phone } };
    }
  }

  const safeUrl = sanitizeExternalUrl(trimmed);
  if (safeUrl && /^https?:\/\//i.test(safeUrl)) {
    return {
      rawValue: trimmed,
      kind: 'url',
      fields: { website: safeUrl },
    };
  }

  return {
    rawValue: trimmed,
    kind: 'text',
    fields: {},
  };
}

/**
 * Extracts raw pixel dimensions from a supported ImageBitmapSource for fallback canvas decoding.
 */
function getSourceDimensions(source: ImageBitmapSource): { w: number; h: number } | null {
  if (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement) {
    return { w: source.naturalWidth || source.width, h: source.naturalHeight || source.height };
  }
  if (typeof HTMLCanvasElement !== 'undefined' && source instanceof HTMLCanvasElement) {
    return { w: source.width, h: source.height };
  }
  if (typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement) {
    return { w: source.videoWidth, h: source.videoHeight };
  }
  if (typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap) {
    return { w: source.width, h: source.height };
  }
  return null;
}

/**
 * Lightweight lazy-loaded jsQR fallback for browsers without native BarcodeDetector (e.g., iOS Safari).
 * Zero bytes downloaded on browsers where native BarcodeDetector already succeeds.
 */
async function detectQrWithJsQrFallback(
  source: ImageBitmapSource
): Promise<DetectedQrPayload | null> {
  if (typeof document === 'undefined') return null;
  const dims = getSourceDimensions(source);
  if (!dims || dims.w < 16 || dims.h < 16) return null;

  try {
    const maxEdge = 1024;
    const scale = Math.min(1, maxEdge / Math.max(dims.w, dims.h));
    const width = Math.max(1, Math.round(dims.w * scale));
    const height = Math.max(1, Math.round(dims.h * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    ctx.drawImage(source as CanvasImageSource, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, width, height);

    const mod = await import('jsqr');
    const jsQR = mod.default;
    const decoded = jsQR(imageData.data, width, height, {
      inversionAttempts: 'attemptBoth',
    });
    if (!decoded?.data) return null;
    return parseQrPayload(decoded.data);
  } catch {
    return null;
  }
}

/**
 * Detects the first QR code inside an image bitmap source (video, canvas, img).
 * Uses native BarcodeDetector first and falls back to lazy-loaded jsQR for Safari/other browsers.
 */
export async function detectQrFromSource(
  source: ImageBitmapSource
): Promise<DetectedQrPayload | null> {
  const detector = getQrBarcodeDetector();
  if (detector) {
    try {
      const results = await detector.detect(source);
      for (const item of results) {
        const parsed = parseQrPayload(item.rawValue || '');
        if (parsed && parsed.kind !== 'text') {
          return parsed;
        }
      }
      if (results[0]?.rawValue) {
        return parseQrPayload(results[0].rawValue);
      }
    } catch {
      // Fall through to jsQR fallback
    }
  }
  return await detectQrWithJsQrFallback(source);
}

/**
 * Helper to detect a QR code from a Data URL image string.
 */
export async function detectQrFromDataUrl(dataUrl: string): Promise<DetectedQrPayload | null> {
  if (!dataUrl || !isQrDetectionSupported()) return null;
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = dataUrl;
    });
    return await detectQrFromSource(img);
  } catch {
    return null;
  }
}
