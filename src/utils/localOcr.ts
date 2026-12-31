import { getCurrentLocale } from '../hooks/useLocale';

export interface LocalOcrProgress {
  progress: number; // 0 to 100
  status: string;
}

export type LocalOcrEngine = 'text-detector' | 'tesseract-cdn';

export interface LocalOcrResult {
  text: string;
  confidence: number;
  engine: LocalOcrEngine;
}

interface DetectedTextBlock {
  rawValue?: string;
  boundingBox?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

interface NativeTextDetector {
  detect: (source: ImageBitmapSource) => Promise<DetectedTextBlock[]>;
}

interface TesseractWorkerLike {
  recognize: (image: ImageBitmapSource | string) => Promise<{
    data?: {
      text?: string;
      confidence?: number;
    };
  }>;
  terminate: () => Promise<unknown>;
}

interface TesseractGlobal {
  createWorker: (
    langs?: string,
    oem?: number,
    options?: {
      logger?: (message: { status?: string; progress?: number }) => void;
    }
  ) => Promise<TesseractWorkerLike>;
}

interface CdnScriptSource {
  url: string;
  integrity: string;
}

const TESSERACT_CDN_SOURCES: readonly CdnScriptSource[] = [
  {
    url: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
    integrity: 'sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F',
  },
  {
    url: 'https://unpkg.com/tesseract.js@5.1.1/dist/tesseract.min.js',
    integrity: 'sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F',
  },
];

let tesseractCdnLoadPromise: Promise<TesseractGlobal> | null = null;

function loadScriptFromSource(source: CdnScriptSource): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const existing = document.querySelector(`script[src="${source.url}"]`) as HTMLScriptElement | null;
    if (existing) {
      if (existing.integrity && existing.integrity !== source.integrity) {
        existing.remove();
      } else if ((window as unknown as { Tesseract?: TesseractGlobal }).Tesseract) {
        resolve();
        return;
      } else {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error(`Failed to load ${source.url}`)), {
          once: true,
        });
        return;
      }
    }

    const script = document.createElement('script');
    script.src = source.url;
    script.integrity = source.integrity;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.referrerPolicy = 'no-referrer';
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      reject(new Error(`Failed to load ${source.url}`));
    };
    document.head.appendChild(script);
  });
}

/**
 * Dynamically loads Tesseract via CDN strictly on demand when the native TextDetector API
 * is unavailable or returns no text, keeping the main Vite bundle at zero OCR bloat.
 * Pinned with Subresource Integrity (SHA-384) to mitigate CDN supply-chain tampering.
 */
async function loadTesseractFromCdn(): Promise<TesseractGlobal> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('Browser environment required for OCR');
  }

  const win = window as unknown as { Tesseract?: TesseractGlobal };
  if (win.Tesseract && typeof win.Tesseract.createWorker === 'function') {
    return win.Tesseract;
  }

  if (!tesseractCdnLoadPromise) {
    tesseractCdnLoadPromise = (async () => {
      let lastError: unknown = null;
      for (const source of TESSERACT_CDN_SOURCES) {
        try {
          await loadScriptFromSource(source);
          if (win.Tesseract && typeof win.Tesseract.createWorker === 'function') {
            return win.Tesseract;
          }
        } catch (err) {
          lastError = err;
        }
      }
      tesseractCdnLoadPromise = null;
      throw lastError || new Error('Unable to load Tesseract OCR engine from CDN');
    })();
  }

  return tesseractCdnLoadPromise;
}

/**
 * Loads an image source into an offscreen HTMLCanvasElement (rasterizing SVG data URLs
 * onto a clean white background so both TextDetector and Tesseract process it reliably).
 */
