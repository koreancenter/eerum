import type { CardTheme } from '../types/card';
import { getContrastRatio, getRelativeLuminance } from './cardThemeHarmony';
import { loadImage } from './imageProcess';

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface ExtractedCardPalette {
  backgroundHex: string;
  accentHex: string;
  baseTheme: CardTheme;
  isLightBackground: boolean;
  swatches: string[];
}

interface ColorBucket {
  sumR: number;
  sumG: number;
  sumB: number;
  totalWeight: number;
  borderWeight: number;
  pixelCount: number;
}

const QUANT_STEP = 16;
const SAMPLE_MAX_DIM = 96;
const MIN_ACCENT_CONTRAST = 3.0;

function clampChannel(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function rgbToHex(rgb: RgbColor): string {
  const r = clampChannel(rgb.r).toString(16).padStart(2, '0');
  const g = clampChannel(rgb.g).toString(16).padStart(2, '0');
  const b = clampChannel(rgb.b).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`.toUpperCase();
}

function rgbToSaturation(rgb: RgbColor): number {
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta === 0) return 0;
  const lightness = (max + min) / 2;
  return lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
}

function mixRgb(from: RgbColor, to: RgbColor, weight: number): RgbColor {
  const t = Math.max(0, Math.min(1, weight));
  return {
    r: from.r + (to.r - from.r) * t,
    g: from.g + (to.g - from.g) * t,
    b: from.b + (to.b - from.b) * t,
  };
}

function ensureReadableAccent(accentRgb: RgbColor, bgRgb: RgbColor, isLightBg: boolean): RgbColor {
  if (getContrastRatio(accentRgb, bgRgb) >= MIN_ACCENT_CONTRAST) {
    return accentRgb;
  }
  const targetInk: RgbColor = isLightBg ? { r: 24, g: 24, b: 27 } : { r: 244, g: 244, b: 245 };
  for (let step = 1; step <= 10; step += 1) {
    const candidate = mixRgb(accentRgb, targetInk, step * 0.1);
    if (getContrastRatio(candidate, bgRgb) >= MIN_ACCENT_CONTRAST) {
      return candidate;
    }
  }
  return targetInk;
}

function bucketToRgb(bucket: ColorBucket): RgbColor {
  const denom = Math.max(1, bucket.pixelCount);
  return {
    r: bucket.sumR / denom,
    g: bucket.sumG / denom,
    b: bucket.sumB / denom,
  };
}

/**
 * Pure pixel-array palette extractor for scanned business cards.
 * Weights outer border pixels higher for paper background detection,
 * then selects the strongest chromatic (or crispest ink) contrasting accent.
 */
export function extractPaletteFromPixels(
  rgba: Uint8ClampedArray | number[],
  width: number,
  height: number
): ExtractedCardPalette {
  const buckets = new Map<number, ColorBucket>();
  const marginX = Math.max(1, Math.floor(width * 0.12));
  const marginY = Math.max(1, Math.floor(height * 0.12));
  let validPixels = 0;

  for (let y = 0; y < height; y += 1) {
    const isBorderY = y < marginY || y >= height - marginY;
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const a = rgba[idx + 3];
      if (a < 200) continue;

      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      const isBorder = isBorderY || x < marginX || x >= width - marginX;
      const weight = isBorder ? 2.2 : 1.0;

      const qr = Math.min(255, Math.floor(r / QUANT_STEP));
      const qg = Math.min(255, Math.floor(g / QUANT_STEP));
      const qb = Math.min(255, Math.floor(b / QUANT_STEP));
      const key = (qr << 10) | (qg << 5) | qb;

      const existing = buckets.get(key);
      if (existing) {
        existing.sumR += r;
        existing.sumG += g;
        existing.sumB += b;
        existing.totalWeight += weight;
        if (isBorder) existing.borderWeight += 1;
        existing.pixelCount += 1;
      } else {
        buckets.set(key, {
          sumR: r,
          sumG: g,
          sumB: b,
          totalWeight: weight,
          borderWeight: isBorder ? 1 : 0,
          pixelCount: 1,
        });
      }
      validPixels += 1;
    }
  }

  if (validPixels === 0 || buckets.size === 0) {
    return {
      backgroundHex: '#F7F6F2',
      accentHex: '#18181B',
      baseTheme: 'pure_white',
      isLightBackground: true,
      swatches: ['#F7F6F2', '#18181B'],
    };
  }

  const allBuckets = Array.from(buckets.values());

  // 1. Dominant background color (border-weighted so card paper beats center text/logo)
  const bgBucket = allBuckets.reduce((best, curr) => {
    const currScore = curr.totalWeight + curr.borderWeight * 0.6;
    const bestScore = best.totalWeight + best.borderWeight * 0.6;
    return currScore > bestScore ? curr : best;
  }, allBuckets[0]);

  const rawBgRgb = bucketToRgb(bgBucket);
  const bgLuminance = getRelativeLuminance(rawBgRgb);
  const isLightBackground = bgLuminance >= 0.42;

  // 2. Accent candidate scoring: reward saturation & contrast against background
  const minAccentPixels = Math.max(2, Math.floor(validPixels * 0.003));
  let bestAccentRgb: RgbColor | null = null;
  let bestAccentScore = -1;
  let bestInkRgb: RgbColor | null = null;
  let bestInkContrast = -1;

  for (const bucket of allBuckets) {
    if (bucket === bgBucket || bucket.pixelCount < minAccentPixels) continue;
    const rgb = bucketToRgb(bucket);
    const contrast = getContrastRatio(rgb, rawBgRgb);
    if (contrast < 1.75) continue;

    if (contrast > bestInkContrast) {
      bestInkContrast = contrast;
      bestInkRgb = rgb;
    }

    const saturation = rgbToSaturation(rgb);
    if (saturation < 0.16) continue;

    const share = bucket.pixelCount / validPixels;
    const contrastFactor = Math.min(2.2, contrast / 2.2);
    const score = (0.35 + saturation * 2.1) * Math.pow(share, 0.35) * contrastFactor;
    if (score > bestAccentScore) {
      bestAccentScore = score;
      bestAccentRgb = rgb;
    }
  }

  const chosenAccentRaw =
    bestAccentRgb ||
    bestInkRgb ||
    (isLightBackground ? { r: 28, g: 28, b: 32 } : { r: 228, g: 228, b: 231 });

  const readableAccentRgb = ensureReadableAccent(chosenAccentRaw, rawBgRgb, isLightBackground);
  const backgroundHex = rgbToHex(rawBgRgb);
  const accentHex = rgbToHex(readableAccentRgb);

  // Collect up to 4 distinct representative swatches for subtle preview chips
  const swatches: string[] = [backgroundHex];
  if (!swatches.includes(accentHex)) {
    swatches.push(accentHex);
  }
  const rankedSwatches = [...allBuckets].sort((a, b) => b.pixelCount - a.pixelCount);
  for (const bucket of rankedSwatches) {
    if (swatches.length >= 4) break;
    const hex = rgbToHex(bucketToRgb(bucket));
    const rgb = bucketToRgb(bucket);
    const tooClose = swatches.some((existingHex) => {
      const er = parseInt(existingHex.slice(1, 3), 16);
      const eg = parseInt(existingHex.slice(3, 5), 16);
      const eb = parseInt(existingHex.slice(5, 7), 16);
      return Math.hypot(rgb.r - er, rgb.g - eg, rgb.b - eb) < 38;
    });
    if (!tooClose) {
      swatches.push(hex);
    }
  }

  return {
    backgroundHex,
    accentHex,
    baseTheme: isLightBackground ? 'pure_white' : 'sumi_ink',
    isLightBackground,
    swatches,
  };
}

/**
 * Loads a scanned business card image onto a small offscreen canvas
 * and extracts its dominant paper background and contrasting accent palette locally.
 */
export async function extractCardPaletteFromImage(
  imageSrc: string
): Promise<ExtractedCardPalette> {
  const img = await loadImage(imageSrc);
  const naturalW = img.naturalWidth || img.width || 1;
  const naturalH = img.naturalHeight || img.height || 1;
  const scale = Math.min(1, SAMPLE_MAX_DIM / Math.max(naturalW, naturalH));
  const width = Math.max(8, Math.round(naturalW * scale));
  const height = Math.max(8, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Canvas 2D context not available');
  }

  ctx.drawImage(img, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);
  return extractPaletteFromPixels(imageData.data, width, height);
}
