import React, { useEffect, useRef, useState } from 'react';
import { Compass, HelpCircle, Maximize2, Minimize2 } from 'lucide-react';
import { ALL_BUILDINGS, ROADS } from '../game/cityLayout';
import { ROUNDABOUTS as WORLD_ROUNDABOUTS } from '../game/roundabouts';
import {
  DISTRICTS,
  DISTRICT_ORDER,
  FACTIONS,
  WORLD_HALF_SIZE,
  getDistrictAt,
} from '../game/gameData';
import { DistrictId, MinimapEntity, TerritoryControlState } from '../game/types';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  entities: MinimapEntity[];
  territoryControl?: Record<DistrictId, TerritoryControlState>;
  size?: number;
}

const ROUNDABOUT_MARKERS: [number, number, number, number, string][] = WORLD_ROUNDABOUTS.map((rb) => [
  rb.x,
  rb.z,
  rb.roadOuterRadius,
  rb.islandRadius,
  rb.monument === 'fountain' ? '#0ea5e9' : rb.monument === 'garden' ? '#22c55e' : '#facc15',
]);

const DISTRICT_SHORT_LABELS: Record<DistrictId, string> = {
  downtown: 'DT',
  vorstadt: 'VOR',
  westside: 'WEST',
  hafen: 'HAFEN',
  industrie: 'IND',
  geschaeftsviertel: 'BIZ',
  luxusviertel: 'LUX',
  benzie_viertel: 'BENZIE',
};

const LEGEND_ITEMS: { color: string; stroke?: string; shape: 'circle' | 'diamond' | 'house' | 'square'; label: string }[] = [
  { color: '#fde047', stroke: '#9333ea', shape: 'circle', label: 'Auftrag' },
  { color: '#22c55e', stroke: '#09090b', shape: 'house', label: 'Im Besitz' },
  { color: '#f59e0b', stroke: '#09090b', shape: 'house', label: 'Zu kaufen' },
  { color: '#c084fc', stroke: '#09090b', shape: 'circle', label: 'Lieferant' },
  { color: '#ef4444', stroke: '#09090b', shape: 'circle', label: 'Polizei' },
  { color: '#dc2626', stroke: '#facc15', shape: 'diamond', label: 'Kartell' },
  { color: '#38bdf8', stroke: '#09090b', shape: 'square', label: 'Fahrzeug' },
  { color: '#facc15', stroke: '#0284c7', shape: 'square', label: 'Autohaus' },
  { color: '#34d399', stroke: '#09090b', shape: 'square', label: 'ATM' },
];

