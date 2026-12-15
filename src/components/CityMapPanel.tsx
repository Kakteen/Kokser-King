import React, { useState } from 'react';
import {
  Compass,
  Crown,
  Lock,
  MapPin,
  Navigation,
  Shield,
  Skull,
  Sparkles,
  Unlock,
} from 'lucide-react';
import { ATM_POINTS, ROADS } from '../game/cityLayout';
import {
  CARTEL_NPCS,
  DISTRICTS,
  DISTRICT_ORDER,
  FACTIONS,
  MISSIONS,
  PROPERTIES,
  SUPPLIERS,
  WORLD_HALF_SIZE,
} from '../game/gameData';
import { getDistrictProgressInfo } from '../game/gameLogic';
import { DistrictId, GameState, MinimapEntity } from '../game/types';

interface CityMapPanelProps {
  state: GameState;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  currentDistrict: DistrictId;
  minimapEntities: MinimapEntity[];
  onFastTravel: (x: number, z: number) => void;
  onTerritoryCampaign: (districtId: DistrictId, mode: 'player' | 'benzie') => void;
  onCloseTablet: () => void;
}

const FACTION_KEYS: ('player' | 'benzie' | 'westside_crew' | 'dock_syndicate')[] = [
  'player',
  'benzie',
  'westside_crew',
  'dock_syndicate',
];

