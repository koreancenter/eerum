import { useEffect, useRef, useCallback } from 'react';

interface UseCardTiltOptions {
  targetRef: React.RefObject<HTMLDivElement | null>;
  isFlipped: boolean;
  isMetallic: boolean;
  isLight: boolean;
  disabled?: boolean;
}

/**
 * Zero-re-render 60fps pointer & gyroscope tilt controller that drives
 * subtle 3D perspective tilt and reactive metallic/satin specular glare CSS variables.
 * Automatically respects prefers-reduced-motion.
 */
export function useCardTilt({
  targetRef,
  isFlipped,
  isMetallic,
  isLight,
  disabled = false,
}: UseCardTiltOptions) {
  const rafRef = useRef<number | null>(null);
  const activeTiltRef = useRef({ rx: 0, ry: 0, active: false });
  const isFlippedRef = useRef(isFlipped);
  isFlippedRef.current = isFlipped;

  const prefersReducedMotion = useCallback(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const writeVars = useCallback(
    (px: number, py: number, opacity: number, rx: number, ry: number, smooth = false) => {
      const el = targetRef.current;
      if (!el) return;
      const baseFlip = isFlippedRef.current ? 180 : 0;
      const strength = isMetallic ? (isLight ? 0.34 : 0.28) : isLight ? 0.14 : 0.12;
      const angle = 104 + px * 38;

      el.style.setProperty('--glare-x', `${(px * 100).toFixed(1)}%`);
      el.style.setProperty('--glare-y', `${(py * 100).toFixed(1)}%`);
      el.style.setProperty('--glare-opacity', opacity.toFixed(3));
      el.style.setProperty('--glare-strength', strength.toFixed(3));
      el.style.setProperty('--glare-angle', `${angle.toFixed(1)}deg`);

      if (smooth) {
        el.style.transition =
          'transform 480ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 300ms ease';
      } else {
        el.style.transition = 'transform 90ms linear, box-shadow 300ms ease';
      }

      const flipSign = isFlippedRef.current ? -1 : 1;
      el.style.transform =
        rx === 0 && ry === 0
          ? `rotateY(${baseFlip}deg)`
          : `rotateY(${(baseFlip + ry * flipSign).toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg)`;
    },
    [targetRef, isMetallic, isLight]
  );

  const resetTilt = useCallback(() => {
    activeTiltRef.current = { rx: 0, ry: 0, active: false };
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    writeVars(0.5, 0.3, 0, 0, 0, true);
  }, [writeVars]);

  // Re-sync transform cleanly when card flips front/back
  useEffect(() => {
    const el = targetRef.current;
    if (!el) return;
    el.style.transition =
      'transform 520ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 300ms ease';
    el.style.transform = isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)';
    el.style.setProperty('--glare-opacity', '0');
  }, [isFlipped, targetRef]);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled || prefersReducedMotion()) return;
      if (e.pointerType === 'touch') return;
      const el = targetRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      const maxTilt = isMetallic ? 5.5 : 4.2;
      const ry = (px - 0.5) * maxTilt * 2;
      const rx = (0.5 - py) * maxTilt * 2;

      activeTiltRef.current = { rx, ry, active: true };
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      rafRef.current = window.requestAnimationFrame(() => {
        writeVars(px, py, isMetallic ? 1 : 0.72, rx, ry, false);
        rafRef.current = null;
      });
    },
    [disabled, prefersReducedMotion, targetRef, isMetallic, writeVars]
  );

  const handlePointerLeave = useCallback(() => {
    if (disabled) return;
    resetTilt();
  }, [disabled, resetTilt]);

  // Subtle ambient gyroscope specular shimmer on mobile devices (when allowed without prompt)
  useEffect(() => {
    if (disabled || typeof window === 'undefined' || prefersReducedMotion()) return;
    if (!('DeviceOrientationEvent' in window)) return;
    const DOE = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<string>;
    };
    // Avoid unsolicited iOS permission prompts; attach passively where available (Android/desktop sensors)
    if (typeof DOE?.requestPermission === 'function') return;

    const onOrientation = (ev: DeviceOrientationEvent) => {
      if (ev.gamma === null || ev.beta === null) return;
      if (activeTiltRef.current.active) return;
      const nx = Math.max(0, Math.min(1, (ev.gamma + 28) / 56));
      const ny = Math.max(0, Math.min(1, (ev.beta - 20) / 56));
      const maxTilt = isMetallic ? 3.8 : 2.2;
      const ry = (nx - 0.5) * maxTilt * 2;
      const rx = (0.5 - ny) * maxTilt * 2;

      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      rafRef.current = window.requestAnimationFrame(() => {
        writeVars(nx, ny, isMetallic ? 0.85 : 0.4, rx, ry, false);
        rafRef.current = null;
      });
    };

    window.addEventListener('deviceorientation', onOrientation, { passive: true });
    return () => {
      window.removeEventListener('deviceorientation', onOrientation);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [disabled, prefersReducedMotion, isMetallic, writeVars]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  return {
    onTiltPointerMove: handlePointerMove,
    onTiltPointerLeave: handlePointerLeave,
    resetTilt,
  };
}
