import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Check,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  RotateCw,
  Sun,
  X,
  Zap,
  ZapOff,
  ChevronLeft,
  Sparkles,
  Contrast,
  Scan,
  QrCode,
  Plus,
} from 'lucide-react';
import { useLocale } from '../hooks/useLocale';
import { fileToDataUrl, loadImage } from '../utils/imageProcess';
import {
  type CardCornerQuad,
  type CardScanFilter,
  type CardScanOrientation,
  type FrameQualityReport,
  analyzeFrameQuality,
  buildDefaultCardQuad,
  clampCornerPoint,
  detectCardQuadFromCanvas,
  detectCardQuadFromImage,
  measureQuadDelta,
  rotateImage90Clockwise,
  rotateQuad90Clockwise,
  warpAndEnhanceCardImage,
} from '../utils/cardImageScanner';
import { type DetectedQrPayload, detectQrFromDataUrl } from '../utils/cardQrScanner';

export interface CardScanOutput {
  dataUrl: string;
  width: number;
  height: number;
  orientation: CardScanOrientation;
  filter: CardScanFilter;
  detectedQr?: DetectedQrPayload | null;
}

interface CardScannerModalProps {
  isOpen: boolean;
  side: 'front' | 'back';
  /** Optional file picked outside the modal — jumps straight into the 4-corner crop step */
  initialFile?: File | null;
  /** Initial screen when opened without initialFile */
  initialMode?: 'camera' | 'album';
  initialOrientation?: CardScanOrientation;
  /** Enables seamless Front -> Back continuous scanning inside the modal */
  allowContinuousBack?: boolean;
  /** Optional callback to save a side immediately during continuous Front -> Back scanning */
  onSaveSide?: (side: 'front' | 'back', result: CardScanOutput) => void;
  /** Enables batch continuous scanning queue ("다음 명함") inside the modal */
  allowBatchScan?: boolean;
  /** Called with all queued cards when finishing a batch scan session */
  onBatchComplete?: (items: CardScanOutput[]) => void;
  onClose: () => void;
  onComplete: (result: CardScanOutput) => void;
}

type ScannerStep = 'camera' | 'crop' | 'enhance';

interface RenderedImageBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Computes exact rendered rectangle of an image fitted via object-contain inside a container.
 */
function computeContainBox(
  containerW: number,
  containerH: number,
  imgW: number,
  imgH: number
): RenderedImageBox {
  if (containerW <= 0 || containerH <= 0 || imgW <= 0 || imgH <= 0) {
    return { left: 0, top: 0, width: containerW, height: containerH };
  }
  const containerAspect = containerW / containerH;
  const imgAspect = imgW / imgH;
  if (imgAspect > containerAspect) {
    const width = containerW;
    const height = width / imgAspect;
    return { left: 0, top: (containerH - height) / 2, width, height };
  }
  const height = containerH;
  const width = height * imgAspect;
  return { left: (containerW - width) / 2, top: 0, width, height };
}

/**
 * Computes the centered guide rectangle inside the live camera viewport.
 */
function computeGuideRect(
  viewportW: number,
  viewportH: number,
  orientation: CardScanOrientation
): RenderedImageBox {
  const targetAspect = orientation === 'portrait' ? 5 / 8 : 9 / 5;
  const maxW = viewportW * (orientation === 'portrait' ? 0.68 : 0.88);
  const maxH = viewportH * (orientation === 'portrait' ? 0.72 : 0.62);

  let width = maxW;
  let height = width / targetAspect;
  if (height > maxH) {
    height = maxH;
    width = height * targetAspect;
  }
  return {
    left: (viewportW - width) / 2,
    top: (viewportH - height) / 2,
    width,
    height,
  };
}

/**
 * Maps a rectangle in an `object-cover` video viewport back into normalized [0..1] video frame coordinates.
 */
function mapGuideToVideoNormalizedQuad(
  viewportW: number,
  viewportH: number,
  videoW: number,
  videoH: number,
  guide: RenderedImageBox
): CardCornerQuad {
  const vpAspect = viewportW / viewportH;
  const vidAspect = videoW / videoH;

  let drawW = viewportW;
  let drawH = viewportH;
  let offsetX = 0;
  let offsetY = 0;

  if (vidAspect > vpAspect) {
    drawH = viewportH;
    drawW = drawH * vidAspect;
    offsetX = (viewportW - drawW) / 2;
  } else {
    drawW = viewportW;
    drawH = drawW / vidAspect;
    offsetY = (viewportH - drawH) / 2;
  }

  const toNorm = (vx: number, vy: number) =>
    clampCornerPoint({
      x: (vx - offsetX) / drawW,
      y: (vy - offsetY) / drawH,
    });

  return [
    toNorm(guide.left, guide.top),
    toNorm(guide.left + guide.width, guide.top),
    toNorm(guide.left + guide.width, guide.top + guide.height),
    toNorm(guide.left, guide.top + guide.height),
  ];
}

/**
 * Inverse mapping: maps normalized [0..1] video-frame coordinates onto an `object-cover` viewport.
 */
function mapVideoNormalizedQuadToViewport(
  viewportW: number,
  viewportH: number,
  videoW: number,
  videoH: number,
  normQuad: CardCornerQuad
): CardCornerQuad {
  const vpAspect = viewportW / viewportH;
  const vidAspect = videoW / videoH;

  let drawW = viewportW;
  let drawH = viewportH;
  let offsetX = 0;
  let offsetY = 0;

  if (vidAspect > vpAspect) {
    drawH = viewportH;
    drawW = drawH * vidAspect;
    offsetX = (viewportW - drawW) / 2;
  } else {
    drawW = viewportW;
    drawH = drawW / vidAspect;
    offsetY = (viewportH - drawH) / 2;
  }

  return normQuad.map((p) => ({
    x: p.x * drawW + offsetX,
    y: p.y * drawH + offsetY,
  })) as CardCornerQuad;
}

const AUTO_CAPTURE_HOLD_MS = 950;

