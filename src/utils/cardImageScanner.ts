/**
 * On-Device Physical Business Card Scanner Engine (Stage 1)
 * Pure TypeScript / HTML5 Canvas — zero external dependencies, zero server uploads.
 *
 * Capabilities:
 * - Closed-form projective homography (4-corner perspective dewarp) with bilinear sampling
 * - Portrait (5:8) and landscape (9:5) card aspect preservation
 * - 90° clockwise image rotation
 * - Smart illumination-normalizing shadow removal (chroma-safe for colored/dark cards)
 * - 3 scan filter presets: 'original' | 'shadow_clean' | 'high_contrast'
 */

import { getBase64ByteLength, loadImage } from './imageProcess';

export type CardScanOrientation = 'landscape' | 'portrait';
export type CardScanFilter = 'original' | 'shadow_clean' | 'high_contrast';

export interface NormalizedPoint {
  x: number; // 0..1
  y: number; // 0..1
}

/** Ordered [topLeft, topRight, bottomRight, bottomLeft] in normalized [0..1] image coords */
export type CardCornerQuad = [
  NormalizedPoint,
  NormalizedPoint,
  NormalizedPoint,
  NormalizedPoint,
];

export interface ScanRenderOptions {
  quad: CardCornerQuad;
  orientation: CardScanOrientation;
  filter: CardScanFilter;
  /** Maximum long edge in pixels (e.g., 560 for fast live preview, 1080 for final export) */
  maxEdge?: number;
  quality?: number;
  format?: 'image/webp' | 'image/jpeg';
}

export interface ScanRenderResult {
  dataUrl: string;
  width: number;
  height: number;
  bytes: number;
  /** True when the card is predominantly dark (e.g. obsidian/navy luxury card) */
  isDarkCard: boolean;
}

export function getCardTargetDimensions(
  orientation: CardScanOrientation,
  maxEdge = 1080
): { width: number; height: number } {
  if (orientation === 'portrait') {
    const height = maxEdge;
    const width = Math.round((height * 5) / 8); // exact 5:8 portrait matching app cards
    return { width, height };
  }
  const width = maxEdge;
  const height = Math.round((width * 5) / 9); // exact 9:5 landscape matching app cards
  return { width, height };
}

/** Returns a default centered quad matching the guide aspect ratio inside an image of size (imgW, imgH). */
export function buildDefaultCardQuad(
  imgW: number,
  imgH: number,
  orientation: CardScanOrientation,
  paddingFraction = 0.08
): CardCornerQuad {
  const safeW = Math.max(1, imgW);
  const safeH = Math.max(1, imgH);
  const targetAspect = orientation === 'portrait' ? 5 / 8 : 9 / 5;
  const imgAspect = safeW / safeH;

  let normW: number;
  let normH: number;
  const maxSpan = 1 - paddingFraction * 2;

  if (imgAspect > targetAspect) {
    // Image is wider than card ratio -> fit by height
    normH = maxSpan;
    normW = (normH * targetAspect) / imgAspect;
  } else {
    // Image is taller than card ratio -> fit by width
    normW = maxSpan;
    normH = (normW * imgAspect) / targetAspect;
  }

  const left = Math.max(0.02, (1 - normW) / 2);
  const right = Math.min(0.98, 1 - left);
  const top = Math.max(0.02, (1 - normH) / 2);
  const bottom = Math.min(0.98, 1 - top);

  return [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom },
  ];
}

/**
 * Checks whether a quad is close to convex and non-degenerate.
 */
export function clampCornerPoint(pt: NormalizedPoint): NormalizedPoint {
  return {
    x: Math.min(0.995, Math.max(0.005, pt.x)),
    y: Math.min(0.995, Math.max(0.005, pt.y)),
  };
}

/**
 * Rotates an image source 90 degrees clockwise and returns a high-quality data URL + dimensions.
 */
export async function rotateImage90Clockwise(
  src: string,
  maxDimension = 1920
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadImage(src);
  const rawW = img.naturalWidth || img.width;
  const rawH = img.naturalHeight || img.height;
  const scale = Math.min(1, maxDimension / Math.max(rawW, rawH));

  const drawW = Math.max(1, Math.round(rawW * scale));
  const drawH = Math.max(1, Math.round(rawH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = drawH;
  canvas.height = drawW;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.92),
    width: canvas.width,
    height: canvas.height,
  };
}

