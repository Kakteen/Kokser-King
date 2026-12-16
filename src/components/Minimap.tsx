import React, { useEffect, useRef } from 'react';
import { ALL_BUILDINGS, ROADS } from '../game/cityLayout';
import { DISTRICTS, DISTRICT_ORDER, FACTIONS, WORLD_HALF_SIZE } from '../game/gameData';
import { DistrictId, MinimapEntity, TerritoryControlState } from '../game/types';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  entities: MinimapEntity[];
  territoryControl?: Record<DistrictId, TerritoryControlState>;
  size?: number;
}

const ROUNDABOUTS: [number, number, string][] = [
  [-46, -46, '#0284c7'],
  [46, -46, '#eab308'],
  [-190, -46, '#22c55e'],
  [190, 46, '#0284c7'],
];

export const Minimap: React.FC<MinimapProps> = ({
  playerX,
  playerZ,
  playerYaw,
  entities,
  territoryControl,
  size = 158,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const scale = size / (WORLD_HALF_SIZE * 2);
    const toPx = (wx: number, wz: number) => ({
      x: (wx + WORLD_HALF_SIZE) * scale,
      y: (wz + WORLD_HALF_SIZE) * scale,
    });

    ctx.clearRect(0, 0, size, size);

    // Sunlit terrain block background
    ctx.fillStyle = '#25313a';
    ctx.fillRect(0, 0, size, size);

    // 8-District Faction / Unlock Tints
    for (const id of DISTRICT_ORDER) {
      const d = DISTRICTS[id];
      const tc = territoryControl?.[id];
      const unlocked = tc ? tc.unlocked : id === 'downtown';
      const owner = tc?.dominantFaction ?? d.initialOwner;
      const topLeft = toPx(d.bounds.minX, d.bounds.minZ);
      const w = (d.bounds.maxX - d.bounds.minX) * scale;
      const h = (d.bounds.maxZ - d.bounds.minZ) * scale;

      if (unlocked) {
        const hex = FACTIONS[owner]?.color ?? d.color;
        ctx.fillStyle = `${hex}30`;
        ctx.fillRect(topLeft.x, topLeft.y, w, h);
      } else {
        ctx.fillStyle = 'rgba(245, 158, 11, 0.08)';
        ctx.fillRect(topLeft.x, topLeft.y, w, h);
      }
      ctx.strokeStyle = unlocked ? 'rgba(255,255,255,0.16)' : 'rgba(245,158,11,0.35)';
      ctx.lineWidth = 0.75;
      ctx.strokeRect(topLeft.x, topLeft.y, w, h);
    }

    // Winding Hyland River matching CityMapPanel
    ctx.save();
    ctx.strokeStyle = '#0ea5e9';
    ctx.lineWidth = Math.max(2.5, 10 * scale);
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
    ctx.restore();

    // Curved Ocean Waterfront trim on West & South borders
    ctx.fillStyle = 'rgba(14, 165, 233, 0.48)';
    ctx.fillRect(0, size - 3.5, size, 3.5);
    ctx.fillRect(0, 0, 3.5, size);

    // Vorstadt Central Park & Pond
    const parkTl = toPx(-212, -126);
    ctx.fillStyle = 'rgba(74, 222, 128, 0.42)';
    ctx.fillRect(parkTl.x, parkTl.y, 44 * scale, 44 * scale);
    const pondP = toPx(-190, -104);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(pondP.x, pondP.y, Math.max(2, 10 * scale), 0, Math.PI * 2);
    ctx.fill();

    // Road Grid
    ctx.fillStyle = '#555d69';
    for (const r of ROADS) {
      const topLeft = toPx(r.x - r.w / 2, r.z - r.d / 2);
      ctx.fillRect(topLeft.x, topLeft.y, Math.max(1.5, r.w * scale), Math.max(1.5, r.d * scale));
    }

    // Roundabouts
    for (const [rx, rz, col] of ROUNDABOUTS) {
      const rp = toPx(rx, rz);
      ctx.fillStyle = '#555d69';
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, Math.max(2.5, 8 * scale), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, Math.max(1.3, 4 * scale), 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle Building Footprints
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    for (const b of ALL_BUILDINGS) {
      const btl = toPx(b.x - b.w / 2, b.z - b.d / 2);
      ctx.fillRect(btl.x, btl.y, Math.max(1.5, b.w * scale), Math.max(1.5, b.d * scale));
    }

    // Entities
    for (const e of entities) {
      const p = toPx(e.x, e.z);
      if (e.type === 'property') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = e.owned ? '#22c55e' : '#f59e0b';
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, -4.5);
        ctx.lineTo(4, -1);
        ctx.lineTo(3, -1);
        ctx.lineTo(3, 3.5);
        ctx.lineTo(-3, 3.5);
        ctx.lineTo(-3, -1);
        ctx.lineTo(-4, -1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (e.type === 'house') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = e.owned ? '#10b981' : e.houseUnlocked ? '#f59e0b' : '#64748b';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(0, -5);
        ctx.lineTo(4.6, -1.2);
        ctx.lineTo(3.6, -1.2);
        ctx.lineTo(3.6, 4);
        ctx.lineTo(-3.6, 4);
        ctx.lineTo(-3.6, -1.2);
        ctx.lineTo(-4.6, -1.2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (e.type === 'cartel') {
        // Benzie Cartel crimson & gold diamond
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = '#dc2626';
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, -3.8);
        ctx.lineTo(3.8, 0);
        ctx.lineTo(0, 3.8);
        ctx.lineTo(-3.8, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (e.type === 'supplier') {
        ctx.fillStyle = '#c084fc';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.0, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'order') {
        ctx.fillStyle = '#c084fc';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.4, 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.type === 'police') {
        if (typeof e.yaw === 'number') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(-e.yaw);
          ctx.fillStyle = e.chasing
            ? 'rgba(239, 68, 68, 0.28)'
            : e.investigating
              ? 'rgba(245, 158, 11, 0.24)'
              : 'rgba(56, 189, 248, 0.16)';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, 18 * scale, Math.PI * 0.5 - 0.65, Math.PI * 0.5 + 0.65);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = e.chasing ? '#ef4444' : e.investigating ? '#f59e0b' : '#3b82f6';
        ctx.beginPath();
        ctx.arc(p.x, p.y, e.chasing ? 3.6 : 2.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'npc') {
        ctx.fillStyle = 'rgba(228, 228, 231, 0.55)';
        ctx.fillRect(p.x - 1.1, p.y - 1.1, 2.2, 2.2);
      } else if (e.type === 'atm') {
        ctx.fillStyle = '#34d399';
        ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
      } else if (e.type === 'vehicle') {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(p.x - 2.2, p.y - 1.6, 4.4, 3.2);
      } else if (e.type === 'player_other') {
        ctx.fillStyle = '#a3e635';
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Player White Pointer Arrow
    const pp = toPx(playerX, playerZ);
    ctx.save();
    ctx.translate(pp.x, pp.y);
    ctx.rotate(-playerYaw);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, -6.2);
    ctx.lineTo(4.6, 4.8);
    ctx.lineTo(0, 2.0);
    ctx.lineTo(-4.6, 4.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [playerX, playerZ, playerYaw, entities, territoryControl, size]);

  return (
    <div className="relative inline-block overflow-hidden rounded-lg border-2 border-zinc-800 bg-zinc-950 shadow-2xl">
      <span className="pointer-events-none absolute left-1.5 top-0.5 z-10 text-[10px] font-bold text-zinc-200">
        N
      </span>
      <canvas ref={canvasRef} width={size} height={size} className="block" />
    </div>
  );
};
