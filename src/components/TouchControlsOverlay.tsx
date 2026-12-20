import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Backpack,
  Camera,
  Car,
  Hand,
  PackagePlus,
  RotateCw,
  Smartphone,
  Sprout,
  Wrench,
  X,
} from 'lucide-react';
import type { TouchInputState, ViewportLayoutMetrics } from '../game/touchControls';
import type { InteractionTarget, NearbyPotOverlay } from '../game/types';

interface TouchControlsOverlayProps {
  touchInputRef: React.MutableRefObject<TouchInputState>;
  viewport: ViewportLayoutMetrics;
  isInVehicle: boolean;
  canEnterNearestVehicle: boolean;
  nearestVehicleName?: string | null;
  isInsideHouse: boolean;
  cameraMode: 'third' | 'first';
  nearestInteraction: InteractionTarget | null;
  nearbyPotOverlay?: NearbyPotOverlay | null;
  useActionLabel: string | null;
  onInteract: (target: InteractionTarget) => void;
  onHarvestPot: (instanceId: string) => void;
  onPickupPot: (instanceId: string) => void;
  onUseItem: () => void;
  onOpenInventory: () => void;
  onOpenTablet: () => void;
}

export const TouchControlsOverlay: React.FC<TouchControlsOverlayProps> = ({
  touchInputRef,
  viewport,
  isInVehicle,
  canEnterNearestVehicle,
  nearestVehicleName,
  isInsideHouse,
  cameraMode,
  nearestInteraction,
  nearbyPotOverlay,
  useActionLabel,
  onInteract,
  onHarvestPot,
  onPickupPot,
  onUseItem,
  onOpenInventory,
  onOpenTablet,
}) => {
  const [portraitHintDismissed, setPortraitHintDismissed] = useState(false);

  const stickZoneRef = useRef<HTMLDivElement | null>(null);
  const stickKnobRef = useRef<HTMLDivElement | null>(null);
  const stickHaloRef = useRef<HTMLDivElement | null>(null);

  const joystickPointerIdRef = useRef<number | null>(null);
  const joystickCenterRef = useRef<{ x: number; y: number; maxRadius: number }>({
    x: 0,
    y: 0,
    maxRadius: 48,
  });

  const cameraPointerIdRef = useRef<number | null>(null);
  const lastCamPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const resetJoystick = () => {
    joystickPointerIdRef.current = null;
    touchInputRef.current.moveX = 0;
    touchInputRef.current.moveY = 0;
    touchInputRef.current.sprint = false;
    if (stickKnobRef.current) {
      stickKnobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
    }
    if (stickHaloRef.current) {
      stickHaloRef.current.style.opacity = '0.35';
    }
  };

  const resetCameraTouch = () => {
    cameraPointerIdRef.current = null;
  };

  useEffect(() => {
    const onBlurOrHide = () => {
      resetJoystick();
      resetCameraTouch();
    };
    window.addEventListener('blur', onBlurOrHide);
    document.addEventListener('visibilitychange', onBlurOrHide);
    return () => {
      window.removeEventListener('blur', onBlurOrHide);
      document.removeEventListener('visibilitychange', onBlurOrHide);
      onBlurOrHide();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateJoystickFromClient = (clientX: number, clientY: number) => {
    const { x: cx, y: cy, maxRadius } = joystickCenterRef.current;
    const rawDx = clientX - cx;
    const rawDy = clientY - cy;
    const dist = Math.hypot(rawDx, rawDy);
    const clampedDist = Math.min(maxRadius, dist);
    const angle = Math.atan2(rawDy, rawDx);
    const clampedDx = dist > 0.001 ? Math.cos(angle) * clampedDist : 0;
    const clampedDy = dist > 0.001 ? Math.sin(angle) * clampedDist : 0;

    if (stickKnobRef.current) {
      stickKnobRef.current.style.transform = `translate3d(${clampedDx.toFixed(1)}px, ${clampedDy.toFixed(1)}px, 0px)`;
    }

    const normMag = clampedDist / Math.max(1, maxRadius);
    if (normMag < 0.12) {
      touchInputRef.current.moveX = 0;
      touchInputRef.current.moveY = 0;
      touchInputRef.current.sprint = false;
      if (stickHaloRef.current) {
        stickHaloRef.current.style.opacity = '0.35';
      }
      return;
    }

    const scaled = (normMag - 0.12) / (1 - 0.12);
    const ux = dist > 0.001 ? rawDx / dist : 0;
    const uy = dist > 0.001 ? rawDy / dist : 0;

    touchInputRef.current.moveX = Math.max(-1, Math.min(1, ux * scaled));
    // Screen Y down -> Game moveY negative (backward); Screen Y up -> Game moveY positive (forward)
    touchInputRef.current.moveY = Math.max(-1, Math.min(1, -uy * scaled));
    touchInputRef.current.sprint = normMag > 0.86;

    if (stickHaloRef.current) {
      stickHaloRef.current.style.opacity = normMag > 0.86 ? '0.9' : '0.6';
    }
  };

  const handleJoystickPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    if (joystickPointerIdRef.current !== null && joystickPointerIdRef.current !== e.pointerId) {
      return;
    }
    const zone = stickZoneRef.current;
    if (!zone) return;
    const rect = zone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxRadius = Math.max(36, rect.width * 0.36);

    joystickPointerIdRef.current = e.pointerId;
    joystickCenterRef.current = { x: cx, y: cy, maxRadius };
    try {
      zone.setPointerCapture(e.pointerId);
    } catch {
      // Ignore environments without pointer capture support
    }
    updateJoystickFromClient(e.clientX, e.clientY);
  };

  const handleJoystickPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joystickPointerIdRef.current) return;
    e.stopPropagation();
    updateJoystickFromClient(e.clientX, e.clientY);
  };

  const handleJoystickPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joystickPointerIdRef.current) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    resetJoystick();
  };

  const handleCameraPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') return;
    if (e.pointerId === joystickPointerIdRef.current) return;
    if (cameraPointerIdRef.current !== null && cameraPointerIdRef.current !== e.pointerId) {
      return;
    }
    cameraPointerIdRef.current = e.pointerId;
    lastCamPosRef.current = { x: e.clientX, y: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const handleCameraPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== cameraPointerIdRef.current) return;
    const rawDx = e.clientX - lastCamPosRef.current.x;
    const rawDy = e.clientY - lastCamPosRef.current.y;
    lastCamPosRef.current = { x: e.clientX, y: e.clientY };

    // Clamp sudden multi-frame spikes so camera never jerks uncontrollably
    const dx = Math.max(-52, Math.min(52, rawDx));
    const dy = Math.max(-52, Math.min(52, rawDy));

    touchInputRef.current.cameraDeltaYaw += dx * 0.0054;
    touchInputRef.current.cameraDeltaPitch += dy * 0.0042;
  };

  const handleCameraPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== cameraPointerIdRef.current) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    resetCameraTouch();
  };

  const showJump = !isInVehicle && !isInsideHouse;
  const showInteract = Boolean(nearestInteraction);
  const showHarvest = Boolean(nearbyPotOverlay?.ready && nearbyPotOverlay?.isOwner);
  const showPickup = Boolean(nearbyPotOverlay?.isOwner && !nearbyPotOverlay?.hasPlant);
  const showVehicle = isInVehicle || canEnterNearestVehicle;
  const showUse = Boolean(useActionLabel);

  const stickDiameter = viewport.isCompactPhone ? 120 : 136;
  const knobDiameter = viewport.isCompactPhone ? 48 : 54;

  const stopBubble = (e: React.PointerEvent) => {
    e.stopPropagation();
  };

  return (
    <>
      {/* Optional Portrait Hint */}
      {viewport.isPortrait && !portraitHintDismissed && (
        <div className="pointer-events-auto fixed left-1/2 top-24 z-30 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-amber-500/60 bg-zinc-950/90 px-3 py-1.5 text-[11px] font-semibold text-amber-200 shadow-lg">
          <RotateCw className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span className="whitespace-nowrap">Querformat empfohlen für optimales Spielen</span>
          <button
            type="button"
            onPointerDown={stopBubble}
            onClick={() => setPortraitHintDismissed(true)}
            className="ml-1 flex h-6 w-6 items-center justify-center rounded bg-zinc-800 text-zinc-300"
            aria-label="Hinweis schließen"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Right Screen Half: Free Camera Swipe Zone (uncluttered, independent pointerId) */}
      <div
        aria-label="Kamerasteuerung"
        onPointerDown={handleCameraPointerDown}
        onPointerMove={handleCameraPointerMove}
        onPointerUp={handleCameraPointerUp}
        onPointerCancel={handleCameraPointerUp}
        onLostPointerCapture={handleCameraPointerUp}
        className="fixed inset-y-0 right-0 left-1/2 z-10 touch-none select-none"
      />

      {/* Left Bottom Virtual Movement Joystick */}
      <div
        ref={stickZoneRef}
        aria-label="Bewegungs-Joystick"
        onPointerDown={handleJoystickPointerDown}
        onPointerMove={handleJoystickPointerMove}
        onPointerUp={handleJoystickPointerUp}
        onPointerCancel={handleJoystickPointerUp}
        onLostPointerCapture={handleJoystickPointerUp}
        style={{ width: stickDiameter, height: stickDiameter }}
        className={`pointer-events-auto fixed z-20 flex touch-none select-none items-center justify-center rounded-full border-2 border-white/25 bg-zinc-950/65 shadow-2xl ${
          viewport.isCompactPhone ? 'bottom-3 left-3' : 'bottom-5 left-5'
        }`}
      >
        <div
          ref={stickHaloRef}
          style={{ opacity: 0.35 }}
          className="pointer-events-none absolute inset-2 rounded-full border border-emerald-400/50 transition-opacity"
        />
        <span className="pointer-events-none absolute top-1.5 text-[9px] font-bold tracking-wider text-white/45">
          VOR
        </span>
        <span className="pointer-events-none absolute bottom-1.5 text-[9px] font-bold tracking-wider text-white/45">
          ZUR
        </span>
        <span className="pointer-events-none absolute left-2 text-[9px] font-bold text-white/45">
          L
        </span>
        <span className="pointer-events-none absolute right-2 text-[9px] font-bold text-white/45">
          R
        </span>

        <div
          ref={stickKnobRef}
          style={{ width: knobDiameter, height: knobDiameter }}
          className="pointer-events-none flex items-center justify-center rounded-full border-2 border-white/80 bg-emerald-500/85 shadow-lg"
        >
          <div className="h-3.5 w-3.5 rounded-full bg-white/90" />
        </div>
      </div>

      {/* Right Bottom Context-Aware Touch Action Cluster */}
      <div
        className={`pointer-events-none fixed z-20 flex flex-col items-end gap-2 ${
          viewport.isCompactPhone ? 'bottom-3 right-3' : 'bottom-5 right-5'
        }`}
      >
        {/* Top contextual row: Harvest / Pickup / Use / Interact */}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {showHarvest && nearbyPotOverlay && (
            <button
              type="button"
              onPointerDown={stopBubble}
              onClick={() => onHarvestPot(nearbyPotOverlay.instanceId)}
              className="pointer-events-auto flex min-h-[48px] min-w-[112px] items-center justify-center gap-2 rounded-xl border-2 border-emerald-400 bg-emerald-600/95 px-3.5 py-2 text-xs font-extrabold text-white shadow-xl active:scale-95"
            >
              <Sprout className="h-4 w-4 shrink-0" />
              <span>Ernten</span>
            </button>
          )}

          {showPickup && nearbyPotOverlay && (
            <button
              type="button"
              onPointerDown={stopBubble}
              onClick={() => onPickupPot(nearbyPotOverlay.instanceId)}
              className="pointer-events-auto flex min-h-[48px] min-w-[112px] items-center justify-center gap-2 rounded-xl border-2 border-amber-400/80 bg-zinc-900/95 px-3.5 py-2 text-xs font-extrabold text-amber-200 shadow-xl active:scale-95"
            >
              <PackagePlus className="h-4 w-4 shrink-0 text-amber-400" />
              <span>Aufheben</span>
            </button>
          )}

          {showUse && useActionLabel && (
            <button
              type="button"
              onPointerDown={stopBubble}
              onClick={onUseItem}
              className="pointer-events-auto flex min-h-[48px] min-w-[112px] items-center justify-center gap-2 rounded-xl border-2 border-cyan-400/80 bg-cyan-600/95 px-3.5 py-2 text-xs font-extrabold text-white shadow-xl active:scale-95"
            >
              <Wrench className="h-4 w-4 shrink-0" />
              <span className="max-w-[130px] truncate">{useActionLabel}</span>
            </button>
          )}

          {showInteract && nearestInteraction && (
            <button
              type="button"
              onPointerDown={stopBubble}
              onClick={() => onInteract(nearestInteraction)}
              className="pointer-events-auto flex min-h-[52px] max-w-[205px] items-center gap-2.5 rounded-xl border-2 border-emerald-400 bg-zinc-950/92 px-3.5 py-2 text-left text-white shadow-xl active:scale-95"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
                <Hand className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="truncate text-xs font-extrabold text-emerald-300">Interagieren</div>
                <div className="truncate text-[10px] font-medium text-zinc-200">
                  {nearestInteraction.label}
                </div>
              </div>
            </button>
          )}
        </div>

        {/* Bottom ergonomic row: Vehicle / Camera / Handy / Inventory / Jump */}
        <div className="flex items-end gap-2">
          {showVehicle && (
            <button
              type="button"
              onPointerDown={stopBubble}
              onClick={() => {
                touchInputRef.current.vehicleToggleQueued = true;
              }}
              className={`pointer-events-auto flex min-h-[50px] items-center gap-2 rounded-xl border-2 px-3.5 py-2 text-xs font-extrabold text-white shadow-xl active:scale-95 ${
                isInVehicle
                  ? 'border-sky-400 bg-sky-700/95'
                  : 'border-emerald-400 bg-emerald-700/95'
              }`}
            >
              <Car className="h-4 w-4 shrink-0" />
              <div className="text-left leading-tight">
                <div>{isInVehicle ? 'Aussteigen' : 'Einsteigen'}</div>
                {nearestVehicleName && !isInVehicle && (
                  <div className="max-w-[96px] truncate text-[10px] font-normal text-emerald-100">
                    {nearestVehicleName}
                  </div>
                )}
              </div>
            </button>
          )}

          <button
            type="button"
            onPointerDown={stopBubble}
            onClick={() => {
              touchInputRef.current.cameraModeToggleQueued = true;
            }}
            aria-label="Kamera wechseln"
            title="Kamera wechseln (1P / 3P)"
            className="pointer-events-auto flex h-12 w-12 flex-col items-center justify-center rounded-xl border border-white/25 bg-zinc-950/85 text-zinc-100 shadow-lg active:scale-95"
          >
            <Camera className="h-4 w-4 text-sky-300" />
            <span className="mt-0.5 text-[9px] font-bold uppercase">
              {cameraMode === 'third' ? '3P' : '1P'}
            </span>
          </button>

          <button
            type="button"
            onPointerDown={stopBubble}
            onClick={onOpenTablet}
            aria-label="Handy öffnen"
            title="Handy & Karte"
            className="pointer-events-auto flex h-12 w-12 flex-col items-center justify-center rounded-xl border border-white/25 bg-zinc-950/85 text-zinc-100 shadow-lg active:scale-95"
          >
            <Smartphone className="h-4 w-4 text-amber-300" />
            <span className="mt-0.5 text-[9px] font-bold">Handy</span>
          </button>

          <button
            type="button"
            onPointerDown={stopBubble}
            onClick={onOpenInventory}
            aria-label="Inventar öffnen"
            title="Inventar öffnen"
            className="pointer-events-auto flex h-12 w-12 flex-col items-center justify-center rounded-xl border border-white/25 bg-zinc-950/85 text-zinc-100 shadow-lg active:scale-95"
          >
            <Backpack className="h-4 w-4 text-emerald-300" />
            <span className="mt-0.5 text-[9px] font-bold">Rucksack</span>
          </button>

          {showJump && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                touchInputRef.current.jumpQueued = true;
              }}
              aria-label="Springen"
              className="pointer-events-auto flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-white/70 bg-zinc-900/90 text-white shadow-2xl active:scale-95 active:bg-emerald-600"
            >
              <ArrowUp className="h-5 w-5" />
              <span className="text-[9px] font-extrabold uppercase">Sprung</span>
            </button>
          )}
        </div>
      </div>
    </>
  );
};