/**
 * Rotates normalized corner points 90 degrees clockwise so user adjustments stay aligned after rotation.
 */
export function rotateQuad90Clockwise(quad: CardCornerQuad): CardCornerQuad {
  const rotatePt = (p: NormalizedPoint): NormalizedPoint => ({ x: 1 - p.y, y: p.x });
  // After 90° CW rotation, old BL becomes new TL, old TL -> TR, old TR -> BR, old BR -> BL
  return [
    rotatePt(quad[3]),
    rotatePt(quad[0]),
    rotatePt(quad[1]),
    rotatePt(quad[2]),
  ];
}

/**
 * Closed-form square-to-quadrilateral projective mapping coefficients (Heckbert).
 * Maps normalized destination (u, v) in [0..1]^2 directly to source pixel coordinates (sx, sy).
 */
function solveUnitSquareToQuad(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number
) {
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;

  const det = dx1 * dy2 - dx2 * dy1;
  let g = 0;
  let h = 0;
  if (Math.abs(det) > 1e-6 && (Math.abs(dx3) > 1e-5 || Math.abs(dy3) > 1e-5)) {
    g = (dx3 * dy2 - dx2 * dy3) / det;
    h = (dx1 * dy3 - dx3 * dy1) / det;
  }

  return {
    a: x1 - x0 + g * x1,
    b: x3 - x0 + h * x3,
    c: x0,
    d: y1 - y0 + g * y1,
    e: y3 - y0 + h * y3,
    f: y0,
    g,
    h,
  };
}

/**
 * Fast separable 1D box blur over a Float32Array grid (used to smooth the estimated illumination map).
 */
function boxBlurFloatGrid(
  src: Float32Array,
  w: number,
  h: number,
  radius: number
): Float32Array {
  const temp = new Float32Array(w * h);
  const dst = new Float32Array(w * h);

  // Horizontal pass
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let count = 0;
      const xStart = Math.max(0, x - radius);
      const xEnd = Math.min(w - 1, x + radius);
      for (let ix = xStart; ix <= xEnd; ix++) {
        sum += src[row + ix];
        count += 1;
      }
      temp[row + x] = sum / count;
    }
  }

  // Vertical pass
  for (let y = 0; y < h; y++) {
    const yStart = Math.max(0, y - radius);
    const yEnd = Math.min(h - 1, y + radius);
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let count = 0;
      for (let iy = yStart; iy <= yEnd; iy++) {
        sum += temp[iy * w + x];
        count += 1;
      }
      dst[y * w + x] = sum / count;
    }
  }

  return dst;
}

/**
 * Fast separable morphological dilation (max filter) on a downscaled luminance grid.
 * Effectively erases dark ink strokes so only the underlying paper/shadow illumination remains.
 */
function dilateFloatGrid(
  src: Float32Array,
  w: number,
  h: number,
  radius: number
): Float32Array {
  const temp = new Float32Array(w * h);
  const dst = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let maxVal = 0;
      const xStart = Math.max(0, x - radius);
      const xEnd = Math.min(w - 1, x + radius);
      for (let ix = xStart; ix <= xEnd; ix++) {
        const v = src[row + ix];
        if (v > maxVal) maxVal = v;
      }
      temp[row + x] = maxVal;
    }
  }

  for (let y = 0; y < h; y++) {
    const yStart = Math.max(0, y - radius);
    const yEnd = Math.min(h - 1, y + radius);
    for (let x = 0; x < w; x++) {
      let maxVal = 0;
      for (let iy = yStart; iy <= yEnd; iy++) {
        const v = temp[iy * w + x];
        if (v > maxVal) maxVal = v;
      }
      dst[y * w + x] = maxVal;
    }
  }

  return dst;
}

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

/**
 * Applies illumination-normalizing shadow removal or high-contrast readability filter in place.
 * Automatically adapts to dark/luxury cards so dark backgrounds stay rich and unwashed.
 */