export const CardScannerModal: React.FC<CardScannerModalProps> = ({
  isOpen,
  side,
  initialFile,
  initialMode = 'camera',
  initialOrientation = 'landscape',
  allowContinuousBack = false,
  onSaveSide,
  allowBatchScan = false,
  onBatchComplete,
  onClose,
  onComplete,
}) => {
  const { isEn } = useLocale();
  const [activeSide, setActiveSide] = useState<'front' | 'back'>(side);
  const [step, setStep] = useState<ScannerStep>('camera');
  const [orientation, setOrientation] = useState<CardScanOrientation>(initialOrientation);
  const [filter, setFilter] = useState<CardScanFilter>('shadow_clean');

  // Camera stream state
  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraStageRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isCameraReady, setIsCameraReady] = useState<boolean>(false);
  const [torchSupported, setTorchSupported] = useState<boolean>(false);
  const [torchOn, setTorchOn] = useState<boolean>(false);
  const [cameraViewport, setCameraViewport] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [cameFromCamera, setCameFromCamera] = useState<boolean>(true);
  const [showShutterFlash, setShowShutterFlash] = useState<boolean>(false);
  const [frontSavedBanner, setFrontSavedBanner] = useState<boolean>(false);

  // Stage-2 Live Detection, Quality & Auto-Capture state
  const [autoCaptureEnabled, setAutoCaptureEnabled] = useState<boolean>(true);
  const [detectedQuad, setDetectedQuad] = useState<CardCornerQuad | null>(null);
  const [qualityReport, setQualityReport] = useState<FrameQualityReport | null>(null);
  const [autoCaptureProgress, setAutoCaptureProgress] = useState<number>(0); // 0..1
  const lastStableQuadRef = useRef<CardCornerQuad | null>(null);
  const stableSinceRef = useRef<number | null>(null);
  const captureLockedRef = useRef<boolean>(false);

  // Captured / loaded image & crop quad state
  const [sourceImageUrl, setSourceImageUrl] = useState<string | null>(null);
  const [sourceSize, setSourceSize] = useState<{ w: number; h: number }>({ w: 1, h: 1 });
  const [quad, setQuad] = useState<CardCornerQuad>([
    { x: 0.08, y: 0.16 },
    { x: 0.92, y: 0.16 },
    { x: 0.92, y: 0.84 },
    { x: 0.08, y: 0.84 },
  ]);
  const [activeCornerIdx, setActiveCornerIdx] = useState<number | null>(null);
  const cropStageRef = useRef<HTMLDivElement>(null);
  const [cropStageSize, setCropStageSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [isAutoDetectingCrop, setIsAutoDetectingCrop] = useState<boolean>(false);
  const [autoDetectNotice, setAutoDetectNotice] = useState<string | null>(null);

  // Enhanced preview & export state
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDarkDetected, setIsDarkDetected] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isRotating, setIsRotating] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  // Stage-3 QR detection & batch scan queue state
  const [detectedQr, setDetectedQr] = useState<DetectedQrPayload | null>(null);
  const [batchQueue, setBatchQueue] = useState<CardScanOutput[]>([]);

  // Hidden inputs for album / native camera fallback
  const albumInputRef = useRef<HTMLInputElement>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);

  const stopCamera = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraReady(false);
    setTorchSupported(false);
    setTorchOn(false);
  }, []);

  const loadFileIntoCrop = useCallback(
    async (file: File, nextOrientation?: CardScanOrientation) => {
      if (!file.type.startsWith('image/')) return;
      stopCamera();
      setIsProcessing(true);
      try {
        const dataUrl = await fileToDataUrl(file);
        const img = await loadImage(dataUrl);
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const detected = await detectCardQuadFromImage(img);
        const resolvedOrientation: CardScanOrientation =
          nextOrientation ||
          detected?.orientationHint ||
          (h > w * 1.12 ? 'portrait' : 'landscape');

        setOrientation(resolvedOrientation);
        setSourceImageUrl(dataUrl);
        setSourceSize({ w, h });
        setQuad(detected ? detected.quad : buildDefaultCardQuad(w, h, resolvedOrientation, 0.08));
        setAutoDetectNotice(
          detected
            ? isEn
              ? 'Card edges auto-aligned'
              : '명함 모서리를 자동으로 맞췄습니다'
            : null
        );
        setPreviewUrl(null);
        setCameFromCamera(false);
        setStep('crop');
      } catch (err) {
        console.error('Failed to load card image:', err);
      } finally {
        setIsProcessing(false);
      }
    },
    [stopCamera, isEn]
  );

  // Initialize modal state whenever opened
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setSourceImageUrl(null);
      setPreviewUrl(null);
      setCameraError(null);
      setActiveCornerIdx(null);
      setDetectedQuad(null);
      setQualityReport(null);
      setAutoCaptureProgress(0);
      setAutoDetectNotice(null);
      setFrontSavedBanner(false);
      setDetectedQr(null);
      setBatchQueue([]);
      lastStableQuadRef.current = null;
      stableSinceRef.current = null;
      captureLockedRef.current = false;
      return;
    }

    setActiveSide(side);
    setFilter('shadow_clean');
    setOrientation(initialOrientation);
    setCameraError(null);
    setPreviewUrl(null);
    setActiveCornerIdx(null);
    setDetectedQuad(null);
    setQualityReport(null);
    setAutoCaptureProgress(0);
    setAutoDetectNotice(null);
    setFrontSavedBanner(false);
    setDetectedQr(null);
    setBatchQueue([]);
    lastStableQuadRef.current = null;
    stableSinceRef.current = null;
    captureLockedRef.current = false;

    if (initialFile) {
      void loadFileIntoCrop(initialFile);
    } else if (initialMode === 'album') {
      setStep('crop');
      setCameFromCamera(false);
      window.setTimeout(() => albumInputRef.current?.click(), 80);
    } else {
      setStep('camera');
      setCameFromCamera(true);
    }
  }, [isOpen, side, initialFile, initialMode, initialOrientation, loadFileIntoCrop, stopCamera]);

  // Start/stop camera stream strictly while in 'camera' step
  useEffect(() => {
    if (!isOpen || step !== 'camera') {
      stopCamera();
      return;
    }

    let cancelled = false;
    const startCamera = async () => {
      setCameraError(null);
      setIsCameraReady(false);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setCameraError(
          isEn
            ? 'In-app camera is not supported on this browser.'
            : '이 브라우저에서는 인앱 카메라를 지원하지 않습니다.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const track = stream.getVideoTracks()[0];
        if (track && typeof track.getCapabilities === 'function') {
          const caps = track.getCapabilities() as { torch?: boolean };
          setTorchSupported(Boolean(caps?.torch));
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {
            // Autoplay might wait for loadedmetadata
          });
          setIsCameraReady(true);
        }
      } catch (err) {
        if (cancelled) return;
        const name = (err as DOMException)?.name;
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError(
            isEn
              ? 'Camera access was denied. Allow permission or choose a photo.'
              : '카메라 권한이 거부되었습니다. 권한을 허용하거나 앨범에서 선택해 주세요.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCameraError(
            isEn
              ? 'No camera found on this device. You can pick from album.'
              : '사용 가능한 카메라가 없습니다. 앨범에서 사진을 선택해 주세요.'
          );
        } else {
          setCameraError(
            isEn
              ? 'Unable to start camera. Try album or system camera.'
              : '카메라를 시작할 수 없습니다. 앨범 또는 기본 카메라를 이용해 주세요.'
          );
        }
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [isOpen, step, isEn, stopCamera]);

  // Measure live camera stage & crop stage with ResizeObserver
  useLayoutEffect(() => {
    if (!isOpen) return;
    const target = step === 'camera' ? cameraStageRef.current : step === 'crop' ? cropStageRef.current : null;
    if (!target) return;

    const update = () => {
      const w = target.clientWidth;
      const h = target.clientHeight;
      if (step === 'camera') {
        setCameraViewport({ w, h });
      } else {
        setCropStageSize({ w, h });
      }
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(target);
    return () => observer.disconnect();
  }, [isOpen, step]);

  // Generate fast live preview whenever entering 'enhance' step or switching filter
  useEffect(() => {
    if (!isOpen || step !== 'enhance' || !sourceImageUrl) return;
    let cancelled = false;
    setIsProcessing(true);

    const timer = window.setTimeout(async () => {
      try {
        const res = await warpAndEnhanceCardImage(sourceImageUrl, {
          quad,
          orientation,
          filter,
          maxEdge: 720,
          quality: 0.86,
        });
        if (!cancelled) {
          setPreviewUrl(res.dataUrl);
          setIsDarkDetected(res.isDarkCard);
        }
      } catch (err) {
        console.error('Enhance preview error:', err);
      } finally {
        if (!cancelled) setIsProcessing(false);
      }
    }, 20);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, step, sourceImageUrl, quad, orientation, filter]);

  // Stage-3 On-device QR code detection on the enhanced preview (fallback to original source)
  useEffect(() => {
    if (!isOpen || step !== 'enhance' || !previewUrl) {
      return;
    }
    let cancelled = false;
    void (async () => {
      let found = await detectQrFromDataUrl(previewUrl);
      if (!found && sourceImageUrl) {
        found = await detectQrFromDataUrl(sourceImageUrl);
      }
      if (!cancelled) {
        setDetectedQr(found);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, step, previewUrl, sourceImageUrl]);

  // Escape key closes scanner
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        stopCamera();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc, true);
    return () => window.removeEventListener('keydown', handleEsc, true);
  }, [isOpen, onClose, stopCamera]);

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // Some devices expose capability without allowing toggle
    }
  };

  const handleCaptureFrame = useCallback((overrideQuad?: CardCornerQuad | null) => {
    const video = videoRef.current;
    if (!video || video.videoWidth <= 0 || video.videoHeight <= 0 || captureLockedRef.current) return;
    captureLockedRef.current = true;

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const canvas = document.createElement('canvas');
    canvas.width = vw;
    canvas.height = vh;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      captureLockedRef.current = false;
      return;
    }

    ctx.drawImage(video, 0, 0, vw, vh);
    const capturedDataUrl = canvas.toDataURL('image/jpeg', 0.94);

    // Subtle shutter flash + haptic pulse
    setShowShutterFlash(true);
    try {
      navigator.vibrate?.(35);
    } catch {
      // ignore
    }

    // Prefer auto-detected card quad when crisp; otherwise map guide box onto captured frame
    const guide = computeGuideRect(cameraViewport.w, cameraViewport.h, orientation);
    const autoQuad = overrideQuad ?? detectedQuad;
    const initialQuad =
      autoQuad ||
      (cameraViewport.w > 0 && cameraViewport.h > 0
        ? mapGuideToVideoNormalizedQuad(cameraViewport.w, cameraViewport.h, vw, vh, guide)
        : buildDefaultCardQuad(vw, vh, orientation, 0.08));

    if (autoQuad) {
      setAutoDetectNotice(
        isEn ? 'Card edges auto-aligned' : '명함 모서리를 자동으로 맞췄습니다'
      );
    } else {
      setAutoDetectNotice(null);
    }

    window.setTimeout(() => {
      setShowShutterFlash(false);
      stopCamera();
      setSourceImageUrl(capturedDataUrl);
      setSourceSize({ w: vw, h: vh });
      setQuad(initialQuad);
      setPreviewUrl(null);
      setDetectedQuad(null);
      setAutoCaptureProgress(0);
      lastStableQuadRef.current = null;
      stableSinceRef.current = null;
      setCameFromCamera(true);
      setStep('crop');
      captureLockedRef.current = false;
    }, 110);
  }, [cameraViewport.w, cameraViewport.h, orientation, detectedQuad, isEn, stopCamera]);

  // Stage-2 Live card edge detection + blur/glare check + auto-capture countdown (~3.5 FPS)
  useEffect(() => {
    if (!isOpen || step !== 'camera' || !isCameraReady || cameraError) {
      setDetectedQuad(null);
      setQualityReport(null);
      setAutoCaptureProgress(0);
      lastStableQuadRef.current = null;
      stableSinceRef.current = null;
      return;
    }

    if (!detectCanvasRef.current) {
      detectCanvasRef.current = document.createElement('canvas');
    }

    const timer = window.setInterval(() => {
      const video = videoRef.current;
      const canvas = detectCanvasRef.current;
      if (!video || !canvas || video.videoWidth < 64 || video.videoHeight < 64 || captureLockedRef.current) {
        return;
      }

      const maxDim = 220;
      const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
      const dw = Math.max(48, Math.round(video.videoWidth * scale));
      const dh = Math.max(48, Math.round(video.videoHeight * scale));
      if (canvas.width !== dw) canvas.width = dw;
      if (canvas.height !== dh) canvas.height = dh;

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, dw, dh);

      const qReport = analyzeFrameQuality(canvas);
      setQualityReport(qReport);

      const detected = detectCardQuadFromCanvas(canvas);
      if (!detected || qReport.isTooDark) {
        setDetectedQuad(null);
        setAutoCaptureProgress(0);
        lastStableQuadRef.current = null;
        stableSinceRef.current = null;
        return;
      }

      setDetectedQuad(detected.quad);

      if (!autoCaptureEnabled || qReport.isBlurry || qReport.hasGlare) {
        setAutoCaptureProgress(0);
        lastStableQuadRef.current = detected.quad;
        stableSinceRef.current = null;
        return;
      }

      const now = performance.now();
      const prevQuad = lastStableQuadRef.current;
      if (prevQuad && measureQuadDelta(prevQuad, detected.quad) < 0.042) {
        if (stableSinceRef.current === null) {
          stableSinceRef.current = now;
        }
        const elapsed = now - stableSinceRef.current;
        const progress = Math.min(1, elapsed / AUTO_CAPTURE_HOLD_MS);
        setAutoCaptureProgress(progress);
        if (progress >= 1) {
          handleCaptureFrame(detected.quad);
        }
      } else {
        lastStableQuadRef.current = detected.quad;
        stableSinceRef.current = now;
        setAutoCaptureProgress(0.08);
      }
    }, 240);

    return () => window.clearInterval(timer);
  }, [isOpen, step, isCameraReady, cameraError, autoCaptureEnabled, handleCaptureFrame]);

  const handleAutoDetectInCrop = async () => {
    if (!sourceImageUrl || isAutoDetectingCrop) return;
    setIsAutoDetectingCrop(true);
    try {
      const detected = await detectCardQuadFromImage(sourceImageUrl);
      if (detected) {
        setQuad(detected.quad);
        setOrientation(detected.orientationHint);
        setAutoDetectNotice(
          isEn ? 'Card edges auto-aligned' : '명함 모서리를 자동으로 맞췄습니다'
        );
      } else {
        setAutoDetectNotice(
          isEn
            ? 'Could not detect edges automatically. Drag the 4 corners.'
            : '윤곽을 찾기 어렵습니다. 4개 모서리를 직접 맞춰 주세요.'
        );
      }
    } finally {
      setIsAutoDetectingCrop(false);
    }
  };

  const handleRotate90 = async () => {
    if (!sourceImageUrl || isRotating) return;
    setIsRotating(true);
    try {
      const rotated = await rotateImage90Clockwise(sourceImageUrl, 1800);
      setSourceImageUrl(rotated.dataUrl);
      setSourceSize({ w: rotated.width, h: rotated.height });
      setQuad((prev) => rotateQuad90Clockwise(prev));
      setOrientation((prev) => (prev === 'landscape' ? 'portrait' : 'landscape'));
      setPreviewUrl(null);
      setAutoDetectNotice(null);
    } catch (err) {
      console.error('Rotate image error:', err);
    } finally {
      setIsRotating(false);
    }
  };

  const handleResetQuad = () => {
    setQuad(buildDefaultCardQuad(sourceSize.w, sourceSize.h, orientation, 0.08));
    setAutoDetectNotice(null);
  };

  const handleToggleOrientationInCrop = (next: CardScanOrientation) => {
    setOrientation(next);
    setQuad(buildDefaultCardQuad(sourceSize.w, sourceSize.h, next, 0.08));
    setAutoDetectNotice(null);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      void loadFileIntoCrop(file);
    }
  };

  const handleApplyFinalScan = async (mode: 'done' | 'back' | 'next_batch' = 'done') => {
    if (!sourceImageUrl || isExporting) return;
    setIsExporting(true);
    try {
      const finalResult = await warpAndEnhanceCardImage(sourceImageUrl, {
        quad,
        orientation,
        filter,
        maxEdge: 1080,
        quality: 0.88,
        format: 'image/webp',
      });
      const payload: CardScanOutput = {
        dataUrl: finalResult.dataUrl,
        width: finalResult.width,
        height: finalResult.height,
        orientation,
        filter,
        detectedQr,
      };

      if (mode === 'back' && activeSide === 'front' && allowContinuousBack) {
        if (onSaveSide) {
          onSaveSide('front', payload);
        } else {
          onComplete(payload);
        }
        // Seamlessly flip into live camera for the back side
        setActiveSide('back');
        setSourceImageUrl(null);
        setPreviewUrl(null);
        setDetectedQuad(null);
        setDetectedQr(null);
        setQualityReport(null);
        setAutoCaptureProgress(0);
        setAutoDetectNotice(null);
        setFrontSavedBanner(true);
        lastStableQuadRef.current = null;
        stableSinceRef.current = null;
        captureLockedRef.current = false;
        setCameFromCamera(true);
        setStep('camera');
        window.setTimeout(() => setFrontSavedBanner(false), 2600);
        return;
      }

      if (mode === 'next_batch' && allowBatchScan) {
        setBatchQueue((prev) => [...prev, payload]);
        setActiveSide('front');
        setSourceImageUrl(null);
        setPreviewUrl(null);
        setDetectedQuad(null);
        setDetectedQr(null);
        setQualityReport(null);
        setAutoCaptureProgress(0);
        setAutoDetectNotice(null);
        lastStableQuadRef.current = null;
        stableSinceRef.current = null;
        captureLockedRef.current = false;
        setCameFromCamera(true);
        setStep('camera');
        return;
      }

      stopCamera();
      if (batchQueue.length > 0 && onBatchComplete) {
        onBatchComplete([...batchQueue, payload]);
      } else if (onSaveSide) {
        onSaveSide(activeSide, payload);
      } else {
        onComplete(payload);
      }
      onClose();
    } catch (err) {
      console.error('Final card scan export error:', err);
    } finally {
      setIsExporting(false);
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  const guideRect = computeGuideRect(cameraViewport.w, cameraViewport.h, orientation);
  const containBox = computeContainBox(cropStageSize.w, cropStageSize.h, sourceSize.w, sourceSize.h);

  const updateCornerFromPointer = (index: number, clientX: number, clientY: number) => {
    const stage = cropStageRef.current;
    if (!stage || containBox.width <= 0 || containBox.height <= 0) return;
    const rect = stage.getBoundingClientRect();
    const relX = (clientX - rect.left - containBox.left) / containBox.width;
    const relY = (clientY - rect.top - containBox.top) / containBox.height;
    const clamped = clampCornerPoint({ x: relX, y: relY });

    setQuad((prev) => {
      const next = [...prev] as CardCornerQuad;
      next[index] = clamped;
      return next;
    });
  };

  const handleCornerPointerDown = (e: React.PointerEvent<HTMLDivElement>, index: number) => {
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setActiveCornerIdx(index);
    updateCornerFromPointer(index, e.clientX, e.clientY);
  };

  const handleCornerPointerMove = (e: React.PointerEvent<HTMLDivElement>, index: number) => {
    if (activeCornerIdx !== index) return;
    e.stopPropagation();
    updateCornerFromPointer(index, e.clientX, e.clientY);
  };

  const handleCornerPointerUp = (e: React.PointerEvent<HTMLDivElement>, index: number) => {
    if (activeCornerIdx !== index) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setActiveCornerIdx(null);
  };

  const polygonPointsAttr = quad
    .map((p) => `${containBox.left + p.x * containBox.width},${containBox.top + p.y * containBox.height}`)
    .join(' ');

  const maskPathD =
    cropStageSize.w > 0 && cropStageSize.h > 0
      ? `M0,0 H${cropStageSize.w} V${cropStageSize.h} H0 Z M${quad
          .map((p) => `${containBox.left + p.x * containBox.width},${containBox.top + p.y * containBox.height}`)
          .join(' L')} Z`
      : '';

  const sideLabel = activeSide === 'front' ? (isEn ? 'Front' : '앞면') : isEn ? 'Back' : '뒷면';

  const detectedViewportPoints =
    detectedQuad &&
    videoRef.current &&
    videoRef.current.videoWidth > 0 &&
    cameraViewport.w > 0 &&
    cameraViewport.h > 0
      ? mapVideoNormalizedQuadToViewport(
          cameraViewport.w,
          cameraViewport.h,
          videoRef.current.videoWidth,
          videoRef.current.videoHeight,
          detectedQuad
        )
          .map((p) => `${p.x},${p.y}`)
          .join(' ')
      : null;

  const liveGuidanceMessage = (() => {
    if (frontSavedBanner) {
      return {
        text: isEn ? 'Front saved · Scan back side now' : '앞면 저장됨 · 이제 뒷면을 촬영해 주세요',
        tone: 'emerald' as const,
      };
    }
    if (qualityReport?.isTooDark) {
      return {
        text: isEn ? 'Too dark · Move to brighter light' : '너무 어둡습니다 · 밝은 곳으로 이동해 주세요',
        tone: 'amber' as const,
      };
    }
    if (qualityReport?.hasGlare) {
      return {
        text: isEn ? 'Glare detected · Tilt slightly' : '빛 반사 감지 · 각도를 살짝 틀어주세요',
        tone: 'amber' as const,
      };
    }
    if (detectedQuad && qualityReport?.isBlurry) {
      return {
        text: isEn ? 'Hold steady to focus' : '흔들림 감지 · 잠시 고정해 주세요',
        tone: 'amber' as const,
      };
    }
    if (detectedQuad && autoCaptureEnabled) {
      return {
        text: isEn ? 'Card detected · Hold still' : '명함 인식 완료 · 잠시 유지하세요',
        tone: 'emerald' as const,
      };
    }
    if (detectedQuad) {
      return {
        text: isEn ? 'Card detected · Tap shutter' : '명함 인식 완료 · 촬영 버튼을 누르세요',
        tone: 'emerald' as const,
      };
    }
    return {
      text: isEn ? 'Align card inside the frame' : '가이드 선 안에 명함을 맞춰 주세요',
      tone: 'neutral' as const,
    };
  })();

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Scan physical card' : '실물 명함 스캔'}
      className="fixed inset-0 z-[70] bg-neutral-950 text-white flex flex-col select-none pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] animate-in fade-in duration-150"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Hidden fallback inputs */}
      <input
        ref={albumInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileInputChange}
      />
      <input
        ref={nativeCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFileInputChange}
      />

      {/* Top Minimal Header */}
      <header className="px-4 sm:px-6 h-14 flex items-center justify-between gap-2 border-b border-white/10 shrink-0 bg-neutral-950/90 backdrop-blur-md">
        <div className="flex items-center gap-2 min-w-0">
          {step === 'enhance' && (
            <button
              type="button"
              onClick={() => setStep('crop')}
              className="w-9 h-9 -ml-1.5 rounded-full inline-flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label={isEn ? 'Adjust corners' : '영역 다시 조절'}
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}
          <span className="text-sm font-semibold tracking-tight truncate">
            {step === 'camera'
              ? isEn
                ? `Scan ${sideLabel}`
                : `${sideLabel} 스캔`
              : step === 'crop'
                ? isEn
                  ? 'Align Corners'
                  : '모서리 맞추기'
                : isEn
                  ? 'Enhance & Clean'
                  : '그림자 제거 · 보정'}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-medium text-white/75 shrink-0">
            {orientation === 'portrait' ? (isEn ? '5:8' : '세로') : isEn ? '9:5' : '가로'}
          </span>
          {batchQueue.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-semibold text-emerald-300 shrink-0 tabular-nums">
              {isEn ? `${batchQueue.length} queued` : `대기 ${batchQueue.length}장`}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {step === 'camera' && (
            <>
              {/* Orientation toggle in camera */}
              <div className="inline-flex items-center rounded-full bg-white/10 p-0.5">
                {(['landscape', 'portrait'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setOrientation(mode)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors ${
                      orientation === mode ? 'bg-white text-neutral-950' : 'text-white/75 hover:text-white'
                    }`}
                  >
                    {mode === 'landscape' ? (isEn ? 'Wide' : '가로') : isEn ? 'Tall' : '세로'}
                  </button>
                ))}
              </div>

              {/* Auto-capture toggle */}
              <button
                type="button"
                onClick={() => setAutoCaptureEnabled((prev) => !prev)}
                aria-pressed={autoCaptureEnabled}
                className={`h-8 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                  autoCaptureEnabled
                    ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
                    : 'bg-white/10 border border-white/10 text-white/65 hover:text-white'
                }`}
                title={isEn ? 'Auto-capture when card is steady' : '명함 인식 시 자동 촬영'}
              >
                <Scan className="w-3 h-3" />
                <span>{isEn ? 'Auto' : '자동'}</span>
              </button>

              {torchSupported && (
                <button
                  type="button"
                  onClick={() => void handleToggleTorch()}
                  className={`w-9 h-9 rounded-full inline-flex items-center justify-center cursor-pointer transition-colors ${
                    torchOn ? 'bg-amber-400 text-neutral-950' : 'bg-white/10 text-white hover:bg-white/20'
                  }`}
                  aria-label={isEn ? 'Toggle flash' : '플래시 전환'}
                >
                  {torchOn ? <Zap className="w-4 h-4" /> : <ZapOff className="w-4 h-4" />}
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="w-9 h-9 rounded-full inline-flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label={isEn ? 'Close scanner' : '스캐너 닫기'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      {step === 'camera' && (
        <div
          ref={cameraStageRef}
          className="relative flex-1 min-h-0 bg-black overflow-hidden flex items-center justify-center"
        >
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="absolute inset-0 w-full h-full object-cover"
          />

          {/* Card Guideline SVG Overlay */}
          {!cameraError && cameraViewport.w > 0 && cameraViewport.h > 0 && (
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none"
              viewBox={`0 0 ${cameraViewport.w} ${cameraViewport.h}`}
            >
              <defs>
                <mask id="card-guide-cutout">
                  <rect width={cameraViewport.w} height={cameraViewport.h} fill="white" />
                  <rect
                    x={guideRect.left}
                    y={guideRect.top}
                    width={guideRect.width}
                    height={guideRect.height}
                    rx={14}
                    ry={14}
                    fill="black"
                  />
                </mask>
              </defs>
              {/* Translucent dark frame */}
              <rect
                width={cameraViewport.w}
                height={cameraViewport.h}
                fill="rgba(0,0,0,0.56)"
                mask="url(#card-guide-cutout)"
              />
              {/* Subtle card frame outline */}
              <rect
                x={guideRect.left}
                y={guideRect.top}
                width={guideRect.width}
                height={guideRect.height}
                rx={14}
                ry={14}
                fill="none"
                stroke="rgba(255,255,255,0.4)"
                strokeWidth={1.25}
              />
              {/* Crisp corner brackets (turns emerald when card contour locks) */}
              {(() => {
                const l = guideRect.left;
                const t = guideRect.top;
                const r = guideRect.left + guideRect.width;
                const b = guideRect.top + guideRect.height;
                const arm = Math.min(26, Math.min(guideRect.width, guideRect.height) * 0.14);
                const rad = 14;
                const d = [
                  `M${l},${t + arm} V${t + rad} Q${l},${t} ${l + rad},${t} H${l + arm}`,
                  `M${r - arm},${t} H${r - rad} Q${r},${t} ${r},${t + rad} V${t + arm}`,
                  `M${r},${b - arm} V${b - rad} Q${r},${b} ${r - rad},${b} H${r - arm}`,
                  `M${l + arm},${b} H${l + rad} Q${l},${b} ${l},${b - rad} V${b - arm}`,
                ].join(' ');
                const strokeColor = detectedQuad
                  ? qualityReport?.hasGlare || qualityReport?.isBlurry
                    ? '#FBBF24'
                    : '#34D399'
                  : '#FFFFFF';
                return (
                  <path
                    d={d}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={3}
                    strokeLinecap="round"
                    className="transition-colors duration-200"
                  />
                );
              })()}

              {/* Live auto-detected card contour polygon */}
              {detectedViewportPoints && (
                <polygon
                  points={detectedViewportPoints}
                  fill="rgba(52, 211, 153, 0.14)"
                  stroke="#34D399"
                  strokeWidth={2.5}
                  strokeLinejoin="round"
                />
              )}
            </svg>
          )}

          {/* Shutter flash feedback */}
          {showShutterFlash && (
            <div className="absolute inset-0 bg-white/80 pointer-events-none z-30 animate-out fade-out duration-150" />
          )}

          {/* Helper / Live Quality Pill right under guide frame */}
          {!cameraError && isCameraReady && cameraViewport.h > 0 && (
            <div
              className={`absolute left-1/2 -translate-x-1/2 pointer-events-none px-3.5 py-1.5 rounded-full backdrop-blur-sm text-[11px] font-medium whitespace-nowrap transition-colors duration-200 ${
                liveGuidanceMessage.tone === 'emerald'
                  ? 'bg-emerald-500/85 text-neutral-950'
                  : liveGuidanceMessage.tone === 'amber'
                    ? 'bg-amber-400/90 text-neutral-950'
                    : 'bg-black/55 text-white/90'
              }`}
              style={{
                top: Math.min(cameraViewport.h - 44, guideRect.top + guideRect.height + 16),
              }}
            >
              {liveGuidanceMessage.text}
            </div>
          )}

          {/* Loading camera indicator */}
          {!cameraError && !isCameraReady && (
            <div className="relative z-10 flex flex-col items-center gap-2.5 text-white/80">
              <Loader2 className="w-6 h-6 animate-spin" />
              <span className="text-xs">{isEn ? 'Starting camera...' : '카메라 연결 중...'}</span>
            </div>
          )}

          {/* Graceful Permission / Unsupported Camera Fallback */}
          {cameraError && (
            <div className="relative z-10 max-w-xs mx-4 rounded-2xl bg-neutral-900/95 border border-white/15 p-5 text-center space-y-4">
              <div className="w-11 h-11 rounded-2xl bg-white/10 mx-auto flex items-center justify-center">
                <Camera className="w-5 h-5 text-white/80" />
              </div>
              <p className="text-xs text-white/85 leading-relaxed">{cameraError}</p>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => albumInputRef.current?.click()}
                  className="h-10 rounded-xl bg-white text-neutral-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90"
                >
                  <ImageIcon className="w-4 h-4" />
                  <span>{isEn ? 'Choose from Album' : '앨범에서 선택'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => nativeCameraInputRef.current?.click()}
                  className="h-10 rounded-xl bg-white/10 border border-white/15 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-white/15"
                >
                  <Camera className="w-4 h-4" />
                  <span>{isEn ? 'Open System Camera' : '기본 카메라 열기'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {step === 'crop' && (
        <div className="relative flex-1 min-h-0 flex flex-col bg-neutral-950">
          <div
            ref={cropStageRef}
            className="relative flex-1 min-h-0 m-3 sm:m-5 overflow-hidden touch-none flex items-center justify-center"
          >
            {sourceImageUrl ? (
              <>
                <img
                  src={sourceImageUrl}
                  alt={isEn ? 'Captured card' : '촬영된 명함'}
                  draggable={false}
                  className="w-full h-full object-contain pointer-events-none select-none"
                />

                {/* Dimmed outside mask & editable quad polygon */}
                {cropStageSize.w > 0 && cropStageSize.h > 0 && (
                  <svg
                    className="absolute inset-0 w-full h-full pointer-events-none"
                    viewBox={`0 0 ${cropStageSize.w} ${cropStageSize.h}`}
                  >
                    {maskPathD && (
                      <path
                        d={maskPathD}
                        fillRule="evenodd"
                        fill="rgba(0,0,0,0.58)"
                      />
                    )}
                    <polygon
                      points={polygonPointsAttr}
                      fill="rgba(255,255,255,0.06)"
                      stroke="#FFFFFF"
                      strokeWidth={2}
                      strokeLinejoin="round"
                    />
                  </svg>
                )}

                {/* 4 Draggable Corner Handles (44px touch targets) */}
                {containBox.width > 0 &&
                  quad.map((pt, idx) => {
                    const left = containBox.left + pt.x * containBox.width;
                    const top = containBox.top + pt.y * containBox.height;
                    const isActive = activeCornerIdx === idx;
                    return (
                      <div
                        key={idx}
                        role="slider"
                        aria-label={isEn ? `Corner ${idx + 1}` : `모서리 ${idx + 1}`}
                        onPointerDown={(e) => handleCornerPointerDown(e, idx)}
                        onPointerMove={(e) => handleCornerPointerMove(e, idx)}
                        onPointerUp={(e) => handleCornerPointerUp(e, idx)}
                        onPointerCancel={(e) => handleCornerPointerUp(e, idx)}
                        className="absolute -translate-x-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center cursor-grab active:cursor-grabbing touch-none z-20"
                        style={{ left, top }}
                      >
                        <span
                          className={`rounded-full border-2 border-neutral-950 shadow-lg transition-transform ${
                            isActive
                              ? 'w-7 h-7 bg-amber-400 scale-110'
                              : 'w-5 h-5 bg-white hover:scale-110'
                          }`}
                        />
                      </div>
                    );
                  })}
              </>
            ) : (
              <div className="flex flex-col items-center gap-3 text-white/70">
                <ImageIcon className="w-8 h-8 opacity-60" />
                <button
                  type="button"
                  onClick={() => albumInputRef.current?.click()}
                  className="px-4 py-2 rounded-xl bg-white text-neutral-950 text-xs font-semibold cursor-pointer"
                >
                  {isEn ? 'Choose Photo' : '사진 선택'}
                </button>
              </div>
            )}

            {(isProcessing || isRotating) && (
              <div className="absolute inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-30">
                <Loader2 className="w-6 h-6 animate-spin text-white" />
              </div>
            )}
          </div>

          {/* Auto-detect notice + Compact Crop Toolbar */}
          <div className="px-4 pb-2 flex flex-col items-center gap-2 shrink-0">
            {autoDetectNotice && (
              <p className="text-[11px] text-emerald-300/90 font-medium text-center">
                {autoDetectNotice}
              </p>
            )}
            <div className="flex items-center justify-center flex-wrap gap-1.5 sm:gap-2">
              <div className="inline-flex items-center rounded-xl bg-white/10 p-0.5">
                {(['landscape', 'portrait'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => handleToggleOrientationInCrop(mode)}
                    className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                      orientation === mode ? 'bg-white text-neutral-950' : 'text-white/75 hover:text-white'
                    }`}
                  >
                    {mode === 'landscape' ? (isEn ? 'Wide' : '가로') : isEn ? 'Tall' : '세로'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => void handleAutoDetectInCrop()}
                disabled={!sourceImageUrl || isAutoDetectingCrop}
                className="h-8 px-2.5 sm:px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 disabled:opacity-40 text-emerald-200 text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                {isAutoDetectingCrop ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Scan className="w-3.5 h-3.5" />
                )}
                <span>{isEn ? 'Auto-Detect' : '자동 인식'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleRotate90()}
                disabled={!sourceImageUrl || isRotating}
                className="h-8 px-2.5 sm:px-3 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-40 text-white text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>{isEn ? 'Rotate' : '90° 회전'}</span>
              </button>

              <button
                type="button"
                onClick={handleResetQuad}
                disabled={!sourceImageUrl}
                className="h-8 px-2.5 sm:px-3 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-40 text-white text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isEn ? 'Reset' : '초기화'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 'enhance' && (
        <div className="relative flex-1 min-h-0 flex flex-col items-center justify-center gap-4 px-4 py-5 bg-neutral-950 overflow-hidden">
          <div className="relative flex-1 min-h-0 w-full flex items-center justify-center">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={isEn ? 'Enhanced card preview' : '보정된 명함 미리보기'}
                className="max-w-full max-h-full rounded-xl shadow-2xl ring-1 ring-white/15 object-contain"
              />
            ) : (
              <Loader2 className="w-6 h-6 animate-spin text-white/75" />
            )}

            {isProcessing && previewUrl && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <span className="px-3 py-1.5 rounded-full bg-black/70 backdrop-blur-sm text-[11px] text-white inline-flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{isEn ? 'Applying filter...' : '보정 적용 중...'}</span>
                </span>
              </div>
            )}
          </div>

          {/* Stage-3 QR Detected Badge + 3-Mode Filter Preset Strip */}
          <div className="flex flex-col items-center gap-2 shrink-0 w-full max-w-sm">
            {detectedQr && detectedQr.kind !== 'text' && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-medium">
                <QrCode className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {detectedQr.kind === 'url'
                    ? isEn
                      ? 'QR link detected'
                      : 'QR 링크 감지됨'
                    : isEn
                      ? 'QR contact detected'
                      : 'QR 연락처 감지됨'}
                </span>
              </div>
            )}
            <div className="w-full grid grid-cols-3 gap-1.5 rounded-2xl bg-white/10 p-1">
              {(
                [
                  { id: 'original', label: isEn ? 'Original' : '원본', icon: Sun },
                  { id: 'shadow_clean', label: isEn ? 'Clean' : '그림자 제거', icon: Sparkles },
                  { id: 'high_contrast', label: isEn ? 'High Contrast' : '고대비', icon: Contrast },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = filter === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setFilter(id)}
                    className={`h-9 rounded-xl text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white text-neutral-950 shadow-sm'
                        : 'text-white/75 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {isDarkDetected && filter !== 'original' && (
              <p className="text-[10px] text-white/55 text-center">
                {isEn
                  ? 'Dark cardstock detected — background tone is preserved.'
                  : '어두운 배경 명함으로 감지되어 본래 색감을 보호합니다.'}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Bottom Action Footer */}
      <footer className="px-5 py-4 border-t border-white/10 bg-neutral-950/95 shrink-0 flex items-center justify-between gap-3">
        {step === 'camera' && (
          <>
            <button
              type="button"
              onClick={() => albumInputRef.current?.click()}
              className="w-20 h-11 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <ImageIcon className="w-4 h-4" />
              <span>{isEn ? 'Album' : '앨범'}</span>
            </button>

            <button
              type="button"
              disabled={!isCameraReady || Boolean(cameraError)}
              onClick={() => handleCaptureFrame()}
              aria-label={isEn ? 'Capture photo' : '촬영'}
              className="relative w-16 h-16 rounded-full p-1 flex items-center justify-center cursor-pointer active:scale-95 transition-transform disabled:opacity-35 disabled:cursor-not-allowed"
            >
              {/* Circular auto-capture progress ring */}
              <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" viewBox="0 0 64 64">
                <circle
                  cx="32"
                  cy="32"
                  r="29"
                  fill="none"
                  stroke="rgba(255,255,255,0.85)"
                  strokeWidth="3.5"
                />
                {autoCaptureProgress > 0 && (
                  <circle
                    cx="32"
                    cy="32"
                    r="29"
                    fill="none"
                    stroke="#34D399"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 29}
                    strokeDashoffset={2 * Math.PI * 29 * (1 - autoCaptureProgress)}
                    className="transition-[stroke-dashoffset] duration-150 linear"
                  />
                )}
              </svg>
              <span
                className={`w-12 h-12 rounded-full transition-colors ${
                  detectedQuad && !qualityReport?.hasGlare && !qualityReport?.isBlurry
                    ? 'bg-emerald-300'
                    : 'bg-white'
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => nativeCameraInputRef.current?.click()}
              className="w-20 h-11 rounded-xl bg-white/10 hover:bg-white/15 text-white text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
              title={isEn ? 'Use system camera app' : '휴대폰 기본 카메라 앱 사용'}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{isEn ? 'System' : '기본앱'}</span>
            </button>
          </>
        )}

        {step === 'crop' && (
          <>
            <button
              type="button"
              onClick={() => {
                if (cameFromCamera) {
                  setStep('camera');
                } else {
                  albumInputRef.current?.click();
                }
              }}
              className="h-11 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              {cameFromCamera ? (isEn ? 'Retake' : '다시 촬영') : isEn ? 'Other Photo' : '다른 사진'}
            </button>

            <button
              type="button"
              disabled={!sourceImageUrl}
              onClick={() => setStep('enhance')}
              className="h-11 px-6 rounded-xl bg-white hover:opacity-90 disabled:opacity-40 text-neutral-950 text-xs font-semibold cursor-pointer whitespace-nowrap active:scale-95 transition-all"
            >
              {isEn ? 'Next · Enhance' : '다음 · 보정'}
            </button>
          </>
        )}

        {step === 'enhance' && (
          <>
            <button
              type="button"
              onClick={() => setStep('crop')}
              className="h-11 px-3.5 sm:px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              {isEn ? 'Adjust Crop' : '영역 수정'}
            </button>

            <div className="flex items-center gap-1.5 sm:gap-2">
              {activeSide === 'front' && allowContinuousBack && !allowBatchScan && (
                <button
                  type="button"
                  disabled={!sourceImageUrl || isExporting}
                  onClick={() => void handleApplyFinalScan('back')}
                  className="h-11 px-3.5 sm:px-4 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 disabled:opacity-40 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap active:scale-95 transition-all"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Scan Back' : '뒷면도 스캔'}</span>
                </button>
              )}

              {allowBatchScan && (
                <button
                  type="button"
                  disabled={!sourceImageUrl || isExporting}
                  onClick={() => void handleApplyFinalScan('next_batch')}
                  className="h-11 px-3 sm:px-3.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 disabled:opacity-40 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap active:scale-95 transition-all"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Next Card' : '다음 명함'}</span>
                </button>
              )}

              {activeSide === 'front' && allowContinuousBack && allowBatchScan && batchQueue.length === 0 && (
                <button
                  type="button"
                  disabled={!sourceImageUrl || isExporting}
                  onClick={() => void handleApplyFinalScan('back')}
                  className="h-11 px-3 sm:px-3.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 disabled:opacity-40 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap active:scale-95 transition-all"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Back' : '뒷면'}</span>
                </button>
              )}

              <button
                type="button"
                disabled={!sourceImageUrl || isExporting}
                onClick={() => void handleApplyFinalScan('done')}
                className="h-11 px-4 sm:px-6 rounded-xl bg-white hover:opacity-90 disabled:opacity-40 text-neutral-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap active:scale-95 transition-all"
              >
                {isExporting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4 stroke-[2.2]" />
                )}
                <span>
                  {batchQueue.length > 0
                    ? isEn
                      ? `Save ${batchQueue.length + 1}`
                      : `${batchQueue.length + 1}장 저장`
                    : isEn
                      ? 'Use Photo'
                      : '적용'}
                </span>
              </button>
            </div>
          </>
        )}
      </footer>
    </div>
  );

  return createPortal(modalContent, document.body);
};