export const Minimap: React.FC<MinimapProps> = ({
  playerX,
  playerZ,
  playerYaw,
  entities,
  territoryControl,
  size = 186,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticCacheRef = useRef<{
    key: string;
    canvas: HTMLCanvasElement;
    spanWorld: number;
    cacheRes: number;
  } | null>(null);
  const [zoomMode, setZoomMode] = useState<'local' | 'overview'>('local');
  const [showLegend, setShowLegend] = useState(false);

  const displaySize = Math.max(176, size);
  const currentDistrictId = getDistrictAt(playerX, playerZ);
  const currentDistrict = DISTRICTS[currentDistrictId];
  const currentTc = territoryControl?.[currentDistrictId];
  const currentFactionColor = currentTc
    ? FACTIONS[currentTc.dominantFaction]?.color ?? currentDistrict.color
    : currentDistrict.color;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(displaySize * dpr) || canvas.height !== Math.round(displaySize * dpr)) {
      canvas.width = Math.round(displaySize * dpr);
      canvas.height = Math.round(displaySize * dpr);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, displaySize, displaySize);

    // Local follow view shows a crisp 210m x 210m neighborhood around the player
    const viewSpanWorld = zoomMode === 'local' ? 210 : WORLD_HALF_SIZE * 2;
    const halfView = viewSpanWorld / 2;
    const scale = displaySize / viewSpanWorld;

    let centerX = 0;
    let centerZ = 0;
    if (zoomMode === 'local') {
      const maxOffset = Math.max(0, WORLD_HALF_SIZE - halfView + 14);
      centerX = Math.max(-maxOffset, Math.min(maxOffset, playerX));
      centerZ = Math.max(-maxOffset, Math.min(maxOffset, playerZ));
    }

    const toPx = (wx: number, wz: number) => ({
      x: (wx - centerX + halfView) * scale,
      y: (wz - centerZ + halfView) * scale,
    });

    // Build territory signature so static city map is only rasterized when districts/zoom/size change
    const tcSig = DISTRICT_ORDER.map((id) => {
      const tc = territoryControl?.[id];
      return `${tc ? (tc.unlocked ? '1' : '0') : id === 'downtown' ? '1' : '0'}:${tc?.dominantFaction ?? DISTRICTS[id].initialOwner}`;
    }).join('|');
    const cacheKey = `${zoomMode}|${displaySize}|${dpr}|${tcSig}`;

    let cache = staticCacheRef.current;
    if (!cache || cache.key !== cacheKey) {
      const spanWorld = zoomMode === 'local' ? 640 : WORLD_HALF_SIZE * 2; // 640 covers [-320..+320] for clamped local crops
      const cacheRes = zoomMode === 'local' ? 1280 : Math.round(displaySize * dpr);
      const offCanvas = cache && cache.cacheRes === cacheRes ? cache.canvas : document.createElement('canvas');
      offCanvas.width = cacheRes;
      offCanvas.height = cacheRes;
      const cctx = offCanvas.getContext('2d');
      if (cctx) {
        const cHalf = spanWorld / 2;
        const cScale = cacheRes / spanWorld;
        const cToPx = (wx: number, wz: number) => ({
          x: (wx + cHalf) * cScale,
          y: (wz + cHalf) * cScale,
        });
        const pxMult = zoomMode === 'local' ? (210 * cScale) / displaySize : dpr;

        // 1. Vibrant ocean / outer backdrop
        cctx.fillStyle = '#0369a1';
        cctx.fillRect(0, 0, cacheRes, cacheRes);

        // Playable city island base
        const cityTL = cToPx(-WORLD_HALF_SIZE, -WORLD_HALF_SIZE);
        const citySizePx = WORLD_HALF_SIZE * 2 * cScale;
        cctx.fillStyle = '#2d4438';
        cctx.fillRect(cityTL.x, cityTL.y, citySizePx, citySizePx);

        // 2. 8-District Faction / Unlock Tints + Crisp Borders
        for (const id of DISTRICT_ORDER) {
          const d = DISTRICTS[id];
          const tc = territoryControl?.[id];
          const unlocked = tc ? tc.unlocked : id === 'downtown';
          const owner = tc?.dominantFaction ?? d.initialOwner;
          const topLeft = cToPx(d.bounds.minX, d.bounds.minZ);
          const w = (d.bounds.maxX - d.bounds.minX) * cScale;
          const h = (d.bounds.maxZ - d.bounds.minZ) * cScale;

          if (unlocked) {
            const hex = FACTIONS[owner]?.color ?? d.color;
            cctx.fillStyle = `${hex}38`;
            cctx.fillRect(topLeft.x, topLeft.y, w, h);
          } else {
            cctx.fillStyle = 'rgba(15, 23, 42, 0.56)';
            cctx.fillRect(topLeft.x, topLeft.y, w, h);

            cctx.save();
            cctx.beginPath();
            cctx.rect(topLeft.x, topLeft.y, w, h);
            cctx.clip();
            cctx.strokeStyle = 'rgba(245, 158, 11, 0.22)';
            cctx.lineWidth = 1.5 * pxMult;
            const step = 12 * pxMult;
            for (let sx = topLeft.x - h; sx < topLeft.x + w + h; sx += step) {
              cctx.beginPath();
              cctx.moveTo(sx, topLeft.y);
              cctx.lineTo(sx + h, topLeft.y + h);
              cctx.stroke();
            }
            cctx.restore();
          }

          cctx.strokeStyle = unlocked ? 'rgba(255,255,255,0.28)' : 'rgba(251, 191, 36, 0.65)';
          cctx.lineWidth = (unlocked ? 1 : 1.5) * pxMult;
          cctx.setLineDash(unlocked ? [] : [4 * pxMult, 3 * pxMult]);
          cctx.strokeRect(topLeft.x, topLeft.y, w, h);
          cctx.setLineDash([]);
        }

        // 3. Winding River
        cctx.save();
        cctx.strokeStyle = '#0ea5e9';
        cctx.lineWidth = Math.max(4 * pxMult, 12 * cScale);
        cctx.lineCap = 'round';
        cctx.beginPath();
        const r0 = cToPx(280, -270);
        const r1 = cToPx(140, -140);
        const r2 = cToPx(0, 0);
        const r3 = cToPx(-140, 140);
        const r4 = cToPx(-138, 280);
        cctx.moveTo(r0.x, r0.y);
        cctx.quadraticCurveTo(r1.x, r1.y, r2.x, r2.y);
        cctx.quadraticCurveTo(r3.x, r3.y, r4.x, r4.y);
        cctx.stroke();
        cctx.strokeStyle = 'rgba(224, 242, 254, 0.45)';
        cctx.lineWidth = Math.max(1 * pxMult, 2.5 * cScale);
        cctx.stroke();
        cctx.restore();

        // 4. Vorstadt Central Park & Pond
        const parkTl = cToPx(-212, -126);
        cctx.fillStyle = '#22c55e88';
        cctx.strokeStyle = '#15803d';
        cctx.lineWidth = pxMult;
        cctx.fillRect(parkTl.x, parkTl.y, 44 * cScale, 44 * cScale);
        cctx.strokeRect(parkTl.x, parkTl.y, 44 * cScale, 44 * cScale);

        const pondP = cToPx(-190, -104);
        cctx.fillStyle = '#38bdf8';
        cctx.beginPath();
        cctx.arc(pondP.x, pondP.y, Math.max(2.5 * pxMult, 10 * cScale), 0, Math.PI * 2);
        cctx.fill();
        cctx.strokeStyle = '#e0f2fe';
        cctx.lineWidth = 0.8 * pxMult;
        cctx.stroke();

        // 5. Road Grid — Pass A: Dark Comic Casing Outline
        cctx.fillStyle = '#0f172a';
        for (const r of ROADS) {
          const rw = Math.max(3 * pxMult, r.w * cScale);
          const rd = Math.max(3 * pxMult, r.d * cScale);
          const tl = cToPx(r.x - r.w / 2, r.z - r.d / 2);
          cctx.fillRect(tl.x - 1.2 * pxMult, tl.y - 1.2 * pxMult, rw + 2.4 * pxMult, rd + 2.4 * pxMult);
        }
        for (const [rx, rz, outerR] of ROUNDABOUT_MARKERS) {
          const rp = cToPx(rx, rz);
          cctx.beginPath();
          cctx.arc(rp.x, rp.y, Math.max(4.4 * pxMult, outerR * cScale) + 1.2 * pxMult, 0, Math.PI * 2);
          cctx.fill();
        }

        // Pass B: Clean Light Slate Asphalt Surface
        cctx.fillStyle = '#64748b';
        for (const r of ROADS) {
          const rw = Math.max(3 * pxMult, r.w * cScale);
          const rd = Math.max(3 * pxMult, r.d * cScale);
          const tl = cToPx(r.x - r.w / 2, r.z - r.d / 2);
          cctx.fillRect(tl.x, tl.y, rw, rd);
        }

        // Pass C: Subtle Dashed Centerlines
        cctx.save();
        cctx.strokeStyle = 'rgba(254, 240, 138, 0.55)';
        cctx.lineWidth = (zoomMode === 'local' ? 1.1 : 0.65) * pxMult;
        cctx.setLineDash(
          zoomMode === 'local' ? [5 * pxMult, 5 * pxMult] : [3 * pxMult, 4 * pxMult]
        );
        for (const r of ROADS) {
          const isHoriz = r.w >= r.d;
          const pStart = isHoriz ? cToPx(r.x - r.w / 2 + 2, r.z) : cToPx(r.x, r.z - r.d / 2 + 2);
          const pEnd = isHoriz ? cToPx(r.x + r.w / 2 - 2, r.z) : cToPx(r.x, r.z + r.d / 2 - 2);
          cctx.beginPath();
          cctx.moveTo(pStart.x, pStart.y);
          cctx.lineTo(pEnd.x, pEnd.y);
          cctx.stroke();
        }
        cctx.restore();

        // Roundabouts
        for (const [rx, rz, outerR, innerR, col] of ROUNDABOUT_MARKERS) {
          const rp = cToPx(rx, rz);
          cctx.fillStyle = '#64748b';
          cctx.beginPath();
          cctx.arc(rp.x, rp.y, Math.max(4.0 * pxMult, outerR * cScale), 0, Math.PI * 2);
          cctx.fill();
          cctx.fillStyle = col;
          cctx.strokeStyle = '#0f172a';
          cctx.lineWidth = pxMult;
          cctx.beginPath();
          cctx.arc(rp.x, rp.y, Math.max(2.0 * pxMult, innerR * cScale), 0, Math.PI * 2);
          cctx.fill();
          cctx.stroke();
        }

        // 6. High-Contrast Comic Building Footprints
        for (const b of ALL_BUILDINGS) {
          const bw = Math.max(2 * pxMult, b.w * cScale);
          const bd = Math.max(2 * pxMult, b.d * cScale);
          const btl = cToPx(b.x - b.w / 2, b.z - b.d / 2);

          cctx.fillStyle = b.isBenzieHq
            ? '#991b1b'
            : b.isOwnedProperty
              ? '#0f766e'
              : '#334155';
          cctx.fillRect(btl.x, btl.y, bw, bd);
          cctx.strokeStyle = '#09090b';
          cctx.lineWidth = (zoomMode === 'local' ? 1.1 : 0.6) * pxMult;
          cctx.strokeRect(btl.x, btl.y, bw, bd);
        }
      }

      cache = { key: cacheKey, canvas: offCanvas, spanWorld, cacheRes };
      staticCacheRef.current = cache;
    }

    // Blit cached static city background in one drawImage call
    if (zoomMode === 'overview') {
      ctx.drawImage(cache.canvas, 0, 0, cache.cacheRes, cache.cacheRes, 0, 0, displaySize, displaySize);
    } else {
      const cHalf = cache.spanWorld / 2;
      const cScale = cache.cacheRes / cache.spanWorld;
      const sx = (centerX - halfView + cHalf) * cScale;
      const sy = (centerZ - halfView + cHalf) * cScale;
      const sw = viewSpanWorld * cScale;
      ctx.drawImage(cache.canvas, sx, sy, sw, sw, 0, 0, displaySize, displaySize);
    }

    // 7. Subtle District Labels (only 8 iterations, crisp at current canvas resolution)
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = zoomMode === 'overview' ? '800 8.5px "Plus Jakarta Sans", sans-serif' : '800 10px "Plus Jakarta Sans", sans-serif';
    for (const id of DISTRICT_ORDER) {
      const d = DISTRICTS[id];
      const cx = (d.bounds.minX + d.bounds.maxX) / 2;
      const cz = (d.bounds.minZ + d.bounds.maxZ) / 2;
      const cp = toPx(cx, cz);
      if (cp.x < -12 || cp.x > displaySize + 12 || cp.y < -10 || cp.y > displaySize + 10) continue;
      const label = DISTRICT_SHORT_LABELS[id];
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(9, 9, 11, 0.85)';
      ctx.strokeText(label, cp.x, cp.y);
      ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
      ctx.fillText(label, cp.x, cp.y);
    }
    ctx.restore();

    // 8. Entities — sorted so important objectives ALWAYS draw on top of ambient NPCs
    const drawPriority: Record<MinimapEntity['type'], number> = {
      npc: 0,
      atm: 1,
      vehicle: 2,
      supplier: 3,
      property: 4,
      house: 5,
      cartel: 6,
      order: 7,
      police: 8,
      dealership: 9,
      player_other: 10,
    };
    const sorted = [...entities].sort((a, b) => (drawPriority[a.type] ?? 0) - (drawPriority[b.type] ?? 0));

    for (const e of sorted) {
      const p = toPx(e.x, e.z);
      const outOfBounds = p.x < -8 || p.x > displaySize + 8 || p.y < -8 || p.y > displaySize + 8;

      // Pin active orders & Autohaus neatly along the minimap edge so you never lose your way!
      if (outOfBounds && (e.type === 'order' || e.type === 'dealership')) {
        const edgeX = Math.max(8, Math.min(displaySize - 8, p.x));
        const edgeY = Math.max(8, Math.min(displaySize - 8, p.y));
        ctx.fillStyle = e.type === 'dealership' ? '#facc15' : '#fde047';
        ctx.strokeStyle = e.type === 'dealership' ? '#0284c7' : '#09090b';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        if (e.type === 'dealership') {
          ctx.rect(edgeX - 4, edgeY - 4, 8, 8);
        } else {
          ctx.arc(edgeX, edgeY, 4.2, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.stroke();
        continue;
      }
      if (outOfBounds) continue;

      if (e.type === 'npc') {
        // Keep ambient NPC dots tiny & subtle so gameplay targets stand out
        ctx.fillStyle = 'rgba(241, 245, 249, 0.45)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'atm') {
        ctx.fillStyle = '#10b981';
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1;
        ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
        ctx.strokeRect(p.x - 3, p.y - 3, 6, 6);
      } else if (e.type === 'vehicle') {
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1.1;
        ctx.fillRect(p.x - 3.4, p.y - 2.3, 6.8, 4.6);
        ctx.strokeRect(p.x - 3.4, p.y - 2.3, 6.8, 4.6);
      } else if (e.type === 'dealership') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 2;
        ctx.fillRect(-5.5, -5.5, 11, 11);
        ctx.strokeRect(-5.5, -5.5, 11, 11);
        ctx.fillStyle = '#0f172a';
        ctx.font = '900 8px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('A', 0, 0.5);
        ctx.restore();
      } else if (e.type === 'supplier') {
        ctx.fillStyle = '#c084fc';
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (e.type === 'property') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = e.owned ? '#22c55e' : '#f59e0b';
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -5.5);
        ctx.lineTo(5, -1);
        ctx.lineTo(3.8, -1);
        ctx.lineTo(3.8, 4.5);
        ctx.lineTo(-3.8, 4.5);
        ctx.lineTo(-3.8, -1);
        ctx.lineTo(-5, -1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (e.type === 'house') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = e.owned ? '#10b981' : e.houseUnlocked ? '#f59e0b' : '#64748b';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(5.5, -1.3);
        ctx.lineTo(4.2, -1.3);
        ctx.lineTo(4.2, 4.8);
        ctx.lineTo(-4.2, 4.8);
        ctx.lineTo(-4.2, -1.3);
        ctx.lineTo(-5.5, -1.3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (e.type === 'cartel') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = '#dc2626';
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -4.8);
        ctx.lineTo(4.8, 0);
        ctx.lineTo(0, 4.8);
        ctx.lineTo(-4.8, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (e.type === 'order') {
        // Bold golden target ring with dark ink halo
        ctx.fillStyle = '#a855f7';
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6.2, 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.type === 'police') {
        if (typeof e.yaw === 'number') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(-e.yaw);
          ctx.fillStyle = e.chasing
            ? 'rgba(239, 68, 68, 0.34)'
            : e.investigating
              ? 'rgba(245, 158, 11, 0.28)'
              : 'rgba(56, 189, 248, 0.2)';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, 18 * scale, Math.PI * 0.5 - 0.65, Math.PI * 0.5 + 0.65);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = e.chasing ? '#ef4444' : e.investigating ? '#f59e0b' : '#3b82f6';
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, e.chasing ? 4.6 : 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (e.type === 'player_other') {
        ctx.fillStyle = '#a3e635';
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 9. Player Direction Cone + Bold Ink-Outlined Arrow
    const pp = toPx(playerX, playerZ);
    ctx.save();
    ctx.translate(pp.x, pp.y);
    ctx.rotate(-playerYaw);

    // Subtle camera vision cone
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 26, -Math.PI * 0.5 - 0.45, -Math.PI * 0.5 + 0.45);
    ctx.closePath();
    ctx.fill();

    // Pointer triangle
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5.8, 5.8);
    ctx.lineTo(0, 2.4);
    ctx.lineTo(-5.8, 5.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [playerX, playerZ, playerYaw, entities, territoryControl, displaySize, zoomMode]);

  return (
    <div className="pointer-events-auto relative inline-flex flex-col overflow-visible select-none">
      {/* Crisp Comic Minimap Frame (solid dark surface, zero backdrop-blur over WebGL) */}
      <div className="overflow-hidden rounded-xl border-2 border-zinc-950 bg-zinc-950 shadow-[0_6px_0_rgba(9,9,11,0.85)]">
        {/* Compact Header Strip: District Name + Zoom + Legend */}
        <div className="flex items-center justify-between gap-1.5 border-b-2 border-zinc-950 bg-[#111827] px-2 py-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full border border-zinc-950"
              style={{ backgroundColor: currentFactionColor }}
            />
            <span className="truncate text-[11px] font-bold tracking-wide text-zinc-100">
              {currentDistrict.name}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setZoomMode((m) => (m === 'local' ? 'overview' : 'local'))}
              title={zoomMode === 'local' ? 'Gesamte Stadt anzeigen' : 'Nahansicht anzeigen'}
              className="flex items-center gap-0.5 rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 transition hover:bg-zinc-700"
            >
              {zoomMode === 'local' ? (
                <>
                  <Minimize2 className="h-2.5 w-2.5" />
                  <span>Nah</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-2.5 w-2.5" />
                  <span>Stadt</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowLegend((s) => !s)}
              title="Karten-Legende"
              className={`rounded border p-0.5 transition ${
                showLegend
                  ? 'border-amber-400 bg-amber-400 text-zinc-950'
                  : 'border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
              }`}
            >
              <HelpCircle className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Canvas Container */}
        <div className="relative" style={{ width: displaySize, height: displaySize }}>
          <div className="pointer-events-none absolute left-1/2 top-1 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded border border-zinc-950 bg-[#0f172a]/90 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-300">
            <Compass className="h-2.5 w-2.5" />
            <span>N</span>
          </div>
          <canvas
            ref={canvasRef}
            style={{ width: displaySize, height: displaySize }}
            className="block"
          />
        </div>
      </div>

      {/* Toggleable Compact Legend Popover */}
      {showLegend && (
        <div className="mt-1.5 grid grid-cols-2 gap-x-2.5 gap-y-1 rounded-lg border-2 border-zinc-950 bg-[#111827] px-2.5 py-2 text-[10px] font-semibold text-zinc-200 shadow-[0_4px_0_rgba(9,9,11,0.85)]">
          {LEGEND_ITEMS.map((item) => (
            <div key={item.label} className="flex items-center gap-1.5">
              <span
                className={`inline-block h-2.5 w-2.5 shrink-0 border ${
                  item.shape === 'circle'
                    ? 'rounded-full'
                    : item.shape === 'diamond'
                      ? 'rotate-45 rounded-[1px]'
                      : 'rounded-[2px]'
                }`}
                style={{
                  backgroundColor: item.color,
                  borderColor: item.stroke ?? '#09090b',
                }}
              />
              <span className="truncate">{item.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