function applyCardFilter(
  imageData: ImageData,
  filter: CardScanFilter
): { isDarkCard: boolean } {
  const { data, width, height } = imageData;
  const totalPixels = width * height;

  // Quick luminance histogram to determine whether this card has a dark or light background
  const hist = new Uint32Array(256);
  for (let i = 0; i < data.length; i += 16) {
    const lum = Math.min(255, Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]));
    hist[lum] += 1;
  }
  const sampled = totalPixels / 4;
  let accum = 0;
  let p75 = 180;
  let p25 = 60;
  for (let b = 0; b < 256; b++) {
    accum += hist[b];
    if (accum >= sampled * 0.25 && p25 === 60) p25 = b;
    if (accum >= sampled * 0.75) {
      p75 = b;
      break;
    }
  }

  const isDarkCard = p75 < 112;
  if (filter === 'original') {
    return { isDarkCard };
  }

  // Downscale luminance grid for fast background illumination map estimation
  const maxGridEdge = 96;
  const gridScale = Math.min(1, maxGridEdge / Math.max(width, height));
  const gw = Math.max(12, Math.round(width * gridScale));
  const gh = Math.max(12, Math.round(height * gridScale));
  const lumGrid = new Float32Array(gw * gh);

  for (let gy = 0; gy < gh; gy++) {
    const sy = Math.min(height - 1, Math.floor(((gy + 0.5) * height) / gh));
    for (let gx = 0; gx < gw; gx++) {
      const sx = Math.min(width - 1, Math.floor(((gx + 0.5) * width) / gw));
      const idx = (sy * width + sx) * 4;
      lumGrid[gy * gw + gx] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    }
  }

  if (isDarkCard) {
    // Dark card: gentle contrast/clarity lift without turning black cardstock gray
    const low = Math.max(0, p25 - 12);
    const span = Math.max(60, Math.min(255, p75 + 85) - low);
    const isHigh = filter === 'high_contrast';
    for (let i = 0; i < data.length; i += 4) {
      const r = ((data[i] - low) * 255) / span;
      const g = ((data[i + 1] - low) * 255) / span;
      const b = ((data[i + 2] - low) * 255) / span;
      if (isHigh) {
        const y = 0.299 * r + 0.587 * g + 0.114 * b;
        const c = (y - 128) * 1.28 + 128;
        data[i] = clampByte(c);
        data[i + 1] = clampByte(c);
        data[i + 2] = clampByte(c);
      } else {
        data[i] = clampByte(r * 0.96);
        data[i + 1] = clampByte(g * 0.96);
        data[i + 2] = clampByte(b * 0.96);
      }
    }
    return { isDarkCard };
  }

  // Light / white / cream card: morphological dilation + blur isolates smooth hand & lamp shadows
  const dilated = dilateFloatGrid(lumGrid, gw, gh, 4);
  const bgMap = boxBlurFloatGrid(dilated, gw, gh, 5);
  const targetPaperWhite = filter === 'high_contrast' ? 252 : 246;
  const maxGain = filter === 'high_contrast' ? 3.2 : 2.35;

  for (let y = 0; y < height; y++) {
    const fy = ((y + 0.5) * gh) / height - 0.5;
    const gy0 = Math.max(0, Math.min(gh - 1, Math.floor(fy)));
    const gy1 = Math.min(gh - 1, gy0 + 1);
    const ty = Math.max(0, Math.min(1, fy - gy0));

    for (let x = 0; x < width; x++) {
      const fx = ((x + 0.5) * gw) / width - 0.5;
      const gx0 = Math.max(0, Math.min(gw - 1, Math.floor(fx)));
      const gx1 = Math.min(gw - 1, gx0 + 1);
      const tx = Math.max(0, Math.min(1, fx - gx0));

      const top = bgMap[gy0 * gw + gx0] * (1 - tx) + bgMap[gy0 * gw + gx1] * tx;
      const bot = bgMap[gy1 * gw + gx0] * (1 - tx) + bgMap[gy1 * gw + gx1] * tx;
      const localBg = Math.max(48, top * (1 - ty) + bot * ty);

      const rawGain = targetPaperWhite / localBg;
      const gain = Math.min(maxGain, Math.max(0.86, rawGain));

      const idx = (y * width + x) * 4;
      let r = data[idx] * gain;
      let g = data[idx + 1] * gain;
      let b = data[idx + 2] * gain;

      if (filter === 'high_contrast') {
        // Crisp grayscale-leaning S-curve for maximum text & OCR legibility
        const yVal = 0.299 * r + 0.587 * g + 0.114 * b;
        const normalized = Math.max(0, Math.min(1, yVal / 255));
        const stretched =
          normalized < 0.52
            ? Math.pow(normalized / 0.52, 1.55) * 0.44
            : 1 - Math.pow((1 - normalized) / 0.48, 1.75) * 0.56;
        const mono = stretched * 255;
        // Blend slightly with color so brand logos stay recognizable
        r = mono * 0.88 + r * 0.12;
        g = mono * 0.88 + g * 0.12;
        b = mono * 0.88 + b * 0.12;
      } else {
        // Gentle white-point lift & ink deepening while preserving full logo colors
        r = r > 224 ? 224 + (r - 224) * 1.18 : r < 90 ? r * 0.88 : r;
        g = g > 224 ? 224 + (g - 224) * 1.18 : g < 90 ? g * 0.88 : g;
        b = b > 224 ? 224 + (b - 224) * 1.18 : b < 90 ? b * 0.88 : b;
      }

      data[idx] = clampByte(r);
      data[idx + 1] = clampByte(g);
      data[idx + 2] = clampByte(b);
    }
  }

  return { isDarkCard };
}

