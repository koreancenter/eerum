import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { CardData, CardTheme, CardOrientation, CardLayoutType, CardFeatures } from '../types/card';
import {
  resolveThemeStyles,
  normalizeHexColor,
  isVerticalLayout,
  resolveBgImageReadability,
} from '../constants/templates';
import { getSpecialSurfaceTheme } from '../constants/cardSurfaceThemes';
import { deriveCardThemeHarmony } from '../utils/cardThemeHarmony';
import { useCardTilt } from '../hooks/useCardTilt';
import { BusinessCardFront } from './BusinessCardFront';
import { BusinessCardBack } from './BusinessCardBack';
import { ActionButtons } from './ActionButtons';
import { useLocale } from '../hooks/useLocale';

interface CardContainerProps {
  data: CardData;
  theme: CardTheme;
  layout_type?: CardLayoutType;
  card_features?: CardFeatures;
  isFlipped: boolean;
  onFlip: () => void;
  onOpenEdit?: () => void;
  onOpenShare: () => void;
  onDelete?: () => void;
  isPhotoCard?: boolean;
  photoUrl?: string;
  backPhotoUrl?: string;
  html_front?: string;
  html_back?: string;
  isOwner?: boolean;
  cardUrl?: string;
  onShowToast?: (msg: string) => void;
  onToggleMemo?: () => void;
  isMemoOpen?: boolean;
  hasMemo?: boolean;
  // Carousel / Horizontal Swipe-to-Switch Props
  cardKey?: string;
  onSwipePrev?: () => void;
  onSwipeNext?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
  carouselIndex?: number;
  carouselTotal?: number;
  onSelectIndex?: (index: number) => void;
  orientation?: CardOrientation;
  onOrientationChange?: (orientation: CardOrientation) => void;
  hideActions?: boolean;
  disableSwipe?: boolean;
  showFlipBadge?: boolean;
  onCardClick?: () => void;
  onLongPress?: () => void;
  onInteraction?: () => void;
}

interface GestureState {
  pointerId: number;
  startX: number;
  startY: number;
  startTime: number;
  lastX: number;
  axis: 'x' | 'y' | null;
}

const SPRING_EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
const LONG_PRESS_DELAY_MS = 450;