async function prepareImageCanvas(imageSrc: string): Promise<{
  canvas: HTMLCanvasElement;
  fallbackSrc: string;
}> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    throw new Error('Canvas image preparation requires a browser environment');
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!imageSrc.startsWith('data:') && !imageSrc.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }

    img.onload = () => {
      try {
        const isSvg = imageSrc.startsWith('data:image/svg+xml');
        const width = isSvg
          ? Math.max(img.naturalWidth || 900, 1800)
          : Math.max(img.naturalWidth || img.width || 900, 1);
        const height = isSvg
          ? Math.max(img.naturalHeight || 540, 1080)
          : Math.max(img.naturalHeight || img.height || 540, 1);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not obtain 2D canvas context'));
          return;
        }

        if (isSvg) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
        }
        ctx.drawImage(img, 0, 0, width, height);

        const fallbackSrc = isSvg ? canvas.toDataURL('image/png') : imageSrc;
        resolve({ canvas, fallbackSrc });
      } catch (err) {
        reject(err);
      }
    };

    img.onerror = () =>
      reject(
        new Error(
          getCurrentLocale() === 'en' ? 'Failed to load image.' : '이미지를 불러오지 못했습니다.'
        )
      );
    img.src = imageSrc;
  });
}

/**
 * Creates a dedicated OCR-only preprocessed canvas (NEVER modifies the user's saved card photo):
 * - Gently upscales low-res images to improve Korean Hangul & small-digit stroke clarity
 * - Converts to luminance grayscale
 * - Automatically detects dark cardstock and inverts to dark-ink-on-white for OCR engines
 * - Normalizes uneven lighting/shadows with a coarse local background map
 * - Applies gentle unsharp sharpening and contrast boost
 */
function buildPreprocessedOcrCanvas(sourceCanvas: HTMLCanvasElement): HTMLCanvasElement {
  try {
    const srcW = sourceCanvas.width;
    const srcH = sourceCanvas.height;
    const longEdge = Math.max(srcW, srcH);

    // Upscale small photos gently toward ~1440px, cap huge photos at 1800px
    const scale = longEdge < 1000 ? Math.min(2, 1440 / Math.max(1, longEdge)) : Math.min(1, 1800 / longEdge);
    const w = Math.max(1, Math.round(srcW * scale));
    const h = Math.max(1, Math.round(srcH * scale));

    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d', { willReadFrequently: true });
    if (!ctx) return sourceCanvas;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(sourceCanvas, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const total = w * h;
    const gray = new Float32Array(total);
    const hist = new Uint32Array(256);

    for (let i = 0; i < total; i++) {
      const p = i * 4;
      const lum = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
      gray[i] = lum;
      hist[Math.min(255, Math.round(lum))] += 1;
    }

    // Check if the card is dark-background (invert for better OCR accuracy)
    let accum = 0;
    let medianLum = 180;
    for (let b = 0; b < 256; b++) {
      accum += hist[b];
      if (accum >= total * 0.5) {
        medianLum = b;
        break;
      }
    }
    const invertForDarkCard = medianLum < 108;
    if (invertForDarkCard) {
      for (let i = 0; i < total; i++) {
        gray[i] = 255 - gray[i];
      }
    }

    // Coarse background illumination map (removes residual shadows)
    const gw = Math.max(8, Math.round(w / 24));
    const gh = Math.max(8, Math.round(h / 24));
    const bgGrid = new Float32Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) {
      const sy0 = Math.floor((gy * h) / gh);
      const sy1 = Math.min(h, Math.floor(((gy + 1) * h) / gh));
      for (let gx = 0; gx < gw; gx++) {
        const sx0 = Math.floor((gx * w) / gw);
        const sx1 = Math.min(w, Math.floor(((gx + 1) * w) / gw));
        let maxV = 120;
        for (let sy = sy0; sy < sy1; sy += 2) {
          const row = sy * w;
          for (let sx = sx0; sx < sx1; sx += 2) {
            const v = gray[row + sx];
            if (v > maxV) maxV = v;
          }
        }
        bgGrid[gy * gw + gx] = maxV;
      }
    }

    // Division normalization + gentle S-curve
    const norm = new Float32Array(total);
    for (let y = 0; y < h; y++) {
      const gy = Math.min(gh - 1, Math.floor((y * gh) / h));
      for (let x = 0; x < w; x++) {
        const gx = Math.min(gw - 1, Math.floor((x * gw) / w));
        const bg = Math.max(60, bgGrid[gy * gw + gx]);
        const idx = y * w + x;
        const scaled = Math.min(255, (gray[idx] * 248) / bg);
        const t = scaled / 255;
        const contrasted =
          t < 0.56
            ? Math.pow(t / 0.56, 1.38) * 0.48
            : 1 - Math.pow((1 - t) / 0.44, 1.5) * 0.52;
        norm[idx] = contrasted * 255;
      }
    }

    // Subtle 3x3 unsharp boost for razor-sharp Hangul & digit strokes
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        let v = norm[idx];
        if (x > 0 && x < w - 1 && y > 0 && y < h - 1) {
          const lap =
            4 * norm[idx] -
            norm[idx - 1] -
            norm[idx + 1] -
            norm[idx - w] -
            norm[idx + w];
          v = Math.max(0, Math.min(255, v + lap * 0.35));
        }
        const byte = Math.round(v);
        const p = idx * 4;
        data[p] = byte;
        data[p + 1] = byte;
        data[p + 2] = byte;
        data[p + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);
    return out;
  } catch {
    return sourceCanvas;
  }
}