/**
 * Full Stage-1 card scan pipeline:
 * 1) Warps arbitrary 4-corner quadrilateral to exact card aspect (5:8 portrait or 9:5 landscape)
 * 2) Applies requested enhancement preset (original / shadow removal / high contrast)
 * 3) Encodes cleanly to WebP (with JPEG fallback)
 */
export async function warpAndEnhanceCardImage(
  source: string | HTMLImageElement,
  options: ScanRenderOptions
): Promise<ScanRenderResult> {
  const img = typeof source === 'string' ? await loadImage(source) : source;
  const rawW = img.naturalWidth || img.width;
  const rawH = img.naturalHeight || img.height;

  // Limit source readback canvas to 1800px long edge so mobile Safari never OOMs on 12MP photos
  const srcScale = Math.min(1, 1800 / Math.max(rawW, rawH));
  const srcW = Math.max(1, Math.round(rawW * srcScale));
  const srcH = Math.max(1, Math.round(rawH * srcScale));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = srcW;
  srcCanvas.height = srcH;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!srcCtx) throw new Error('Source Canvas 2D context unavailable');
  srcCtx.imageSmoothingEnabled = true;
  srcCtx.imageSmoothingQuality = 'high';
  srcCtx.drawImage(img, 0, 0, srcW, srcH);
  const srcImageData = srcCtx.getImageData(0, 0, srcW, srcH);
  const srcPixels = srcImageData.data;

  const {
    quad,
    orientation,
    filter,
    maxEdge = 1080,
    quality = 0.88,
    format = 'image/webp',
  } = options;

  const { width: outW, height: outH } = getCardTargetDimensions(orientation, maxEdge);
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) throw new Error('Output Canvas 2D context unavailable');

  const outImageData = outCtx.createImageData(outW, outH);
  const outPixels = outImageData.data;

  const [tl, tr, br, bl] = quad.map((p) => ({
    x: p.x * (srcW - 1),
    y: p.y * (srcH - 1),
  }));

  const H = solveUnitSquareToQuad(tl.x, tl.y, tr.x, tr.y, br.x, br.y, bl.x, bl.y);
  const invW = outW > 1 ? 1 / (outW - 1) : 1;
  const invH = outH > 1 ? 1 / (outH - 1) : 1;
  const maxSrcX = srcW - 1;
  const maxSrcY = srcH - 1;

  for (let y = 0; y < outH; y++) {
    const v = y * invH;
    const rowBaseX = H.b * v + H.c;
    const rowBaseY = H.e * v + H.f;
    const rowBaseD = H.h * v + 1;
    let outIdx = y * outW * 4;

    for (let x = 0; x < outW; x++) {
      const u = x * invW;
      const denom = H.g * u + rowBaseD;
      let sx = (H.a * u + rowBaseX) / denom;
      let sy = (H.d * u + rowBaseY) / denom;

      if (sx < 0) sx = 0;
      else if (sx > maxSrcX) sx = maxSrcX;
      if (sy < 0) sy = 0;
      else if (sy > maxSrcY) sy = maxSrcY;

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = x0 < maxSrcX ? x0 + 1 : x0;
      const y1 = y0 < maxSrcY ? y0 + 1 : y0;
      const fx = sx - x0;
      const fy = sy - y0;
      const invFx = 1 - fx;
      const invFy = 1 - fy;

      const w00 = invFx * invFy;
      const w10 = fx * invFy;
      const w01 = invFx * fy;
      const w11 = fx * fy;

      const i00 = (y0 * srcW + x0) * 4;
      const i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4;
      const i11 = (y1 * srcW + x1) * 4;

      outPixels[outIdx] =
        srcPixels[i00] * w00 +
        srcPixels[i10] * w10 +
        srcPixels[i01] * w01 +
        srcPixels[i11] * w11;
      outPixels[outIdx + 1] =
        srcPixels[i00 + 1] * w00 +
        srcPixels[i10 + 1] * w10 +
        srcPixels[i01 + 1] * w01 +
        srcPixels[i11 + 1] * w11;
      outPixels[outIdx + 2] =
        srcPixels[i00 + 2] * w00 +
        srcPixels[i10 + 2] * w10 +
        srcPixels[i01 + 2] * w01 +
        srcPixels[i11 + 2] * w11;
      outPixels[outIdx + 3] = 255;
      outIdx += 4;
    }
  }

  const { isDarkCard } = applyCardFilter(outImageData, filter);
  outCtx.putImageData(outImageData, 0, 0);

  let dataUrl = '';
  try {
    dataUrl = outCanvas.toDataURL(format, quality);
    if (!dataUrl.startsWith(`data:${format}`)) {
      dataUrl = outCanvas.toDataURL('image/jpeg', quality);
    }
  } catch {
    dataUrl = outCanvas.toDataURL('image/jpeg', quality);
  }

  return {
    dataUrl,
    width: outW,
    height: outH,
    bytes: getBase64ByteLength(dataUrl),
    isDarkCard,
  };
}