export const CityMapPanel: React.FC<CityMapPanelProps> = ({
  state,
  playerX,
  playerZ,
  playerYaw,
  currentDistrict,
  minimapEntities,
  onFastTravel,
  onTerritoryCampaign,
  onCloseTablet,
}) => {
  const [selectedId, setSelectedId] = useState<DistrictId>(currentDistrict);
  const selectedDef = DISTRICTS[selectedId];
  const selectedTc = state.territoryControl[selectedId];
  const selectedProgress = getDistrictProgressInfo(state, selectedId);
  const activeMission = MISSIONS[state.activeMissionIndex];

  const toPct = (wx: number, wz: number) => ({
    left: `${((wx + WORLD_HALF_SIZE) / (WORLD_HALF_SIZE * 2)) * 100}%`,
    top: `${((wz + WORLD_HALF_SIZE) / (WORLD_HALF_SIZE * 2)) * 100}%`,
  });

  const playerPos = toPct(playerX, playerZ);
  const playerDeg = (-playerYaw * 180) / Math.PI;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left: Large Interactive 8-District Map */}
      <div className="space-y-3 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display flex items-center gap-2 text-base font-bold text-white">
            <Compass className="h-4 w-4 text-emerald-400" />
            Große Stadtkarte & Gebietskontrolle
          </h3>
          <span className="text-xs text-zinc-400">
            Klicke einen Stadtteil für Details & Schnellreise
          </span>
        </div>

        <div className="relative aspect-square w-full overflow-hidden rounded-xl border-2 border-zinc-700 bg-zinc-950 shadow-2xl">
          {/* Compass N indicator */}
          <span className="pointer-events-none absolute left-2.5 top-2 z-20 rounded bg-zinc-950/85 px-1.5 py-0.5 text-[10px] font-bold text-zinc-200">
            NORDEN
          </span>

          {/* 8 District Regions */}
          {DISTRICT_ORDER.map((id) => {
            const def = DISTRICTS[id];
            const tc = state.territoryControl[id];
            const prog = getDistrictProgressInfo(state, id);
            const ownerColor = FACTIONS[tc.dominantFaction]?.color ?? def.color;
            const leftPct = ((def.bounds.minX + WORLD_HALF_SIZE) / (WORLD_HALF_SIZE * 2)) * 100;
            const topPct = ((def.bounds.minZ + WORLD_HALF_SIZE) / (WORLD_HALF_SIZE * 2)) * 100;
            const widthPct =
              ((def.bounds.maxX - def.bounds.minX) / (WORLD_HALF_SIZE * 2)) * 100;
            const heightPct =
              ((def.bounds.maxZ - def.bounds.minZ) / (WORLD_HALF_SIZE * 2)) * 100;
            const isSelected = selectedId === id;

            return (
              <button
                key={id}
                onClick={() => setSelectedId(id)}
                style={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                  width: `${widthPct}%`,
                  height: `${heightPct}%`,
                  backgroundColor: prog.unlocked ? `${ownerColor}26` : 'rgba(9, 9, 11, 0.86)',
                }}
                className={`absolute border transition-all text-left p-2 flex flex-col justify-between ${
                  isSelected
                    ? 'z-10 border-white ring-2 ring-white/50'
                    : prog.unlocked
                      ? 'border-white/20 hover:border-white/60'
                      : 'border-red-900/50 hover:border-red-500/70'
                }`}
              >
                <div className="flex items-start justify-between gap-1">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold leading-tight ${
                      prog.unlocked
                        ? 'bg-zinc-950/80 text-white'
                        : 'bg-zinc-900/90 text-zinc-400'
                    }`}
                  >
                    {def.name}
                  </span>
                  {!prog.unlocked ? (
                    <span className="flex items-center gap-0.5 rounded bg-red-950/90 px-1.5 py-0.5 text-[9px] font-semibold text-red-300">
                      <Lock className="h-2.5 w-2.5" />
                      Gesperrt
                    </span>
                  ) : (
                    <span
                      style={{ backgroundColor: ownerColor }}
                      className="rounded px-1.5 py-0.5 text-[9px] font-bold text-zinc-950"
                    >
                      {FACTIONS[tc.dominantFaction].shortName}
                    </span>
                  )}
                </div>

                {!prog.unlocked && (
                  <div className="rounded bg-zinc-950/85 px-1.5 py-1 text-[9px] font-medium text-zinc-300">
                    {def.unlockRequirement.summaryText}
                  </div>
                )}
              </button>
            );
          })}

          {/* Road Overlay (pointer-events-none) */}
          <div className="pointer-events-none absolute inset-0">
            {ROADS.map((r, idx) => {
              const left = ((r.x - r.w / 2 + WORLD_HALF_SIZE) / (WORLD_HALF_SIZE * 2)) * 100;
              const top = ((r.z - r.d / 2 + WORLD_HALF_SIZE) / (WORLD_HALF_SIZE * 2)) * 100;
              const w = (r.w / (WORLD_HALF_SIZE * 2)) * 100;
              const h = (r.d / (WORLD_HALF_SIZE * 2)) * 100;
              return (
                <div
                  key={idx}
                  style={{ left: `${left}%`, top: `${top}%`, width: `${w}%`, height: `${h}%` }}
                  className="absolute bg-zinc-400/20"
                />
              );
            })}
          </div>

          {/* ATMs */}
          {ATM_POINTS.map((atm) => (
            <div
              key={atm.id}
              style={toPct(atm.x, atm.z)}
              title={atm.name}
              className="pointer-events-none absolute z-10 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-sm bg-emerald-400"
            />
          ))}

          {/* Properties */}
          {PROPERTIES.map((prop) => {
            const owned = Boolean(state.properties[prop.id]?.owned);
            const pos = toPct(prop.doorPos.x, prop.doorPos.z);
            return (
              <div
                key={prop.id}
                style={pos}
                title={`${prop.name} (${owned ? 'Im Besitz' : `$${prop.price}`})`}
                className={`pointer-events-none absolute z-10 flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded border text-[9px] font-bold shadow ${
                  owned
                    ? 'border-emerald-300 bg-emerald-600 text-white'
                    : 'border-amber-300 bg-amber-500 text-zinc-950'
                }`}
              >
                $
              </div>
            );
          })}

          {/* Suppliers */}
          {SUPPLIERS.map((sup) => (
            <div
              key={sup.id}
              style={toPct(sup.pos.x, sup.pos.z)}
              title={`${sup.name} (${sup.alias})`}
              className="pointer-events-none absolute z-10 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-purple-500 shadow"
            />
          ))}

          {/* Benzie Cartel NPCs & HQ Crest */}
          {CARTEL_NPCS.map((cn) => (
            <div
              key={cn.id}
              style={toPct(cn.pos.x, cn.pos.z)}
              title={`${cn.name} · ${cn.role}`}
              className="pointer-events-none absolute z-20 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-amber-300 bg-red-700 text-amber-200 shadow-lg"
            >
              {cn.isBoss ? <Crown className="h-3 w-3" /> : <Skull className="h-3 w-3" />}
            </div>
          ))}

          {/* Active Orders / Mission Waypoints */}
          {state.orders.map((ord) => (
            <div
              key={ord.id}
              style={toPct(ord.pickupX, ord.pickupZ)}
              title={`Auftrag: ${ord.npcName} ($${ord.offerTotal})`}
              className="pointer-events-none absolute z-20 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-yellow-300 bg-fuchsia-600 shadow"
            />
          ))}
          {activeMission?.district && (
            <div
              style={toPct(
                DISTRICTS[activeMission.district].spawnPos.x,
                DISTRICTS[activeMission.district].spawnPos.z
              )}
              title={`Mission: ${activeMission.title}`}
              className="pointer-events-none absolute z-20 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-amber-300 bg-amber-500 text-zinc-950 font-black text-[10px] shadow"
            >
              !
            </div>
          )}

          {/* Live Police Units */}
          {minimapEntities
            .filter((e) => e.type === 'police')
            .map((p, idx) => (
              <div
                key={`cop_${idx}`}
                style={toPct(p.x, p.z)}
                className={`pointer-events-none absolute z-10 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${
                  p.chasing ? 'bg-red-500 ring-2 ring-white' : 'bg-sky-400'
                }`}
              />
            ))}

          {/* Player Position Marker */}
          <div
            style={{
              left: playerPos.left,
              top: playerPos.top,
              transform: `translate(-50%, -50%) rotate(${playerDeg}deg)`,
            }}
            title="Dein Standort"
            className="pointer-events-none absolute z-30 flex h-6 w-6 items-center justify-center"
          >
            <Navigation className="h-5 w-5 fill-white text-zinc-950 drop-shadow-md" />
          </div>
        </div>

        {/* Map Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-[11px] text-zinc-300">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-full border border-amber-300 bg-red-700" />
            Benzie-Kartell / HQ
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded bg-emerald-600" />
            Eigenes Geschäft
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded bg-amber-500" />
            Kaufbares Objekt
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-full bg-purple-500" />
            Lieferant
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-full border border-yellow-300 bg-fuchsia-600" />
            Auftrag / Mission
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-sky-400" />
            Polizei
          </span>
        </div>
      </div>

      {/* Right: Selected District Inspector & Territory Controls */}
      <div className="space-y-4 lg:col-span-5">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-display text-lg font-bold text-white">{selectedDef.name}</h4>
                {currentDistrict === selectedId && (
                  <span className="rounded bg-emerald-600/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    Aktuell hier
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-zinc-400">{selectedDef.subtitle}</p>
            </div>
            {selectedProgress.unlocked ? (
              <span className="flex items-center gap-1 rounded bg-emerald-600/20 px-2 py-1 text-[11px] font-semibold text-emerald-400">
                <Unlock className="h-3.5 w-3.5" />
                Frei
              </span>
            ) : (
              <span className="flex items-center gap-1 rounded bg-red-950 px-2 py-1 text-[11px] font-semibold text-red-300">
                <Lock className="h-3.5 w-3.5" />
                Gesperrt
              </span>
            )}
          </div>

          {/* Unlock Progress */}
          <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-3 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-zinc-400">Gebietsstatus</span>
              <span
                className={`font-semibold ${
                  selectedProgress.unlocked ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                {selectedProgress.statusLabel}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded bg-zinc-800">
              <div
                className={`h-full ${
                  selectedProgress.unlocked ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
                style={{ width: `${selectedProgress.progressPct}%` }}
              />
            </div>
          </div>

          {/* District Metrics & Special Reward */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded border border-zinc-800 bg-zinc-950 p-2.5">
              <div className="text-zinc-500">Straßenpreise</div>
              <div className="font-mono-num mt-0.5 font-bold text-emerald-400">
                {Math.round(selectedDef.priceMultiplier * 100)}%
              </div>
            </div>
            <div className="rounded border border-zinc-800 bg-zinc-950 p-2.5">
              <div className="text-zinc-500">Polizeidichte</div>
              <div className="font-mono-num mt-0.5 font-bold text-sky-400">
                {Math.round(selectedDef.policeDensity * 100)}%
              </div>
            </div>
          </div>

          <div className="rounded border border-zinc-800 bg-zinc-950 p-2.5 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              Gebiets-Belohnung & Ereignis
            </div>
            <div className="mt-1 text-zinc-200">{selectedDef.rewardText}</div>
            <div className="mt-1 text-zinc-400">
              Aktiv: <span className="text-zinc-200">{selectedTc.activeEvent}</span>
            </div>
          </div>

          {/* Influence Distribution Bar */}
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-200">Fraktions-Einfluss</span>
              <span
                style={{ color: FACTIONS[selectedTc.dominantFaction].color }}
                className="font-bold"
              >
                Kontrolle: {FACTIONS[selectedTc.dominantFaction].name}
              </span>
            </div>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-zinc-800">
              {FACTION_KEYS.map((fk) => {
                const val = selectedTc.influences[fk] ?? 0;
                if (val <= 0) return null;
                return (
                  <div
                    key={fk}
                    style={{ width: `${val}%`, backgroundColor: FACTIONS[fk].color }}
                    title={`${FACTIONS[fk].name}: ${val}%`}
                  />
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              {FACTION_KEYS.map((fk) => (
                <div
                  key={fk}
                  className="flex items-center justify-between rounded bg-zinc-950 px-2 py-1 text-[11px]"
                >
                  <span className="flex items-center gap-1.5 text-zinc-300">
                    <span
                      style={{ backgroundColor: FACTIONS[fk].color }}
                      className="h-2 w-2 rounded-full"
                    />
                    {FACTIONS[fk].shortName}
                  </span>
                  <span className="font-mono-num font-bold text-white">
                    {selectedTc.influences[fk]}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Territory Actions */}
          {selectedProgress.unlocked ? (
            <div className="space-y-2 border-t border-zinc-800 pt-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  disabled={state.cash < 450}
                  onClick={() => onTerritoryCampaign(selectedId, 'player')}
                  className="flex items-center justify-center gap-1.5 rounded bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                >
                  <Shield className="h-3.5 w-3.5" />
                  Revier übernehmen ($450)
                </button>
                <button
                  disabled={state.cash < 300}
                  onClick={() => onTerritoryCampaign(selectedId, 'benzie')}
                  className="flex items-center justify-center gap-1.5 rounded bg-red-700 px-3 py-2 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-40"
                >
                  <Skull className="h-3.5 w-3.5" />
                  Benzie stärken ($300)
                </button>
              </div>
              <button
                onClick={() => {
                  onFastTravel(selectedDef.spawnPos.x, selectedDef.spawnPos.z);
                  onCloseTablet();
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-100 hover:bg-zinc-700"
              >
                <MapPin className="h-3.5 w-3.5 text-amber-400" />
                Schnellreise nach {selectedDef.name}
              </button>
            </div>
          ) : (
            <div className="rounded border border-red-900/60 bg-red-950/30 p-3 text-xs text-red-200">
              Dieses Gebiet ist durch Straßensperren abgeriegelt. Erfülle:{' '}
              <strong>{selectedDef.unlockRequirement.summaryText}</strong>.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