/**
 * Groups native TextDetector bounding-box blocks into reading-order text lines.
 */
function formatDetectedBlocksAsLines(blocks: DetectedTextBlock[]): string {
  const valid = blocks
    .map((b) => ({
      text: (b.rawValue || '').trim(),
      x: b.boundingBox?.x ?? 0,
      y: b.boundingBox?.y ?? 0,
      height: Math.max(8, b.boundingBox?.height ?? 16),
    }))
    .filter((b) => b.text.length > 0);

  if (valid.length === 0) return '';

  valid.sort((a, b) => a.y - b.y || a.x - b.x);

  const lines: Array<{ centerY: number; avgHeight: number; items: typeof valid }> = [];

  for (const block of valid) {
    const blockCenterY = block.y + block.height / 2;
    const matchedLine = lines.find((line) => {
      const threshold = Math.max(line.avgHeight, block.height) * 0.55;
      return Math.abs(line.centerY - blockCenterY) <= threshold;
    });

    if (matchedLine) {
      matchedLine.items.push(block);
      const count = matchedLine.items.length;
      matchedLine.centerY = (matchedLine.centerY * (count - 1) + blockCenterY) / count;
      matchedLine.avgHeight = (matchedLine.avgHeight * (count - 1) + block.height) / count;
    } else {
      lines.push({
        centerY: blockCenterY,
        avgHeight: block.height,
        items: [block],
      });
    }
  }

  return lines
    .sort((a, b) => a.centerY - b.centerY)
    .map((line) =>
      line.items
        .sort((a, b) => a.x - b.x)
        .map((item) => item.text)
        .join(' ')
        .trim()
    )
    .filter(Boolean)
    .join('\n');
}

/**
 * Attempts instant zero-download extraction using the browser-native TextDetector API.
 * Returns null if unsupported or if no text blocks are detected.
 */
async function tryNativeTextDetector(canvas: HTMLCanvasElement): Promise<string | null> {
  if (typeof window === 'undefined' || !('TextDetector' in window)) {
    return null;
  }

  try {
    const TextDetectorCtor = (
      window as unknown as { TextDetector?: new () => NativeTextDetector }
    ).TextDetector;
    if (!TextDetectorCtor) return null;

    const detector = new TextDetectorCtor();
    const detected = await detector.detect(canvas);
    if (!Array.isArray(detected) || detected.length === 0) {
      return null;
    }

    const formatted = formatDetectedBlocksAsLines(detected);
    return formatted.trim() ? formatted.trim() : null;
  } catch {
    return null;
  }
}