// =========================================================================
// STAGE 2: Lightweight On-Device Card Detection & Live Quality Analysis
// =========================================================================

export interface DetectedCardResult {
  quad: CardCornerQuad;
  confidence: number; // 0..1
  orientationHint: CardScanOrientation;
}

export interface FrameQualityReport {
  blurScore: number;
  isBlurry: boolean;
  glareRatio: number;
  hasGlare: boolean;
  meanBrightness: number;
  isTooDark: boolean;
}

function pointDist(a: NormalizedPoint, b: NormalizedPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

/**
 * Maximum Euclidean displacement across all 4 corners between two normalized quads.
 */
export function measureQuadDelta(a: CardCornerQuad, b: CardCornerQuad): number {
  let maxDelta = 0;
  for (let i = 0; i < 4; i++) {
    const d = pointDist(a[i], b[i]);
    if (d > maxDelta) maxDelta = d;
  }
  return maxDelta;
}

/**
 * Computes Andrew's monotone chain convex hull for integer grid points.
 */
function convexHull(pts: Array<{ x: number; y: number }>): Array<{ x: number; y: number }> {
  if (pts.length <= 3) return pts;
  const sorted = pts.slice().sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const cross = (
    o: { x: number; y: number },
    a: { x: number; y: number },
    b: { x: number; y: number }
  ) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: Array<{ x: number; y: number }> = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Array<{ x: number; y: number }> = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/**
 * Orders 4 points strictly clockwise as [topLeft, topRight, bottomRight, bottomLeft].
 */
function orderQuadClockwise(pts: NormalizedPoint[]): CardCornerQuad {
  const cx = (pts[0].x + pts[1].x + pts[2].x + pts[3].x) / 4;
  const cy = (pts[0].y + pts[1].y + pts[2].y + pts[3].y) / 4;
  const sortedByAngle = pts
    .slice()
    .sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));

  // Rotate so top-left (minimum x+y) is index 0
  let tlIdx = 0;
  let minSum = Infinity;
  for (let i = 0; i < 4; i++) {
    const s = sortedByAngle[i].x + sortedByAngle[i].y;
    if (s < minSum) {
      minSum = s;
      tlIdx = i;
    }
  }
  return [
    sortedByAngle[tlIdx],
    sortedByAngle[(tlIdx + 1) % 4],
    sortedByAngle[(tlIdx + 2) % 4],
    sortedByAngle[(tlIdx + 3) % 4],
  ];
}

