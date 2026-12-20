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

    // 1. Vibrant ocean / outer backdrop
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 0, displaySize, displaySize);

    // Playable city island base
    const cityTL = toPx(-WORLD_HALF_SIZE, -WORLD_HALF_SIZE);
    const citySizePx = WORLD_HALF_SIZE * 2 * scale;
    ctx.fillStyle = '#2d4438';
    ctx.fillRect(cityTL.x, cityTL.y, citySizePx, citySizePx);

    // 2. 8-District Faction / Unlock Tints + Crisp Borders
    for (const id of DISTRICT_ORDER) {
      const d = DISTRICTS[id];
      const tc = territoryControl?.[id];
      const unlocked = tc ? tc.unlocked : id === 'downtown';
      const owner = tc?.dominantFaction ?? d.initialOwner;
      const topLeft = toPx(d.bounds.minX, d.bounds.minZ);
      const w = (d.bounds.maxX - d.bounds.minX) * scale;
      const h = (d.bounds.maxZ - d.bounds.minZ) * scale;

      // Skip districts completely outside viewport
      if (topLeft.x + w < 0 || topLeft.x > displaySize || topLeft.y + h < 0 || topLeft.y > displaySize) {
        continue;
      }

      if (unlocked) {
        const hex = FACTIONS[owner]?.color ?? d.color;
        ctx.fillStyle = `${hex}38`;
        ctx.fillRect(topLeft.x, topLeft.y, w, h);
      } else {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.56)';
        ctx.fillRect(topLeft.x, topLeft.y, w, h);

        // Subtle diagonal comic hatch for locked districts
        ctx.save();
        ctx.beginPath();
        ctx.rect(topLeft.x, topLeft.y, w, h);
        ctx.clip();
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.22)';
        ctx.lineWidth = 1.5;
        const step = 12;
        for (let sx = topLeft.x - h; sx < topLeft.x + w + h; sx += step) {
          ctx.beginPath();
          ctx.moveTo(sx, topLeft.y);
          ctx.lineTo(sx + h, topLeft.y + h);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.strokeStyle = unlocked ? 'rgba(255,255,255,0.28)' : 'rgba(251, 191, 36, 0.65)';
      ctx.lineWidth = unlocked ? 1 : 1.5;
      ctx.setLineDash(unlocked ? [] : [4, 3]);
      ctx.strokeRect(topLeft.x, topLeft.y, w, h);
      ctx.setLineDash([]);
    }

    // 3. Winding River
    ctx.save();
    ctx.strokeStyle = '#0ea5e9';
    ctx.lineWidth = Math.max(4, 12 * scale);
    ctx.lineCap = 'round';
    ctx.beginPath();
    const r0 = toPx(280, -270);
    const r1 = toPx(140, -140);
    const r2 = toPx(0, 0);
    const r3 = toPx(-140, 140);
    const r4 = toPx(-138, 280);
    ctx.moveTo(r0.x, r0.y);
    ctx.quadraticCurveTo(r1.x, r1.y, r2.x, r2.y);
    ctx.quadraticCurveTo(r3.x, r3.y, r4.x, r4.y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.45)';
    ctx.lineWidth = Math.max(1, 2.5 * scale);
    ctx.stroke();
    ctx.restore();

    // 4. Vorstadt Central Park & Pond
    const parkTl = toPx(-212, -126);
    ctx.fillStyle = '#22c55e88';
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 1;
    ctx.fillRect(parkTl.x, parkTl.y, 44 * scale, 44 * scale);
    ctx.strokeRect(parkTl.x, parkTl.y, 44 * scale, 44 * scale);

    const pondP = toPx(-190, -104);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(pondP.x, pondP.y, Math.max(2.5, 10 * scale), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // 5. Road Grid — Pass A: Dark Comic Casing Outline
    ctx.fillStyle = '#0f172a';
    for (const r of ROADS) {
      const rw = Math.max(3, r.w * scale);
      const rd = Math.max(3, r.d * scale);
      const tl = toPx(r.x - r.w / 2, r.z - r.d / 2);
      if (tl.x + rw + 2 < 0 || tl.x - 2 > displaySize || tl.y + rd + 2 < 0 || tl.y - 2 > displaySize) continue;
      ctx.fillRect(tl.x - 1.2, tl.y - 1.2, rw + 2.4, rd + 2.4);
    }
    for (const [rx, rz, outerR] of ROUNDABOUT_MARKERS) {
      const rp = toPx(rx, rz);
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, Math.max(4.4, outerR * scale) + 1.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pass B: Clean Light Slate Asphalt Surface
    ctx.fillStyle = '#64748b';
    for (const r of ROADS) {
      const rw = Math.max(3, r.w * scale);
      const rd = Math.max(3, r.d * scale);
      const tl = toPx(r.x - r.w / 2, r.z - r.d / 2);
      if (tl.x + rw < 0 || tl.x > displaySize || tl.y + rd < 0 || tl.y > displaySize) continue;
      ctx.fillRect(tl.x, tl.y, rw, rd);
    }

    // Pass C: Subtle Dashed Centerlines (clear street orientation in local mode)
    ctx.save();
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.55)';
    ctx.lineWidth = zoomMode === 'local' ? 1.1 : 0.65;
    ctx.setLineDash(zoomMode === 'local' ? [5, 5] : [3, 4]);
    for (const r of ROADS) {
      const isHoriz = r.w >= r.d;
      const pStart = isHoriz ? toPx(r.x - r.w / 2 + 2, r.z) : toPx(r.x, r.z - r.d / 2 + 2);
      const pEnd = isHoriz ? toPx(r.x + r.w / 2 - 2, r.z) : toPx(r.x, r.z + r.d / 2 - 2);
      ctx.beginPath();
      ctx.moveTo(pStart.x, pStart.y);
      ctx.lineTo(pEnd.x, pEnd.y);
      ctx.stroke();
    }
    ctx.restore();

    // Roundabouts (Kreisverkehre with elevated non-drivable center islands)
    for (const [rx, rz, outerR, innerR, col] of ROUNDABOUT_MARKERS) {
      const rp = toPx(rx, rz);
      if (rp.x < -16 || rp.x > displaySize + 16 || rp.y < -16 || rp.y > displaySize + 16) continue;
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, Math.max(4.0, outerR * scale), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, Math.max(2.0, innerR * scale), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 6. High-Contrast Comic Building Footprints
    for (const b of ALL_BUILDINGS) {
      const bw = Math.max(2, b.w * scale);
      const bd = Math.max(2, b.d * scale);
      const btl = toPx(b.x - b.w / 2, b.z - b.d / 2);
      if (btl.x + bw < 0 || btl.x > displaySize || btl.y + bd < 0 || btl.y > displaySize) continue;

      ctx.fillStyle = b.isBenzieHq
        ? '#991b1b'
        : b.isOwnedProperty
          ? '#0f766e'
          : '#334155';
      ctx.fillRect(btl.x, btl.y, bw, bd);
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = zoomMode === 'local' ? 1.1 : 0.6;
      ctx.strokeRect(btl.x, btl.y, bw, bd);
    }

    // 7. Subtle District Labels (super readable in overview & corners)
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
