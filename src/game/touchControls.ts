import { useEffect, useState } from 'react';

export type ControlInputMode = 'desktop' | 'touch';

export interface TouchInputState {
  /** Normalized horizontal movement (-1 left .. +1 right) */
  moveX: number;
  /** Normalized forward/backward movement (-1 backward .. +1 forward) */
  moveY: number;
  /** True when thumb pushes joystick near outer rim (> 86%) */
  sprint: boolean;
  /** Queued jump press from touch button */
  jumpQueued: boolean;
  /** Queued vehicle enter/exit toggle from touch button */
  vehicleToggleQueued: boolean;
  /** Queued camera mode switch (third <-> first person) */
  cameraModeToggleQueued: boolean;
  /** Accumulated camera yaw delta (radians) waiting to be applied smoothly */
  cameraDeltaYaw: number;
  /** Accumulated camera pitch delta (radians) waiting to be applied smoothly */
  cameraDeltaPitch: number;
}

export function createInitialTouchInputState(): TouchInputState {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    jumpQueued: false,
    vehicleToggleQueued: false,
    cameraModeToggleQueued: false,
    cameraDeltaYaw: 0,
    cameraDeltaPitch: 0,
  };
}

export function detectInitialTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarsePointer = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
  const finePointer = window.matchMedia?.('(pointer: fine)')?.matches ?? false;
  const anyFine = window.matchMedia?.('(any-pointer: fine)')?.matches ?? false;
  const hasTouch = (navigator.maxTouchPoints ?? 0) > 0 || 'ontouchstart' in window;

  if (coarsePointer) return true;
  if (hasTouch && !finePointer && !anyFine) return true;

  const ua = navigator.userAgent || '';
  const mobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet/i.test(ua);
  const iPadDesktopUa =
    /Macintosh/i.test(ua) && (navigator.maxTouchPoints ?? 0) > 1;
  return Boolean((mobileUa || iPadDesktopUa) && hasTouch);
}

export interface ViewportLayoutMetrics {
  width: number;
  height: number;
  isPortrait: boolean;
  isCompactPhone: boolean;
  isTablet: boolean;
}

function readViewportMetrics(): ViewportLayoutMetrics {
  if (typeof window === 'undefined') {
    return { width: 1280, height: 720, isPortrait: false, isCompactPhone: false, isTablet: false };
  }
  const width = window.innerWidth;
  const height = window.innerHeight;
  const isPortrait = height > width;
  const shortSide = Math.min(width, height);
  const isCompactPhone = shortSide < 560;
  const isTablet = shortSide >= 560 && Math.max(width, height) <= 1380;
  return { width, height, isPortrait, isCompactPhone, isTablet };
}

/**
 * Automatically switches between 'touch' (smartphones/tablets) and 'desktop' (mouse+keyboard),
 * never enabling both simultaneously and seamlessly reacting to hybrid devices (2-in-1s, docked tablets).
 */
export function useAdaptiveControlMode(): {
  inputMode: ControlInputMode;
  viewport: ViewportLayoutMetrics;
} {
  const [inputMode, setInputMode] = useState<ControlInputMode>(() =>
    detectInitialTouchDevice() ? 'touch' : 'desktop'
  );
  const [viewport, setViewport] = useState<ViewportLayoutMetrics>(readViewportMetrics);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let lastTouchTimestamp = 0;

    const syncFromMedia = () => {
      setViewport(readViewportMetrics());
      const coarse = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
      const fine = window.matchMedia?.('(pointer: fine)')?.matches ?? false;
      if (coarse && !fine) {
        setInputMode('touch');
      } else if (fine && !coarse && !detectInitialTouchDevice()) {
        setInputMode('desktop');
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        lastTouchTimestamp = performance.now();
        setInputMode('touch');
      } else if (e.pointerType === 'mouse') {
        // Ignore synthetic mouse events emitted immediately after touch taps
        if (performance.now() - lastTouchTimestamp > 850) {
          setInputMode('desktop');
        }
      }
    };

    const onTouchStart = () => {
      lastTouchTimestamp = performance.now();
      setInputMode('touch');
    };

    const onKeyDown = (e: KeyboardEvent) => {
      // Physical gameplay navigation keys switch back to desktop mode cleanly unless focused on text input
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (
        e.code === 'KeyW' ||
        e.code === 'KeyA' ||
        e.code === 'KeyS' ||
        e.code === 'KeyD' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space'
      ) {
        const fine = window.matchMedia?.('(any-pointer: fine)')?.matches ?? true;
        if (fine && performance.now() - lastTouchTimestamp > 850) {
          setInputMode('desktop');
        }
      }
    };

    const coarseMql = window.matchMedia?.('(pointer: coarse)');
    const fineMql = window.matchMedia?.('(pointer: fine)');

    coarseMql?.addEventListener?.('change', syncFromMedia);
    fineMql?.addEventListener?.('change', syncFromMedia);
    window.addEventListener('resize', syncFromMedia);
    window.addEventListener('orientationchange', syncFromMedia);
    window.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true, capture: true });
    window.addEventListener('keydown', onKeyDown, { passive: true });

    return () => {
      coarseMql?.removeEventListener?.('change', syncFromMedia);
      fineMql?.removeEventListener?.('change', syncFromMedia);
      window.removeEventListener('resize', syncFromMedia);
      window.removeEventListener('orientationchange', syncFromMedia);
      window.removeEventListener('pointerdown', onPointerDown, { capture: true });
      window.removeEventListener('touchstart', onTouchStart, { capture: true });
      window.removeEventListener('keydown', onKeyDown, { capture: true });
    };
  }, []);

  return { inputMode, viewport };
}