function polygonArea(pts: Array<{ x: number; y: number }>): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    sum += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return Math.abs(sum) / 2;
}

/**
 * Simplifies a convex hull down to the 4 most dominant corners via farthest-point/area refinement.
 */
function fitQuadToConvexHull(hull: Array<{ x: number; y: number }>): Array<{ x: number; y: number }> | null {
  if (hull.length < 4) return null;
  if (hull.length === 4) return hull;

  // Iterative Douglas-style minimum-loss vertex removal (removes point creating smallest triangle area)
  const working = hull.slice();
  while (working.length > 4) {
    let minIdx = 0;
    let minTri = Infinity;
    const n = working.length;
    for (let i = 0; i < n; i++) {
      const prev = working[(i - 1 + n) % n];
      const curr = working[i];
      const next = working[(i + 1) % n];
      const area = Math.abs(
        (prev.x * (curr.y - next.y) + curr.x * (next.y - prev.y) + next.x * (prev.y - curr.y)) / 2
      );
      if (area < minTri) {
        minTri = area;
        minIdx = i;
      }
    }
    working.splice(minIdx, 1);
  }
  return working;
}

function computeCornerAngles(quad: CardCornerQuad): number[] {
  const angles: number[] = [];
  for (let i = 0; i < 4; i++) {
    const prev = quad[(i + 3) % 4];
    const curr = quad[i];
    const next = quad[(i + 1) % 4];
    const ax = prev.x - curr.x;
    const ay = prev.y - curr.y;
    const bx = next.x - curr.x;
    const by = next.y - curr.y;
    const magA = Math.hypot(ax, ay);
    const magB = Math.hypot(bx, by);
    if (magA < 1e-5 || magB < 1e-5) {
      angles.push(0);
    } else {
      const cos = Math.max(-1, Math.min(1, (ax * bx + ay * by) / (magA * magB)));
      angles.push((Math.acos(cos) * 180) / Math.PI);
    }
  }
  return angles;
}