function mapWorkerStatusToPercent(status: string, rawProgress: number): number {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(rawProgress) ? rawProgress : 0));
  const lower = (status || '').toLowerCase();

  if (lower.includes('recognizing text')) {
    return Math.round(50 + clamped * 48);
  }
  if (lower.includes('initializing api')) {
    return Math.round(38 + clamped * 12);
  }
  if (lower.includes('loading language traineddata')) {
    return Math.round(20 + clamped * 18);
  }
  if (lower.includes('initializing tesseract')) {
    return Math.round(12 + clamped * 8);
  }
  if (lower.includes('loading tesseract core')) {
    return Math.round(6 + clamped * 6);
  }
  return Math.round(10 + clamped * 35);
}

/**
 * Zero-bloat client-side OCR:
 * 1) Tries the native browser `TextDetector` API first for instant zero-download recognition.
 * 2) Falls back to loading Tesseract via CDN on demand ONLY when invoked and native detection is unavailable.
 */
export async function runLocalCardOcr(
  imageSrc: string,
  onProgress?: (info: LocalOcrProgress) => void
): Promise<LocalOcrResult> {
  const isEn = getCurrentLocale() === 'en';
  if (!imageSrc || !imageSrc.trim()) {
    throw new Error(isEn ? 'No card image to analyze.' : '분석할 명함 이미지가 없습니다.');
  }

  let highestProgress = 1;
  const emitProgress = (percent: number, status: string) => {
    highestProgress = Math.max(highestProgress, Math.min(100, Math.round(percent)));
    onProgress?.({ progress: highestProgress, status });
  };

  emitProgress(4, isEn ? 'Preparing card image' : '명함 이미지 준비 중');
  const { canvas, fallbackSrc } = await prepareImageCanvas(imageSrc);
  const ocrCanvas = buildPreprocessedOcrCanvas(canvas);
  let ocrFallbackSrc = fallbackSrc;
  try {
    ocrFallbackSrc = ocrCanvas.toDataURL('image/png');
  } catch {
    ocrFallbackSrc = fallbackSrc;
  }

  // Stage 1: Native Browser TextDetector API (try preprocessed first, fallback to raw if empty)
  emitProgress(12, isEn ? 'Checking browser TextDetector' : '브라우저 내장 TextDetector 확인 중');
  const nativeText =
    (await tryNativeTextDetector(ocrCanvas)) || (await tryNativeTextDetector(canvas));
  if (nativeText) {
    emitProgress(100, isEn ? 'Native text recognition complete' : '브라우저 내장 텍스트 인식 완료');
    return {
      text: nativeText,
      confidence: 95,
      engine: 'text-detector',
    };
  }

  // Stage 2: On-Demand CDN Tesseract Fallback (uses dedicated OCR-preprocessed PNG)
  emitProgress(15, isEn ? 'Loading on-device OCR engine' : '온디바이스 OCR 엔진 로드 중');
  const tesseract = await loadTesseractFromCdn();

  let worker: TesseractWorkerLike | null = null;
  try {
    worker = await tesseract.createWorker('kor+eng', 1, {
      logger: (message) => {
        const mapped = mapWorkerStatusToPercent(
          message.status || '',
          typeof message.progress === 'number' ? message.progress : 0
        );
        emitProgress(mapped, message.status || (isEn ? 'Analyzing' : '분석 중'));
      },
    });

    emitProgress(50, isEn ? 'Reading card text' : '명함 텍스트 판독 중');
    const result = await worker.recognize(ocrFallbackSrc);
    emitProgress(100, isEn ? 'Complete' : '완료');

    return {
      text: (result?.data?.text || '').trim(),
      confidence: typeof result?.data?.confidence === 'number' ? result.data.confidence : 0,
      engine: 'tesseract-cdn',
    };
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // Ignore worker cleanup errors
      }
    }
  }
}