export const CardContainer: React.FC<CardContainerProps> = ({
  data,
  theme,
  layout_type = 'editorial_minimal',
  card_features,
  isFlipped,
  onFlip,
  onOpenEdit,
  onOpenShare,
  onDelete,
  isPhotoCard = false,
  photoUrl,
  backPhotoUrl,
  html_front,
  html_back,
  isOwner = true,
  cardUrl,
  onShowToast,
  onToggleMemo,
  isMemoOpen = false,
  hasMemo = false,
  cardKey,
  onSwipePrev,
  onSwipeNext,
  hasPrev,
  hasNext,
  carouselTotal = 1,
  orientation: controlledOrientation,
  onOrientationChange,
  hideActions = false,
  disableSwipe = false,
  showFlipBadge = false,
  onCardClick,
  onLongPress,
  onInteraction,
}) => {
  const { isEn } = useLocale();
  const cardRef = useRef<HTMLDivElement>(null);
  const canvasWrapperRef = useRef<HTMLDivElement>(null);

  const [internalOrientation, setInternalOrientation] = useState<CardOrientation>(() =>
    isVerticalLayout(layout_type) ? 'portrait' : 'landscape'
  );

  const orientation = controlledOrientation ?? internalOrientation;

  const setOrientation = useCallback(
    (next: CardOrientation | ((prev: CardOrientation) => CardOrientation)) => {
      const resolved = typeof next === 'function' ? next(orientation) : next;
      if (onOrientationChange) {
        onOrientationChange(resolved);
      } else {
        setInternalOrientation(resolved);
      }
    },
    [orientation, onOrientationChange]
  );

  // Sync orientation when layout changes between vertical (5:8) and landscape (9:5) presets
  useEffect(() => {
    if (!controlledOrientation) {
      setInternalOrientation(isVerticalLayout(layout_type) ? 'portrait' : 'landscape');
    }
  }, [layout_type, controlledOrientation]);

  const hasCarouselNavigation = Boolean(onSwipePrev || onSwipeNext);
  const canGoPrev = hasPrev ?? Boolean(onSwipePrev);
  const canGoNext = hasNext ?? Boolean(onSwipeNext);

  const [isDraggingHorizontal, setIsDraggingHorizontal] = useState(false);
  const gestureRef = useRef<GestureState | null>(null);
  const didSwipeRef = useRef(false);
  const clickResetTimerRef = useRef<number | null>(null);
  const transitionTimerRef = useRef<number | null>(null);
  const pendingSlideDirRef = useRef<-1 | 0 | 1>(0);
  const isTransitioningRef = useRef(false);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressOriginRef = useRef<{ pointerId: number; startX: number; startY: number } | null>(null);
  const longPressFiredRef = useRef(false);

  // GPU-composited imperative drag transform without JS spring animation library overhead
  const applyWrapperTransform = useCallback(
    (x: number, durationMs = 0, timing = SPRING_EASE) => {
      const el = canvasWrapperRef.current;
      if (!el) return;
      const clampedX = Math.max(-240, Math.min(240, x));
      const rotateZ = (clampedX / 240) * 2.2;
      const scale = 1 - Math.min(0.04, (Math.abs(clampedX) / 240) * 0.04);
      const opacity = 1 - Math.min(0.58, (Math.abs(clampedX) / 260) * 0.58);

      el.style.transition =
        durationMs > 0
          ? `transform ${durationMs}ms ${timing}, opacity ${durationMs}ms ease`
          : 'none';
      el.style.transform =
        clampedX === 0
          ? 'translate3d(0px, 0, 0) rotateZ(0deg) scale(1)'
          : `translate3d(${clampedX.toFixed(1)}px, 0, 0) rotateZ(${rotateZ.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
      el.style.opacity = clampedX === 0 ? '1' : opacity.toFixed(3);
    },
    []
  );

  const triggerHapticFeedback = useCallback((durationMs = 5) => {
    if (typeof window !== 'undefined' && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(durationMs);
      } catch {
        // Silently ignore if restricted by device or browser policy
      }
    }
  }, []);

  const handleCardFlip = useCallback(() => {
    triggerHapticFeedback(5);
    onFlip();
  }, [triggerHapticFeedback, onFlip]);

  // Directional entrance when active card changes in carousel
  useEffect(() => {
    const dir = pendingSlideDirRef.current;
    if (dir !== 0) {
      pendingSlideDirRef.current = 0;
      applyWrapperTransform(dir * 96, 0);
      const raf = window.requestAnimationFrame(() => {
        applyWrapperTransform(0, 320, SPRING_EASE);
      });
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
      transitionTimerRef.current = window.setTimeout(() => {
        isTransitioningRef.current = false;
      }, 320);
      return () => window.cancelAnimationFrame(raf);
    }
    applyWrapperTransform(0, 0);
    isTransitioningRef.current = false;
  }, [cardKey, data, applyWrapperTransform]);

  const cancelLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      cancelLongPress();
      if (clickResetTimerRef.current !== null) {
        window.clearTimeout(clickResetTimerRef.current);
      }
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, [cancelLongPress]);

  const triggerPrevCard = useCallback(() => {
    if (!onSwipePrev || !canGoPrev || isTransitioningRef.current) return;
    isTransitioningRef.current = true;
    triggerHapticFeedback(7);
    pendingSlideDirRef.current = -1;
    applyWrapperTransform(88, 100, 'ease-out');
    window.setTimeout(() => {
      onSwipePrev();
      window.setTimeout(() => {
        isTransitioningRef.current = false;
      }, 60);
    }, 100);
  }, [onSwipePrev, canGoPrev, triggerHapticFeedback, applyWrapperTransform]);

  const triggerNextCard = useCallback(() => {
    if (!onSwipeNext || !canGoNext || isTransitioningRef.current) return;
    isTransitioningRef.current = true;
    triggerHapticFeedback(7);
    pendingSlideDirRef.current = 1;
    applyWrapperTransform(-88, 100, 'ease-out');
    window.setTimeout(() => {
      onSwipeNext();
      window.setTimeout(() => {
        isTransitioningRef.current = false;
      }, 60);
    }, 100);
  }, [onSwipeNext, canGoNext, triggerHapticFeedback, applyWrapperTransform]);

  // Keyboard arrow navigation when carousel controls are active
  useEffect(() => {
    if (!hasCarouselNavigation || disableSwipe) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === 'ArrowLeft' && canGoPrev) {
        e.preventDefault();
        triggerPrevCard();
      } else if (e.key === 'ArrowRight' && canGoNext) {
        e.preventDefault();
        triggerNextCard();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasCarouselNavigation, disableSwipe, canGoPrev, canGoNext, triggerPrevCard, triggerNextCard]);

  const scheduleDidSwipeReset = useCallback(() => {
    if (clickResetTimerRef.current !== null) {
      window.clearTimeout(clickResetTimerRef.current);
    }
    clickResetTimerRef.current = window.setTimeout(() => {
      didSwipeRef.current = false;
      clickResetTimerRef.current = null;
    }, 100);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disableSwipe || isTransitioningRef.current) return;
    if (!e.isPrimary) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, textarea, select, [data-no-swipe="true"]')) {
      return;
    }

    if (clickResetTimerRef.current !== null) {
      window.clearTimeout(clickResetTimerRef.current);
      clickResetTimerRef.current = null;
    }
    didSwipeRef.current = false;

    gestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      lastX: e.clientX,
      axis: null,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId || disableSwipe) return;

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    g.lastX = e.clientX;

    if (g.axis === null) {
      const dist = Math.hypot(dx, dy);
      if (dist < 8) return;

      if (Math.abs(dy) > Math.abs(dx) * 1.15) {
        g.axis = 'y';
        return;
      }

      g.axis = 'x';
      didSwipeRef.current = true;
      setIsDraggingHorizontal(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }
    }

    if (g.axis !== 'x') return;

    let effectiveDx = dx;
    if (hasCarouselNavigation) {
      const hittingLeftEdge = dx > 0 && !canGoPrev;
      const hittingRightEdge = dx < 0 && !canGoNext;
      if (hittingLeftEdge || hittingRightEdge) {
        effectiveDx = Math.sign(dx) * Math.min(56, Math.abs(dx) * 0.26);
      }
    } else {
      effectiveDx = Math.sign(dx) * Math.min(64, Math.abs(dx) * 0.35);
    }

    applyWrapperTransform(effectiveDx, 0);
  };

  const finishGesture = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    gestureRef.current = null;

    if (g.axis !== 'x') {
      setIsDraggingHorizontal(false);
      return;
    }

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    setIsDraggingHorizontal(false);
    scheduleDidSwipeReset();

    if (cancelled) {
      applyWrapperTransform(0, 260, SPRING_EASE);
      return;
    }

    const dx = (e.clientX || g.lastX) - g.startX;
    const elapsed = Math.max(1, performance.now() - g.startTime);
    const velocity = dx / elapsed;
    const containerWidth = canvasWrapperRef.current?.offsetWidth || 320;
    const distanceThreshold = Math.min(68, Math.max(44, containerWidth * 0.18));
    const isFlick = Math.abs(velocity) > 0.32 && Math.abs(dx) > 18;
    const isSwipe = Math.abs(dx) > distanceThreshold || isFlick;

    if (hasCarouselNavigation) {
      if (isSwipe && dx < 0 && canGoNext && onSwipeNext) {
        isTransitioningRef.current = true;
        triggerHapticFeedback(7);
        pendingSlideDirRef.current = 1;
        applyWrapperTransform(-110, 110, 'ease-out');
        window.setTimeout(() => {
          onSwipeNext();
          window.setTimeout(() => {
            isTransitioningRef.current = false;
          }, 60);
        }, 110);
        return;
      }

      if (isSwipe && dx > 0 && canGoPrev && onSwipePrev) {
        isTransitioningRef.current = true;
        triggerHapticFeedback(7);
        pendingSlideDirRef.current = -1;
        applyWrapperTransform(110, 110, 'ease-out');
        window.setTimeout(() => {
          onSwipePrev();
          window.setTimeout(() => {
            isTransitioningRef.current = false;
          }, 60);
        }, 110);
        return;
      }

      applyWrapperTransform(0, 280, SPRING_EASE);
      return;
    }

    if (Math.abs(dx) > 40) {
      handleCardFlip();
    }
    applyWrapperTransform(0, 280, SPRING_EASE);
  };

  const startLongPress = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onLongPress || !e.isPrimary) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, textarea, select, a, [data-no-swipe="true"]')) {
      return;
    }
    cancelLongPress();
    longPressFiredRef.current = false;
    longPressOriginRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
    };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      longPressOriginRef.current = null;
      longPressFiredRef.current = true;
      didSwipeRef.current = true;
      triggerHapticFeedback(20);
      onLongPress();
    }, LONG_PRESS_DELAY_MS);
  };

  const handleRootPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!disableSwipe) {
      handlePointerDown(e);
    }
    if (onLongPress) {
      startLongPress(e);
    }
  };

  const handleRootPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = longPressOriginRef.current;
    if (origin && origin.pointerId === e.pointerId) {
      const dist = Math.hypot(e.clientX - origin.startX, e.clientY - origin.startY);
      if (dist >= 8) {
        cancelLongPress();
      }
    }
    if (!disableSwipe) {
      handlePointerMove(e);
    }
  };

  const handleRootPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    cancelLongPress();
    if (!disableSwipe) {
      finishGesture(e, false);
    }
  };

  const handleRootPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    cancelLongPress();
    if (!disableSwipe) {
      finishGesture(e, true);
    }
  };

  const handleCardSurfaceClick = (e: React.MouseEvent) => {
    if (longPressFiredRef.current) {
      e.preventDefault();
      e.stopPropagation();
      longPressFiredRef.current = false;
      didSwipeRef.current = false;
      return;
    }
    if (didSwipeRef.current) {
      e.preventDefault();
      e.stopPropagation();
      didSwipeRef.current = false;
      return;
    }
    if (onCardClick) {
      onCardClick();
    } else {
      handleCardFlip();
    }
  };

  const isVerticalCard = isVerticalLayout(layout_type);
  const isPortrait = isVerticalCard || orientation === 'portrait';
  const showCarouselControls = hasCarouselNavigation && carouselTotal > 1;

  const customAccentHex = normalizeHexColor(card_features?.accent_color) || undefined;
  const isMetallicSurface = useMemo(() => {
    if (normalizeHexColor(card_features?.custom_bg_color) || card_features?.custom_bg_image) {
      return false;
    }
    return getSpecialSurfaceTheme(theme)?.category === 'metallic';
  }, [theme, card_features?.custom_bg_color, card_features?.custom_bg_image]);

  const themeStyles = useMemo(
    () => resolveThemeStyles(theme, card_features?.custom_bg_color),
    [theme, card_features?.custom_bg_color]
  );
  const hasBgImage = Boolean((card_features?.custom_bg_image || '').trim());
  const bgReadability = useMemo(
    () => resolveBgImageReadability(card_features, themeStyles.isLight),
    [card_features, themeStyles.isLight]
  );
  const themeHarmony = useMemo(
    () =>
      deriveCardThemeHarmony(
        customAccentHex || (hasBgImage ? undefined : themeStyles.accent),
        hasBgImage ? bgReadability.effectiveIsLight : themeStyles.isLight,
        hasBgImage ? bgReadability.effectiveCanvasHex : themeStyles.canvasHex
      ),
    [customAccentHex, hasBgImage, bgReadability, themeStyles]
  );

  const { onTiltPointerMove, onTiltPointerLeave } = useCardTilt({
    targetRef: cardRef,
    isFlipped,
    isMetallic: isMetallicSurface,
    isLight: themeStyles.isLight,
    disabled: isDraggingHorizontal,
  });

  return (
    <div
      style={{
        maxWidth: isPortrait
          ? 'min(100%, calc((100dvh - 240px) * 5 / 8), 320px)'
          : '560px',
        maxHeight: isPortrait ? 'calc(100dvh - 240px)' : 'none',
        width: '100%',
      }}
      className="mx-auto select-none flex flex-col items-center relative"
    >
      {/* 3D Tactile Card Canvas - Native GPU CSS Flip + Direct Swipe Tracking */}
      <div
        ref={canvasWrapperRef}
        style={{
          touchAction: disableSwipe ? undefined : 'pan-y',
        }}
        className={`w-full [perspective:1400px] relative flex justify-center items-center will-change-transform ${
          isDraggingHorizontal ? 'cursor-grabbing' : ''
        }`}
        onPointerDown={disableSwipe && !onLongPress ? undefined : handleRootPointerDown}
        onPointerMove={disableSwipe && !onLongPress ? undefined : handleRootPointerMove}
        onPointerUp={disableSwipe && !onLongPress ? undefined : handleRootPointerUp}
        onPointerCancel={disableSwipe && !onLongPress ? undefined : handleRootPointerCancel}
        onPointerLeave={onLongPress ? cancelLongPress : undefined}
        onContextMenu={
          onLongPress
            ? (e) => {
                const target = e.target as HTMLElement | null;
                if (!target?.closest('button, input, textarea, select, a')) {
                  e.preventDefault();
                }
              }
            : undefined
        }
      >
        {/* Subtle Desktop Prev/Next Carousel Chevrons */}
        {showCarouselControls && canGoPrev && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              triggerPrevCard();
            }}
            className="hidden md:flex absolute -left-11 md:-left-13 z-30 p-2 rounded-full bg-[var(--app-surface)] hover:bg-[var(--app-surface-subtle)] border border-[var(--app-border)] text-[var(--app-text-muted)] hover:text-[var(--app-text)] backdrop-blur-md active:scale-90 cursor-pointer shadow-[var(--app-shadow)] transition-colors"
            title={isEn ? 'Previous card' : '이전 명함 보기'}
            aria-label={isEn ? 'Previous card' : '이전 명함'}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}

        {showCarouselControls && canGoNext && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              triggerNextCard();
            }}
            className="hidden md:flex absolute -right-11 md:-right-13 z-30 p-2 rounded-full bg-[var(--app-surface)] hover:bg-[var(--app-surface-subtle)] border border-[var(--app-border)] text-[var(--app-text-muted)] hover:text-[var(--app-text)] backdrop-blur-md active:scale-90 cursor-pointer shadow-[var(--app-shadow)] transition-colors"
            title={isEn ? 'Next card' : '다음 명함 보기'}
            aria-label={isEn ? 'Next card' : '다음 명함'}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}

        <div
          ref={cardRef}
          onClick={handleCardSurfaceClick}
          onPointerMove={onTiltPointerMove}
          onPointerLeave={onTiltPointerLeave}
          data-card-contrast={themeHarmony.contrastMetrics.isLightCanvas ? 'light-canvas' : 'dark-canvas'}
          style={{
            ...themeHarmony.cssVars,
            transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
            transformStyle: 'preserve-3d',
            WebkitTransformStyle: 'preserve-3d',
            maxWidth: isPortrait
              ? 'min(100%, calc((100dvh - 240px) * 5 / 8), 320px)'
              : '100%',
            maxHeight: isPortrait ? 'calc(100dvh - 240px)' : 'none',
            boxShadow: themeHarmony.cardShadow,
          }}
          className={`relative w-full cursor-pointer group rounded-2xl will-change-transform transition-[transform,box-shadow] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
            isDraggingHorizontal ? '' : 'card-interactive-hover'
          } active:scale-[0.988]`}
        >
          {/* Optional Top-Right Discreet Flip Trigger Badge */}
          {showFlipBadge && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleCardFlip();
              }}
              style={{
                backgroundColor: themeHarmony.badgeBg,
                borderColor: themeHarmony.badgeBorder,
                color: themeHarmony.badgeText,
              }}
              className="absolute top-2.5 right-2.5 z-30 min-w-[36px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] inline-flex items-center justify-center opacity-80 sm:opacity-60 group-hover:opacity-100 transition-[opacity,background-color,border-color,color] duration-200 motion-reduce:transition-none rounded-full backdrop-blur-md border cursor-pointer hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
              title={isEn ? 'Flip card (click)' : '앞·뒷면 뒤집기 (클릭)'}
              aria-label={isEn ? 'Flip card' : '앞·뒷면 뒤집기'}
            >
              <RefreshCw className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
            </button>
          )}

          {/* Front Face */}
          <div
            style={{
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              transform: 'rotateY(0deg)',
              transformStyle: 'preserve-3d',
              WebkitTransformStyle: 'preserve-3d',
              boxShadow: `0 0 0 1px ${themeHarmony.ringColor}`,
            }}
            className="relative w-full h-full rounded-2xl overflow-hidden transition-[box-shadow] duration-300 motion-reduce:transition-none"
          >
            <BusinessCardFront
              data={data}
              theme={theme}
              layout_type={layout_type}
              card_features={card_features}
              orientation={orientation}
              isPhotoCard={isPhotoCard}
              photoUrl={photoUrl}
              html_front={html_front}
            />
            <div
              aria-hidden="true"
              data-surface-metallic={isMetallicSurface ? 'true' : 'false'}
              className="card-glare-overlay absolute inset-0 z-20 pointer-events-none rounded-2xl"
            />
          </div>

          {/* Back Face */}
          <div
            style={{
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              transform: 'rotateY(180deg)',
              transformStyle: 'preserve-3d',
              WebkitTransformStyle: 'preserve-3d',
              boxShadow: `0 0 0 1px ${themeHarmony.ringColor}`,
            }}
            className="absolute inset-0 w-full h-full rounded-2xl overflow-hidden transition-[box-shadow] duration-300 motion-reduce:transition-none"
          >
            <BusinessCardBack
              data={data}
              theme={theme}
              layout_type={layout_type}
              card_features={card_features}
              orientation={orientation}
              backPhotoUrl={backPhotoUrl}
              html_back={html_back}
            />
            <div
              aria-hidden="true"
              data-surface-metallic={isMetallicSurface ? 'true' : 'false'}
              className="card-glare-overlay absolute inset-0 z-20 pointer-events-none rounded-2xl"
            />
          </div>
        </div>
      </div>

      {/* Bottom Actions: Centered beneath Card */}
      {!hideActions && (
        <div className="w-full mt-2.5 sm:mt-4 px-1 flex justify-center">
          <ActionButtons
            data={data}
            isOwner={isOwner}
            onOpenEdit={onOpenEdit}
            onOpenShare={onOpenShare}
            onDelete={isOwner ? onDelete : undefined}
            isPhotoCard={isPhotoCard}
            orientation={orientation}
            onToggleOrientation={
              isOwner
                ? () => setOrientation((prev) => (prev === 'portrait' ? 'landscape' : 'portrait'))
                : undefined
            }
            onToggleMemo={onToggleMemo}
            isMemoOpen={isMemoOpen}
            hasMemo={hasMemo}
            cardUrl={cardUrl}
            onShowToast={onShowToast}
            onInteraction={onInteraction}
          />
        </div>
      )}
    </div>
  );
};