function medianOf(arr: number[]): number {
  if (arr.length === 0) return 0;
  const s = arr.slice().sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

/**
 * Detects a business card quadrilateral in a downscaled RGBA frame using border-background
 * color segmentation + largest connected component + convex hull quad fitting.
 * Works cleanly for both light cards on dark desks and dark cards on light desks.
 */
export function detectCardQuadFromCanvas(
  sourceCanvas: HTMLCanvasElement
): DetectedCardResult | null {
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  if (srcW < 32 || srcH < 32) return null;

  const maxDim = 180;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(40, Math.round(srcW * scale));
  const h = Math.max(40, Math.round(srcH * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(sourceCanvas, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  // Sample 4 outer border bands to estimate desk/background color
  const br: number[] = [];
  const bg: number[] = [];
  const bb: number[] = [];
  const band = Math.max(2, Math.round(Math.min(w, h) * 0.04));

  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      if (x < band || x >= w - band || y < band || y >= h - band) {
        const idx = (y * w + x) * 4;
        br.push(data[idx]);
        bg.push(data[idx + 1]);
        bb.push(data[idx + 2]);
      }
    }
  }

  const refR = medianOf(br);
  const refG = medianOf(bg);
  const refB = medianOf(bb);

  // Estimate natural background noise variance (MAD) for adaptive threshold
  const bgDists: number[] = [];
  for (let i = 0; i < br.length; i++) {
    bgDists.push(Math.hypot(br[i] - refR, bg[i] - refG, bb[i] - refB));
  }
  const medNoise = medianOf(bgDists);
  const distThreshold = Math.max(30, Math.min(82, medNoise * 2.4 + 26));

  // Build initial foreground mask
  const total = w * h;
  const rawMask = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const dist = Math.hypot(data[p] - refR, data[p + 1] - refG, data[p + 2] - refB);
    if (dist > distThreshold) {
      rawMask[i] = 1;
    }
  }

  // Light 3x3 majority denoise to suppress isolated specks
  const cleanMask = new Uint8Array(total);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const row = (y + dy) * w;
        for (let dx = -1; dx <= 1; dx++) {
          sum += rawMask[row + x + dx];
        }
      }
      if (sum >= 5) cleanMask[y * w + x] = 1;
    }
  }

  // Largest connected component (iterative BFS)
  const visited = new Uint8Array(total);
  let bestCount = 0;
  let bestPixels: number[] = [];
  const stack = new Int32Array(total);
  const minComponentArea = total * 0.11;

  for (let i = 0; i < total; i++) {
    if (!cleanMask[i] || visited[i]) continue;
    let sp = 0;
    stack[sp++] = i;
    visited[i] = 1;
    const comp: number[] = [];

    while (sp > 0) {
      const cur = stack[--sp];
      comp.push(cur);
      const cx = cur % w;
      const cy = (cur - cx) / w;

      if (cx > 0 && cleanMask[cur - 1] && !visited[cur - 1]) {
        visited[cur - 1] = 1;
        stack[sp++] = cur - 1;
      }
      if (cx < w - 1 && cleanMask[cur + 1] && !visited[cur + 1]) {
        visited[cur + 1] = 1;
        stack[sp++] = cur + 1;
      }
      if (cy > 0 && cleanMask[cur - w] && !visited[cur - w]) {
        visited[cur - w] = 1;
        stack[sp++] = cur - w;
      }
      if (cy < h - 1 && cleanMask[cur + w] && !visited[cur + w]) {
        visited[cur + w] = 1;
        stack[sp++] = cur + w;
      }
    }

    if (comp.length > bestCount) {
      bestCount = comp.length;
      bestPixels = comp;
    }
  }

  if (bestCount < minComponentArea || bestCount > total * 0.94) {
    return null;
  }

  // Collect boundary pixels only to keep convex hull ultra fast
  const boundary: Array<{ x: number; y: number }> = [];
  let borderTouchCount = 0;
  for (let k = 0; k < bestPixels.length; k++) {
    const idx = bestPixels[k];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x <= 1 || x >= w - 2 || y <= 1 || y >= h - 2) {
      borderTouchCount += 1;
      boundary.push({ x, y });
    } else if (
      !cleanMask[idx - 1] ||
      !cleanMask[idx + 1] ||
      !cleanMask[idx - w] ||
      !cleanMask[idx + w]
    ) {
      boundary.push({ x, y });
    }
  }

  // Reject blobs that heavily bleed past the camera frame edge
  if (borderTouchCount > boundary.length * 0.42 || boundary.length < 16) {
    return null;
  }

  const hull = convexHull(boundary);
  const quadPts = fitQuadToConvexHull(hull);
  if (!quadPts) return null;

  const qArea = polygonArea(quadPts);
  const areaRatio = qArea / total;
  if (areaRatio < 0.12 || areaRatio > 0.92) return null;

  // Fill ratio rejects non-rectangular shapes (hands, round objects, cables)
  const fillRatio = bestCount / Math.max(1, qArea);
  if (fillRatio < 0.7) return null;

  const normalized = orderQuadClockwise(
    quadPts.map((p) => clampCornerPoint({ x: p.x / (w - 1), y: p.y / (h - 1) }))
  );

  // Validate interior angles in pixel aspect space (close to 90 degrees for a real card)
  const pxQuad = orderQuadClockwise(
    normalized.map((p) => ({ x: p.x * srcW, y: p.y * srcH }))
  );
  const angles = computeCornerAngles(pxQuad);
  if (angles.some((ang) => ang < 50 || ang > 130)) return null;

  // Estimate physical aspect ratio from averaged opposite edges
  const topW = pointDist(pxQuad[0], pxQuad[1]);
  const botW = pointDist(pxQuad[3], pxQuad[2]);
  const leftH = pointDist(pxQuad[0], pxQuad[3]);
  const rightH = pointDist(pxQuad[1], pxQuad[2]);
  const avgW = (topW + botW) / 2;
  const avgH = (leftH + rightH) / 2;
  if (avgW < 20 || avgH < 20) return null;

  const aspect = avgW / avgH;
  const isLandscapeLike = aspect >= 1.28 && aspect <= 2.3;
  const isPortraitLike = aspect >= 0.44 && aspect <= 0.82;
  if (!isLandscapeLike && !isPortraitLike) return null;

  // Score how closely fillRatio and corner angles match an ideal card rectangle
  const maxAngleDev = Math.max(...angles.map((a) => Math.abs(90 - a)));
  const angleScore = Math.max(0, 1 - maxAngleDev / 40);
  const fillScore = Math.max(0, Math.min(1, (fillRatio - 0.65) / 0.3));
  const confidence = Math.max(0, Math.min(1, angleScore * 0.5 + fillScore * 0.5));
  if (confidence < 0.42) return null;

  return {
    quad: normalized,
    confidence,
    orientationHint: isPortraitLike ? 'portrait' : 'landscape',
  };
}

/**
 * Convenience wrapper to auto-detect a card inside an image Data URL or HTMLImageElement.
 */
export async function detectCardQuadFromImage(
  source: string | HTMLImageElement
): Promise<DetectedCardResult | null> {
  const img = typeof source === 'string' ? await loadImage(source) : source;
  const rawW = img.naturalWidth || img.width;
  const rawH = img.naturalHeight || img.height;
  const scale = Math.min(1, 360 / Math.max(rawW, rawH));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(rawW * scale));
  c.height = Math.max(1, Math.round(rawH * scale));
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return detectCardQuadFromCanvas(c);
}

/**
 * Evaluates frame sharpness (Laplacian variance), specular glare hotspot ratio,
 * and overall exposure on a live camera frame canvas.
 */
export function analyzeFrameQuality(sourceCanvas: HTMLCanvasElement): FrameQualityReport {
  const maxDim = 160;
  const scale = Math.min(1, maxDim / Math.max(sourceCanvas.width, sourceCanvas.height));
  const w = Math.max(24, Math.round(sourceCanvas.width * scale));
  const h = Math.max(24, Math.round(sourceCanvas.height * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return {
      blurScore: 100,
      isBlurry: false,
      glareRatio: 0,
      hasGlare: false,
      meanBrightness: 140,
      isTooDark: false,
    };
  }
  ctx.drawImage(sourceCanvas, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    lum[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }

  // Analyze central 68% region where the card normally sits
  const x0 = Math.max(1, Math.floor(w * 0.16));
  const x1 = Math.min(w - 2, Math.floor(w * 0.84));
  const y0 = Math.max(1, Math.floor(h * 0.16));
  const y1 = Math.min(h - 2, Math.floor(h * 0.84));

  let sumLap = 0;
  let sumLapSq = 0;
  let sumLum = 0;
  let glareCount = 0;
  let count = 0;

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const idx = y * w + x;
      const c = lum[idx];
      const lap = lum[idx - 1] + lum[idx + 1] + lum[idx - w] + lum[idx + w] - 4 * c;
      sumLap += lap;
      sumLapSq += lap * lap;
      sumLum += c;

      const p = idx * 4;
      if (data[p] > 249 && data[p + 1] > 249 && data[p + 2] > 249) {
        glareCount += 1;
      }
      count += 1;
    }
  }

  if (count === 0) {
    return {
      blurScore: 100,
      isBlurry: false,
      glareRatio: 0,
      hasGlare: false,
      meanBrightness: 140,
      isTooDark: false,
    };
  }

  const meanLap = sumLap / count;
  const variance = Math.max(0, sumLapSq / count - meanLap * meanLap);
  const meanBrightness = sumLum / count;
  const glareRatio = glareCount / count;

  return {
    blurScore: variance,
    isBlurry: variance < 52 && meanBrightness >= 55,
    glareRatio,
    hasGlare: glareRatio > 0.11,
    meanBrightness,
    isTooDark: meanBrightness < 52,
  };
}

